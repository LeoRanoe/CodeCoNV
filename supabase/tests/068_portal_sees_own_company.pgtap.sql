begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- A portal account reads its own company and membership, not the other companies, the settings or their people.
select plan(19);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000068a1', 'authenticated', 'authenticated', 'admin68@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000068b1', 'authenticated', 'authenticated', 'pin-68b1@pin.codeco.invalid', now(), now()),
  ('00000000-0000-0000-0000-0000000068b2', 'authenticated', 'authenticated', 'pin-68b2@pin.codeco.invalid', now(), now()),
  ('00000000-0000-0000-0000-0000000068c1', 'authenticated', 'authenticated', 'super68@example.test', now(), now());

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000068a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Own Company Org 68', 'own-company-org-68', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'own-company-org-68'),
  'OC-68', 'Own company project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id from public.projects project where project.code = 'OC-68';
grant select on ids to authenticated;
insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, code, name, 'contractor', '00000000-0000-0000-0000-0000000068a1'
from ids, (values ('CA', 'Contractor A NV'), ('CB', 'Contractor B NV')) party(code, name);

set local role authenticated;
select public.create_pin_account((select organization_id from ids), (select project_id from ids), account.id, account.name, '1234',
  'contractor_representative', (select id from public.parties where code = account.party and project_id = (select project_id from ids)))
from (values ('00000000-0000-0000-0000-0000000068b1'::uuid, 'Person A', 'CA'), ('00000000-0000-0000-0000-0000000068b2'::uuid, 'Person B', 'CB')) account(id, name, party);
reset role;

insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-0000000068c1', 'Sam Supervisor')
on conflict (id) do update set display_name = excluded.display_name;
insert into public.project_memberships (organization_id, project_id, user_id, status)
select organization_id, project_id, '00000000-0000-0000-0000-0000000068c1', 'active' from ids;
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project' and role.code = 'supervisor'
where membership.user_id = '00000000-0000-0000-0000-0000000068c1';
insert into public.project_settings (organization_id, project_id, created_by)
select organization_id, project_id, '00000000-0000-0000-0000-0000000068a1' from ids on conflict (project_id) do nothing;

-- Two issues: one the supervisor recorded, one the administrator recorded and gave to person B, with an action.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000068c1","role":"authenticated"}';
insert into public.findings (id, organization_id, project_id, building_id, finding_number, finding_type, title, description, severity, priority, idempotency_key, created_by, assigned_user_id)
select '00000000-0000-0000-0000-0000000068f1', ids.organization_id, ids.project_id, building.id, 'ISS-68-1', 'deficiency', 'ISS-68-1', 'Text', 'medium', 'normal', 'ISS-68-1', '00000000-0000-0000-0000-0000000068c1', null
from ids join public.buildings building on building.project_id = ids.project_id;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000068a1","role":"authenticated"}';
insert into public.findings (id, organization_id, project_id, building_id, finding_number, finding_type, title, description, severity, priority, idempotency_key, created_by, assigned_user_id)
select '00000000-0000-0000-0000-0000000068f2', ids.organization_id, ids.project_id, building.id, 'ISS-68-2', 'deficiency', 'ISS-68-2', 'Text', 'medium', 'normal', 'ISS-68-2', '00000000-0000-0000-0000-0000000068a1', '00000000-0000-0000-0000-0000000068b2'
from ids join public.buildings building on building.project_id = ids.project_id;
insert into public.actions (organization_id, project_id, action_number, title, source_type, idempotency_key, created_by, owner_user_id)
select organization_id, project_id, 'ACT-68-1', 'Repair', 'manual', 'ACT-68-1', '00000000-0000-0000-0000-0000000068a1', '00000000-0000-0000-0000-0000000068b2' from ids;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000068b1","role":"authenticated"}';
set local role authenticated;
select is((select array_agg(name order by name) from public.parties), array['Contractor A NV'], 'a contractor reads its own company only');
select is((select count(*) from public.project_settings), 0::bigint, 'and not the settings of the project');
select is((select array_agg(user_id) from public.project_memberships), array['00000000-0000-0000-0000-0000000068b1'::uuid], 'its own membership only');
select is((select count(*) from public.project_member_roles), 1::bigint, 'and its own role');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000068b2'), 0::bigint, 'not the name of someone at another company');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000068c1'), 1::bigint, 'but it still sees who at CODECO answered');
select is((select party_name from public.my_portal_context((select project_id from ids))), 'Contractor A NV', 'the portal still knows its company');
select is((select count(*) from public.projects), 1::bigint, 'the project itself stays readable');
select is((select count(*) from public.buildings), 1::bigint, 'and its building');
select throws_ok(format('select * from public.create_site_registration(%L, null, current_date, %L, %L, %L, null, now(), %L, null)', (select project_id from ids), 'visitor', 'Name', 'Company', 'key-68'),
  '42501', 'Missing records.create permission', 'a contractor does not write in the site register');
reset role;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000068c1","role":"authenticated"}';
set local role authenticated;
select cmp_ok((select count(*) from public.parties), '>=', 2::bigint, 'a supervisor still reads every company');
select is((select count(*) from public.project_settings), 1::bigint, 'and the settings');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000068b2'), 1::bigint, 'and every member''s name');
select lives_ok(format('select * from public.set_record_buildings(%L, %L, %L, array[%L]::uuid[])', (select project_id from ids), 'finding', '00000000-0000-0000-0000-0000000068f1', (select id from public.buildings limit 1)),
  'a supervisor sets the buildings of an issue it recorded');
select throws_ok(format('select * from public.set_record_buildings(%L, %L, %L, array[%L]::uuid[])', (select project_id from ids), 'finding', '00000000-0000-0000-0000-0000000068f2', (select id from public.buildings limit 1)),
  '42501', 'Missing record edit permission', 'but not those of someone else''s issue');
reset role;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000068b2","role":"authenticated"}';
set local role authenticated;
select is((select count(*) from public.findings), 1::bigint, 'someone reads the issue assigned to them');
select is((select count(*) from public.actions), 1::bigint, 'and the action');
reset role;
update public.project_memberships set status = 'suspended' where user_id = '00000000-0000-0000-0000-0000000068b2';
set local role authenticated;
select is((select count(*) from public.findings), 0::bigint, 'but no longer once their access has stopped');
select is((select count(*) from public.actions), 0::bigint, 'nor the action');
reset role;

select * from finish();
rollback;
