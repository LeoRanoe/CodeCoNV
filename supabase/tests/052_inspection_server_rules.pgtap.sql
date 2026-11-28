begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5-06 · Excel `Inspections` rows 7-22: the classification of card 1 is required and checked by the server when the
-- inspection starts, stored with the checklist revision; completing it needs the result and the findings it asks for.
select plan(11);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000052a1', 'authenticated', 'authenticated', 'ins52@example.test', now(), now());
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000052a1","role":"authenticated"}';
select public.bootstrap_organization('Ins Org 52', 'ins-org-52', 'Ina Inspector');
select public.create_project_workspace((select id from public.organizations where slug = 'ins-org-52'), 'INS52', 'Inspection project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
select public.create_day_report((select id from public.projects where code = 'INS52'), current_date, 'ins52-report');

create function pg_temp.start(p_key text, p_spec jsonb) returns public.inspections language sql as $$
  select public.start_project_inspection(
    (select id from public.projects where code = 'INS52'),
    (select id from public.buildings where project_id = (select id from public.projects where code = 'INS52')),
    (select id from public.day_reports where project_id = (select id from public.projects where code = 'INS52')),
    (select id from public.checklist_templates where project_id = (select id from public.projects where code = 'INS52') and code = 'INS-DAILY'),
    'Pour slab S1', p_key, null, p_spec)
$$;
create function pg_temp.answer_all(p_id uuid) returns integer language sql as $$
  select public.save_inspection_responses(p_id,
    (select jsonb_agg(jsonb_build_object('checklist_item_id', item.id, 'result', 'pass', 'notes', 'ok'))
       from public.checklist_items item where item.template_id = (select template_id from public.inspections where id = p_id)))
$$;

select throws_like($$select pg_temp.start('ins52-none', '{}'::jsonb)$$, '%Inspection type, Inspection category, Discipline%',
  'the checklist does not start without type, category and discipline');
select throws_like($$select pg_temp.start('ins52-bad', '{"inspection_type":"Walkaround","inspection_category":"Masonry (checklist CL-MAS)","discipline":"Masonry & Wall Construction"}'::jsonb)$$,
  '%Inspection type%not one of%', 'a type that is not on the list is refused');
select throws_like($$select pg_temp.start('ins52-cat', '{"inspection_type":"In-Process Inspection","inspection_category":"Roof sheeting","discipline":"Masonry & Wall Construction"}'::jsonb)$$,
  '%Inspection category%', 'a category of another type is refused');
select is((select count(*)::integer from public.inspections), 0, 'a refused start leaves no inspection behind');

select pg_temp.start('ins52-ok', '{"inspection_type":"In-Process Inspection","inspection_category":"Masonry (checklist CL-MAS)","discipline":"Masonry & Wall Construction","checklist_version":"Rev 99"}'::jsonb);
select is((select spec ->> 'inspection_type' || '|' || (spec ->> 'discipline') from public.inspections where idempotency_key = 'ins52-ok'),
  'In-Process Inspection|Masonry & Wall Construction', 'the classification is stored with the start');
select is((select spec ->> 'checklist_version' from public.inspections where idempotency_key = 'ins52-ok'),
  'Rev ' || (select version_number from public.checklist_templates where project_id = (select id from public.projects where code = 'INS52') and code = 'INS-DAILY'),
  'the checklist revision is the server''s, not the screen''s');
-- A retry with the same key gives the same inspection.
select pg_temp.start('ins52-ok', '{"inspection_type":"Final Inspection","inspection_category":"x","discipline":"y"}'::jsonb);
select is((select count(*)::integer || '|' || max(spec ->> 'inspection_type') from public.inspections where idempotency_key = 'ins52-ok'), '1|In-Process Inspection',
  'a retry of the same start does not create or change the inspection');

select throws_like($$update public.inspections set spec = spec || '{"inspection_result":"Fine"}'::jsonb where idempotency_key = 'ins52-ok'$$,
  '%Inspection result%', 'a result that is not on the list is not saved');

select pg_temp.answer_all((select id from public.inspections where idempotency_key = 'ins52-ok'));
select throws_like($$select public.complete_project_inspection((select id from public.inspections where idempotency_key = 'ins52-ok'))$$,
  '%Inspection result%', 'the checklist is not completed without a result');
update public.inspections set spec = spec || '{"inspection_result":"Accepted with Comments"}'::jsonb where idempotency_key = 'ins52-ok';
select throws_like($$select public.complete_project_inspection((select id from public.inspections where idempotency_key = 'ins52-ok'))$$,
  '%Findings%', 'a result with comments needs the findings');
-- Row 8 (round 4): the exact location of the Location block is part of a completed inspection.
update public.inspections set spec = spec || '{"findings":"Joint thickness varies","finding_types":["Workmanship Defect"],"exact_location":"Level 1, grid B / 2"}'::jsonb where idempotency_key = 'ins52-ok';
select lives_ok($$select public.complete_project_inspection((select id from public.inspections where idempotency_key = 'ins52-ok'))$$,
  'a complete inspection is completed');

select * from finish();
rollback;
