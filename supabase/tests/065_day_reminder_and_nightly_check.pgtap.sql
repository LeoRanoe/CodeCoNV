begin;
set local search_path = extensions, pgtap, public;

-- Isolation: only the first organization can be created without an administrator, so the file
-- starts from an empty tenant table; the rollback at the end puts any existing data back.
set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

select plan(13);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000065a1', 'authenticated', 'authenticated', 'reminder@example.test', now(), now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000065a1","role":"authenticated"}';
do $$
begin
  perform public.bootstrap_organization('CODECO Reminder', 'codeco-reminder', 'Reminder Admin');
  perform public.create_project_workspace((select id from public.organizations where slug = 'codeco-reminder'), 'REM-001', 'Herinnering', 'Paramaribo', 'Opdrachtgever', 'HOOFD', 'Hoofdgebouw', 'Aannemer');
  perform public.create_day_report((select id from public.projects where code = 'REM-001'), (now() at time zone 'America/Paramaribo')::date - 1, 'reminder-report-idempotency');
end;
$$;

select throws_ok('select public.remind_unfinished_days()', '42501', null, 'a signed-in user cannot send the reminders');
select throws_ok('select public.run_nightly_check()', '42501', null, 'a signed-in user cannot run the nightly check');

reset role;
delete from public.notifications;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';

select is(public.remind_unfinished_days(), 1, 'the maker of an unfinished day gets one reminder');
select is(public.remind_unfinished_days(), 0, 'the same day is reminded once');
select is((select body from public.notifications where dedupe_key like 'day-unfinished:%'), 'Missing: start of the day, day log.', 'the reminder names what is missing');
select is((select email_status || '/' || push_status from public.notifications where dedupe_key like 'day-unfinished:%'), 'skipped/skipped', 'the reminder stays inside the app');

reset role;
delete from public.notifications;
update public.day_reports set report_date = report_date + 3;
set local role service_role;
select is(public.remind_unfinished_days(), 0, 'a day that is still to come is left alone');
select is(public.run_nightly_check(), 0, 'nothing wrong, no message');

reset role;
-- Two equal issues three minutes apart, one that differs, and a photo that no record uses.
insert into public.findings (organization_id, project_id, building_id, finding_number, finding_type, title, description, severity, priority, idempotency_key, created_by, created_at)
select project.organization_id, project.id, building.id, line.number, 'deficiency', line.title, 'Scheur in de wand op de begane grond.', 'medium', 'normal', 'reminder-finding-' || line.number, '00000000-0000-0000-0000-0000000065a1', now() - line.age
from public.projects project join public.buildings building on building.project_id = project.id
cross join (values ('BEV-2026-0001', 'Scheur', interval '3 hours'), ('BEV-2026-0002', 'Scheur', interval '2 hours 57 minutes'), ('BEV-2026-0003', 'Lekkage', interval '2 hours 56 minutes')) line(number, title, age)
where project.code = 'REM-001';
insert into public.files (organization_id, project_id, original_name, mime_type, size_bytes, status, category, storage_object_key, sha256, created_by, created_at)
select organization_id, id, 'los.jpg', 'image/jpeg', 10, 'available', 'photo', 'test/reminder/los.jpg', repeat('a', 64), '00000000-0000-0000-0000-0000000065a1', now() - interval '3 hours'
from public.projects where code = 'REM-001';
-- An upload that never finished, and a report that failed three times.
insert into public.files (organization_id, project_id, original_name, mime_type, size_bytes, status, category, created_by, created_at)
select organization_id, id, 'half.jpg', 'image/jpeg', 10, 'uploading', 'photo', '00000000-0000-0000-0000-0000000065a1', now() - interval '3 hours'
from public.projects where code = 'REM-001';
with schedule as (
  insert into public.report_schedules (organization_id, project_id, name, frequency)
  select organization_id, id, 'Weekdays', 'workdays' from public.projects where code = 'REM-001' returning id, organization_id, project_id
), run as (
  insert into public.report_schedule_runs (organization_id, project_id, schedule_id, due_at, period_start, period_end)
  select organization_id, project_id, id, now() - interval '3 hours', current_date, current_date from schedule returning id, organization_id, project_id
)
insert into public.report_schedule_deliveries (organization_id, project_id, run_id, recipient_user_id, status, attempts, created_at, updated_at)
select organization_id, project_id, id, '00000000-0000-0000-0000-0000000065a1', 'failed', 3, now() - interval '3 hours', now() - interval '3 hours' from run;
delete from public.notifications;

set local role service_role;
select is(public.run_nightly_check(), 1, 'the person who manages the backups gets one message');
select is((select body from public.notifications where dedupe_key like 'nightly-check:%'), 'Duplicate records: 1 · Photos without a record: 1 · Unfinished uploads: 1 · Reports not sent: 1', 'the message counts what went wrong');
select is(public.run_nightly_check(), 0, 'one message a day');
reset role;
select is((select count(*)::integer from public.findings), 3, 'the check changes no records');
select is((select count(*)::integer from public.files), 2, 'the check removes no files');

select * from finish();
rollback;
