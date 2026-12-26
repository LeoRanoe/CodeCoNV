begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- The client portal does not show an action that follows from a confidential HSE record; the contractor and CODECO still see it.
select plan(15);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000069a1', 'authenticated', 'authenticated', 'admin69@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000069b1', 'authenticated', 'authenticated', 'pin-69b1@pin.codeco.invalid', now(), now()),
  ('00000000-0000-0000-0000-0000000069b2', 'authenticated', 'authenticated', 'pin-69b2@pin.codeco.invalid', now(), now()),
  ('00000000-0000-0000-0000-0000000069c1', 'authenticated', 'authenticated', 'super69@example.test', now(), now());

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000069a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Confidential Org 69', 'confidential-org-69', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'confidential-org-69'),
  'CO-69', 'Confidential project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id, building.id as building_id
from public.projects project join public.buildings building on building.project_id = project.id where project.code = 'CO-69';
grant select on ids to authenticated;
insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, code, name, party_type, '00000000-0000-0000-0000-0000000069a1'
from ids, (values ('CA', 'Contractor A NV', 'contractor'), ('CL', 'Employer NV', 'client')) party(code, name, party_type);
alter table ids add column party_a uuid, add column party_client uuid;
update ids set
  party_a = (select id from public.parties where code = 'CA' and project_id = ids.project_id),
  party_client = (select id from public.parties where code = 'CL' and project_id = ids.project_id);

set local role authenticated;
select public.create_pin_account((select organization_id from ids), (select project_id from ids),
  '00000000-0000-0000-0000-0000000069b1', 'Person A', '1234', 'contractor_representative', (select party_a from ids));
select public.create_pin_account((select organization_id from ids), (select project_id from ids),
  '00000000-0000-0000-0000-0000000069b2', 'Klant', '1234', 'client_viewer', (select party_client from ids));
reset role;

insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-0000000069c1', 'Sam Supervisor')
on conflict (id) do update set display_name = excluded.display_name;
insert into public.project_memberships (organization_id, project_id, user_id, status)
select organization_id, project_id, '00000000-0000-0000-0000-0000000069c1', 'active' from ids;
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project' and role.code = 'supervisor'
where membership.user_id = '00000000-0000-0000-0000-0000000069c1';

insert into public.hse_events (id, organization_id, project_id, building_id, event_number, event_type, title, description, severity, confidential, occurred_at, idempotency_key, created_by)
select event.id::uuid, organization_id, project_id, building_id, event.number, 'incident', event.number, 'Text', 'medium', event.confidential, now(), event.number, '00000000-0000-0000-0000-0000000069a1'
from ids, (values ('00000000-0000-0000-0000-0000000069e1', 'HSE-69-1', true), ('00000000-0000-0000-0000-0000000069e2', 'HSE-69-2', false)) event(id, number, confidential);

-- Each action belongs to contractor A, so the insert shares it with the contractor portal.
insert into public.actions (id, organization_id, project_id, building_id, action_number, title, source_type, source_id, owner_party_id, idempotency_key, created_by)
select line.id::uuid, organization_id, project_id, building_id, line.number, line.title, line.source_type, line.source_id::uuid, party_a, line.number, '00000000-0000-0000-0000-0000000069a1'
from ids, (values
  ('00000000-0000-0000-0000-0000000069f1', 'ACT-69-1', 'A manual', 'manual', null),
  ('00000000-0000-0000-0000-0000000069f2', 'ACT-69-2', 'B open HSE', 'hse', '00000000-0000-0000-0000-0000000069e2'),
  ('00000000-0000-0000-0000-0000000069f3', 'ACT-69-3', 'C confidential HSE', 'hse', '00000000-0000-0000-0000-0000000069e1'),
  ('00000000-0000-0000-0000-0000000069f4', 'ACT-69-4', 'D follow-up of C', 'action', '00000000-0000-0000-0000-0000000069f3')
) line(id, number, title, source_type, source_id);
-- Someone also gives one ordinary and one confidential action to the client.
update public.actions set owner_user_id = '00000000-0000-0000-0000-0000000069b2'
where id in ('00000000-0000-0000-0000-0000000069f1', '00000000-0000-0000-0000-0000000069f3');
set local role authenticated;
select public.share_to_portal((select project_id from ids), 'client', (select party_client from ids), 'action', action.id,
  action.title, null, 'information', 'normal', null, '{}'::uuid[], null)
from public.actions action where action.action_number in ('ACT-69-1', 'ACT-69-3');
reset role;
select is((select count(*) from public.portal_shares), 6::bigint, 'four actions are shared with the contractor and two with the client');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000069b2","role":"authenticated"}';
set local role authenticated;
select is((select array_agg(task ->> 'title' order by task ->> 'title') from jsonb_array_elements(public.portal_project_status((select project_id from ids)) -> 'contractorTasks') task),
  array['A manual', 'B open HSE'], 'the client sees the ordinary contractor tasks, not the confidential one or its follow-up');
select is((select array_agg(title order by title) from public.portal_shares), array['A manual'], 'nor a confidential action shared with the client itself');
select is((select count(*) from public.portal_events), 1::bigint, 'nor its history');
select is((select array_agg(title order by title) from public.actions), array['A manual'], 'nor the action behind it');
select is((select array_agg(body order by body) from public.notifications where source_type = 'action'), array['A manual'], 'nor the title in a notification');
reset role;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000069b1","role":"authenticated"}';
set local role authenticated;
select is((select array_agg(title order by title) from public.portal_shares), array['A manual', 'B open HSE', 'C confidential HSE', 'D follow-up of C'],
  'the contractor who owns the actions sees all four');
select lives_ok($$select public.respond_in_portal((select id from public.portal_shares where title = 'C confidential HSE'), 'acknowledge', null, '{}'::jsonb, '{}'::uuid[])$$,
  'and still answers the confidential one');
reset role;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000069c1","role":"authenticated"}';
set local role authenticated;
select is((select count(*) from public.portal_shares), 6::bigint, 'a supervisor still sees every share');
select is((select count(*) from public.actions), 4::bigint, 'and every action');
select is(jsonb_array_length(public.portal_project_status((select project_id from ids)) -> 'contractorTasks'), 4, 'and every contractor task');
reset role;

-- An administrator holds every permission, the client portal's included.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000069a1","role":"authenticated"}';
set local role authenticated;
select is((select count(*) from public.portal_shares), 6::bigint, 'an administrator still sees every share');
select is(jsonb_array_length(public.portal_project_status((select project_id from ids)) -> 'contractorTasks'), 4, 'and every contractor task');
reset role;

-- Late means that the day on site is over: earlier today is not late, yesterday is.
update public.actions set due_at = date_trunc('day', now() at time zone 'America/Paramaribo') at time zone 'America/Paramaribo'
where id = '00000000-0000-0000-0000-0000000069f1';
set local role authenticated;
select is(public.portal_project_status((select project_id from ids)) #>> '{actions,overdue}', '0', 'an action of today is not overdue');
reset role;
update public.actions set due_at = due_at - interval '1 minute' where id = '00000000-0000-0000-0000-0000000069f1';
set local role authenticated;
select is(public.portal_project_status((select project_id from ids)) #>> '{actions,overdue}', '1', 'an action of yesterday is');
reset role;

select * from finish();
rollback;
