begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5-07 · Excel `Change Order` rows 14 and 16, profile CHANGE-APPROVAL-SUPERVISION: the approval status is
-- set by the workflow (Pending PM Approval after submit, Returned / Approved by the Project Manager) and the
-- time unit is Calendar Days or Working Days.
select plan(9);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000049a1', 'authenticated', 'authenticated', 'admin49@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000049b1', 'authenticated', 'authenticated', 'super49@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000049b2', 'authenticated', 'authenticated', 'pm49@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000049c1', 'authenticated', 'authenticated', 'cont49@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000049b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000049b2', 'Pia Manager'),
  ('00000000-0000-0000-0000-0000000049c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000049a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Forty-Nine', 'co-org-49', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'co-org-49'),
  'CO-49', 'Dialog project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'CO-49';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000049a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000049c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000049b1'::uuid), ('00000000-0000-0000-0000-0000000049b2'::uuid), ('00000000-0000-0000-0000-0000000049c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id
    when '00000000-0000-0000-0000-0000000049b1' then 'supervisor'
    when '00000000-0000-0000-0000-0000000049b2' then 'project_manager'
    else 'contractor_representative' end
where membership.project_id = (select project_id from ids);

insert into public.project_register_entries (organization_id, project_id, building_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
select organization_id, project_id, building_id, 'change_order', 'CO-49-1', 'Bigger footing', 'open', '{"spec":{"exact_location":"Level 1, grid B-C / 2-3","request_date":"2026-11-27","change_type":"Scope Change","change_category":"Addition of Work","change_reason":"Client Request","originator":"Sam Supervisor","cost_currency":"SRD","cost_impact":"800","time_impact":"2","time_impact_unit":"Working Days","approval_status":"Draft","instruction_to_proceed":"Not Issued"}}'::jsonb, '00000000-0000-0000-0000-0000000049b1'::uuid, 'co49-first' from ids
union all
select organization_id, project_id, building_id, 'change_order', 'CO-49-2', 'Night shifts', 'open', '{"spec":{"exact_location":"Level 1, grid B-C / 2-3","request_date":"2026-11-27","change_type":"Scope Change","change_category":"Addition of Work","change_reason":"Client Request","originator":"Sam Supervisor","cost_currency":"SRD","cost_impact":"800","time_impact":"2","time_impact_unit":"Hours","approval_status":"Draft","instruction_to_proceed":"Not Issued"}}'::jsonb, '00000000-0000-0000-0000-0000000049b1'::uuid, 'co49-second' from ids;

create function pg_temp.co(p_number text) returns uuid language sql as $$ select id from public.project_register_entries where entry_number = p_number $$;
create function pg_temp.co_status(p_number text) returns text language sql as $$ select details #>> '{spec,approval_status}' from public.project_register_entries where entry_number = p_number $$;
grant execute on function pg_temp.co(text), pg_temp.co_status(text) to authenticated;

-- Supervision submits: the approval status is Pending PM Approval, not a value the form chose.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000049b1","role":"authenticated"}';
set local role authenticated;
select public.record_signoff_action((select project_id from ids), 'register_entry', pg_temp.co('CO-49-1'), 'CHANGE-APPROVAL', 1, 'submit', 'Supervision');
select is(pg_temp.co_status('CO-49-1'), 'Pending PM Approval', 'a submitted change order waits for the Project Manager');
-- Row 14: Hours is no longer a Change Order time unit; the submission is refused.
select throws_like(
  $$select public.record_signoff_action((select project_id from ids), 'register_entry', pg_temp.co('CO-49-2'), 'CHANGE-APPROVAL', 1, 'submit', 'Supervision')$$,
  '%Time unit%', 'a change order in Hours is not submitted'
);
select is(pg_temp.co_status('CO-49-2'), 'Draft', 'the refused change order keeps its stored values');
reset role;

-- The Project Manager returns it with a reason: Returned.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000049b2","role":"authenticated"}';
set local role authenticated;
select public.record_signoff_action((select project_id from ids), 'register_entry', pg_temp.co('CO-49-1'), 'CHANGE-APPROVAL', 3, 'return', 'Project Manager', 'account', null, null, null, null, 'Split the drainage cost', null, 'Sam Supervisor');
select is(pg_temp.co_status('CO-49-1'), 'Returned', 'the Project Manager''s return sets Returned');
reset role;

-- Supervision revises and resubmits: Pending PM Approval again, in round 2.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000049b1","role":"authenticated"}';
set local role authenticated;
select public.record_signoff_action((select project_id from ids), 'register_entry', pg_temp.co('CO-49-1'), 'CHANGE-APPROVAL', 4, 'resubmit', 'Supervision');
select is(pg_temp.co_status('CO-49-1'), 'Pending PM Approval', 'a resubmission waits for the Project Manager again');
-- The author does not approve their own change order.
select throws_ok(
  $$select public.record_signoff_action((select project_id from ids), 'register_entry', pg_temp.co('CO-49-1'), 'CHANGE-APPROVAL', 3, 'approve', 'Project Manager', 'account', null, null, null, null, null, null, null, null, null, '{"approved_amount":"800","approved_days":"2"}'::jsonb)$$,
  '42501', null, 'the author cannot approve their own change order'
);
reset role;

-- Another Project Manager approves: Approved, with who and when from the database.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000049b2","role":"authenticated"}';
set local role authenticated;
select public.record_signoff_action((select project_id from ids), 'register_entry', pg_temp.co('CO-49-1'), 'CHANGE-APPROVAL', 3, 'approve', 'Project Manager', 'account', null, null, null, null, null, null, null, null, null, '{"approved_amount":"750","approved_days":"1"}'::jsonb);
reset role;
select is(pg_temp.co_status('CO-49-1'), 'Approved', 'the Project Manager''s approval sets Approved');
select is((select (details #>> '{spec,approved_by}') || '|' || (details #>> '{spec,approved_amount}') || '|' || (details #>> '{spec,cost_impact}') from public.project_register_entries where entry_number = 'CO-49-1'),
  'Pia Manager|750|800', 'the approved amount is kept apart from the requested cost impact');
select is((select string_agg(new_status, ' > ' order by sequence_number) from public.record_signoff_events where record_id = pg_temp.co('CO-49-1')),
  'Submitted > Returned for Correction > Resubmitted > Approved', 'every step stays in the sign-off log');

select * from finish();
rollback;
