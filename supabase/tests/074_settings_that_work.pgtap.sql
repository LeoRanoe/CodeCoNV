begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- The project's own reminder time and deadlines per severity are what the database uses.
select plan(13);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000074a1', 'authenticated', 'authenticated', 'admin74@example.test', now(), now());

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000074a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Settings Org 74', 'settings-org-74', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'settings-org-74'),
  'SET-74', 'Own settings', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
select public.create_project_workspace((select id from public.organizations where slug = 'settings-org-74'),
  'STD-74', 'Standard settings', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;

create temporary table ids on commit drop as
select project.code, project.id as project_id, project.organization_id, building.id as building_id
from public.projects project join public.buildings building on building.project_id = project.id
where project.code in ('SET-74', 'STD-74');
grant select on ids to authenticated;

update public.project_settings
set notification_lead_hours = 72, finding_deadlines = '{"low":20,"medium":10,"high":5,"critical":2}'
where project_id = (select project_id from ids where code = 'SET-74');

-- 1. Deadlines per severity
set local role authenticated;
select public.create_project_finding(project_id, building_id, null, null, null, 'deficiency', 'Crack in wall', 'Crack in the wall of axis 3.',
  'high', null, null, 'settings-74-own-high', '{}'::jsonb) from ids where code = 'SET-74';
select public.create_project_finding(project_id, building_id, null, null, null, 'deficiency', 'Loose tile', 'Loose tile on the first floor.',
  'high', null, null, 'settings-74-own-date', '{"expected_resolution_date":"2030-01-15"}'::jsonb) from ids where code = 'SET-74';
select public.create_project_finding(project_id, building_id, null, null, null, 'deficiency', 'Door sticks', 'The door of room 2 sticks.',
  'high', null, null, 'settings-74-standard', '{}'::jsonb) from ids where code = 'STD-74';
reset role;
select is((select due_at from public.findings where idempotency_key = 'settings-74-own-high'), now() + interval '5 days',
  'an issue without a deadline gets the days the project set for its severity');
select is((select due_at at time zone 'America/Paramaribo' from public.findings where idempotency_key = 'settings-74-own-date'), timestamp '2030-01-15 23:59:59',
  'a deadline somebody chose stays');
select is((select due_at from public.findings where idempotency_key = 'settings-74-standard'), now() + interval '3 days',
  'a project that changed nothing keeps the standard days');

update public.project_settings set finding_deadlines = '{}' where project_id = (select project_id from ids where code = 'SET-74');
set local role authenticated;
select public.create_project_finding(project_id, building_id, null, null, null, 'deficiency', 'Paint spots', 'Paint spots on the window frame.',
  'medium', null, null, 'settings-74-no-setting', '{}'::jsonb) from ids where code = 'SET-74';
reset role;
select is((select due_at from public.findings where idempotency_key = 'settings-74-no-setting'), now() + interval '7 days',
  'without a setting the standard days count');
select is((select due_at from public.findings where idempotency_key = 'settings-74-own-high'), now() + interval '5 days',
  'a changed setting leaves an existing deadline alone');

-- 2. The reminder time: due in 48 hours is inside 72 hours and outside the standard 24.
insert into public.actions (organization_id, project_id, building_id, action_number, title, source_type, owner_user_id, due_at, idempotency_key, created_by)
select ids.organization_id, ids.project_id, ids.building_id, line.number, 'Action ' || line.number, 'manual', '00000000-0000-0000-0000-0000000074a1',
  now() + line.ahead, 'settings-74-' || line.number, '00000000-0000-0000-0000-0000000074a1'
from (values ('SET-74', 'ACT-74-OWN-48', interval '48 hours'), ('SET-74', 'ACT-74-OWN-96', interval '96 hours'),
  ('STD-74', 'ACT-74-STD-48', interval '48 hours'), ('STD-74', 'ACT-74-STD-12', interval '12 hours')) line(code, number, ahead)
join ids on ids.code = line.code;
update public.findings set assigned_user_id = '00000000-0000-0000-0000-0000000074a1', due_at = now() + interval '48 hours'
where idempotency_key in ('settings-74-own-high', 'settings-74-standard');

create temporary view reminded as
select action.action_number as record from public.notifications notification
join public.actions action on notification.dedupe_key = 'action:' || action.id || ':due'
union all
select finding.idempotency_key from public.notifications notification
join public.findings finding on notification.dedupe_key = 'finding:' || finding.id || ':due';

set local role authenticated;
select public.refresh_project_notifications(project_id) from ids;
reset role;
select ok(exists (select 1 from reminded where record = 'ACT-74-OWN-48'), 'an action is reminded within the time the project set');
select ok(exists (select 1 from reminded where record = 'settings-74-own-high'), 'an issue is reminded within the time the project set');
select ok(not exists (select 1 from reminded where record = 'ACT-74-OWN-96'), 'an action further ahead is not reminded yet');
select ok(not exists (select 1 from reminded where record in ('ACT-74-STD-48', 'settings-74-standard')), 'the standard stays 24 hours');
select ok(exists (select 1 from reminded where record = 'ACT-74-STD-12'), 'and reminds within those 24 hours');

-- 3. The nightly run follows each project's own time.
delete from public.notifications;
set local request.jwt.claims = '{"role":"service_role"}';
set local role service_role;
select public.refresh_all_project_notifications();
reset role;
select set_eq('select record from reminded', array['ACT-74-OWN-48', 'settings-74-own-high', 'ACT-74-STD-12'],
  'the nightly run reminds the same records');
select ok(has_function_privilege('authenticated', 'public.refresh_project_notifications(uuid)', 'execute'), 'a signed-in user still refreshes a project');
select ok(not has_function_privilege('authenticated', 'public.refresh_all_project_notifications()', 'execute'), 'and still cannot run the nightly refresh');

select * from finish();
rollback;
