begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- A missed scheduled report is caught up once, and a report reads an inspection by the day it was done.
select plan(17);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000072a1', 'authenticated', 'authenticated', 'admin72@example.test', now(), now());
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000072a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Catch-up Org 72', 'catch-up-org-72', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'catch-up-org-72'),
  'CU-72', 'Catch-up project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id, building.id as building_id
from public.projects project join public.buildings building on building.project_id = project.id where project.code = 'CU-72';
grant select on ids to authenticated;

-- 1. The day of an inspection ------------------------------------------------------------------
insert into public.checklist_templates (id, organization_id, project_id, module, code, name, created_by)
select '00000000-0000-0000-0000-0000000072c1', organization_id, project_id, 'inspection', 'T-72', 'Checklist', '00000000-0000-0000-0000-0000000072a1' from ids;
insert into public.inspections (organization_id, project_id, building_id, template_id, inspection_number, title, idempotency_key, created_by, status, created_at, planned_at)
select organization_id, project_id, building_id, '00000000-0000-0000-0000-0000000072c1', line.number, line.number, 'key-' || line.number, '00000000-0000-0000-0000-0000000072a1', 'planned', line.made, line.planned
from ids, (values
  ('INS-72-1', '2026-10-05 12:00-03'::timestamptz, '2026-11-24 09:00-03'::timestamptz),
  -- 22:30 on Sunday 29 November on site is already the 30th in UTC.
  ('INS-72-2', '2026-10-05 12:00-03'::timestamptz, '2026-11-29 22:30-03'::timestamptz),
  ('INS-72-3', '2026-10-05 12:00-03'::timestamptz, '2026-12-02 09:00-03'::timestamptz),
  ('INS-72-4', '2026-11-25 12:00-03'::timestamptz, '2026-12-02 09:00-03'::timestamptz)
) line(number, made, planned);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000072a1","role":"authenticated"}';
set local role authenticated;
select is((select string_agg(item ->> 'inspection_number', ',' order by item ->> 'inspection_number')
  from jsonb_array_elements(public.build_client_period_report_snapshot((select project_id from ids), '2026-11-23', '2026-11-29') -> 'inspections') item),
  'INS-72-1,INS-72-2,INS-72-4', 'the period holds the inspections done in it, also when their form is older');
reset role;
set local request.jwt.claims = '{}';

-- 2. A due moment without a run ----------------------------------------------------------------
insert into public.report_schedules (organization_id, project_id, name, frequency, run_time, recipient_user_ids, created_by, created_at)
select organization_id, project_id, 'Daily report', 'workdays', '18:00', array['00000000-0000-0000-0000-0000000072a1']::uuid[], '00000000-0000-0000-0000-0000000072a1', '2026-11-19 19:00-03' from ids;

select is(public.run_due_report_schedules('2026-11-20 08:00-03'), 0, 'a moment before the schedule was made is not missed');
select is(public.run_due_report_schedules('2026-11-20 18:00-03'), 1, 'Friday runs on time');
-- Monday 18:00 and Tuesday 08:00 did not run.
select is(public.run_due_report_schedules('2026-11-24 18:00-03'), 2, 'the next run makes the missed Monday and its own Tuesday');
select is(public.run_due_report_schedules('2026-11-24 18:05-03'), 0, 'and makes them once');
select is(public.run_due_report_schedules('2026-11-25 08:00-03'), 0, 'the morning after there is nothing left to catch up');
select is((select string_agg(period_start::text, ',' order by due_at) from public.report_schedule_runs), '2026-11-20,2026-11-23,2026-11-24',
  'every working day has one run, the weekend has none');
select is((select count(*) from public.report_schedule_deliveries), 3::bigint, 'one delivery per period');

update public.report_schedules set name = 'Daily report 18:00';
select is((select last_run_at from public.report_schedules), '2026-11-24 18:00-03'::timestamptz, 'another name changes nothing for the scheduler');
update public.report_schedules set active = false;
update public.report_schedules set active = true;
select is((select last_run_at from public.report_schedules), now(), 'a schedule that is switched on again starts from now');
select is(public.run_due_report_schedules('2026-11-26 08:00-03'), 0, 'the days it was off are not caught up');

-- 3. A delivery that failed in both runs of a day ----------------------------------------------
delete from public.report_schedule_deliveries where run_id <> (select id from public.report_schedule_runs where period_start = '2026-11-24');
update public.report_schedule_deliveries set status = 'failed', attempts = 3, failure_reason = 'fetch failed', claimed_at = now() - interval '5 minutes';
select is((select count(*) from public.claim_report_deliveries(10)), 0::bigint, 'the same run does not try a fourth time');
update public.report_schedule_deliveries set claimed_at = now() - interval '14 hours', failure_reason = 'The e-mail provider answered 409.';
select is((select count(*) from public.claim_report_deliveries(10)), 0::bigint, 'a mail the provider already had is not sent again');
update public.report_schedule_deliveries set claimed_at = now() - interval '2 days', failure_reason = 'fetch failed';
select is((select count(*) from public.claim_report_deliveries(10)), 0::bigint, 'an old failure is left for a person');
update public.report_schedule_deliveries set claimed_at = now() - interval '14 hours';
select is((select max(attempts) from public.claim_report_deliveries(10)), 4, 'the next run tries it once more');
update public.report_schedule_deliveries set status = 'failed', claimed_at = now() - interval '10 hours';
select is((select count(*) from public.claim_report_deliveries(10)), 0::bigint, 'and only once');
select throws_ok($$update public.report_schedule_runs set due_at = (select min(due_at) from public.report_schedule_runs)$$, '23505', null,
  'one due moment never has two runs');

select * from finish();
rollback;
