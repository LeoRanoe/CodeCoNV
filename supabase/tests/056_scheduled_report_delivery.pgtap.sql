begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5-09 · Word §11.1/§14/§17.5: a due schedule makes one run, delivers to recipients with access only, is built with the
-- recipient's rights, is claimed once, retried after a failure and recorded per attempt.
select plan(14);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000056a1', 'authenticated', 'authenticated', 'admin56@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000056b1', 'authenticated', 'authenticated', 'super56@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000056b2', 'authenticated', 'authenticated', 'pm56@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000056c1', 'authenticated', 'authenticated', 'cont56@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000056b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000056b2', 'Pia Manager'),
  ('00000000-0000-0000-0000-0000000056c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000056a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Fifty-Six', 'rep-org-56', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'rep-org-56'),
  'REP56', 'Dialog project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'REP56';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000056a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000056c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000056b1'::uuid), ('00000000-0000-0000-0000-0000000056b2'::uuid), ('00000000-0000-0000-0000-0000000056c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id
    when '00000000-0000-0000-0000-0000000056b1' then 'supervisor'
    when '00000000-0000-0000-0000-0000000056b2' then 'project_manager'
    else 'contractor_representative' end
where membership.project_id = (select project_id from ids);

-- A schedule every working day at 18:00 for the supervisor, the Project Manager and the contractor representative.
insert into public.report_schedules (organization_id, project_id, name, frequency, run_time, recipient_user_ids, created_by)
select organization_id, project_id, 'Daily report', 'workdays', '18:00',
  array['00000000-0000-0000-0000-0000000056b1', '00000000-0000-0000-0000-0000000056b2', '00000000-0000-0000-0000-0000000056c1']::uuid[], '00000000-0000-0000-0000-0000000056a1'
from ids;
insert into public.hse_events (organization_id, project_id, building_id, event_type, event_number, title, description, severity, status, created_by, idempotency_key, occurred_at)
select organization_id, project_id, building_id, 'near_miss', 'INC-56-1', 'Dropped brick', 'From level 2', 'medium', 'open', '00000000-0000-0000-0000-0000000056b1'::uuid, 'rep56-inc-1', '2026-11-27 12:00-03' from ids;

-- Wednesday 27 November 2026, 17:59 and 18:05 in Paramaribo.
select is(public.run_due_report_schedules('2026-11-27 17:59-03'), 0, 'before 18:00 Paramaribo time nothing is due');
select is(public.run_due_report_schedules('2026-11-27 18:05-03'), 1, 'at 18:05 the schedule runs');
select is(public.run_due_report_schedules('2026-11-27 18:30-03'), 0, 'a second call for the same moment does not run it again');
select is((select count(*)::integer from public.report_schedule_runs), 1, 'one run for one due moment');
select is((select period_start || '|' || period_end from public.report_schedule_runs), '2026-11-27|2026-11-27', 'a daily run covers the due day');
select is((select string_agg(status, ',' order by status) from public.report_schedule_deliveries), 'pending,pending,skipped',
  'the portal account is skipped; the two internal members get the report');
select ok((select failure_reason from public.report_schedule_deliveries where recipient_user_id = '00000000-0000-0000-0000-0000000056c1') ~ 'no active access',
  'the skipped delivery says why');

-- The sender claims; a second claim at the same time gets nothing more.
select is((select count(*)::integer from public.claim_report_deliveries(10)), 2, 'the sender takes both open deliveries');
select is((select count(*)::integer from public.claim_report_deliveries(10)), 0, 'nothing is taken twice');

-- The report is built with the recipient's rights: the supervisor sees the incident.
select is(jsonb_array_length(public.scheduled_report_snapshot((select id from public.report_schedule_deliveries where recipient_user_id = '00000000-0000-0000-0000-0000000056b1')) #> '{snapshot,hse_events}'), 1,
  'the supervisor''s report holds the project''s incident');

-- A failed attempt is recorded and retried; the second attempt is sent.
select is((public.finish_report_delivery((select id from public.report_schedule_deliveries where recipient_user_id = '00000000-0000-0000-0000-0000000056b1'), false, 'SMTP timeout')).status, 'failed',
  'a failed attempt is recorded with its reason');
select is((select count(*)::integer from public.claim_report_deliveries(10)), 1, 'the failed delivery is taken again');
select is((public.finish_report_delivery((select id from public.report_schedule_deliveries where recipient_user_id = '00000000-0000-0000-0000-0000000056b1'), true, null, 'Daily report.xlsx', repeat('b', 64), 2048)).attempts, 2,
  'the second attempt is sent and counted');

-- Access revoked after the run was made: no report is built for that recipient.
update public.project_memberships set status = 'revoked' where user_id = '00000000-0000-0000-0000-0000000056b2';
select throws_ok($$select public.scheduled_report_snapshot((select id from public.report_schedule_deliveries where recipient_user_id = '00000000-0000-0000-0000-0000000056b2'))$$,
  '42501', null, 'a recipient whose access was revoked gets no report');

select * from finish();
rollback;
