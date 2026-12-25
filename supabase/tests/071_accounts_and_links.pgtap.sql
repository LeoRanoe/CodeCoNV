begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- Sessions end with a new PIN or a closed account, a share link outlives its maker without losing an answer, and only an
-- administrator with at least the same rights may reset somebody's two-step verification.
select plan(24);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000071a1', 'authenticated', 'authenticated', 'admin71@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000071a2', 'authenticated', 'authenticated', 'members71@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000071b1', 'authenticated', 'authenticated', 'pin-71b1@pin.codeco.invalid', now(), now()),
  ('00000000-0000-0000-0000-0000000071c1', 'authenticated', 'authenticated', 'super71@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000071c2', 'authenticated', 'authenticated', 'manager71@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000071d1', 'authenticated', 'authenticated', 'outsider71@example.test', now(), now());

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000071a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Accounts Org 71', 'accounts-org-71', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'accounts-org-71'),
  'AL-71', 'Accounts project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id, building.id as building_id
from public.projects project join public.buildings building on building.project_id = project.id where project.code = 'AL-71';
insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000071a1' from ids;
alter table ids add column party_a uuid;
update ids set party_a = (select id from public.parties where code = 'CA' and project_id = ids.project_id);
grant select on ids to authenticated, service_role;

-- An organisation role that manages members and nothing else.
insert into public.roles (organization_id, scope, code, name, is_system, created_by)
select organization_id, 'organization', 'member_admin', 'Member admin', false, '00000000-0000-0000-0000-0000000071a1' from ids;
insert into public.role_permissions (organization_id, role_id, permission_code)
select role.organization_id, role.id, 'members.manage' from public.roles role join ids on ids.organization_id = role.organization_id where role.code = 'member_admin';

set local role authenticated;
select public.create_pin_account((select organization_id from ids), (select project_id from ids),
  '00000000-0000-0000-0000-0000000071b1', 'Person B', '1234', 'contractor_representative', (select party_a from ids));
select public.provision_internal_user((select organization_id from ids), '00000000-0000-0000-0000-0000000071a2', 'Mia Members', 'member_admin', null);
select public.provision_internal_user((select organization_id from ids), '00000000-0000-0000-0000-0000000071c1', 'Sam Supervisor', 'supervisor', (select project_id from ids));
select public.provision_internal_user((select organization_id from ids), '00000000-0000-0000-0000-0000000071c2', 'Pia Manager', 'project_manager', (select project_id from ids));
reset role;

insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000071f1', '00000000-0000-0000-0000-0000000071b1', now(), now()),
  ('00000000-0000-0000-0000-0000000071f2', '00000000-0000-0000-0000-0000000071c1', now(), now()),
  ('00000000-0000-0000-0000-0000000071f3', '00000000-0000-0000-0000-0000000071a1', now(), now());
insert into auth.refresh_tokens (token, user_id, session_id, revoked, created_at, updated_at)
values ('refresh-71b1', '00000000-0000-0000-0000-0000000071b1', '00000000-0000-0000-0000-0000000071f1', false, now(), now());

-- 1. Sessions.
select ok(
  (select has_table_privilege(proowner, 'auth.sessions', 'delete') from pg_proc where oid = 'app_private.end_open_sessions()'::regprocedure),
  'the owner of the function may remove sessions'
);
set local role service_role;
select is(public.verify_pin_login('Person B', '1234', 'client-71') ->> 'status', 'ok', 'the old PIN signs in');
reset role;
select is((select count(*)::integer from auth.sessions where user_id = '00000000-0000-0000-0000-0000000071b1'), 1, 'signing in ends no session');
set local role authenticated;
select lives_ok($$select public.set_pin_account_pin('00000000-0000-0000-0000-0000000071b1', '5678')$$, 'an administrator sets a new PIN');
reset role;
select is((select count(*)::integer from auth.sessions where user_id = '00000000-0000-0000-0000-0000000071b1'), 0, 'a new PIN ends the open sessions');
select is((select count(*)::integer from auth.refresh_tokens where token = 'refresh-71b1'), 0, 'and the refresh token with it');

-- 2. The share link and its maker.
create temporary table share (payload jsonb) on commit drop;
grant select, insert on share to authenticated, service_role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000071c1","role":"authenticated"}';
set local role authenticated;
select public.create_project_finding((select project_id from ids), (select building_id from ids), null, null, null, 'ncr',
  'Link outlives its maker', 'The contractor answers after the supervisor left.', 'high', null, null, 'accounts-71-finding', '{}'::jsonb);
insert into share select public.create_external_share_link((select project_id from ids), 'finding',
  (select id from public.findings where idempotency_key = 'accounts-71-finding'), 14);
reset role;

set local role service_role;
select lives_ok($$select public.submit_external_share_response((select payload ->> 'token' from share), 'issue', 'First answer.', 'P. Aannemer', null, 'accounts-71-first', null, null)$$,
  'the contractor answers through the link');
reset role;
select results_eq(
  $$select recipient_user_id from public.notifications where source_type = 'external_share_response' and body like '%First answer.%'$$,
  $$values ('00000000-0000-0000-0000-0000000071c1'::uuid)$$, 'the maker of the link is told, and nobody else');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000071a1","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select public.set_internal_user_access_status((select organization_id from ids), '00000000-0000-0000-0000-0000000071c1', 'suspended', 'Left the project')$$,
  'the maker is suspended');
reset role;
select is((select count(*)::integer from auth.sessions where user_id = '00000000-0000-0000-0000-0000000071c1'), 0, 'closing an account ends its sessions');
select is((select count(*)::integer from auth.sessions where user_id = '00000000-0000-0000-0000-0000000071a1'), 1, 'the administrator stays signed in');

set local role service_role;
select lives_ok($$select public.submit_external_share_response((select payload ->> 'token' from share), 'issue', 'Second answer.', 'P. Aannemer', null, 'accounts-71-second', null, null)$$,
  'the contractor can still answer');
reset role;
select results_eq(
  $$select recipient_user_id from public.notifications where source_type = 'external_share_response' and body like '%Second answer.%' order by 1$$,
  -- Whoever makes a project is a project manager of it, so the administrator is told as well.
  $$values ('00000000-0000-0000-0000-0000000071a1'::uuid), ('00000000-0000-0000-0000-0000000071c2'::uuid)$$,
  'the answer goes to the project managers, not to the person who left');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000071c2","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::integer from public.external_share_links where revoked_at is null), 1, 'the project manager sees the link');
select lives_ok($$select public.revoke_external_share_link((select (payload ->> 'share_id')::uuid from share))$$, 'and withdraws it');
reset role;
set local role service_role;
select throws_ok($$select public.submit_external_share_response((select payload ->> 'token' from share), 'issue', 'Third answer.', null, null, 'accounts-71-third', null, null)$$,
  'P0002', null, 'a withdrawn link takes no answer');
reset role;

-- 3. Two-step verification.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000071a1","role":"authenticated"}';
set local role authenticated;
select ok(public.can_reset_second_step((select organization_id from ids), '00000000-0000-0000-0000-0000000071c2'), 'an administrator may reset a project manager');
select ok(public.can_reset_second_step((select organization_id from ids), '00000000-0000-0000-0000-0000000071a2'), 'and somebody with fewer rights in the organisation');
select ok(not public.can_reset_second_step((select organization_id from ids), '00000000-0000-0000-0000-0000000071a1'), 'never the own account');
select ok(not public.can_reset_second_step((select organization_id from ids), '00000000-0000-0000-0000-0000000071d1'), 'nor somebody outside the organisation');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000071a2","role":"authenticated"}';
select ok(not public.can_reset_second_step((select organization_id from ids), '00000000-0000-0000-0000-0000000071a1'), 'a member administrator cannot reset somebody with higher rights in the organisation');
select ok(not public.can_reset_second_step((select organization_id from ids), '00000000-0000-0000-0000-0000000071c2'), 'nor somebody with project rights the caller does not have');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000071c2","role":"authenticated"}';
select ok(not public.can_reset_second_step((select organization_id from ids), '00000000-0000-0000-0000-0000000071c1'), 'a project manager cannot reset anybody');
reset role;
select ok(not has_function_privilege('anon', 'public.can_reset_second_step(uuid,uuid)', 'execute'), 'a visitor cannot ask');

select * from finish();
rollback;
