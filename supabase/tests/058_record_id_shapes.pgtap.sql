begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5 · START HERE row 29: Change Orders, Technical Instructions and near misses get <PROJECT>-<CODE>-<YYYY>-<NNNN>.
select plan(5);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000058a1', 'authenticated', 'authenticated', 'admin58@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000058b1', 'authenticated', 'authenticated', 'super58@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000058b2', 'authenticated', 'authenticated', 'pm58@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000058c1', 'authenticated', 'authenticated', 'cont58@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000058b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000058b2', 'Pia Manager'),
  ('00000000-0000-0000-0000-0000000058c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000058a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Fifty-Eight', 'id-org-58', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'id-org-58'),
  'ID58', 'Dialog project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'ID58';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000058a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000058c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000058b1'::uuid), ('00000000-0000-0000-0000-0000000058b2'::uuid), ('00000000-0000-0000-0000-0000000058c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id
    when '00000000-0000-0000-0000-0000000058b1' then 'supervisor'
    when '00000000-0000-0000-0000-0000000058b2' then 'project_manager'
    else 'contractor_representative' end
where membership.project_id = (select project_id from ids);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000058b1","role":"authenticated"}';
set local role authenticated;
create function pg_temp.controlled(p_type text, p_key text, p_extra jsonb) returns text language sql as $$
  select (public.create_project_register_entry((select project_id from ids), null, null, p_type, 'Controlled ' || p_type, now(), null, null,
    jsonb_build_object('schema', 'codeco.controlled-document.v1', 'document_type', p_type, 'project_name', 'Numbering project', 'project_number', 'ID58',
      'subject', 'Subject ' || p_type, 'description', 'Description ' || p_type, 'issue_date', current_date::text, 'requested_to', 'Contractor A', 'response', '{}'::jsonb) || p_extra,
    p_key)).entry_number
$$;
select matches(pg_temp.controlled('change_order', 'id58-co-1', '{}'::jsonb), '^ID58-CO-[0-9]{4}-0001$', 'a Change Order is ID58-CO-YYYY-0001, not CO-001');
select matches(pg_temp.controlled('technical_instruction', 'id58-ti-1', '{"reason":"Clash at grid B","required_action":"Lower the duct"}'::jsonb), '^ID58-TI-[0-9]{4}-0001$', 'a Technical Instruction is ID58-TI-YYYY-0001');
select matches(pg_temp.controlled('change_order', 'id58-co-2', '{}'::jsonb), '^ID58-CO-[0-9]{4}-0002$', 'the next Change Order takes the next number');
select matches((public.create_project_hse_event((select project_id from ids), (select building_id from ids), null, 'near_miss', 'Dropped brick', 'From level 2', 'medium', null, false, now(), 'id58-nm-1', null)).event_number,
  '^ID58-INC-[0-9]{4}-0001$', 'a near miss belongs to the HSE Incident Registration: INC');
reset role;
set local request.jwt.claims = '';
-- Without a session (a restore or an import) a number is kept as it comes.
insert into public.project_register_entries (organization_id, project_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
select organization_id, project_id, 'change_order', 'CO-007', 'Imported change order', 'open',
  '{"schema":"codeco.controlled-document.v1","document_type":"change_order","project_name":"Numbering project","project_number":"ID58","subject":"Imported","description":"Imported change","issue_date":"2026-01-01","requested_to":"Contractor A","response":{}}'::jsonb,
  '00000000-0000-0000-0000-0000000058b1', 'id58-import-1' from ids;
select is((select entry_number from public.project_register_entries where idempotency_key = 'id58-import-1'), 'CO-007', 'an imported number is kept');

select * from finish();
rollback;
