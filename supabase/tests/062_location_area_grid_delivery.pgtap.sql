begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- Gecombineerde audit 28-11-2026.
-- G02 · L3: a record's pin may be an area (3-200 points relative to the page); its x/y is the centre.
-- G03 · L3: a drawing carries its grid in the register, so a pin names its grid cell.
-- G05 · v1.2 §2: without the conversion service a delivery waits (not sent as something else) and can be sent again.
-- G10 · project time zone: schedules fall on the Paramaribo day, at midnight and at week and month boundaries.
select plan(23);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000062a1', 'authenticated', 'authenticated', 'admin62@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000062b1', 'authenticated', 'authenticated', 'super62@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000062b2', 'authenticated', 'authenticated', 'pm62@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000062c1', 'authenticated', 'authenticated', 'cont62@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000062b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000062b2', 'Pia Manager'),
  ('00000000-0000-0000-0000-0000000062c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Sixty-Two', 'loc-org-62', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'loc-org-62'),
  'LOC62', 'Dialog project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'LOC62';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000062a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000062c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000062b1'::uuid), ('00000000-0000-0000-0000-0000000062b2'::uuid), ('00000000-0000-0000-0000-0000000062c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id
    when '00000000-0000-0000-0000-0000000062b1' then 'supervisor'
    when '00000000-0000-0000-0000-0000000062b2' then 'project_manager'
    else 'contractor_representative' end
where membership.project_id = (select project_id from ids);

insert into public.location_nodes (organization_id, project_id, building_id, node_type, code, name, created_by)
select organization_id, project_id, building_id, 'floor', 'L1', 'Level 1', '00000000-0000-0000-0000-0000000062a1' from ids;
insert into public.files (organization_id, project_id, building_id, original_name, mime_type, category, status, storage_object_key, sha256, created_by)
select organization_id, project_id, building_id, 'A-101 rev B.pdf', 'application/pdf', 'drawing', 'available', 'loc62/a-101-b.pdf', repeat('a', 64), '00000000-0000-0000-0000-0000000062a1' from ids;
insert into public.project_register_entries (organization_id, project_id, building_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
select organization_id, project_id, building_id, 'delay_report', 'PDR-62-1', 'Pump failure', 'open', '{"spec":{}}'::jsonb, '00000000-0000-0000-0000-0000000062b1'::uuid, 'loc62-pdr-1' from ids;
insert into public.hse_events (organization_id, project_id, building_id, event_type, event_number, title, description, severity, status, created_by, idempotency_key, occurred_at)
select organization_id, project_id, building_id, 'near_miss', 'INC-62-1', 'Dropped brick', 'From level 2', 'medium', 'open', '00000000-0000-0000-0000-0000000062b1'::uuid, 'loc62-inc-1', now() from ids;


set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062b1","role":"authenticated"}';
set local role authenticated;
select public.create_drawing_pin((select id from public.files where original_name = 'A-101 rev B.pdf'), 1, 0.25, 0.75, 'register_entry',
  (select id from public.project_register_entries where entry_number = 'PDR-62-1'), null, 'loc62-pin-pdr');
reset role;
create temporary table pin_ids on commit drop as select id from public.drawing_pins where idempotency_key = 'loc62-pin-pdr';
grant select on pin_ids to authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062b1","role":"authenticated"}';
set local role authenticated;
-- G02
select lives_ok($$select public.set_drawing_pin_area((select id from public.drawing_pins where idempotency_key = 'loc62-pin-pdr'), '[[0.1,0.1],[0.3,0.1],[0.3,0.3],[0.1,0.3]]'::jsonb)$$,
  'G02: the supervisor who writes the record draws an area');
select is((select jsonb_array_length(area_points) || '|' || (x_ratio = 0.2) || '|' || (y_ratio = 0.2) from public.drawing_pins where idempotency_key = 'loc62-pin-pdr'),
  '4|true|true', 'G02: the area is stored with its points; the pin is its centre');
select throws_ok($$select public.set_drawing_pin_area((select id from public.drawing_pins where idempotency_key = 'loc62-pin-pdr'), '[[0.1,0.1],[0.3,0.1]]'::jsonb)$$,
  '22023', null, 'G02: an area of fewer than 3 points is refused');
select throws_ok($$select public.set_drawing_pin_area((select id from public.drawing_pins where idempotency_key = 'loc62-pin-pdr'), '[[0.1,0.1],[1.3,0.1],[0.3,0.3]]'::jsonb)$$,
  '22023', null, 'G02: a point off the page is refused');
select throws_ok($$select public.set_drawing_pin_area((select id from public.drawing_pins where idempotency_key = 'loc62-pin-pdr'), '[[0.1,0.1],["a",0.1],[0.3,0.3]]'::jsonb)$$,
  '22023', null, 'G02: a point that is not [x, y] numbers is refused');
reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062c1","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.set_drawing_pin_area((select id from pin_ids), '[[0.1,0.1],[0.3,0.1],[0.3,0.3]]'::jsonb)$$,
  '42501', null, 'G02: who may not write the record does not change its area');
reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062b1","role":"authenticated"}';
set local role authenticated;
select is((public.set_drawing_pin_area((select id from public.drawing_pins where idempotency_key = 'loc62-pin-pdr'), null)).area_points, null::jsonb,
  'G02: the area can be removed again (the pin stays)');
reset role;

-- G03
insert into public.project_documents (organization_id, project_id, document_number, title, folder_code, document_type, building_ids, created_by)
select organization_id, project_id, 'A-101', 'Level 1 plan', '01', 'drawing', array[building_id], '00000000-0000-0000-0000-0000000062a1' from ids;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062b1","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select public.set_document_grid((select id from public.project_documents where document_number = 'A-101'), '{"columns":["A","B","C","D"],"rows":["1","2","3"],"left":0.1,"right":0.9}'::jsonb)$$,
  'G03: the register stores the grid of a drawing');
select is((select drawing_grid from public.project_documents where document_number = 'A-101'),
  '{"columns":["A","B","C","D"],"rows":["1","2","3"],"left":0.1,"top":0,"right":0.9,"bottom":1}'::jsonb, 'G03: the grid is kept with its labels and its part of the page');
select throws_ok($$select public.set_document_grid((select id from public.project_documents where document_number = 'A-101'), '{"columns":["A"],"rows":["1"],"left":0.8,"right":0.2}'::jsonb)$$,
  '22023', null, 'G03: a grid that does not lie on the page is refused');
select throws_ok($$select public.set_document_grid((select id from public.project_documents where document_number = 'A-101'), '{"columns":[],"rows":["1"]}'::jsonb)$$,
  '22023', null, 'G03: a grid without column labels is refused');
reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062c1","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.set_document_grid((select id from public.project_documents where document_number = 'A-101'), null)$$,
  '42501', null, 'G03: who may not change the register does not change the grid');
reset role;

-- G10: the schedule periods and due moments are Paramaribo days.
select is((select period_start || '|' || period_end from app_private.report_schedule_period('weekly', '2026-11-30')), '2026-11-23|2026-11-29',
  'G10: a weekly run on Monday covers the previous complete ISO week, Monday to Sunday');
select is((select period_start || '|' || period_end from app_private.report_schedule_period('monthly', '2026-12-01')), '2026-11-01|2026-11-30',
  'G10: a monthly run on the 1st covers the month before');
insert into public.report_schedules (organization_id, project_id, name, frequency, run_time, day_of_month, recipient_user_ids, created_by)
select organization_id, project_id, 'Monthly report', 'monthly', '00:00', 1, array['00000000-0000-0000-0000-0000000062b1']::uuid[], '00000000-0000-0000-0000-0000000062a1' from ids;
select is(public.run_due_report_schedules('2026-12-01 02:59+00'), 0, 'G10: at 23:59 on 30 November in Paramaribo (already 1 December UTC) the monthly report is not due');
select is(public.run_due_report_schedules('2026-12-01 03:00+00'), 1, 'G10: at 00:00 on 1 December in Paramaribo it runs');
select is((select period_start || '|' || period_end || '|' || to_char(due_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') from public.report_schedule_runs),
  '2026-11-01|2026-11-30|2026-12-01 03:00', 'G10: the run covers November and is due at Paramaribo midnight');

-- G05: without the conversion service the delivery waits, keeps its attempts, is claimed again, and can be sent again.
select is(public.hold_report_deliveries('The document conversion service is not configured'), 1, 'G05: the open delivery is put on hold');
select is((select status || '|' || attempts || '|' || failure_reason from public.report_schedule_deliveries),
  'waiting|0|The document conversion service is not configured', 'G05: it waits with the reason; no attempt is used up');
select is((select count(*)::integer from public.claim_report_deliveries(10)), 1, 'G05: a waiting delivery is claimed once the service is back');
update public.report_schedule_deliveries set status = 'failed', attempts = 3, failure_reason = 'converter failed';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062c1","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.retry_report_delivery((select id from public.report_schedule_deliveries limit 1))$$,
  '42501', null, 'G05: who may not edit reports cannot send it again');
reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000062b2","role":"authenticated"}';
set local role authenticated;
select is((public.retry_report_delivery((select id from public.report_schedule_deliveries limit 1))).status, 'pending',
  'G05: the Project Manager puts the failed delivery back in the queue');
select throws_ok($$select public.retry_report_delivery((select id from public.report_schedule_deliveries limit 1))$$,
  '22023', null, 'G05: a delivery already in the queue is not queued twice');
reset role;

select * from finish();
rollback;
