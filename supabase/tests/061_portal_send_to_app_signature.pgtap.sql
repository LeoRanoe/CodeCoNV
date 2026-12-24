begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5 · "Send to app" (Word v2.0 §7.3 and §14; mockups 05-15): a representative who is not on site signs the record in
-- their own portal. The signature is an acknowledgement in the record's sign-off log; it never changes the record.
select plan(17);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000061a1', 'authenticated', 'authenticated', 'admin61@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000061b1', 'authenticated', 'authenticated', 'lead61@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000061c1', 'authenticated', 'authenticated', 'cont61@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000061b1', 'Lena Lead'),
  ('00000000-0000-0000-0000-0000000061c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Sign Org 61', 'sign-org-61', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'sign-org-61'),
  'V61', 'Sign project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'V61';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000061a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000061c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000061b1'::uuid), ('00000000-0000-0000-0000-0000000061c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id when '00000000-0000-0000-0000-0000000061b1' then 'lead_supervisor' else 'contractor_representative' end
where membership.project_id = (select project_id from ids);

-- The supervisor records an agreement and asks the contractor to sign it in the portal (and to acknowledge another).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061b1","role":"authenticated"}';
set local role authenticated;
create temporary table made (label text, id uuid) on commit drop;
grant all on made to authenticated;
insert into made select 'agreement', (public.create_project_register_entry(
  (select project_id from ids), (select building_id from ids), null, 'agreement', 'Night pours allowed', now(), null, null, '{}'::jsonb, 'v61-agr-1')).id;
insert into made select 'sign', public.share_to_portal((select project_id from ids), 'contractor', (select id from public.parties where code = 'CA'),
  'register_entry', (select id from made where label = 'agreement'), 'Night pours allowed', null, 'sign', 'normal', null, '{}', null, null, null, null);
insert into made select 'other', (public.create_project_register_entry(
  (select project_id from ids), (select building_id from ids), null, 'agreement', 'Crane hours', now(), null, null, '{}'::jsonb, 'v61-agr-2')).id;
insert into made select 'ack', public.share_to_portal((select project_id from ids), 'contractor', (select id from public.parties where code = 'CA'),
  'register_entry', (select id from made where label = 'other'), 'Crane hours', null, 'acknowledge', 'normal', null, '{}', null, null, null, null);
reset role;
set local request.jwt.claims = '{}';

create temporary table before_sign on commit drop as
select details, status, updated_at from public.project_register_entries where id = (select id from made where label = 'agreement');

-- Someone outside the contractor's company cannot sign the contractor's request.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061b1","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.sign_in_portal((select id from made where label = 'sign'), 'data:image/png;base64,' || repeat('A', 60))$$,
  null, null, 'a supervisor does not sign in the contractor portal for the contractor');
reset role;
set local request.jwt.claims = '{}';


set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061c1","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.sign_in_portal((select id from made where label = 'sign'), 'not a picture')$$,
  '22023', 'Sign in the box first', 'a signature is a handwritten image');
select throws_ok($$select public.sign_in_portal((select id from made where label = 'ack'), 'data:image/png;base64,' || repeat('A', 60))$$,
  '22023', 'This item does not ask for a signature', 'only an item routed for signature is signed');
select lives_ok($$select public.sign_in_portal((select id from made where label = 'sign'), 'data:image/png;base64,' || repeat('A', 60), 'Site foreman')$$,
  'the contractor representative signs the agreement in the portal');
select throws_ok($$select public.sign_in_portal((select id from made where label = 'sign'), 'data:image/png;base64,' || repeat('A', 60))$$,
  '55000', 'This item is already signed', 'the same request is signed once');
select is((select status from public.portal_shares where id = (select id from made where label = 'sign')), 'acknowledged',
  'the portal item is acknowledged');
reset role;
set local request.jwt.claims = '{}';

select is((select count(*) from public.record_signoff_events where record_kind = 'register_entry' and record_id = (select id from made where label = 'agreement')
  and action = 'acknowledge' and workflow_profile = 'AGREEMENT-ACK' and stage_number = 2), 1::bigint,
  'the signature is an acknowledgement in stage 2 of AGREEMENT-ACK');
select is((select actor_name || ' · ' || actor_organization || ' · ' || actor_role from public.record_signoff_events where record_id = (select id from made where label = 'agreement')),
  'Alex Contractor · Contractor A NV · Contractor representative', 'the log names the signer, their company and their role');
select ok((select signature_image like 'data:image/png;base64,%' and details ->> 'position' = 'Site foreman' from public.record_signoff_events where record_id = (select id from made where label = 'agreement')),
  'the handwritten signature and the position are kept');
select ok((select entry.details = before_sign.details and entry.status = before_sign.status from public.project_register_entries entry, before_sign
  where entry.id = (select id from made where label = 'agreement')), 'the record itself is not changed by the signature');
select is((select count(*) from public.portal_events where share_id = (select id from made where label = 'sign') and action = 'acknowledge' and payload ->> 'signed' = 'true'), 1::bigint,
  'the portal history shows the signature');

-- Returned or reopened, the item is signed or acknowledged again in its new round.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061c1","role":"authenticated"}';
set local role authenticated;
select public.respond_in_portal((select id from made where label = 'ack'), 'acknowledge', null, '{}'::jsonb, '{}');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061b1","role":"authenticated"}';
select public.review_portal_share((select id from made where label = 'sign'), 'return', 'Sign with your full name', '{}');
select public.review_portal_share((select id from made where label = 'ack'), 'return', 'Read the second page too', '{}');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061c1","role":"authenticated"}';
select lives_ok($$select public.sign_in_portal((select id from made where label = 'sign'), 'data:image/png;base64,' || repeat('B', 60))$$,
  'a returned item is signed again');
select is((select status || ' ' || round from public.portal_shares where id = (select id from made where label = 'sign')), 'acknowledged 2',
  'the second signature stands in round 2');
select throws_ok($$select public.sign_in_portal((select id from made where label = 'sign'), 'data:image/png;base64,' || repeat('B', 60))$$,
  '55000', 'This item is already signed', 'round 2 is signed once');
select is(public.respond_in_portal((select id from made where label = 'ack'), 'acknowledge', null, '{}'::jsonb, '{}'), 'acknowledged',
  'a returned item that asks for a receipt is acknowledged again');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061b1","role":"authenticated"}';
select public.review_portal_share((select id from made where label = 'sign'), 'reopen', 'New text', '{}');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000061c1","role":"authenticated"}';
select lives_ok($$select public.sign_in_portal((select id from made where label = 'sign'), 'data:image/png;base64,' || repeat('C', 60))$$,
  'a reopened item is signed again');
reset role;
set local request.jwt.claims = '{}';

-- Signed is the whole answer: no overdue reminder, not even past the due date.
update public.portal_shares set due_at = now() - interval '1 day' where id = (select id from made where label = 'sign');
select app_private.refresh_portal_notifications((select project_id from ids));
select is((select count(*) from public.notifications where source_type = 'portal_share' and notification_type = 'action_overdue'
  and source_id = (select id from made where label = 'sign')), 0::bigint, 'a signed item is not overdue');

select * from finish();
rollback;
