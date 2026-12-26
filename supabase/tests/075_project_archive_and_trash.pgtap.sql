begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- The administrator archives, deletes and brings back a project; nothing recorded is erased.
select plan(26);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000075a1', 'authenticated', 'authenticated', 'admin75@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000075b1', 'authenticated', 'authenticated', 'manager75@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000075c1', 'authenticated', 'authenticated', 'gone75@example.test', now(), now());

create function pg_temp.as_user(p_id text) returns void language sql as
$$ select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true) $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000075a1');
set local role authenticated;
select public.bootstrap_organization('Trash Org 75', 'trash-org-75', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'trash-org-75'),
  'OLD-75', 'Practice Project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id, building.id as building_id
from public.projects project join public.buildings building on building.project_id = project.id where project.code = 'OLD-75';
grant select on ids to authenticated;

-- A project manager of this project, and somebody whose access was already suspended before.
insert into public.project_memberships (organization_id, project_id, user_id, status)
select organization_id, project_id, '00000000-0000-0000-0000-0000000075b1'::uuid, 'active' from ids
union all select organization_id, project_id, '00000000-0000-0000-0000-0000000075c1', 'suspended' from ids;
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select ids.organization_id, ids.project_id, membership.id, role.id
from ids join public.project_memberships membership on membership.project_id = ids.project_id and membership.user_id = '00000000-0000-0000-0000-0000000075b1'
join public.roles role on role.organization_id = ids.organization_id and role.scope = 'project' and role.code = 'project_manager';

set local role authenticated;
select public.create_project_finding(project_id, building_id, null, null, null, 'deficiency', 'Crack in wall', 'Crack in the wall of axis 3.',
  'high', null, null, 'trash-75-finding', '{}'::jsonb) from ids;

-- 1. Not for the project manager, by function nor by table
select pg_temp.as_user('00000000-0000-0000-0000-0000000075b1');
select throws_ok($$ select public.archive_project(project_id) from ids $$, '42501', null, 'a project manager cannot archive a project');
select throws_ok($$ select public.delete_project(project_id, 'Practice Project') from ids $$, '42501', null, 'a project manager cannot delete a project');
select throws_ok($$ select public.restore_project(project_id) from ids $$, '42501', null, 'a project manager cannot restore a project');
select throws_ok($$ update public.projects set status = 'archived' where id = (select project_id from ids) $$, '42501', null, 'nor archive it in the table');
select throws_ok($$ update public.projects set deleted_memberships = '{}' where id = (select project_id from ids) $$, '42501', null, 'nor touch what a deleted project remembers');
select lives_ok($$ update public.projects set status = 'on_hold' where id = (select project_id from ids) $$, 'the other statuses stay the manager''s');

-- 2. Archive and reopen
select pg_temp.as_user('00000000-0000-0000-0000-0000000075a1');
select lives_ok($$ select public.archive_project(project_id) from ids $$, 'the administrator archives a project');
select is((select status from public.projects where id = (select project_id from ids)), 'archived', 'it is archived');
select is((select count(*)::integer from public.project_memberships where project_id = (select project_id from ids) and status = 'active'), 2, 'archiving leaves the access of its members');
select is((select public.restore_project(project_id) from ids), 'OLD-75', 'reopening keeps the code');
select is((select status from public.projects where id = (select project_id from ids)), 'active', 'and it is active again');

select lives_ok($$ update public.projects set status = 'completed' where id = (select project_id from ids) $$, 'a project is marked as completed');
select is((select public.restore_project(project_id) from ids), 'OLD-75', 'a completed project can be opened again');

-- 3. Delete
select throws_ok($$ select public.delete_project(project_id, 'Another project') from ids $$, '23514', null, 'deleting asks for the name of the project');
select lives_ok($$ select public.delete_project(project_id, ' practice project ') from ids $$, 'with the name typed the project is deleted');
select isnt((select deleted_at from public.projects where id = (select project_id from ids)), null, 'the project is marked as deleted');
select is((select count(*)::integer from public.findings where project_id = (select project_id from ids)), 1, 'its records are still there');
select pg_temp.as_user('00000000-0000-0000-0000-0000000075b1');
select is_empty($$ select 1 from public.projects where id = (select project_id from ids) $$, 'a member no longer sees the project');
select is_empty($$ select 1 from public.findings where project_id = (select project_id from ids) $$, 'nor its records');

-- 4. The same code can be used at once for a fresh project
select pg_temp.as_user('00000000-0000-0000-0000-0000000075a1');
select is((select public.create_project_workspace(organization_id, 'OLD-75', 'Real Project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor') ->> 'created' from ids),
  'true', 'the code is free for a new project');
select is((select count(*)::integer from public.findings finding join public.projects project on project.id = finding.project_id where project.code = 'OLD-75'), 0, 'the new project starts empty');

-- 5. Bring it back
select is((select public.restore_project(project_id) from ids), 'OLD-75-2', 'a restored project gets a number when its code is taken');
select is((select deleted_at from public.projects where id = (select project_id from ids)), null, 'it is no longer deleted');
reset role;
select results_eq($$ select user_id::text, status from public.project_memberships where project_id = (select project_id from ids) order by user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000075a1', 'active'), ('00000000-0000-0000-0000-0000000075b1', 'active'), ('00000000-0000-0000-0000-0000000075c1', 'suspended') $$,
  'the members come back, and who was suspended before stays suspended');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000075b1');
select is((select count(*)::integer from public.findings where project_id = (select project_id from ids)), 1, 'the manager sees the records again');
reset role;
select ok(not has_function_privilege('anon', 'public.delete_project(uuid, text)', 'execute'), 'nobody deletes without signing in');

select * from finish();
rollback;
