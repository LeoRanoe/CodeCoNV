begin;
set local search_path = extensions, pgtap, public;

-- Isolation: only the first organization can be created without an administrator, so the file
-- starts from an empty tenant table; the rollback at the end puts any existing data back.
set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

select plan(14);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000067a1', 'authenticated', 'authenticated', 'result@example.test', now(), now());
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000067a1","role":"authenticated"}';
do $$
begin
  perform public.bootstrap_organization('CODECO Result', 'codeco-result', 'Rita Reviewer');
  perform public.create_project_workspace((select id from public.organizations where slug = 'codeco-result'), 'RES-001', 'Resultaat', 'Paramaribo', 'Opdrachtgever', 'HOOFD', 'Hoofdgebouw', 'Aannemer');
end;
$$;
reset role;

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id, building.id as building_id
from public.projects project join public.buildings building on building.project_id = project.id where project.code = 'RES-001';
grant select on ids to authenticated;

insert into public.checklist_templates (id, organization_id, project_id, module, code, name, created_by)
select '00000000-0000-0000-0000-0000000067c1', organization_id, project_id, 'inspection', 'T-67', 'Checklist', '00000000-0000-0000-0000-0000000067a1' from ids;
insert into public.inspections (id, organization_id, project_id, building_id, template_id, inspection_number, title, idempotency_key, created_by, status, spec)
select line.id::uuid, organization_id, project_id, building_id, '00000000-0000-0000-0000-0000000067c1', line.number, line.number, line.number, '00000000-0000-0000-0000-0000000067a1', line.status,
  '{"inspection_result":"Accepted","accepted_by":"Rita Reviewer","accepted_on":"2026-12-01","accepted_by_user_id":"00000000-0000-0000-0000-0000000067a1","discipline":"Preliminaries & Site Establishment"}'::jsonb
from ids, (values ('00000000-0000-0000-0000-0000000067d1', 'INS-67-1', 'passed'), ('00000000-0000-0000-0000-0000000067d2', 'INS-67-2', 'in_progress')) line(id, number, status);
insert into public.findings (id, organization_id, project_id, building_id, finding_number, finding_type, title, description, severity, priority, status, created_by, idempotency_key)
select line.id::uuid, organization_id, project_id, building_id, line.number, 'deficiency', 'Honeycombing', 'Column C4', 'high', 'high', line.status, '00000000-0000-0000-0000-0000000067a1', line.number
from ids, (values ('00000000-0000-0000-0000-0000000067e1', 'ISS-67-1', 'ready_for_verification'), ('00000000-0000-0000-0000-0000000067e2', 'ISS-67-2', 'open'),
  ('00000000-0000-0000-0000-0000000067e3', 'ISS-67-3', 'draft')) line(id, number, status);

set local role authenticated;
select throws_ok($$update public.inspections set spec = spec || '{"inspection_result":"Rejected"}' where id = '00000000-0000-0000-0000-0000000067d1'$$,
  '23514', 'A completed inspection keeps its result', 'the result of a completed inspection cannot be changed');
select throws_ok($$update public.inspections set spec = spec - 'inspection_result' where id = '00000000-0000-0000-0000-0000000067d1'$$,
  '23514', null, 'nor removed');
select lives_ok($$update public.inspections set spec = spec || '{"exact_location":"Grid B/2"}' where id = '00000000-0000-0000-0000-0000000067d1'$$,
  'the rest of the classification can still be put right');
select lives_ok($$update public.inspections set spec = spec || '{"inspection_result":"Rejected","findings":"Cover too small"}' where id = '00000000-0000-0000-0000-0000000067d2'$$,
  'an open inspection still takes another result');
-- The app sends the whole classification again, without the name the server recorded.
select lives_ok($$update public.inspections set spec = (spec - 'accepted_by') || '{"exact_location":"Grid C/3"}' where id = '00000000-0000-0000-0000-0000000067d1'$$,
  'saving the classification of a completed inspection again is not refused');
select is((select spec ->> 'accepted_by' from public.inspections where id = '00000000-0000-0000-0000-0000000067d1'), 'Rita Reviewer', 'and the recorded name stays');

do $$ begin perform public.ensure_day_report_for_record((select project_id from ids), '2026-12-01', 'prefix-test-1'); end $$;
select is((select report_number from public.day_reports where project_id = (select project_id from ids) and report_date = '2026-12-01'),
  'DR-20261201', 'a day report is numbered with the standard prefix');
update public.project_settings set report_prefix = 'WKB' where project_id = (select project_id from ids);
do $$ begin perform public.ensure_day_report_for_record((select project_id from ids), '2026-12-02', 'prefix-test-2'); end $$;
select is((select report_number from public.day_reports where project_id = (select project_id from ids) and report_date = '2026-12-02'),
  'WKB-20261202', 'or with the prefix from the project rules');

select lives_ok($$select public.record_signoff_action((select project_id from ids), 'finding', '00000000-0000-0000-0000-0000000067e1', 'ISSUE-CLOSEOUT', 3, 'verify', 'Supervision',
  p_details => '{"closure_note":"Repaired and measured"}'::jsonb)$$, 'an issue from the form is verified');
select is((select action || '|' || new_status || '|' || actor_name from public.record_signoff_events where record_id = '00000000-0000-0000-0000-0000000067e1'),
  'verify|Verified|Rita Reviewer', 'the verification is in the sign-off log, with who did it');
select is((select status from public.findings where id = '00000000-0000-0000-0000-0000000067e1'), 'closed', 'and the issue is closed');
select lives_ok($$select public.record_signoff_action((select project_id from ids), 'finding', '00000000-0000-0000-0000-0000000067e2', 'ISSUE-CLOSEOUT', 3, 'return', 'Supervision',
  p_comments => 'Not repaired yet', p_next_actor => 'Aannemer')$$, 'an issue can be returned the same way');
select throws_ok($$select public.record_signoff_action((select project_id from ids), 'finding', '00000000-0000-0000-0000-0000000067e3', 'ISSUE-CLOSEOUT', 3, 'verify', 'Supervision',
  p_details => '{"closure_note":"Repaired and measured"}'::jsonb)$$, '22023', 'The first sign-off action on a record is a submission', 'a draft is submitted first');
select throws_ok($$select public.record_signoff_action((select project_id from ids), 'finding', '00000000-0000-0000-0000-0000000067e2', 'NCR-CORRECTIVE', 3, 'verify', 'Supervision')$$,
  '22023', null, 'another workflow stays refused');

reset role;
select * from finish();
rollback;
