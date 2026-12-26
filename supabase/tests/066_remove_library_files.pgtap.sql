begin;
set local search_path = extensions, pgtap, public;

-- Isolation: only the first organization can be created without an administrator, so the file
-- starts from an empty tenant table; the rollback at the end puts any existing data back.
set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

select plan(11);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000066a1', 'authenticated', 'authenticated', 'files@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000066a2', 'authenticated', 'authenticated', 'stranger@example.test', now(), now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000066a1","role":"authenticated"}';
do $$
begin
  perform public.bootstrap_organization('CODECO Files', 'codeco-files', 'Files Admin');
  perform public.create_project_workspace((select id from public.organizations where slug = 'codeco-files'), 'FIL-001', 'Bestanden', 'Paramaribo', 'Opdrachtgever', 'HOOFD', 'Hoofdgebouw', 'Aannemer');
end;
$$;

reset role;
set local request.jwt.claims = '{"role":"service_role"}';
insert into public.files (id, organization_id, project_id, original_name, mime_type, size_bytes, status, category, storage_object_key, sha256, created_by)
select ('00000000-0000-0000-0000-0000000066f' || line.n)::uuid, organization_id, id, line.n || '.jpg', 'image/jpeg', 10, 'available', 'photo', 'test/files/' || line.n || '.jpg', repeat('a', 64), '00000000-0000-0000-0000-0000000066a1'
from public.projects cross join (values ('1'), ('2'), ('3'), ('4'), ('5')) line(n) where code = 'FIL-001';
insert into public.file_links (organization_id, project_id, file_id, record_type, record_id, relationship, created_by)
select organization_id, id, '00000000-0000-0000-0000-0000000066f2', 'finding', gen_random_uuid(), 'evidence', '00000000-0000-0000-0000-0000000066a1' from public.projects where code = 'FIL-001';
-- File 3 is only named in a verification; file 4 is the original of the marked photo 5.
insert into public.verifications (organization_id, project_id, record_type, record_id, result, file_ids, verified_by)
select organization_id, id, 'finding', gen_random_uuid(), 'pass', array['00000000-0000-0000-0000-0000000066f3']::uuid[], '00000000-0000-0000-0000-0000000066a1' from public.projects where code = 'FIL-001';
insert into public.visual_captures (organization_id, project_id, building_id, file_id, title, location_label, spec, created_by)
select project.organization_id, project.id, building.id, '00000000-0000-0000-0000-0000000066f5', 'Marked photo', 'Hoofdgebouw',
  '{"_original":{"file_id":"00000000-0000-0000-0000-0000000066f4"}}'::jsonb, '00000000-0000-0000-0000-0000000066a1'
from public.projects project join public.buildings building on building.project_id = project.id where project.code = 'FIL-001';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000066a2","role":"authenticated"}';
select throws_ok($$select public.remove_library_files(array['00000000-0000-0000-0000-0000000066f1']::uuid[])$$, '42501', null, 'someone outside the project cannot remove a file');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000066a1","role":"authenticated"}';
select throws_ok($$update public.files set status = 'deleted', deleted_at = now(), deleted_by = '00000000-0000-0000-0000-0000000066a1' where id = '00000000-0000-0000-0000-0000000066f1'$$,
  '42501', null, 'the browser itself still cannot change the status of a file');
select throws_ok($$select public.remove_library_files(array['00000000-0000-0000-0000-0000000066f1', '00000000-0000-0000-0000-0000000066f2']::uuid[])$$,
  '23514', 'A file that belongs to a record cannot be removed', 'a file on a record is refused');
select throws_ok($$select public.remove_library_files(array['00000000-0000-0000-0000-0000000066f3']::uuid[])$$,
  '23514', 'A file that belongs to a record cannot be removed', 'an evidence photo of a verification is refused');
select throws_ok($$select public.remove_library_files(array['00000000-0000-0000-0000-0000000066f4']::uuid[])$$,
  '23514', 'A file that belongs to a record cannot be removed', 'the original of a marked photo is refused');
select is((select status from public.files where id = '00000000-0000-0000-0000-0000000066f1'), 'available', 'a refused selection removes nothing');
select is(public.remove_library_files(array['00000000-0000-0000-0000-0000000066f1']::uuid[]), 1, 'a loose file is removed');
select is((select status from public.files where id = '00000000-0000-0000-0000-0000000066f1'), 'deleted', 'it is marked as deleted');
select is((select deleted_by from public.files where id = '00000000-0000-0000-0000-0000000066f1'), '00000000-0000-0000-0000-0000000066a1'::uuid, 'with who did it');
select is(public.remove_library_files(array['00000000-0000-0000-0000-0000000066f1']::uuid[]), 0, 'removing it again changes nothing');
select throws_ok($$update public.files set status = 'available' where id = '00000000-0000-0000-0000-0000000066f1'$$, '42501', null, 'the permission ends with the removal');

select * from finish();
rollback;
