begin;
set local search_path = extensions, pgtap, public;

-- Isolation: only the first organization can be created without an administrator, so the file
-- starts from an empty tenant table; the rollback at the end puts any existing data back.
set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- From approval on, the day behind a day report changes only after a revision was started.
select plan(9);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000064a1', 'authenticated', 'authenticated', 'fixed-report@example.test', now(), now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000064a1","role":"authenticated"}';

do $$
begin
  perform public.bootstrap_organization('CODECO Fixed', 'codeco-fixed', 'Fixed Admin');
  perform public.create_project_workspace((select id from public.organizations where slug = 'codeco-fixed'), 'FIX-001', 'Vast rapport', 'Paramaribo', 'Opdrachtgever', 'HOOFD', 'Hoofdgebouw', 'Aannemer');
  perform public.create_day_report((select id from public.projects where code = 'FIX-001'), current_date, 'fixed-report-idempotency');
end;
$$;

insert into public.day_start_checks (
  organization_id, project_id, building_id, day_report_id, weather_condition,
  temperature_c, wind_condition, shift_start, shift_end, planned_work,
  expected_workers, inspection_planned, high_risk_work, concrete_work,
  work_permit_status, drawing_status, drawing_issue_reported,
  automation_rules_snapshot, idempotency_key, created_by
)
select project.organization_id, project.id, building.id, report.id, 'sunny', 32,
  'calm', '07:00', '16:00', 'Inspectie en voortgangscontrole', 18, true,
  false, false, 'not_required', 'approved', false, '[{"id":"AUTO-DR-01"}]'::jsonb,
  'fixed-start-idempotency', auth.uid()
from public.projects project
join public.buildings building on building.project_id = project.id
join public.day_reports report on report.project_id = project.id
where project.code = 'FIX-001';

insert into public.day_closeouts (
  organization_id, project_id, building_id, day_report_id, day_summary,
  weather_summary, work_performed, progress_percent, inspection_result,
  quality_issues, hse_event, variation_work_status, delay_cause, delay_hours,
  tomorrow_plan, photo_count, attachments_confirmed, idempotency_key, created_by
)
select project.organization_id, project.id, building.id, report.id,
  'Werk volgens planning uitgevoerd.', 'Zonnig, 32 graden',
  'Inspecties en voortgang zijn bevestigd.', 45, 'all_ok', false, 'none',
  'none', 'none', 0, 'Bekisting en maatvoering controleren.', 0, true,
  'fixed-closeout-idempotency', auth.uid()
from public.projects project
join public.buildings building on building.project_id = project.id
join public.day_reports report on report.project_id = project.id
where project.code = 'FIX-001';

select lives_ok($$update public.day_closeouts set work_performed = 'Voor indiening gewijzigd.'$$, 'an open day can be changed');
select lives_ok(
  format($query$select public.submit_day_report_for_review(%L::uuid)$query$, (select id from public.day_reports)),
  'the day report is submitted'
);
select lives_ok($$update public.day_closeouts set work_performed = 'Tijdens review gewijzigd.'$$, 'a day under review can still be corrected');
select lives_ok(
  format($query$select public.review_day_report(%L::uuid, 'approved', 'Gecontroleerd en akkoord.', 'fixed-review-idempotency')$query$, (select id from public.day_reports)),
  'the day report is approved'
);
select throws_ok(
  $$update public.day_closeouts set work_performed = 'Na goedkeuring gewijzigd.'$$,
  '55000', 'This day report is approved. Start a revision before changing the day',
  'the day log of an approved report cannot be changed'
);
select throws_ok(
  $$update public.day_start_checks set planned_work = 'Na goedkeuring gewijzigd.'$$,
  '55000', 'This day report is approved. Start a revision before changing the day',
  'the project start of an approved report cannot be changed'
);
select throws_ok(
  $$insert into public.day_closeouts (
      organization_id, project_id, building_id, day_report_id, day_summary, weather_summary, work_performed,
      inspection_result, quality_issues, hse_event, variation_work_status, delay_cause, delay_hours,
      tomorrow_plan, photo_count, attachments_confirmed, idempotency_key, created_by)
    select organization_id, project_id, building_id, day_report_id, day_summary, weather_summary, work_performed,
      inspection_result, quality_issues, hse_event, variation_work_status, delay_cause, delay_hours,
      tomorrow_plan, photo_count, attachments_confirmed, 'fixed-second-closeout', created_by
    from public.day_closeouts$$,
  '55000', 'This day report is approved. Start a revision before changing the day',
  'no day log can be added to an approved report'
);
select lives_ok(
  format($query$select public.start_report_revision(%L::uuid, 'Correctie van de dag.')$query$, (select id from public.day_reports)),
  'a revision can be started'
);
select lives_ok($$update public.day_closeouts set work_performed = 'In de revisie gewijzigd.'$$, 'a day in revision can be changed again');

reset role;
select * from finish();
rollback;
