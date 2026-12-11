begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5-10 · Word §10.1: follow-up of a spec compliance check (NCR / Issue / return to the contractor, comments resolved),
-- each recorded once on an unchangeable check, and requirement lists per material group with their versions.
select plan(11);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000057a1', 'authenticated', 'authenticated', 'admin57@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000057b1', 'authenticated', 'authenticated', 'super57@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000057b2', 'authenticated', 'authenticated', 'pm57@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000057c1', 'authenticated', 'authenticated', 'cont57@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000057b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000057b2', 'Pia Manager'),
  ('00000000-0000-0000-0000-0000000057c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000057a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Fifty-Seven', 'rv-org-57', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'rv-org-57'),
  'RV57', 'Dialog project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'RV57';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000057a1' from ids;
insert into public.project_memberships (organization_id, project_id, user_id, status, portal_party_id)
select ids.organization_id, ids.project_id, member.id, 'active',
  case when member.id = '00000000-0000-0000-0000-0000000057c1'::uuid then (select id from public.parties where code = 'CA' and project_id = ids.project_id) end
from ids, (values ('00000000-0000-0000-0000-0000000057b1'::uuid), ('00000000-0000-0000-0000-0000000057b2'::uuid), ('00000000-0000-0000-0000-0000000057c1'::uuid)) member(id);
insert into public.project_member_roles (organization_id, project_id, membership_id, role_id)
select membership.organization_id, membership.project_id, membership.id, role.id
from public.project_memberships membership
join public.roles role on role.organization_id = membership.organization_id and role.scope = 'project'
  and role.code = case membership.user_id
    when '00000000-0000-0000-0000-0000000057b1' then 'supervisor'
    when '00000000-0000-0000-0000-0000000057b2' then 'project_manager'
    else 'contractor_representative' end
where membership.project_id = (select project_id from ids);

insert into public.files (id, organization_id, project_id, original_name, mime_type, size_bytes, sha256, status, category, storage_provider, storage_object_key, created_by)
select v.id, organization_id, project_id, v.name, 'application/pdf', 100, repeat('c', 64), 'available', 'document', 'vercel_blob', v.key, '00000000-0000-0000-0000-0000000057b2'
from ids, (values ('00000000-0000-0000-0000-00000057f001'::uuid, 'datasheet.pdf', 'rv57/ds'), ('00000000-0000-0000-0000-00000057f002'::uuid, 'bestek.pdf', 'rv57/bestek')) v(id, name, key);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000057b2","role":"authenticated"}';
set local role authenticated;
select public.register_project_document((select project_id from ids), 'SUB-01', 'Concrete datasheet', '06', null, 'submittal',
  null, 'Supplier NV', array[(select building_id from ids)], null, 'A', 'submitted', current_date, null, null, '00000000-0000-0000-0000-00000057f001');

create function pg_temp.check_with(p_key text, p_rows jsonb, p_comments text) returns public.spec_compliance_checks language sql as $$
  select public.record_spec_compliance_check((select project_id from ids), 'document', '00000000-0000-0000-0000-00000057f001', null, 'Concrete datasheet',
    '00000000-0000-0000-0000-00000057f002', 'Bestek', 'Bestek § 4.3 Beton', 'Concrete & Precast', p_rows, p_comments, false, 'Pia Manager', 'data:image/png;base64,' || repeat('A', 60), p_key)
$$;
select pg_temp.check_with('rv57-fail', '[{"parameter":"Strength class","required":"C30/37","submitted":"C25/30","result":"does_not_comply","comment":"","page":"2"}]'::jsonb, null);
select pg_temp.check_with('rv57-comment', '[{"parameter":"Cover","required":"40 mm","submitted":"","result":"not_stated","comment":"","page":""}]'::jsonb, null);
create function pg_temp.chk(p_key text) returns uuid language sql as $$ select id from public.spec_compliance_checks where idempotency_key = p_key $$;

-- Return to the contractor: the submittal revision goes to Revise & resubmit with the reason.
select is((public.return_spec_check_submittal(pg_temp.chk('rv57-fail'), 'Strength class C25/30 below C30/37')).follow_up_kind, 'returned', 'a failed check returns the submittal');
select is((select review_status || '|' || review_comment from public.project_document_revisions where file_id = '00000000-0000-0000-0000-00000057f001'),
  'revise_resubmit|Strength class C25/30 below C30/37', 'the revision asks the contractor to revise and resubmit, with the reason');
select is((public.return_spec_check_submittal(pg_temp.chk('rv57-fail'), 'again')).follow_up_kind, 'returned', 'returning again changes nothing');
select throws_ok($$select public.return_spec_check_submittal(pg_temp.chk('rv57-comment'), 'not a failure')$$, '22023', null, 'only a check that does not comply is returned');

-- Comments are resolved with a note; a failed check is not "resolved" without its follow-up.
select throws_ok($$select public.resolve_spec_compliance_check(pg_temp.chk('rv57-comment'), 'ok')$$, '22023', null, 'a resolution says how');
select ok((public.resolve_spec_compliance_check(pg_temp.chk('rv57-comment'), 'Cover confirmed on the shop drawing rev B')).resolved_at is not null, 'the comments are resolved');
select throws_ok($$select public.resolve_spec_compliance_check(pg_temp.chk('rv57-fail'), 'looks fine')$$, '22023', null, 'a check that does not comply cannot be waved away');

-- The check itself stays as signed.
reset role;
select throws_ok($$update public.spec_compliance_checks set overall_result = 'complies' where idempotency_key = 'rv57-fail'$$, '42501', null, 'the result of a stored check cannot be changed');
select throws_ok($$update public.spec_compliance_checks set resolution_note = 'rewritten' where idempotency_key = 'rv57-comment'$$, '42501', null, 'a recorded resolution is not rewritten');

-- Requirement lists per material group: every save is a new version; only parameter and required value are kept.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000057b2","role":"authenticated"}';
set local role authenticated;
select public.save_spec_requirement_list((select project_id from ids), 'Concrete & Precast', '[{"parameter":"Strength class","required":"C30/37","submitted":"C25/30","result":"does_not_comply"}]'::jsonb);
select public.save_spec_requirement_list((select project_id from ids), 'concrete & precast', '[{"parameter":"Strength class","required":"C30/37"},{"parameter":"Cover","required":"40 mm"}]'::jsonb);
select is((select string_agg(version::text || ':' || jsonb_array_length(rows), ',' order by version) from public.spec_requirement_lists), '1:1,2:2', 'a second save is version 2; version 1 stays');
select is((select rows -> 0 from public.spec_requirement_lists where version = 1), '{"parameter":"Strength class","required":"C30/37"}'::jsonb, 'a list keeps the requirement, not what was submitted');
reset role;

select * from finish();
rollback;
