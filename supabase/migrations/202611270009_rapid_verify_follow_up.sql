-- V5-10 · Word §10.1 (Rapid Verify, spec compliance check) and §19:
-- 1. Follow-up: "Does not comply → one tap creates an NCR or Issue (pre-filled), or returns the submittal to the
--    contractor via the Contractor Portal; Complies with comments → stays in Actions until resolved." A check records
--    which follow-up it got (NCR, Issue, returned) and, for comments, who resolved it, when and why. The check itself
--    stays unchangeable; only these follow-up fields are written, once each.
-- 2. "Rows can be saved as a reusable requirement list per material group (like the Checklist Library)": each save is a
--    new version of the group's list; earlier versions stay, so a check can be traced to the list it started from.

alter table public.spec_compliance_checks add column if not exists follow_up_kind text check (follow_up_kind is null or follow_up_kind in ('ncr', 'issue', 'returned'));
alter table public.spec_compliance_checks add column if not exists returned_revision_id uuid references public.project_document_revisions(id) on delete set null;
alter table public.spec_compliance_checks add column if not exists resolved_at timestamptz;
alter table public.spec_compliance_checks add column if not exists resolved_by uuid references auth.users(id) on delete set null;
alter table public.spec_compliance_checks add column if not exists resolution_note text check (resolution_note is null or char_length(resolution_note) between 3 and 1000);
alter table public.spec_compliance_checks add column if not exists requirement_list_id uuid;

-- Checks with an NCR from before this migration say so.
update public.spec_compliance_checks check_row
set follow_up_kind = case when finding.finding_type = 'ncr' then 'ncr' else 'issue' end
from public.findings finding
where finding.id = check_row.follow_up_finding_id and check_row.follow_up_kind is null;

create or replace function public.spec_compliance_checks_immutable()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  v_follow_up text[] := array['follow_up_finding_id', 'follow_up_kind', 'returned_revision_id', 'resolved_at', 'resolved_by', 'resolution_note'];
  v_key text;
begin
  if tg_op = 'DELETE' then raise exception 'A compliance check cannot be deleted' using errcode = '42501'; end if;
  if (to_jsonb(new) - v_follow_up) is distinct from (to_jsonb(old) - v_follow_up) then
    raise exception 'A compliance check cannot be changed' using errcode = '42501';
  end if;
  -- A follow-up, once recorded, is not replaced.
  foreach v_key in array v_follow_up loop
    if to_jsonb(old) ->> v_key is not null and (to_jsonb(new) ->> v_key) is distinct from (to_jsonb(old) ->> v_key) then
      raise exception 'The follow-up of a compliance check is recorded once' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

create or replace function public.link_spec_check_follow_up(p_check_id uuid, p_finding_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_check public.spec_compliance_checks;
  v_type text;
begin
  select * into v_check from public.spec_compliance_checks where id = p_check_id;
  if v_check.id is null or not app_private.has_project_permission(v_check.project_id, 'findings.verify') then
    raise exception 'Only a verifier of this project may link a follow-up' using errcode = '42501';
  end if;
  if v_check.follow_up_finding_id is not null or v_check.follow_up_kind is not null then return; end if;
  select finding.finding_type into v_type from public.findings finding where finding.id = p_finding_id and finding.project_id = v_check.project_id;
  if v_type is null then
    raise exception 'The follow-up belongs to another project' using errcode = '22023';
  end if;
  update public.spec_compliance_checks
  set follow_up_finding_id = p_finding_id, follow_up_kind = case when v_type = 'ncr' then 'ncr' else 'issue' end
  where id = p_check_id;
end;
$$;
revoke all on function public.link_spec_check_follow_up(uuid, uuid) from public, anon;
grant execute on function public.link_spec_check_follow_up(uuid, uuid) to authenticated;

-- Return the checked submittal to the contractor: its revision goes to "Revise & resubmit" with the reason, which the
-- Contractor Portal shows on the document. Only for a check of a document revision that is still current.
create or replace function public.return_spec_check_submittal(p_check_id uuid, p_comment text)
returns public.spec_compliance_checks
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_check public.spec_compliance_checks;
  v_revision public.project_document_revisions;
begin
  select * into v_check from public.spec_compliance_checks where id = p_check_id for update;
  if v_check.id is null or not app_private.has_project_permission(v_check.project_id, 'documents.review') then
    raise exception 'Only a reviewer of this project may return a submittal' using errcode = '42501';
  end if;
  if v_check.overall_result <> 'does_not_comply' then
    raise exception 'Only a submittal that does not comply is returned' using errcode = '22023';
  end if;
  if v_check.follow_up_kind is not null then return v_check; end if;
  select * into v_revision from public.project_document_revisions revision
  where revision.project_id = v_check.project_id and revision.file_id = v_check.subject_file_id
  order by revision.uploaded_at desc limit 1;
  if v_revision.id is null then
    raise exception 'The checked file is not a revision of the Project Documents register' using errcode = '22023';
  end if;
  perform public.set_project_document_revision_status(v_revision.id, 'revise_resubmit', p_comment);
  update public.spec_compliance_checks set follow_up_kind = 'returned', returned_revision_id = v_revision.id where id = p_check_id
  returning * into v_check;
  return v_check;
end;
$$;
revoke all on function public.return_spec_check_submittal(uuid, text) from public, anon;
grant execute on function public.return_spec_check_submittal(uuid, text) to authenticated;

-- "Complies with comments → stays in Actions until resolved".
create or replace function public.resolve_spec_compliance_check(p_check_id uuid, p_note text)
returns public.spec_compliance_checks
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_check public.spec_compliance_checks;
begin
  select * into v_check from public.spec_compliance_checks where id = p_check_id for update;
  if v_check.id is null or not (app_private.has_project_permission(v_check.project_id, 'findings.verify')
      or app_private.has_project_permission(v_check.project_id, 'documents.review')) then
    raise exception 'Only a verifier of this project may resolve a compliance check' using errcode = '42501';
  end if;
  if v_check.overall_result <> 'complies_with_comments' then
    raise exception 'Only a check that complies with comments is resolved; one that does not comply gets its follow-up' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say how the comments were resolved' using errcode = '22023';
  end if;
  if v_check.resolved_at is not null then return v_check; end if;
  update public.spec_compliance_checks set resolved_at = now(), resolved_by = (select auth.uid()), resolution_note = btrim(p_note)
  where id = p_check_id returning * into v_check;
  return v_check;
end;
$$;
revoke all on function public.resolve_spec_compliance_check(uuid, text) from public, anon;
grant execute on function public.resolve_spec_compliance_check(uuid, text) to authenticated;

-- Reusable requirement lists per material group, versioned.
create table if not exists public.spec_requirement_lists (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  material_group text not null check (char_length(btrim(material_group)) between 2 and 120),
  version integer not null check (version >= 1),
  rows jsonb not null check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) between 1 and 100),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (project_id, material_group, version)
);
alter table public.spec_requirement_lists enable row level security;
drop policy if exists spec_requirement_lists_select on public.spec_requirement_lists;
create policy spec_requirement_lists_select on public.spec_requirement_lists for select to authenticated
  using (app_private.has_project_permission(project_id, 'records.read') or app_private.has_project_permission(project_id, 'documents.read'));
grant select on public.spec_requirement_lists to authenticated;

create or replace function public.save_spec_requirement_list(p_project_id uuid, p_material_group text, p_rows jsonb)
returns public.spec_requirement_lists
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_list public.spec_requirement_lists;
  v_rows jsonb;
  v_group text := btrim(coalesce(p_material_group, ''));
begin
  if not (app_private.has_project_permission(p_project_id, 'findings.verify') or app_private.has_project_permission(p_project_id, 'documents.review')
      or app_private.has_project_permission(p_project_id, 'records.create')) then
    raise exception 'Only a verifier of this project may save a requirement list' using errcode = '42501';
  end if;
  if char_length(v_group) < 2 then raise exception 'A requirement list belongs to a material group' using errcode = '22023'; end if;
  -- Only what is required is kept: the parameter and the required value (and the page) — never a submitted value or result.
  select coalesce(jsonb_agg(jsonb_build_object('parameter', btrim(row_item ->> 'parameter'), 'required', btrim(coalesce(row_item ->> 'required', ''))) order by ordinality), '[]'::jsonb)
  into v_rows
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) with ordinality as rows_in(row_item, ordinality)
  where char_length(btrim(coalesce(row_item ->> 'parameter', ''))) >= 2;
  if jsonb_array_length(v_rows) = 0 then raise exception 'A requirement list needs at least one requirement' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('requirement-list:' || p_project_id || ':' || lower(v_group), 0));
  insert into public.spec_requirement_lists (organization_id, project_id, material_group, version, rows, created_by)
  select project.organization_id, project.id, v_group,
    coalesce((select max(list.version) from public.spec_requirement_lists list where list.project_id = p_project_id and lower(list.material_group) = lower(v_group)), 0) + 1,
    v_rows, (select auth.uid())
  from public.projects project where project.id = p_project_id
  returning * into v_list;
  return v_list;
end;
$$;
revoke all on function public.save_spec_requirement_list(uuid, text, jsonb) from public, anon;
grant execute on function public.save_spec_requirement_list(uuid, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
