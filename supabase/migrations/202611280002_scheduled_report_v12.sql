-- Rapportsjablonen v1.2 §2 (ingeplande rapporten): a schedule sends the report as PDF and Word, made by the same
-- template, selection, filtering, privacy and render pipeline as the report builder (V5-09 extended).
--
-- scheduled_report_snapshot_v12 is scheduled_report_snapshot with what the builder's calculation needs as well: history
-- from p_history_start (open at period end, previous period, days since LTI), the recipient's sign-off log of the records
-- in the snapshot, the recipient's permission codes, and the project's report settings and parties. Every read runs as
-- the recipient (request.jwt.claims), exactly as in V5-09; the scheduler's service rights never reach report content.
-- The V5-09 function stays unchanged for existing callers.

create or replace function public.scheduled_report_snapshot_v12(p_delivery_id uuid, p_history_start date)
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
  v_signoffs jsonb;
  v_permissions text[];
  v_start date;
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler may build scheduled reports' using errcode = '42501';
  end if;
  select * into v_delivery from public.report_schedule_deliveries where id = p_delivery_id;
  if not found then raise exception 'Delivery not found' using errcode = 'P0002'; end if;
  select * into v_run from public.report_schedule_runs where id = v_delivery.run_id;
  select * into v_schedule from public.report_schedules where id = v_run.schedule_id;
  if not app_private.report_recipient_allowed(v_run.project_id, v_delivery.recipient_user_id) then
    raise exception 'The recipient no longer has access to this project''s reports' using errcode = '42501';
  end if;
  v_start := least(coalesce(p_history_start, v_run.period_start), v_run.period_start);
  perform set_config('request.jwt.claims', json_build_object('sub', v_delivery.recipient_user_id, 'role', 'authenticated')::text, true);
  v_snapshot := public.build_client_period_report_snapshot(v_run.project_id, v_start, v_run.period_end);
  if not app_private.has_project_permission(v_run.project_id, 'findings.read') then
    v_snapshot := v_snapshot || jsonb_build_object('findings', '[]'::jsonb, 'finding_progress_updates', '[]'::jsonb);
  end if;
  if not (app_private.has_project_permission(v_run.project_id, 'hse.read') or app_private.has_project_permission(v_run.project_id, 'hse.manage')) then
    v_snapshot := v_snapshot || jsonb_build_object('hse_events', '[]'::jsonb);
  elsif not app_private.has_project_permission(v_run.project_id, 'hse.manage') then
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
  -- The sign-off log of exactly the records the recipient got, read under the recipient's RLS.
  select coalesce(jsonb_agg(to_jsonb(event) - 'details' order by event.sequence_number), '[]'::jsonb) into v_signoffs
  from public.record_signoff_events event
  where event.project_id = v_run.project_id
    and event.record_id in (
      select (item ->> 'id')::uuid from jsonb_array_elements(coalesce(v_snapshot -> 'findings', '[]') || coalesce(v_snapshot -> 'hse_events', '[]')
        || coalesce(v_snapshot -> 'inspections', '[]') || coalesce(v_snapshot -> 'register_entries', '[]')) item);
  v_permissions := public.my_project_permissions(v_run.project_id);
  select settings into v_template from public.report_templates where id = v_schedule.template_id;
  select jsonb_build_object('id', project.id, 'code', project.code, 'name', project.name, 'client_name', project.client_name, 'start_date', project.start_date,
      'report_settings', coalesce((select settings.report_template_settings from public.project_settings settings where settings.project_id = project.id), '{}'::jsonb),
      'parties', coalesce((select jsonb_agg(jsonb_build_object('id', party.id, 'name', party.name, 'party_type', party.party_type, 'active', party.active)) from public.parties party where party.project_id = project.id), '[]'::jsonb))
    into v_project from public.projects project where project.id = v_run.project_id;
  perform set_config('request.jwt.claims', '', true);
  return jsonb_build_object(
    'snapshot', v_snapshot,
    'signoffs', v_signoffs,
    'permissions', to_jsonb(coalesce(v_permissions, '{}')),
    'template', coalesce(v_template, '{}'::jsonb),
    'schedule', jsonb_build_object('id', v_schedule.id, 'name', v_schedule.name, 'frequency', v_schedule.frequency),
    'project', v_project,
    'period', jsonb_build_object('start', v_run.period_start, 'end', v_run.period_end, 'due_at', v_run.due_at),
    'recipient', jsonb_build_object('id', v_delivery.recipient_user_id, 'email', v_delivery.recipient_email)
  );
end;
$$;
revoke all on function public.scheduled_report_snapshot_v12(uuid, date) from public, anon, authenticated;
grant execute on function public.scheduled_report_snapshot_v12(uuid, date) to service_role;

alter table public.report_schedule_deliveries add column if not exists files jsonb not null default '[]'::jsonb;

-- The files one delivery sent (PDF and Word): name, sha256, bytes, report version metadata.
create or replace function public.record_report_delivery_files(p_delivery_id uuid, p_files jsonb)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler records delivery files' using errcode = '42501';
  end if;
  update public.report_schedule_deliveries set files = coalesce(p_files, '[]'::jsonb), updated_at = now() where id = p_delivery_id;
end;
$$;
revoke all on function public.record_report_delivery_files(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_report_delivery_files(uuid, jsonb) to service_role;

-- §7.2 Weekly Progress Report: "ISO-week maandag–zondag (standaard vorige week). Inplanbaar maandag 08:00." A weekly
-- schedule reports the previous complete ISO week (V5-09 reported the current week up to the due day, which is only
-- Monday itself on the source's Monday 08:00). Daily = the due day, monthly = the previous calendar month (unchanged).
create or replace function app_private.report_schedule_period(p_frequency text, p_due_day date)
returns table (period_start date, period_end date)
language sql
immutable
set search_path = pg_catalog
as $$
  select case p_frequency
      when 'weekly' then p_due_day - (extract(isodow from p_due_day)::integer - 1) - 7
      when 'monthly' then (date_trunc('month', p_due_day) - interval '1 month')::date
      else p_due_day end,
    case p_frequency
      when 'weekly' then p_due_day - (extract(isodow from p_due_day)::integer - 1) - 1
      when 'monthly' then (date_trunc('month', p_due_day) - interval '1 day')::date
      else p_due_day end;
$$;
