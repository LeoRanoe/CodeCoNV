begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- Portal accounts that sign in with a name and a PIN (no email), created by an organisation admin.
select plan(21);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000063a1', 'authenticated', 'authenticated', 'admin63@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000063b1', 'authenticated', 'authenticated', 'pin-63b1@pin.codeco.invalid', now(), now()),
  ('00000000-0000-0000-0000-0000000063b2', 'authenticated', 'authenticated', 'pin-63b2@pin.codeco.invalid', now(), now()),
  ('00000000-0000-0000-0000-0000000063c1', 'authenticated', 'authenticated', 'outsider63@example.test', now(), now());

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000063a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Pin Org 63', 'pin-org-63', 'Ada Admin');
select public.create_project_workspace(
  (select id from public.organizations where slug = 'pin-org-63'),
  'PO-63', 'Pin project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor'
);
reset role;

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id from public.projects project where project.code = 'PO-63';
grant select on ids to authenticated;
insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, code, name, party_type, '00000000-0000-0000-0000-0000000063a1'
from ids, (values ('CA', 'Contractor A NV', 'contractor'), ('CL', 'Employer NV', 'client')) party(code, name, party_type);
alter table ids add column party_a uuid, add column party_client uuid;
update ids set
  party_a = (select id from public.parties where code = 'CA' and project_id = ids.project_id),
  party_client = (select id from public.parties where code = 'CL' and project_id = ids.project_id);

set local role authenticated;
select lives_ok(
  $$select public.create_pin_account((select organization_id from ids), (select project_id from ids),
    '00000000-0000-0000-0000-0000000063b1', 'Leonardo', '1234', 'contractor_representative', (select party_a from ids))$$,
  'an admin creates a contractor account with a name and a PIN'
);
select throws_ok(
  $$select public.set_user_project_role((select organization_id from ids), '00000000-0000-0000-0000-0000000063b1',
    (select project_id from ids), 'project_manager', 'More rights')$$,
  '22023', 'A PIN account is a contractor or client portal account', 'a PIN account cannot be given a staff role afterwards'
);
select throws_ok(
  $$select public.set_user_project_role((select organization_id from ids), '00000000-0000-0000-0000-0000000063b1',
    (select project_id from ids), 'client_viewer', 'Other side')$$,
  '22023', null, 'nor a role of the client while it belongs to a contractor'
);
select lives_ok(
  $$select public.set_user_project_role((select organization_id from ids), '00000000-0000-0000-0000-0000000063b1',
    (select project_id from ids), 'contractor_representative', 'Same side')$$,
  'another role of its own portal is fine'
);
select throws_ok(
  $$select public.create_pin_account((select organization_id from ids), (select project_id from ids),
    '00000000-0000-0000-0000-0000000063b2', '  leonardo ', '5678', 'contractor_representative', (select party_a from ids))$$,
  '23505', null, 'a name is unique, whatever its case or spacing'
);
select throws_ok(
  $$select public.create_pin_account((select organization_id from ids), (select project_id from ids),
    '00000000-0000-0000-0000-0000000063b2', 'Klant', '12', 'client_approver', (select party_client from ids))$$,
  '22023', null, 'a PIN has 4 to 8 digits'
);
select throws_ok(
  $$select public.create_pin_account((select organization_id from ids), (select project_id from ids),
    '00000000-0000-0000-0000-0000000063b2', 'Klant', '5678', 'client_approver', (select party_a from ids))$$,
  '22023', null, 'a client role needs the client party'
);
select lives_ok(
  $$select public.create_pin_account((select organization_id from ids), (select project_id from ids),
    '00000000-0000-0000-0000-0000000063b2', 'Klant', '5678', 'client_approver', (select party_client from ids))$$,
  'an admin creates a client account'
);
select throws_ok(
  $$select public.create_pin_account((select organization_id from ids), (select project_id from ids),
    '00000000-0000-0000-0000-0000000063c1', 'Takeover', '1234', 'client_viewer', (select party_client from ids))$$,
  '22023', 'This user is not a PIN account', 'a PIN cannot be attached to a user with an own email address'
);
select throws_ok(
  $$select pin_hash from public.pin_accounts$$,
  '42501', null, 'a signed-in user cannot read stored PINs'
);
select is(jsonb_array_length(public.list_pin_accounts((select organization_id from ids))), 2, 'the admin lists both accounts');
select throws_ok(
  $$select public.verify_pin_login('Leonardo', '1234', 'test')$$,
  '42501', null, 'only the server checks a PIN'
);
reset role;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000063c1","role":"authenticated"}';
set local role authenticated;
select throws_ok(
  $$select public.create_pin_account((select organization_id from ids), (select project_id from ids),
    '00000000-0000-0000-0000-0000000063c1', 'Intruder', '1234', 'client_viewer', (select party_client from ids))$$,
  '42501', null, 'someone without members.manage cannot create an account'
);
reset role;

set local role service_role;
select is(public.verify_pin_login(' LEONARDO ', '1234', 'k1')->>'status', 'ok', 'the right name and PIN sign in');
select is(public.verify_pin_login('Leonardo', '0000', 'k1')->>'status', 'invalid', 'a wrong PIN is refused');
select is(public.verify_pin_login('Nobody', '1234', 'k1')->>'status', 'invalid', 'an unknown name reads the same as a wrong PIN');
select public.verify_pin_login('Leonardo', '0000', 'k1') from generate_series(1, 4);
select is(public.verify_pin_login('Leonardo', '1234', 'k1')->>'status', 'locked', 'five wrong PINs lock the account, also for the right PIN');
reset role;

update public.pin_accounts set failed_attempts = 10, locked_until = now() - interval '1 minute' where login_key = 'leonardo';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000063a1","role":"authenticated"}';
set local role authenticated;
select is((select account ->> 'locked' from jsonb_array_elements(public.list_pin_accounts((select organization_id from ids))) account
  where account ->> 'loginName' = 'Leonardo'), 'true', 'ten wrong PINs show as locked, also after the fifteen minutes');
select lives_ok($$select public.set_pin_account_pin('00000000-0000-0000-0000-0000000063b1', '4321')$$, 'the admin sets a new PIN');
reset role;

set local role service_role;
select is(public.verify_pin_login('Leonardo', '4321', 'k2')->>'status', 'ok', 'a new PIN unlocks the account');
reset role;
update public.project_memberships set status = 'suspended' where user_id = '00000000-0000-0000-0000-0000000063b2';
set local role service_role;
select is(public.verify_pin_login('Klant', '5678', 'k2')->>'status', 'inactive', 'a suspended member cannot sign in with a PIN');
reset role;

select * from finish();
rollback;
