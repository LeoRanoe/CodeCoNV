-- Improvement plan A1 and A4. New functions only; existing records are not changed.
-- Both messages stay inside the app: e-mail and push are skipped.

-- A1: the shift is over and the start, the day log or a signature is missing. One message per day report and person.
create or replace function public.remind_unfinished_days()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_today date := (now() at time zone 'America/Paramaribo')::date;
  v_count integer := 0;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'The day reminder requires the service role' using errcode = '42501';
  end if;
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body,
    source_type, source_id, dedupe_key, email_status, push_status)
  select day.organization_id, day.project_id, worker.user_id, 'system', 'Day not finished: ' || to_char(day.report_date, 'YYYY-MM-DD'),
    'Missing: ' || concat_ws(', ', case when not day.started then 'start of the day' end,
      case when not day.logged then 'day log' when not day.signed then 'signature' end) || '.',
    'day_report', day.id, 'day-unfinished:' || day.id, 'skipped', 'skipped'
  from (
    select report.*,
      exists (select 1 from public.day_start_checks start_check where start_check.day_report_id = report.id) as started,
      -- Every building that was started needs its own log.
      exists (select 1 from public.day_closeouts log where log.day_report_id = report.id)
        and not exists (select 1 from public.day_start_checks start_check where start_check.day_report_id = report.id
          and not exists (select 1 from public.day_closeouts log where log.day_report_id = report.id and log.building_id = start_check.building_id)) as logged,
      not exists (select 1 from public.day_closeouts log where log.day_report_id = report.id and log.signed_at is null) as signed,
      coalesce((select max(start_check.shift_end) from public.day_start_checks start_check where start_check.day_report_id = report.id),
        (select settings.default_shift_end from public.project_settings settings where settings.project_id = report.project_id), time '17:00') as shift_end
    from public.day_reports report
    join public.projects project on project.id = report.project_id and project.status in ('draft', 'active', 'on_hold')
    where report.report_date between v_today - 1 and v_today
      and report.status in ('draft', 'in_progress', 'returned')
  ) day
  cross join lateral (
    select day.created_by as user_id
    union select start_check.created_by from public.day_start_checks start_check where start_check.day_report_id = day.id
  ) worker
  join public.project_memberships membership on membership.project_id = day.project_id and membership.user_id = worker.user_id and membership.status = 'active'
  where not (day.started and day.logged and day.signed)
    and (day.report_date + day.shift_end) at time zone 'America/Paramaribo' <= now()
  on conflict (recipient_user_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.remind_unfinished_days() from public, anon, authenticated;
grant execute on function public.remind_unfinished_days() to service_role;

-- A4: what went wrong since yesterday, per organisation, in one message to whoever manages the backups.
-- Each fault is reported once: the check looks at one day, and leaves the last hour for work that is still under way.
create or replace function public.run_nightly_check()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_until timestamptz := now() - interval '1 hour';
  v_from timestamptz := now() - interval '25 hours';
  v_count integer := 0;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'The nightly check requires the service role' using errcode = '42501';
  end if;
  with records as (
    select 'finding' as kind, id, organization_id, project_id, building_id, created_by, created_at, status, concat_ws(chr(31), finding_type, title, description) as content from public.findings
    union all select 'hse', id, organization_id, project_id, building_id, created_by, created_at, status, concat_ws(chr(31), event_type, title, description) from public.hse_events
    -- Imported lists hold equal lines on purpose.
    union all select 'register', id, organization_id, project_id, building_id, created_by, created_at, status, concat_ws(chr(31), register_type, title, details::text)
      from public.project_register_entries where register_type not in ('boq', 'purchase_order')
  ), recent as (
    select * from records where created_at > v_from - interval '10 minutes' and created_at <= v_until and status not in ('draft', 'cancelled')
  ), faults as (
    -- The same person saved the same record twice within ten minutes.
    select second.organization_id, 'duplicate' as kind, second.id
    from recent second
    where second.created_at > v_from
      and exists (select 1 from recent earlier
        where earlier.kind = second.kind and earlier.project_id = second.project_id and earlier.created_by = second.created_by
          and earlier.building_id is not distinct from second.building_id and earlier.content = second.content
          and (earlier.created_at, earlier.id) < (second.created_at, second.id) and earlier.created_at > second.created_at - interval '10 minutes')
    union all
    select file.organization_id, 'photo', file.id
    from public.files file
    where file.created_at > v_from and file.created_at <= v_until and file.category = 'photo' and file.status = 'available'
      and not exists (select 1 from public.file_links link where link.file_id = file.id)
      -- The untouched original of an edited photo belongs to that photo.
      and not exists (select 1 from public.visual_captures used where used.file_id = file.id or (used.project_id = file.project_id and used.spec #>> '{_original,file_id}' = file.id::text))
      and not exists (select 1 from public.portal_share_files used where used.file_id = file.id)
      and not exists (select 1 from public.external_share_responses used where used.evidence_file_id = file.id)
      and not exists (select 1 from public.record_signoff_events used where used.evidence_file_id = file.id)
      and not exists (select 1 from public.project_document_revisions used where used.file_id = file.id)
    union all
    select file.organization_id, 'upload', file.id
    from public.files file
    where file.created_at > v_from and file.created_at <= v_until and file.status in ('pending', 'uploading', 'failed')
    union all
    select delivery.organization_id, 'report', delivery.id
    from public.report_schedule_deliveries delivery
    where delivery.updated_at > v_from and delivery.updated_at <= v_until
      and (delivery.status = 'failed' and delivery.attempts >= 3 or delivery.status = 'waiting')
  ), totals as (
    select organization_id,
      count(*) filter (where kind = 'duplicate') as duplicates, count(*) filter (where kind = 'photo') as photos,
      count(*) filter (where kind = 'upload') as uploads, count(*) filter (where kind = 'report') as reports
    from faults group by organization_id
  )
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body,
    source_type, source_id, dedupe_key, email_status, push_status)
  select distinct totals.organization_id, home.id, membership.user_id, 'system', 'Nightly check: attention needed',
    concat_ws(' · ', case when duplicates > 0 then 'Duplicate records: ' || duplicates end, case when photos > 0 then 'Photos without a record: ' || photos end,
      case when uploads > 0 then 'Unfinished uploads: ' || uploads end, case when reports > 0 then 'Reports not sent: ' || reports end),
    'organization', totals.organization_id, 'nightly-check:' || totals.organization_id || ':' || current_date, 'skipped', 'skipped'
  from totals
  join public.organization_memberships membership on membership.organization_id = totals.organization_id and membership.status = 'active'
  join public.organization_member_roles member_role on member_role.membership_id = membership.id
  join public.role_permissions permission on permission.role_id = member_role.role_id and permission.permission_code = 'backup.manage'
  join lateral (select project.id from public.projects project where project.organization_id = totals.organization_id
    and project.status in ('draft', 'active', 'on_hold') order by project.created_at limit 1) home on true
  on conflict (recipient_user_id, dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.run_nightly_check() from public, anon, authenticated;
grant execute on function public.run_nightly_check() to service_role;
