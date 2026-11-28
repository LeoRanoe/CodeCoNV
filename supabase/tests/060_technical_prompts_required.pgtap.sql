begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5 · Excel v5.0 `Technical Prompts` (Works Ongoing 16, Works Completed 8.1): the technical fields the sheet marks
-- "Required? Yes" for the chosen discipline + activity are answered on a v5 save; activities without rows ask nothing.
select plan(6);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000060a1', 'authenticated', 'authenticated', 'admin60@example.test', now(), now());
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000060a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Technical Org 60', 'technical-org-60', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'technical-org-60'),
  'TP-60', 'Technical prompts', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'TP-60';
grant select on ids to authenticated;

create function pg_temp.works(p_number text, p_activity text, p_answers jsonb) returns void language sql as $f$
  insert into public.project_register_entries (organization_id, project_id, building_id, register_type, entry_number, title, status, details, created_by, idempotency_key)
  select organization_id, project_id, building_id, 'works_ongoing', p_number, p_number, 'open',
    jsonb_build_object('spec', jsonb_build_object('_rules', '1', 'report_date', '2026-11-24', 'discipline', 'Earthworks & Ground Improvement',
      'activity', p_activity, 'exact_location', 'Grid A-3', 'work_items', jsonb_build_array('Other'), 'remarks', 'Test pit', 'work_item', 'Pit',
      'progress_status', 'In Progress', 'crew', jsonb_build_array('Contractor A NV'), 'quantity_na', 'yes', 'weather', 'Dry / sunny',
      'activity_answers', p_answers)),
    '00000000-0000-0000-0000-0000000060a1', 'tp60-' || lower(p_number) from ids;
$f$;
grant execute on function pg_temp.works(text, text, jsonb) to authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000060a1","role":"authenticated"}';
set local role authenticated;

select ok(app_private.technical_required() -> 'Earthworks & Ground Improvement' -> 'Compaction & Testing' = '["Test type","Required compaction","Achieved compaction"]'::jsonb,
  'the required fields of Compaction & Testing are the sheet''s Yes rows (Result is calculated)');
select throws_ok($$select pg_temp.works('WO-60-1', 'Compaction & Testing', '[{"step":"Test type","answer":"Sand cone"}]'::jsonb)$$,
  '22023', 'The form cannot be saved: Required: Required compaction; Required: Achieved compaction',
  'a Compaction & Testing record without its required compaction values is refused');
select lives_ok($$select pg_temp.works('WO-60-2', 'Compaction & Testing', '[{"step":"Test type","answer":"Sand cone"},{"step":"Required compaction","answer":"95"},{"step":"Achieved compaction","answer":"97"},{"step":"Result","answer":"Pass"}]'::jsonb)$$,
  'with its required values it is saved');
select is((select details #>> '{spec,activity_answers,3,answer}' from public.project_register_entries where entry_number = 'WO-60-2'), 'Pass',
  'the calculated Result is stored with the answers');
select lives_ok($$select pg_temp.works('WO-60-3', 'Topsoil Stripping', '[]'::jsonb)$$,
  'an activity the sheet does not list asks no technical field');

-- An older record keeps what it has while its activity and answers are not changed.
reset role;
set local request.jwt.claims = '{}';
select pg_temp.works('WO-60-4', 'Compaction & Testing', '[]'::jsonb);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000060a1","role":"authenticated"}';
set local role authenticated;
select lives_ok($$update public.project_register_entries set details = jsonb_set(details, '{spec,remarks}', '"Second pit"') where entry_number = 'WO-60-4'$$,
  'an older record without the technical answers can still be edited elsewhere');

select * from finish();
rollback;
