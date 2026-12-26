begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- 202612240016: the area drawn with a pin moves along with it, whole and in one step.
-- A record written offline keeps the time it is given; created_at stays the server's.
select plan(12);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000073a1', 'authenticated', 'authenticated', 'admin73@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000073b1', 'authenticated', 'authenticated', 'super73@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000073c1', 'authenticated', 'authenticated', 'cont73@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000073b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000073c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000073a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Seventy-Three', 'pin-org-73', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'pin-org-73'),
  'PIN73', 'Pin project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'PIN73';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000073a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000073c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000073b1'::uuid), ('00000000-0000-0000-0000-0000000073c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id when '00000000-0000-0000-0000-0000000073b1' then 'supervisor' else 'contractor_representative' end
where membership.project_id = (select project_id from ids)
  and membership.user_id in ('00000000-0000-0000-0000-0000000073b1', '00000000-0000-0000-0000-0000000073c1');

insert into public.files (organization_id, project_id, building_id, original_name, mime_type, category, status, storage_object_key, sha256, created_by)
select organization_id, project_id, building_id, 'A-173.pdf', 'application/pdf', 'drawing', 'available', 'pin73/a-173.pdf', repeat('a', 64), '00000000-0000-0000-0000-0000000073a1' from ids;
insert into public.project_register_entries (organization_id, project_id, building_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
select organization_id, project_id, building_id, 'delay_report', number, 'Pump failure', 'open', '{"spec":{}}'::jsonb, '00000000-0000-0000-0000-0000000073b1'::uuid, 'pin73-' || number
from ids, (values ('PDR-73-1'), ('PDR-73-2')) entry(number);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000073b1","role":"authenticated"}';
set local role authenticated;
select public.create_drawing_pin((select id from public.files where original_name = 'A-173.pdf'), 1, 0.2, 0.2, 'register_entry',
  (select id from public.project_register_entries where entry_number = 'PDR-73-1'), null, 'pin73-pin-area');
select public.create_drawing_pin((select id from public.files where original_name = 'A-173.pdf'), 1, 0.5, 0.5, 'register_entry',
  (select id from public.project_register_entries where entry_number = 'PDR-73-2'), null, 'pin73-pin-plain');
reset role;
create temporary table pin_ids on commit drop as select id, idempotency_key as key from public.drawing_pins where idempotency_key like 'pin73-pin-%';
grant select on pin_ids to authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000073b1","role":"authenticated"}';
set local role authenticated;
select public.set_drawing_pin_area((select id from pin_ids where key = 'pin73-pin-area'), '[[0.1,0.1],[0.3,0.1],[0.3,0.3],[0.1,0.3]]'::jsonb);

select lives_ok($$select public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-area'), 0.5, 0.4)$$, 'the supervisor moves a pin with an area');
select is((select area_points from public.drawing_pins where id = (select id from pin_ids where key = 'pin73-pin-area')),
  '[[0.4,0.3],[0.6,0.3],[0.6,0.5],[0.4,0.5]]'::jsonb, 'the area moves the same distance, its corners in the same order');
select is((public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-area'), 0.5, 0.4)).area_points,
  '[[0.4,0.3],[0.6,0.3],[0.6,0.5],[0.4,0.5]]'::jsonb, 'the same move sent twice moves the area once');
select is((select (moved.x_ratio = 0.2) || '|' || (moved.y_ratio = 0.2) || '|' || (moved.area_points = '[[0.1,0.1],[0.3,0.1],[0.3,0.3],[0.1,0.3]]'::jsonb)
  from public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-area'), 0.2, 0.2) moved),
  'true|true|true', 'moving back puts the pin and its area back');
select is((select (moved.x_ratio = 0.9) || '|' || (moved.y_ratio = 0.1) || '|' || (moved.area_points = '[[0.8,0],[1,0],[1,0.2],[0.8,0.2]]'::jsonb)
  from public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-area'), 1, 0) moved),
  'true|true|true', 'at the edge the pin stops and the area stays whole on the page');
select is((select (moved.x_ratio = 1) || '|' || (moved.y_ratio = 0) || '|' || (moved.area_points is null)
  from public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-plain'), 1, 0) moved),
  'true|true|true', 'a pin without an area still goes anywhere on the page');
select throws_ok($$select public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-area'), 1.2, 0.5)$$, '22023', null, 'a place off the page is refused');
select throws_ok($$select public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-area'), null, 0.5)$$, '22023', null, 'a move without a place is refused');

select is((public.create_project_register_entry((select project_id from ids), (select building_id from ids), null, 'meeting', 'Written offline',
  '2026-12-01T14:30:00Z'::timestamptz, null, null, '{}'::jsonb, 'pin73-offline-note')).occurred_at,
  '2026-12-01T14:30:00Z'::timestamptz, 'a register entry keeps the time it is given');
select is((public.create_project_hse_event((select project_id from ids), (select building_id from ids), null, 'unsafe_condition', 'Open edge',
  'No railing on level 2', 'medium', '', false, '2026-12-01T14:30:00Z'::timestamptz, 'pin73-offline-hse')).occurred_at,
  '2026-12-01T14:30:00Z'::timestamptz, 'an HSE report keeps the time it is given');
reset role;
select ok((select bool_and(created_at = now()) from (
  select created_at from public.project_register_entries where idempotency_key = 'pin73-offline-note'
  union all select created_at from public.hse_events where idempotency_key = 'pin73-offline-hse') written), 'created_at stays the time of the server');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000073c1","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.move_drawing_pin((select id from pin_ids where key = 'pin73-pin-area'), 0.5, 0.5)$$, '42501', null, 'a contractor does not move a pin');
reset role;

select * from finish();
rollback;
