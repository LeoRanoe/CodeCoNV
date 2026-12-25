-- Reports: one rule for the day of an inspection, and a scheduled report that is not skipped for good. No stored record changes.

-- 1. An inspection belongs to the day it was done (completed, else started, else planned, else made), as on the screens. The
--    period snapshot read inspections by the day their form was made, so a report missed one whose form is older than the
--    snapshot. Both are in the snapshot now; the screens and the report model already choose by the day it was done.
do $do$
declare
  v_old text := pg_get_functiondef('public.build_period_report_snapshot(uuid,date,date)'::regprocedure);
  v_new text;
begin
  v_new := regexp_replace(v_old,
    $a$(from public\.inspections entry\s+where entry\.project_id = p_project_id\s+and )\(entry\.created_at at time zone 'America/Paramaribo'\)::date between p_start_date and p_end_date$a$,
    $b$\1((entry.created_at at time zone 'America/Paramaribo')::date between p_start_date and p_end_date
          or (coalesce(entry.completed_at, entry.started_at, entry.planned_at, entry.created_at) at time zone 'America/Paramaribo')::date between p_start_date and p_end_date)$b$);
  if v_new = v_old then raise exception 'build_period_report_snapshot: the inspections were not found'; end if;
  execute v_new;
end;
$do$;

-- 2. A due moment of the last seven days without a run (the scheduler did not run, or stopped) is made by the next run. The
--    run is unique per schedule and due moment, and a period that already has a run is not caught up, so nothing goes out
--    twice. Moments before the schedule was made, or before it was last switched on or moved, are not missed.
create or replace function public.run_due_report_schedules(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_schedule public.report_schedules;
  v_local timestamp;
  v_due timestamp;
  v_due_at timestamptz;
  v_count integer := 0;
  v_user uuid;
  v_run public.report_schedule_runs;
  v_period record;
  v_allowed boolean;
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler may run report schedules' using errcode = '42501';
  end if;
  v_local := timezone('America/Paramaribo', p_now);
  for v_schedule in select * from public.report_schedules where active order by created_at loop
    for v_days_back in reverse 7..0 loop
      v_due := date_trunc('day', v_local) - make_interval(days => v_days_back) + v_schedule.run_time;
      if v_local < v_due then continue; end if;
      if v_schedule.frequency = 'workdays' and extract(isodow from v_due) > 5 then continue; end if;
      if v_schedule.frequency = 'weekly' and extract(isodow from v_due)::integer <> v_schedule.weekday then continue; end if;
      if v_schedule.frequency = 'monthly' and extract(day from v_due)::integer <> v_schedule.day_of_month then continue; end if;
      v_due_at := timezone('America/Paramaribo', v_due);
      select * into v_period from app_private.report_schedule_period(v_schedule.frequency, v_due::date);
      if v_days_back > 0 and (v_due_at <= greatest(v_schedule.created_at, v_schedule.last_run_at)
        or exists (select 1 from public.report_schedule_runs made where made.schedule_id = v_schedule.id
          and made.period_start = v_period.period_start and made.period_end = v_period.period_end)) then
        continue;
      end if;
      insert into public.report_schedule_runs (organization_id, project_id, schedule_id, due_at, period_start, period_end)
      values (v_schedule.organization_id, v_schedule.project_id, v_schedule.id, v_due_at, v_period.period_start, v_period.period_end)
      on conflict (schedule_id, due_at) do nothing
      returning * into v_run;
      if v_run.id is null then continue; end if;
      foreach v_user in array v_schedule.recipient_user_ids loop
        v_allowed := app_private.report_recipient_allowed(v_schedule.project_id, v_user);
        insert into public.report_schedule_deliveries (organization_id, project_id, run_id, recipient_user_id, recipient_email, status, failure_reason)
        select v_schedule.organization_id, v_schedule.project_id, v_run.id, v_user, account.email,
          case when v_allowed and account.email is not null then 'pending' else 'skipped' end,
          case when not v_allowed then 'The recipient has no active access to this project''s reports'
            when account.email is null then 'The recipient has no e-mail address' end
        from auth.users account where account.id = v_user
        on conflict (run_id, recipient_user_id) do nothing;
      end loop;
      perform set_config('request.jwt.claims', '', true);
      update public.report_schedules set last_run_at = p_now where id = v_schedule.id;
      v_count := v_count + 1;
    end loop;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.run_due_report_schedules(timestamptz) from public, anon, authenticated;
grant execute on function public.run_due_report_schedules(timestamptz) to service_role;

-- A schedule that is switched on again or moved to another moment starts from now; what lies before is not caught up.
create or replace function public.stamp_report_setup()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  select project.organization_id into new.organization_id from public.projects project where project.id = new.project_id;
  if new.organization_id is null then raise exception 'Unknown project' using errcode = '22023'; end if;
  if tg_op = 'INSERT' then new.created_by := coalesce(new.created_by, (select auth.uid())); end if;
  if tg_table_name = 'report_templates' then new.updated_at := now(); end if;
  if tg_table_name = 'report_schedules' and tg_op = 'UPDATE' then
    if (new.active, new.frequency, new.weekday, new.day_of_month, new.run_time)
      is distinct from (old.active, old.frequency, old.weekday, old.day_of_month, old.run_time) then
      new.last_run_at := now();
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_report_setup() from public, anon, authenticated;

-- 3. Two runs use up the three attempts of a delivery. The next run now tries it once more. Only within 23 hours of the last
--    attempt: the mail service recognises the delivery's key for 24 hours, so a mail that did arrive is not sent again.
--    409 is that service saying it already had this key with another file, so that delivery is left for a person to check.
create or replace function public.claim_report_deliveries(p_limit integer default 10)
returns setof public.report_schedule_deliveries
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler may send reports' using errcode = '42501';
  end if;
  return query
  update public.report_schedule_deliveries delivery
  set status = 'sending', attempts = delivery.attempts + 1, claimed_at = now(), updated_at = now()
  where delivery.id in (
    select open.id from public.report_schedule_deliveries open
    where (open.status in ('pending', 'waiting', 'failed') and open.attempts < 3)
       or (open.status = 'sending' and open.claimed_at < now() - interval '10 minutes' and open.attempts < 3)
       or (open.status in ('failed', 'sending') and open.attempts = 3
         and open.claimed_at between now() - interval '23 hours' and now() - interval '6 hours'
         and coalesce(open.failure_reason, '') not like '%answered 409%')
    order by open.created_at
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update skip locked
  )
  returning delivery.*;
end;
$$;
revoke all on function public.claim_report_deliveries(integer) from public, anon, authenticated;
grant execute on function public.claim_report_deliveries(integer) to service_role;

notify pgrst, 'reload schema';
