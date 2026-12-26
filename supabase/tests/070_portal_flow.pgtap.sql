begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- The flow between CODECO, the contractor portal and the client portal (migration 202612240013): every message is told
-- once, the turn moves to whoever acts next, and a decision or closing in CODECO reaches the portal items.
select plan(74);

insert into auth.users (id, aud, role, email, created_at, updated_at)
select ('00000000-0000-0000-0000-0000000070' || code)::uuid, 'authenticated', 'authenticated', code || '-70@example.test', now(), now()
from unnest(array['a1', 'b1', 'b2', 'c1', 'c2', 'd1']) code;
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000070b1', 'Lena Lead'),
  ('00000000-0000-0000-0000-0000000070b2', 'Piet Manager'),
  ('00000000-0000-0000-0000-0000000070c1', 'Alex Contractor'),
  ('00000000-0000-0000-0000-0000000070c2', 'Bo Contractor'),
  ('00000000-0000-0000-0000-0000000070d1', 'Arno Client')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Flow Org 70', 'flow-org-70', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'flow-org-70'),
  'FL-70', 'Flow project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id,
  (select template.id from public.checklist_templates template where template.module = 'inspection' and template.status = 'published'
     and template.organization_id = project.organization_id and (template.project_id is null or template.project_id = project.id) limit 1) as template_id
from public.projects project where project.code = 'FL-70';

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, party.code, party.name, party.party_type, '00000000-0000-0000-0000-0000000070a1'
from ids, (values ('CA', 'Contractor A NV', 'contractor'), ('CL', 'Employer NV', 'client')) party(code, name, party_type);
create temporary table people (code text, role_code text, party_code text) on commit drop;
insert into people values ('b1', 'lead_supervisor', null), ('b2', 'project_manager', null),
  ('c1', 'contractor_representative', 'CA'), ('c2', 'contractor_representative', 'CA'), ('d1', 'client_approver', 'CL');
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, ('00000000-0000-0000-0000-0000000070' || people.code)::uuid, 'active',
  (select party.id from public.parties party where party.project_id = ids.project_id and party.code = people.party_code)
from ids, people;
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from people
join public.project_memberships membership on membership.user_id = ('00000000-0000-0000-0000-0000000070' || people.code)::uuid
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project' and role.code = people.role_code;

create temporary table shares (label text primary key, id uuid) on commit drop;
grant select on shares to authenticated;
create function pg_temp.person(p_code text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000070' || p_code)::uuid $$;
create function pg_temp.act(p_code text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(p_code), 'role', 'authenticated')::text, true) $$;
create function pg_temp.share(p_label text, p_audience text, p_type text, p_record uuid, p_request text) returns void language sql as $$
  insert into shares select p_label, public.share_to_portal((select project_id from ids), p_audience,
    (select party.id from public.parties party where party.project_id = (select project_id from ids)
      and party.code = case p_audience when 'client' then 'CL' else 'CA' end),
    p_type, p_record, 'Shared ' || p_label, null, p_request, 'normal', null, '{}'::uuid[], null) $$;
create function pg_temp.sid(p_label text) returns uuid language sql as $$ select id from shares where label = p_label $$;
create function pg_temp.answer(p_label text, p_action text, p_text text) returns text language sql as $$
  select public.respond_in_portal(pg_temp.sid(p_label), p_action, p_text, null, null) $$;
create function pg_temp.review(p_label text, p_action text, p_text text) returns text language sql as $$
  select public.review_portal_share(pg_temp.sid(p_label), p_action, p_text, null) $$;
create function pg_temp.verify(p_type text, p_record uuid, p_result text, p_comment text) returns uuid language sql as $$
  select public.record_verification((select project_id from ids), p_type, p_record, p_result, p_comment, null, null, null, null, null) $$;
create function pg_temp.state(p_label text) returns text language sql as $$ select status from public.portal_shares where id = pg_temp.sid(p_label) $$;
create function pg_temp.told(p_label text, p_code text, p_title text default '') returns integer language sql as $$
  select count(*)::integer from public.notifications where source_type = 'portal_share' and source_id = pg_temp.sid(p_label)
    and recipient_user_id = pg_temp.person(p_code) and title like p_title || '%' $$;
create function pg_temp.events(p_label text, p_action text) returns integer language sql as $$
  select count(*)::integer from public.portal_events where share_id = pg_temp.sid(p_label) and action = p_action $$;
create function pg_temp.last_event(p_label text) returns text language sql as $$
  select action || ' ' || previous_status || '>' || resulting_status || coalesce(': ' || comment, '')
  from public.portal_events where share_id = pg_temp.sid(p_label) order by sequence desc limit 1 $$;
create function pg_temp.finding(p_number text) returns uuid language sql as $$ select id from public.findings where finding_number = p_number $$;
create function pg_temp.entry(p_number text) returns uuid language sql as $$ select id from public.project_register_entries where entry_number = p_number $$;
create function pg_temp.action(p_number text) returns uuid language sql as $$ select id from public.actions where action_number = p_number $$;
create function pg_temp.hse(p_number text) returns uuid language sql as $$ select id from public.hse_events where event_number = p_number $$;

grant execute on function pg_temp.sid(text) to authenticated;

insert into public.findings (organization_id, project_id, building_id, finding_number, finding_type, title, description, severity, priority, status, created_by, idempotency_key)
select organization_id, project_id, building_id, number, 'deficiency', 'Finding ' || number, 'Description', 'medium', 'normal', 'open', pg_temp.person('b1'), 'flow70-' || number
from ids, unnest(array['FND-70-1', 'FND-70-2', 'FND-70-3', 'FND-70-4', 'FND-70-5', 'FND-70-6']) number;
insert into public.hse_events (organization_id, project_id, building_id, event_number, event_type, title, description, severity, confidential, occurred_at, idempotency_key, created_by)
select organization_id, project_id, building_id, event.number, 'near_miss', event.number, 'Text', 'medium', event.confidential, now(), 'flow70-' || event.number, pg_temp.person('b1')
from ids, (values ('HSE-70-1', false), ('HSE-70-2', false), ('HSE-70-3', true)) event(number, confidential);
insert into public.actions (organization_id, project_id, building_id, action_number, title, source_type, source_id, idempotency_key, created_by)
select organization_id, project_id, building_id, line.number, 'Action ' || line.number, line.source_type, line.source_id, 'flow70-' || line.number, pg_temp.person('b1')
from ids, (values ('ACT-70-1', 'manual', null::uuid), ('ACT-70-2', 'hse', pg_temp.hse('HSE-70-3')), ('ACT-70-3', 'manual', null)) line(number, source_type, source_id);
insert into public.project_register_entries (organization_id, project_id, building_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
select organization_id, project_id, building_id, line.register_type, line.number, 'Entry ' || line.number, 'open', line.details::jsonb, pg_temp.person('b1'), 'flow70-' || line.number
from ids, (values
  ('change_order', 'CO-70-1', '{"spec":{"cost_currency":"SRD","cost_impact":"81357","approval_status":"Pending PM Approval"}}'),
  ('change_order', 'CO-70-2', '{}'), ('change_order', 'CO-70-3', '{}'),
  ('agreement', 'AGR-70-1', '{}'), ('agreement', 'AGR-70-2', '{}'),
  ('delay_report', 'PDR-70-1', '{}'), ('technical_instruction', 'TI-70-1', '{}')) line(register_type, number, details);

-- 1. Every message is told, and one event reaches a person once.
select pg_temp.act('b1');
select pg_temp.share('msg', 'contractor', 'finding', pg_temp.finding('FND-70-1'), 'implement');
select pg_temp.act('c1');
select pg_temp.answer('msg', 'comment', 'First question');
select pg_temp.answer('msg', 'comment', 'Second question');
select is(pg_temp.told('msg', 'b1', 'Portal comment: '), 2, 'two comments in the same status are two notifications');
select is(pg_temp.state('msg'), 'assigned', 'a comment on work to be done does not move the turn');
select pg_temp.act('b1');
select pg_temp.review('msg', 'comment', 'First answer');
select pg_temp.review('msg', 'comment', 'Second answer');
select is(pg_temp.told('msg', 'c1', 'Portal update'), 2, 'both answers of CODECO are told to the contractor');
select is(pg_temp.told('msg', 'c2', 'Portal update'), 2, 'and to a colleague, once each');
select app_private.notify_portal_party(share, 'Portal update again', 'Again', 'system') from public.portal_shares share where share.id = pg_temp.sid('msg');
select app_private.notify_user(share, pg_temp.person('b2'), 'Portal update', 'Again') from public.portal_shares share, generate_series(1, 2) where share.id = pg_temp.sid('msg');
select is(pg_temp.told('msg', 'c1'), 3, 'the same event does not notify the portal party twice');
select is(pg_temp.told('msg', 'b2'), 1, 'nor a CODECO user');

-- 2. The turn moves.
select pg_temp.share('talk', 'client', 'finding', pg_temp.finding('FND-70-1'), 'comment');
select pg_temp.share('look', 'client', 'finding', pg_temp.finding('FND-70-2'), 'review');
select pg_temp.share('say', 'contractor', 'finding', pg_temp.finding('FND-70-2'), 'comment');
select pg_temp.share('ask', 'client', 'finding', pg_temp.finding('FND-70-3'), 'approve');
select pg_temp.act('d1');
select is(pg_temp.answer('talk', 'comment', 'Looks fine'), 'responded', 'a client comment that was asked for is the answer');
select is(pg_temp.answer('look', 'comment', 'Looks fine'), 'responded', 'also when a review was asked');
select is(pg_temp.answer('ask', 'comment', 'I will look tomorrow'), 'assigned', 'a comment is not a decision on an approval');
select pg_temp.act('c1');
select is(pg_temp.answer('say', 'comment', 'Understood'), 'responded', 'a contractor comment that was asked for is the answer too');
select pg_temp.act('d1');
select is(pg_temp.answer('ask', 'request_clarification', 'Which floor?'), 'clarification_requested', 'the client asks a question');
select pg_temp.act('b1');
select is(pg_temp.review('ask', 'comment', 'The second floor'), 'assigned', 'the answer of CODECO gives the turn back to the client');
select is(pg_temp.last_event('ask'), 'comment clarification_requested>assigned: The second floor', 'the history carries the answer and both states');
select is(pg_temp.told('ask', 'd1', 'Portal update'), 1, 'and the client is told once');
select is(pg_temp.review('look', 'comment', 'Thank you, noted'), 'assigned', 'an answer to a comment that was asked for gives the turn back too');
select is(pg_temp.review('look', 'comment', 'One more thing'), 'assigned', 'and a second message leaves it there');

-- 3. A signature is told to whoever asked for it.
select pg_temp.share('sign', 'contractor', 'register_entry', pg_temp.entry('AGR-70-1'), 'sign');
select pg_temp.share('unsigned', 'contractor', 'register_entry', pg_temp.entry('AGR-70-2'), 'sign');
select pg_temp.act('c1');
select public.sign_in_portal(pg_temp.sid('sign'), 'data:image/png;base64,' || repeat('A', 60));
select is(pg_temp.told('sign', 'b1', 'Portal sign: Shared sign'), 1, 'the signature is told to the person who asked for it');

-- 4. The sharer has left the project: the project manager hears it.
select set_config('request.jwt.claims', '{}', true);
update public.project_memberships set status = 'revoked' where user_id = pg_temp.person('b1');
select pg_temp.act('c1');
select pg_temp.answer('msg', 'comment', 'Third question');
select is(pg_temp.told('msg', 'b1', 'Portal comment: '), 2, 'a person who left the project is not told');
select is(pg_temp.told('msg', 'b2', 'Portal comment: '), 1, 'the project manager is told instead');
select set_config('request.jwt.claims', '{}', true);
update public.project_memberships set status = 'active' where user_id = pg_temp.person('b1');
select pg_temp.act('c1');
select pg_temp.answer('msg', 'comment', 'Fourth question');
select is(pg_temp.told('msg', 'b1', 'Portal comment: '), 3, 'an active sharer is told as before');
select is(pg_temp.told('msg', 'b2', 'Portal comment: '), 1, 'and then the project manager is not');

-- 5. Work sent back on CODECO's own screens: one event with the reason, one notification.
select pg_temp.act('b1');
select pg_temp.share('fix', 'contractor', 'finding', pg_temp.finding('FND-70-4'), 'implement');
select pg_temp.act('c1');
select pg_temp.answer('fix', 'mark_complete', 'Done');
select pg_temp.act('b2');
update public.findings set status = 'reopened', status_reason = 'The joint is still open' where id = pg_temp.finding('FND-70-4');
select is(pg_temp.state('fix'), 'returned', 'a reopened finding returns the contractor''s item');
select is(pg_temp.last_event('fix'), 'return submitted_for_verification>returned: The joint is still open', 'with the reason and both states in the history');
select is(pg_temp.told('fix', 'c1', 'Portal update'), 1, 'and the contractor is told once');
select pg_temp.act('c1');
select pg_temp.answer('fix', 'mark_complete', 'Closed the joint');
select pg_temp.act('b1');
select pg_temp.review('fix', 'return', 'Clean it as well');
select is((select status from public.findings where id = pg_temp.finding('FND-70-4')), 'reopened', 'a return in the portal reopens the finding');
select is(pg_temp.events('fix', 'return'), 2, 'and is written once, not twice');
select is(pg_temp.told('fix', 'c1', 'Portal update'), 2, 'and told once');

-- The same through Rapid Verify, for a finding: also when the same reason is given twice.
select pg_temp.share('seal', 'contractor', 'finding', pg_temp.finding('FND-70-6'), 'implement');
select pg_temp.act('c1');
select pg_temp.answer('seal', 'mark_complete', 'Done');
select pg_temp.act('b2');
select pg_temp.verify('finding', pg_temp.finding('FND-70-6'), 'fail', 'The seal is loose');
select is(pg_temp.last_event('seal'), 'return submitted_for_verification>returned: The seal is loose', 'a failed verification of a finding returns the item with its comment');
select is(pg_temp.events('seal', 'return') || ' ' || pg_temp.told('seal', 'c1', 'Portal update'), '1 1', 'in one event and one notification');
select pg_temp.act('c1');
select pg_temp.answer('seal', 'mark_complete', 'Fixed');
select pg_temp.act('b2');
select pg_temp.verify('finding', pg_temp.finding('FND-70-6'), 'fail', 'The seal is loose');
select is(pg_temp.last_event('seal'), 'return submitted_for_verification>returned: The seal is loose', 'the same comment a second time is not lost');
select pg_temp.act('c1');
select pg_temp.answer('seal', 'mark_complete', 'Fixed again');
select pg_temp.act('b2');
select pg_temp.verify('finding', pg_temp.finding('FND-70-6'), 'pass', null);
select is(pg_temp.state('seal') || ' ' || pg_temp.events('seal', 'close') || ' ' || pg_temp.told('seal', 'c1', 'Portal item closed') || ' ' || pg_temp.told('seal', 'c1', 'Portal update'),
  'closed 1 1 2', 'a pass without a comment closes the item in one event and one notification');

-- And for an action.
select pg_temp.act('b1');
select pg_temp.share('paint', 'contractor', 'action', pg_temp.action('ACT-70-3'), 'implement');
select pg_temp.share('paint_k', 'client', 'action', pg_temp.action('ACT-70-3'), 'comment');
select pg_temp.act('d1');
select pg_temp.answer('paint_k', 'comment', 'Which colour?');
select pg_temp.act('c1');
select pg_temp.answer('paint', 'mark_complete', 'Painted');
select pg_temp.act('b2');
select pg_temp.verify('action', pg_temp.action('ACT-70-3'), 'fail', 'The second coat is missing');
select is(pg_temp.last_event('paint'), 'return submitted_for_verification>returned: The second coat is missing', 'a failed verification of an action returns the item with its comment');
select is(pg_temp.events('paint', 'return') || ' ' || pg_temp.told('paint', 'c1', 'Portal update'), '1 1', 'in one event and one notification');
select is(pg_temp.state('paint_k') || ' ' || pg_temp.events('paint_k', 'return'), 'responded 0', 'the client''s item is not returned and does not get the reason');
select pg_temp.act('c1');
select pg_temp.answer('paint', 'mark_complete', 'Second coat done');
select pg_temp.act('b2');
update public.actions set status = 'in_progress' where id = pg_temp.action('ACT-70-3');
select is(pg_temp.last_event('paint'), 'return submitted_for_verification>returned: The work was sent back for another round.', 'without a comment the fixed sentence stays, also after an earlier verification');
select pg_temp.act('c1');
select pg_temp.answer('paint', 'mark_complete', 'Third coat done');
select pg_temp.act('b2');
select pg_temp.verify('action', pg_temp.action('ACT-70-3'), 'pass', null);
select is(pg_temp.state('paint') || ' ' || pg_temp.events('paint', 'close') || ' ' || pg_temp.told('paint', 'c1', 'Portal item closed') || ' ' || pg_temp.told('paint', 'c1', 'Portal update'),
  'closed 1 1 2', 'a passed action closes the item in one event and one notification');

-- 6. Closing reaches the portals; a client who still has to approve keeps the item.
select pg_temp.act('b1');
select pg_temp.share('work', 'contractor', 'finding', pg_temp.finding('FND-70-3'), 'implement');
select pg_temp.act('b2');
update public.findings set status = 'ready_for_verification' where id in (pg_temp.finding('FND-70-1'), pg_temp.finding('FND-70-3'));
update public.findings set status = 'closed' where id in (pg_temp.finding('FND-70-1'), pg_temp.finding('FND-70-3'));
select is(pg_temp.state('msg') || ' ' || pg_temp.state('talk') || ' ' || pg_temp.state('work'), 'closed closed closed', 'closing a finding closes its portal items');
select is(pg_temp.told('work', 'c1', 'Portal item closed'), 1, 'the contractor is told that it is finished');
select is(pg_temp.told('talk', 'd1', 'Portal item closed'), 1, 'and the client');
select is(pg_temp.state('ask'), 'assigned', 'an undecided client approval stays open');
select is(pg_temp.told('ask', 'd1', 'Portal item closed'), 0, 'and is not reported as finished');
select pg_temp.act('b1');
select pg_temp.share('act_c', 'contractor', 'action', pg_temp.action('ACT-70-1'), 'implement');
select pg_temp.share('act_k', 'client', 'action', pg_temp.action('ACT-70-1'), 'approve');
select pg_temp.act('b2');
update public.actions set status = 'in_progress' where id = pg_temp.action('ACT-70-1');
update public.actions set status = 'ready_for_verification' where id = pg_temp.action('ACT-70-1');
update public.actions set status = 'verified', closed_at = now(), closure_reason = 'Verified on site' where id = pg_temp.action('ACT-70-1');
select is(pg_temp.state('act_c'), 'closed', 'a verified action closes the contractor''s item');
select is(pg_temp.state('act_k'), 'assigned', 'the client still decides on the action');

-- 7. Change orders and other register entries.
select pg_temp.act('b1');
select pg_temp.share('co1_c', 'contractor', 'register_entry', pg_temp.entry('CO-70-1'), 'implement');
select pg_temp.share('co1_k', 'client', 'register_entry', pg_temp.entry('CO-70-1'), 'approve');
select pg_temp.share('co2_c', 'contractor', 'register_entry', pg_temp.entry('CO-70-2'), 'implement');
select pg_temp.share('co2_k', 'client', 'register_entry', pg_temp.entry('CO-70-2'), 'approve');
select pg_temp.share('co3_c', 'contractor', 'register_entry', pg_temp.entry('CO-70-3'), 'implement');
select pg_temp.share('delay', 'contractor', 'register_entry', pg_temp.entry('PDR-70-1'), 'propose');
select pg_temp.share('instruction', 'contractor', 'register_entry', pg_temp.entry('TI-70-1'), 'implement');
select pg_temp.act('d1');
select pg_temp.answer('co1_k', 'approve', null);
select is(pg_temp.told('co1_k', 'b1', 'Portal approve: '), 1, 'the client''s approval is told to the sharer');
select is(pg_temp.told('co1_k', 'b2', 'Portal approve: '), 1, 'and to the project manager');
select is((select status from public.project_register_entries where id = pg_temp.entry('CO-70-1')), 'open', 'it does not approve the change order itself');
select pg_temp.act('b2');
update public.project_register_entries set status = 'approved' where id = pg_temp.entry('CO-70-1');
update public.project_register_entries set status = 'rejected' where id = pg_temp.entry('CO-70-2');
update public.project_register_entries set status = 'cancelled' where id in (pg_temp.entry('CO-70-3'), pg_temp.entry('AGR-70-2'));
update public.project_register_entries set status = 'closed' where id in (pg_temp.entry('PDR-70-1'), pg_temp.entry('TI-70-1'));
select is(pg_temp.last_event('co1_c'), 'approve assigned>assigned: CODECO approved this record.', 'the contractor''s history shows the approval and the work stays open');
select is(pg_temp.told('co1_c', 'c1', 'Portal approve: '), 1, 'the contractor is told of the approval');
select is(pg_temp.told('co2_c', 'c1', 'Portal reject: '), 1, 'and of a rejection');
select is(pg_temp.state('co2_c'), 'assigned', 'a rejected change order can still be answered');
select is(pg_temp.state('co2_k'), 'closed', 'the client can no longer approve a rejected change order');
select is(pg_temp.state('co1_k'), 'approved', 'a decision the client gave stays');
select is(pg_temp.state('co3_c') || ' ' || pg_temp.told('co3_c', 'c1', 'Portal item cancelled'), 'closed 1', 'a cancelled change order closes the contractor''s item and says so');
select is(pg_temp.state('delay') || ' ' || pg_temp.state('instruction'), 'closed closed', 'a closed delay report and technical instruction close the contractor''s item');
select is(pg_temp.told('instruction', 'c1', 'Portal item closed'), 1, 'and the contractor is told');
select is(pg_temp.state('unsigned'), 'assigned', 'an item that still waits for a signature stays open');
select is((select count(*) from public.notifications where source_type = 'portal_share' and (title || body) like '%81357%'), 0::bigint, 'no amount in a notification');
select is((select count(*) from public.portal_events where coalesce(comment, '') || payload::text like '%81357%'), 0::bigint, 'nor in the portal history');

-- 8. A withdrawal is told in neutral words.
select pg_temp.act('b1');
select pg_temp.share('mistake', 'contractor', 'finding', pg_temp.finding('FND-70-5'), 'implement');
select pg_temp.review('mistake', 'withdraw', 'Wrong company');
select is(pg_temp.told('mistake', 'c1', 'Portal item withdrawn'), 1, 'a withdrawal is told');
select is((select body from public.notifications where source_id = pg_temp.sid('mistake') and recipient_user_id = pg_temp.person('c1') and title like 'Portal item withdrawn%'),
  'This item is no longer available in the portal.', 'without the reason');

-- 9. HSE records and inspections.
select pg_temp.share('hse_k', 'client', 'hse', pg_temp.hse('HSE-70-1'), 'information');
select pg_temp.share('hse_sign', 'client', 'hse', pg_temp.hse('HSE-70-2'), 'sign');
select pg_temp.act('a1');
create temporary table planned on commit drop as
select (public.plan_project_inspection((select project_id from ids), (select building_id from ids), (select template_id from ids),
  'Flow inspection', '2027-05-01T12:00:00Z', pg_temp.person('b1'), 'flow70-inspection-1')).id as id;
select pg_temp.act('b1');
select pg_temp.share('insp_k', 'client', 'inspection', (select id from planned), 'information');
select pg_temp.act('b2');
update public.hse_events set status = 'closed', closed_at = now(), closure_reason = 'Measures checked' where id in (pg_temp.hse('HSE-70-1'), pg_temp.hse('HSE-70-2'));
update public.inspections set status = 'in_progress' where id = (select id from planned);
update public.inspections set status = 'passed', completed_at = now() where id = (select id from planned);
select is(pg_temp.state('hse_k') || ' ' || pg_temp.told('hse_k', 'd1', 'Portal item closed'), 'closed 1', 'a closed HSE record closes the client''s item and says so');
select is(pg_temp.state('hse_sign'), 'assigned', 'a client signature that is still asked stays open');
select is(pg_temp.state('insp_k') || ' ' || pg_temp.told('insp_k', 'd1', 'Portal item closed'), 'closed 1', 'a passed inspection does the same');

-- 10. Nobody is told about something that party cannot open.
select pg_temp.act('b1');
select pg_temp.share('secret_c', 'contractor', 'action', pg_temp.action('ACT-70-2'), 'implement');
select pg_temp.share('secret_k', 'client', 'action', pg_temp.action('ACT-70-2'), 'information');
select is(pg_temp.told('secret_k', 'd1'), 0, 'the client is not told about an action from a confidential HSE record');
select is(pg_temp.told('secret_c', 'c1'), 1, 'the contractor who owns it is');
update public.portal_shares set due_at = now() - interval '1 day' where id in (pg_temp.sid('secret_c'), pg_temp.sid('secret_k'));
select app_private.refresh_portal_notifications((select project_id from ids));
select is(pg_temp.told('secret_k', 'd1') || ' ' || pg_temp.told('secret_c', 'c1', 'Portal item overdue'), '0 1', 'the reminders follow the same rule');
create temporary table share_total on commit drop as select count(*) as total from public.portal_shares;
grant select on share_total to authenticated;
select pg_temp.act('d1');
set local role authenticated;
select is((select count(*) from public.notifications notice where notice.source_type = 'portal_share'
  and not exists (select 1 from public.portal_shares share where share.id = notice.source_id)), 0::bigint, 'the client can open everything it was told about');
reset role;
select pg_temp.act('c1');
set local role authenticated;
select is((select count(*) from public.notifications notice where notice.source_type = 'portal_share' and notice.source_id <> pg_temp.sid('mistake')
  and not exists (select 1 from public.portal_shares share where share.id = notice.source_id)), 0::bigint, 'so can the contractor, apart from what was withdrawn');
reset role;
select pg_temp.act('b2');
set local role authenticated;
select is((select count(*) from public.portal_shares), (select total from share_total), 'an internal user still sees every item');
reset role;

-- A report that was issued to the client and is withdrawn afterwards.
select set_config('request.jwt.claims', '{}', true);
insert into public.files (id, organization_id, project_id, original_name, mime_type, size_bytes, status, category, storage_object_key, sha256, created_by)
select '00000000-0000-0000-0000-000000007099', organization_id, project_id, 'weekly-70.pdf', 'application/pdf', 10, 'available', 'document', 'test/weekly-70.pdf', repeat('a', 64), pg_temp.person('b1') from ids;
select pg_temp.act('b1');
insert into shares select 'report', public.share_to_portal((select project_id from ids), 'client',
  (select party.id from public.parties party where party.project_id = (select project_id from ids) and party.code = 'CL'),
  'publication', '00000000-0000-0000-0000-000000007099', 'Weekly report 70', null, 'information', 'normal', null, '{}'::uuid[], null, 'weekly', current_date, current_date);
insert into public.report_issues (id, organization_id, project_id, report_type, report_key, period_start, period_end, version, title, issued_by, docx_file_id, pdf_file_id, docx_sha256, pdf_sha256, portal_share_id)
select '00000000-0000-0000-0000-000000007098', organization_id, project_id, 'weekly', 'flow70', current_date, current_date, 1, 'Weekly report 70', pg_temp.person('b1'),
  '00000000-0000-0000-0000-000000007099', '00000000-0000-0000-0000-000000007099', repeat('a', 64), repeat('a', 64), pg_temp.sid('report') from ids;
select pg_temp.act('d1');
select is(pg_temp.answer('report', 'acknowledge', null), 'published', 'a report stays published after the client acknowledged it');
select pg_temp.act('b1');
select public.withdraw_report_issue('00000000-0000-0000-0000-000000007098', 'Wrong week');
select is((select status from public.report_issues where id = '00000000-0000-0000-0000-000000007098') || ' ' || pg_temp.state('report'), 'withdrawn withdrawn', 'a withdrawn report leaves the client portal');
select is(pg_temp.told('report', 'd1', 'Portal item withdrawn'), 1, 'and the client is told once');
select pg_temp.act('d1');
set local role authenticated;
select is((select count(*) from public.portal_shares where id = pg_temp.sid('report')), 0::bigint, 'the client can no longer open it');
reset role;

-- An administrator of the company who is no member of the project is still told personally.
select set_config('request.jwt.claims', '{}', true);
update public.project_memberships set status = 'revoked' where user_id = pg_temp.person('a1');
select is((select array_agg(recipient) from app_private.portal_answer_recipients((select project_id from ids), pg_temp.person('a1')) recipient),
  array[pg_temp.person('a1')], 'a company administrator without a project membership stays the one who is told');

select * from finish();
rollback;
