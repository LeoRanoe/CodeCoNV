-- V5-09 · Word §11.1 (scheduled reports), §14 (notifications) and §17.5: a schedule that comes due makes the report and
-- delivers it to its recipients; it no longer only says that the report is ready to be made.
--
-- 1. A due schedule creates one run per due moment (unique on schedule + due time, so a second cron call or a parallel
--    one never runs it twice) and one delivery per recipient.
-- 2. A recipient gets the report only while they are an active internal member of the project with reports.read; a
--    recipient whose access was revoked, or who is a portal (contractor / client) account, gets a skipped delivery with
--    the reason. Publication to the Client Portal stays a separate, explicit step.
-- 3. The content is built per recipient with that recipient's rights: scheduled_report_snapshot sets the recipient as
--    the request's user, builds the period snapshot and removes every section the recipient may not read (and the
--    restricted incident details without hse.manage). The scheduler's wider service rights never reach a report.
-- 4. The sender claims deliveries with skip locked, so two workers never send the same one; a failed delivery is retried
--    (at most three attempts) and every attempt is recorded.
-- Period and calendar: America/Paramaribo (UTC-3).

create table if not exists public.report_schedule_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  schedule_id uuid not null references public.report_schedules(id) on delete cascade,
  due_at timestamptz not null,
  period_start date not null,
  period_end date not null,
  created_at timestamptz not null default now(),
  unique (schedule_id, due_at)
);

create table if not exists public.report_schedule_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  run_id uuid not null references public.report_schedule_runs(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  recipient_email text,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0 check (attempts >= 0),
  claimed_at timestamptz,
  sent_at timestamptz,
  failure_reason text,
  file_name text,
  file_sha256 text,
  file_bytes integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, recipient_user_id)
);
create index if not exists report_schedule_deliveries_open_idx on public.report_schedule_deliveries (status, created_at) where status in ('pending', 'failed');

alter table public.report_schedule_runs enable row level security;
alter table public.report_schedule_deliveries enable row level security;
drop policy if exists report_schedule_runs_select on public.report_schedule_runs;
create policy report_schedule_runs_select on public.report_schedule_runs for select to authenticated
  using (app_private.has_project_permission(project_id, 'reports.read'));
drop policy if exists report_schedule_deliveries_select on public.report_schedule_deliveries;
create policy report_schedule_deliveries_select on public.report_schedule_deliveries for select to authenticated
  using (recipient_user_id = (select auth.uid()) or app_private.has_project_permission(project_id, 'reports.create'));
grant select on public.report_schedule_runs, public.report_schedule_deliveries to authenticated;
grant select, insert, update on public.report_schedule_runs, public.report_schedule_deliveries to service_role;

-- Whether a user receives scheduled reports of a project now: an active internal member with reports.read.
create or replace function app_private.report_recipient_allowed(p_project_id uuid, p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_allowed boolean;
begin
  if not exists (
    select 1 from public.project_memberships membership
    where membership.project_id = p_project_id and membership.user_id = p_user_id and membership.status = 'active'
      and membership.portal_party_id is null
  ) then
    return false;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  v_allowed := app_private.has_project_permission(p_project_id, 'reports.read');
  return coalesce(v_allowed, false);
end;
$$;
revoke all on function app_private.report_recipient_allowed(uuid, uuid) from public, anon, authenticated;

-- The period a run covers: daily on workdays (the due day), weekly Monday up to the due day, monthly the month before.
create or replace function app_private.report_schedule_period(p_frequency text, p_due_day date)
returns table (period_start date, period_end date)
language sql
immutable
set search_path = pg_catalog
as $$
  select case p_frequency
      when 'weekly' then p_due_day - (extract(isodow from p_due_day)::integer - 1)
      when 'monthly' then (date_trunc('month', p_due_day) - interval '1 month')::date
      else p_due_day end,
    case p_frequency
      when 'monthly' then (date_trunc('month', p_due_day) - interval '1 day')::date
      else p_due_day end;
$$;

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
    v_due := date_trunc('day', v_local) + v_schedule.run_time;
    if v_local < v_due then continue; end if;
    if v_schedule.frequency = 'workdays' and extract(isodow from v_local) > 5 then continue; end if;
    if v_schedule.frequency = 'weekly' and extract(isodow from v_local)::integer <> v_schedule.weekday then continue; end if;
    if v_schedule.frequency = 'monthly' and extract(day from v_local)::integer <> v_schedule.day_of_month then continue; end if;
    v_due_at := timezone('America/Paramaribo', v_due);
    select * into v_period from app_private.report_schedule_period(v_schedule.frequency, v_due::date);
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
  return v_count;
end;
$$;
revoke all on function public.run_due_report_schedules(timestamptz) from public, anon, authenticated;
grant execute on function public.run_due_report_schedules(timestamptz) to service_role;

-- The sender takes open deliveries; two workers never take the same one. A delivery stuck in "sending" for more than
-- ten minutes (a worker that stopped) is taken again.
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
    where (open.status in ('pending', 'failed') and open.attempts < 3)
       or (open.status = 'sending' and open.claimed_at < now() - interval '10 minutes' and open.attempts < 3)
    order by open.created_at
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update skip locked
  )
  returning delivery.*;
end;
$$;
revoke all on function public.claim_report_deliveries(integer) from public, anon, authenticated;
grant execute on function public.claim_report_deliveries(integer) to service_role;

-- What a delivery contains, built with the recipient's own rights at the moment of sending.
create or replace function public.scheduled_report_snapshot(p_delivery_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_delivery public.report_schedule_deliveries;
  v_run public.report_schedule_runs;
  v_schedule public.report_schedules;
  v_snapshot jsonb;
  v_template jsonb;
  v_project jsonb;
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler may build scheduled reports' using errcode = '42501';
  end if;
  select * into v_delivery from public.report_schedule_deliveries where id = p_delivery_id;
  if not found then raise exception 'Delivery not found' using errcode = 'P0002'; end if;
  select * into v_run from public.report_schedule_runs where id = v_delivery.run_id;
  select * into v_schedule from public.report_schedules where id = v_run.schedule_id;
  -- Revoked since the run was created: no report.
  if not app_private.report_recipient_allowed(v_run.project_id, v_delivery.recipient_user_id) then
    raise exception 'The recipient no longer has access to this project''s reports' using errcode = '42501';
  end if;
  -- From here on the recipient is the request's user: every permission check below is theirs.
  perform set_config('request.jwt.claims', json_build_object('sub', v_delivery.recipient_user_id, 'role', 'authenticated')::text, true);
  v_snapshot := public.build_client_period_report_snapshot(v_run.project_id, v_run.period_start, v_run.period_end);
  if not app_private.has_project_permission(v_run.project_id, 'findings.read') then
    v_snapshot := v_snapshot || jsonb_build_object('findings', '[]'::jsonb, 'finding_progress_updates', '[]'::jsonb);
  end if;
  if not (app_private.has_project_permission(v_run.project_id, 'hse.read') or app_private.has_project_permission(v_run.project_id, 'hse.manage')) then
    v_snapshot := v_snapshot || jsonb_build_object('hse_events', '[]'::jsonb);
  elsif not app_private.has_project_permission(v_run.project_id, 'hse.manage') then
    -- Restricted incident details (people, injuries) and confidential narratives stay with HSE management.
    v_snapshot := jsonb_set(v_snapshot, '{hse_events}', coalesce((
      select jsonb_agg(case when coalesce((event ->> 'confidential')::boolean, false)
          then event - 'description' - 'root_cause' - 'notes' - 'immediate_measure' else event end
        || jsonb_build_object('spec', coalesce((select jsonb_object_agg(item.key, item.value) from jsonb_each(coalesce(event -> 'spec', '{}'::jsonb)) item
          where not app_private.spec_sensitive_key(item.key)), '{}'::jsonb)))
      from jsonb_array_elements(coalesce(v_snapshot -> 'hse_events', '[]'::jsonb)) event), '[]'::jsonb));
  end if;
  if not (app_private.has_project_permission(v_run.project_id, 'inspections.read') or app_private.has_project_permission(v_run.project_id, 'inspections.manage')) then
    v_snapshot := v_snapshot || jsonb_build_object('inspections', '[]'::jsonb);
  end if;
  if not (app_private.has_project_permission(v_run.project_id, 'records.read') or app_private.has_project_permission(v_run.project_id, 'records.edit')) then
    v_snapshot := v_snapshot || jsonb_build_object('register_entries', '[]'::jsonb, 'registrations', '[]'::jsonb, 'boq_progress_updates', '[]'::jsonb);
  end if;
  if not (app_private.has_project_permission(v_run.project_id, 'files.read') or app_private.has_project_permission(v_run.project_id, 'files.manage')) then
    v_snapshot := v_snapshot || jsonb_build_object('visual_captures', '[]'::jsonb, 'files', '[]'::jsonb);
  end if;
  if not (app_private.has_project_permission(v_run.project_id, 'attendance.read') or app_private.has_project_permission(v_run.project_id, 'attendance.manage')) then
    v_snapshot := v_snapshot || jsonb_build_object('attendance', '[]'::jsonb);
  end if;
  select settings into v_template from public.report_templates where id = v_schedule.template_id;
  select jsonb_build_object('code', project.code, 'name', project.name) into v_project from public.projects project where project.id = v_run.project_id;
  perform set_config('request.jwt.claims', '', true);
  return jsonb_build_object(
    'snapshot', v_snapshot,
    'template', coalesce(v_template, '{}'::jsonb),
    'schedule', jsonb_build_object('id', v_schedule.id, 'name', v_schedule.name, 'frequency', v_schedule.frequency),
    'project', v_project,
    'period', jsonb_build_object('start', v_run.period_start, 'end', v_run.period_end, 'due_at', v_run.due_at),
    'recipient', jsonb_build_object('id', v_delivery.recipient_user_id, 'email', v_delivery.recipient_email)
  );
end;
$$;
revoke all on function public.scheduled_report_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.scheduled_report_snapshot(uuid) to service_role;

-- The outcome of one attempt; a sent report tells the recipient in the app as well.
create or replace function public.finish_report_delivery(p_delivery_id uuid, p_sent boolean, p_failure text default null,
  p_file_name text default null, p_file_sha256 text default null, p_file_bytes integer default null)
returns public.report_schedule_deliveries
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_delivery public.report_schedule_deliveries;
  v_name text;
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler may record deliveries' using errcode = '42501';
  end if;
  update public.report_schedule_deliveries
  set status = case when p_sent then 'sent' when attempts >= 3 then 'failed' else 'failed' end,
    sent_at = case when p_sent then now() else sent_at end,
    failure_reason = case when p_sent then null else left(coalesce(p_failure, 'Unknown failure'), 500) end,
    file_name = coalesce(p_file_name, file_name), file_sha256 = coalesce(p_file_sha256, file_sha256), file_bytes = coalesce(p_file_bytes, file_bytes),
    updated_at = now()
  where id = p_delivery_id and status = 'sending'
  returning * into v_delivery;
  if v_delivery.id is null then raise exception 'The delivery is not being sent' using errcode = '22023'; end if;
  if p_sent then
    select schedule.name into v_name from public.report_schedule_runs run join public.report_schedules schedule on schedule.id = run.schedule_id where run.id = v_delivery.run_id;
    insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id, dedupe_key)
    values (v_delivery.organization_id, v_delivery.project_id, v_delivery.recipient_user_id, 'report_scheduled',
      left('Report sent: ' || coalesce(v_name, 'scheduled report'), 240),
      left('The scheduled report "' || coalesce(v_name, '') || '" was sent to ' || coalesce(v_delivery.recipient_email, 'you') || ' as ' || coalesce(v_delivery.file_name, 'a file') || '.', 2000),
      'report_schedule', v_delivery.run_id, 'report-delivery:' || v_delivery.id)
    on conflict do nothing;
  end if;
  return v_delivery;
end;
$$;
revoke all on function public.finish_report_delivery(uuid, boolean, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.finish_report_delivery(uuid, boolean, text, text, text, integer) to service_role;

notify pgrst, 'reload schema';
