begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5-03 · Excel `Form Steps & Location` L1-L4: a drawing names its building and level; a form record keeps a pin on the
-- file of the revision that was chosen, for every form type, placed by the supervisor who writes the record.
select plan(10);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000055a1', 'authenticated', 'authenticated', 'admin55@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000055b1', 'authenticated', 'authenticated', 'super55@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000055b2', 'authenticated', 'authenticated', 'pm55@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000055c1', 'authenticated', 'authenticated', 'cont55@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000055b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000055b2', 'Pia Manager'),
  ('00000000-0000-0000-0000-0000000055c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000055a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Fifty-Five', 'loc-org-55', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'loc-org-55'),
  'LOC55', 'Dialog project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'LOC55';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000055a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000055c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000055b1'::uuid), ('00000000-0000-0000-0000-0000000055b2'::uuid), ('00000000-0000-0000-0000-0000000055c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id
    when '00000000-0000-0000-0000-0000000055b1' then 'supervisor'
    when '00000000-0000-0000-0000-0000000055b2' then 'project_manager'
    else 'contractor_representative' end
where membership.project_id = (select project_id from ids);

insert into public.location_nodes (organization_id, project_id, building_id, node_type, code, name, created_by)
select organization_id, project_id, building_id, 'floor', 'L1', 'Level 1', '00000000-0000-0000-0000-0000000055a1' from ids;
insert into public.files (organization_id, project_id, building_id, original_name, mime_type, category, status, storage_object_key, sha256, created_by)
select organization_id, project_id, building_id, 'A-101 rev B.pdf', 'application/pdf', 'drawing', 'available', 'loc55/a-101-b.pdf', repeat('a', 64), '00000000-0000-0000-0000-0000000055a1' from ids;
insert into public.project_register_entries (organization_id, project_id, building_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
select organization_id, project_id, building_id, 'delay_report', 'PDR-55-1', 'Pump failure', 'open', '{"spec":{}}'::jsonb, '00000000-0000-0000-0000-0000000055b1'::uuid, 'loc55-pdr-1' from ids;
insert into public.hse_events (organization_id, project_id, building_id, event_type, event_number, title, description, severity, status, created_by, idempotency_key, occurred_at)
select organization_id, project_id, building_id, 'near_miss', 'INC-55-1', 'Dropped brick', 'From level 2', 'medium', 'open', '00000000-0000-0000-0000-0000000055b1'::uuid, 'loc55-inc-1', now() from ids;

create function pg_temp.pin(p_type text, p_id uuid, p_key text) returns public.drawing_pins language sql as $$
  select public.create_drawing_pin((select id from public.files where original_name = 'A-101 rev B.pdf'), 1, 0.25, 0.75, p_type, p_id, null, p_key)
$$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000055b1","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select pg_temp.pin('register_entry', (select id from public.project_register_entries where entry_number = 'PDR-55-1'), 'loc55-pin-pdr')$$,
  'a Project Delay Report gets its pin');
select lives_ok($$select pg_temp.pin('hse_event', (select id from public.hse_events where event_number = 'INC-55-1'), 'loc55-pin-inc')$$,
  'an HSE incident gets its pin');
select is((select count(*)::integer from public.drawing_pins where linked_record_type in ('register_entry', 'hse_event')), 2,
  'the supervisor sees the pins of the records they may read');
select is((select linked_record_number || '|' || page_number || '|' || (x_ratio = 0.25) || '|' || (y_ratio = 0.75) from public.drawing_pins where idempotency_key = 'loc55-pin-pdr'),
  'PDR-55-1|1|true|true', 'the pin keeps record number, page and spot');
select is((select drawing_file_id from public.drawing_pins where idempotency_key = 'loc55-pin-pdr'), (select id from public.files where original_name = 'A-101 rev B.pdf'),
  'the pin points at the file of the revision that was chosen');
select throws_ok($$select pg_temp.pin('register_entries', (select id from public.project_register_entries where entry_number = 'PDR-55-1'), 'loc55-pin-bad')$$,
  '22023', null, 'an unknown record type is refused');
reset role;

-- The contractor representative does not write the record and cannot pin it.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000055c1","role":"authenticated"}';
set local role authenticated;
select throws_matching($$select pg_temp.pin('register_entry', (select id from public.project_register_entries where entry_number = 'PDR-55-1'), 'loc55-pin-c')$$,
  '(permission|drawing is required)', 'who may not write the record does not pin it');
reset role;

-- A drawing names its level; the level must be a floor of the drawing's building.
insert into public.project_documents (organization_id, project_id, document_number, title, folder_code, document_type, building_ids, created_by)
select organization_id, project_id, 'A-101', 'Level 1 plan', '01', 'drawing', array[building_id], '00000000-0000-0000-0000-0000000055a1' from ids;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000055b1","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select public.set_document_level((select id from public.project_documents where document_number = 'A-101'), (select id from public.location_nodes where code = 'L1'))$$,
  'the register names the level of a drawing');
select is((select level_node_id from public.project_documents where document_number = 'A-101'), (select id from public.location_nodes where code = 'L1'),
  'the level is stored with the drawing');
select throws_ok($$select public.set_document_level((select id from public.project_documents where document_number = 'A-101'), gen_random_uuid())$$,
  '22023', null, 'a level that is not a floor of the drawing''s building is refused');
reset role;

select * from finish();
rollback;
