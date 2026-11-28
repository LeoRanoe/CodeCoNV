begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5 · Excel v5.0 Issue rows 13 / 13.1 and Project Delay Report row 10: the responsible party is an active company of the
-- project's own register; the person is at most 100 characters; a delay may be Weather / Shared / Undetermined.
select plan(9);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000059a1', 'authenticated', 'authenticated', 'admin59@example.test', now(), now());
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000059a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Company Org 59', 'company-org-59', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'company-org-59'),
  'CR-59', 'Company register', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
select public.create_project_workspace((select id from public.organizations where slug = 'company-org-59'),
  'CR-60', 'Other project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id,
  (select other.id from public.projects other where other.code = 'CR-60') as other_project_id
from public.projects project where project.code = 'CR-59';
grant select on ids to authenticated;
insert into public.parties (organization_id, project_id, code, name, party_type, created_by, active)
select organization_id, project_id, 'BW', 'Bouwbedrijf West NV', 'contractor', '00000000-0000-0000-0000-0000000059a1'::uuid, true from ids
union all select organization_id, project_id, 'OLD', 'Oud Bedrijf NV', 'subcontractor', '00000000-0000-0000-0000-0000000059a1'::uuid, false from ids
union all select organization_id, other_project_id, 'XP', 'Ander Project NV', 'contractor', '00000000-0000-0000-0000-0000000059a1'::uuid, true from ids;

create function pg_temp.issue(p_number text, p_extra jsonb) returns void language sql as $f$
  insert into public.findings (organization_id, project_id, building_id, finding_number, finding_type, title, description, severity, priority, status, created_by, idempotency_key, issue_management)
  select organization_id, project_id, building_id, p_number, 'deficiency', 'Loose rebar', 'Loose rebar at grid 4', 'medium', 'normal', 'open',
    '00000000-0000-0000-0000-0000000059a1', lower(p_number),
    jsonb_build_object('spec', jsonb_build_object('_rules', '1', 'exact_location', 'Level 1, grid B-C / 2-3', 'identified_at', '2026-11-23T08:00', 'issue_type', 'Quality', 'issue_category', 'Workmanship',
      'priority', 'Medium', 'corrective_action', 'Fix rebar', 'target_date', '2026-11-30') || p_extra) from ids;
$f$;
create function pg_temp.delay(p_number text, p_extra jsonb) returns void language sql as $f$
  insert into public.project_register_entries (organization_id, project_id, building_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
  select organization_id, project_id, building_id, 'delay_report', p_number, p_number, 'open',
    jsonb_build_object('spec', jsonb_build_object('_rules', '1', 'exact_location', 'Level 1, grid B-C / 2-3', 'delay_start_at', '2026-11-23T08:00', 'affected_activity_text', 'Slab pour level 2',
      'delay_cause_type', 'Labour', 'delay_cause_category', 'Insufficient Manpower', 'detailed_cause', 'Crew short by six', 'delay_duration', '4',
      'duration_unit', 'Hours', 'duration_basis', 'Actual', 'critical_path', 'No', 'recovery_action', 'Extra crew tomorrow', 'action_owner', 'Ada Admin') || p_extra),
    '00000000-0000-0000-0000-0000000059a1', lower(p_number) from ids;
$f$;
create function pg_temp.party(p_code text) returns text language sql as $f$ select 'party:' || id from public.parties where code = p_code $f$;
grant execute on function pg_temp.issue(text, jsonb), pg_temp.delay(text, jsonb), pg_temp.party(text) to authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000059a1","role":"authenticated"}';
set local role authenticated;

select lives_ok(format($$select pg_temp.issue('ISS-59-1', jsonb_build_object('responsible_party', 'Bouwbedrijf West NV', 'responsible_party_ref', %L, 'responsible_person', 'J. Pinas'))$$, pg_temp.party('BW')),
  'an active company of the project register is the responsible party, with a named person');
select throws_ok($$select pg_temp.issue('ISS-59-2', '{"responsible_party":"Bouwbedrijf West NV"}'::jsonb)$$,
  '22023', null, 'a company name without its register entry is refused (no free-text company names)');
select throws_ok(format($$select pg_temp.issue('ISS-59-3', jsonb_build_object('responsible_party', 'Oud Bedrijf NV', 'responsible_party_ref', %L))$$, pg_temp.party('OLD')),
  '22023', null, 'an inactive company is refused');
select throws_ok(format($$select pg_temp.issue('ISS-59-4', jsonb_build_object('responsible_party', 'Ander Project NV', 'responsible_party_ref', %L))$$, pg_temp.party('XP')),
  '22023', null, 'a company of another project is refused');
select throws_ok(format($$select pg_temp.issue('ISS-59-5', jsonb_build_object('responsible_party', 'Bouwbedrijf West NV', 'responsible_party_ref', %L, 'responsible_person', repeat('x', 101)))$$, pg_temp.party('BW')),
  '22023', 'The form cannot be saved: Responsible person is at most 100 characters', 'the responsible person is at most 100 characters');

-- Project Delay Report row 10: the same register, or one of the sheet's answers for a cause nobody is to blame for yet.
select lives_ok($$select pg_temp.delay('PDR-59-1', '{"responsible_party":"Weather"}'::jsonb)$$,
  'a delay can be put down to the weather');
select lives_ok(format($$select pg_temp.delay('PDR-59-2', jsonb_build_object('responsible_party', 'Bouwbedrijf West NV', 'responsible_party_ref', %L))$$, pg_temp.party('BW')),
  'a delay can name a company of the register');
select throws_ok($$select pg_temp.delay('PDR-59-3', '{"responsible_party":"Main Contractor"}'::jsonb)$$,
  '22023', null, 'a delay cannot name a typed company');

-- A record of an earlier release keeps its stored value while another field is edited.
reset role;
set local request.jwt.claims = '{}';
select pg_temp.issue('ISS-59-6', '{"responsible_party":"Main Contractor"}'::jsonb);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000059a1","role":"authenticated"}';
set local role authenticated;
select lives_ok($$update public.findings set issue_management = jsonb_set(issue_management, '{spec,corrective_action}', '"Fix rebar today"') where finding_number = 'ISS-59-6'$$,
  'an older record keeps its responsible party when another field is edited');

select * from finish();
rollback;
