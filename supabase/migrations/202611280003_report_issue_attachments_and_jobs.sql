-- Rapportsjablonen v1.2, second round.
-- 1. Report setting weatherAggregation (WB-15): "max_per_day_shift" (default) or "sum" (literal §5).
-- 2. §3 "Bewerken achteraf": a Word file edited outside the app can be attached to an issued version with its own
--    provenance (who, when, hash, original name). It is never the official version and never feeds back into records;
--    the issue's frozen Word and PDF stay as they are.
-- 3. §10 Wachtrij: a heavy report runs as a background job; its files are stored as database files of the job and the
--    job row tells the user when they are ready (report_generation_jobs.result).

create or replace function public.set_report_template_settings(p_project_id uuid, p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_clean jsonb := coalesce(p_settings, '{}'::jsonb);
  v_key text;
begin
  if not app_private.has_project_permission(p_project_id, 'project.configure') then
    raise exception 'Only the Project Admin changes the report settings' using errcode = '42501';
  end if;
  for v_key in select jsonb_object_keys(v_clean) loop
    if v_key not in ('logo','companyLine','companyDetails','thresholds','holidays','fx','milestones','pmIssuedBy','anonymizeOnPublish','language','photoLimits','colors','weatherAggregation') then
      raise exception 'Unknown report setting %', v_key using errcode = '22023';
    end if;
  end loop;
  if v_clean ? 'weatherAggregation' and (v_clean->>'weatherAggregation') not in ('max_per_day_shift','sum') then
    raise exception 'weatherAggregation is max_per_day_shift or sum' using errcode = '22023';
  end if;
  if v_clean ? 'logo' and jsonb_typeof(v_clean->'logo') = 'string' and (v_clean->>'logo') !~ '^data:image/(png|jpeg);base64,' then
    raise exception 'The logo is a PNG or JPEG image' using errcode = '22023';
  end if;
  if v_clean ? 'logo' and octet_length(v_clean->>'logo') > 2000000 then
    raise exception 'The logo is at most 1.5 MB' using errcode = '22023';
  end if;
  if v_clean ? 'fx' and jsonb_typeof(v_clean->'fx') = 'object' and (v_clean->'fx') ? 'rate'
     and ((v_clean->'fx'->>'rate')::numeric <= 0 or coalesce(v_clean->'fx'->>'date', '') !~ '^\d{4}-\d{2}-\d{2}$') then
    raise exception 'An exchange rate needs a positive rate and its date' using errcode = '22023';
  end if;
  update public.project_settings set report_template_settings = v_clean, updated_at = now(), version = version + 1
  where project_id = p_project_id;
  if not found then raise exception 'The project has no settings yet' using errcode = 'P0002'; end if;
  return v_clean;
end;
$$;

alter table public.report_issues add column if not exists edited_word jsonb;

-- Stores bytes as an available database file of the project (the storage service role for these rows only, as in
-- issue_report_version) and returns its id.
create or replace function app_private.store_database_file(p_project_id uuid, p_name text, p_mime text, p_bytes bytea, p_category text, p_code text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_file uuid := gen_random_uuid();
  v_sha text := encode(extensions.digest(p_bytes, 'sha256'), 'hex');
  v_claims text := current_setting('request.jwt.claims', true);
  v_claim_role text := current_setting('request.jwt.claim.role', true);
begin
  perform set_config('request.jwt.claims', (coalesce(nullif(v_claims, ''), '{}')::jsonb || '{"role":"service_role"}')::text, true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  insert into public.files (id, organization_id, project_id, storage_object_key, original_name, mime_type, size_bytes, sha256, status, category, created_by, storage_provider, document_code)
  select v_file, organization_id, p_project_id, 'report-file/' || v_file, p_name, p_mime, octet_length(p_bytes), v_sha, 'available', p_category, (select auth.uid()), 'database', p_code
  from public.projects where id = p_project_id;
  insert into public.report_file_contents (file_id, content, sha256) values (v_file, p_bytes, v_sha);
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  perform set_config('request.jwt.claim.role', coalesce(v_claim_role, ''), true);
  return v_file;
end;
$$;
revoke all on function app_private.store_database_file(uuid, text, text, bytea, text, text) from public, anon, authenticated;

create or replace function public.attach_edited_word(p_issue_id uuid, p_file_name text, p_docx_base64 text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_issue public.report_issues;
  v_bytes bytea := decode(p_docx_base64, 'base64');
  v_file uuid;
  v_meta jsonb;
begin
  select * into v_issue from public.report_issues where id = p_issue_id;
  if v_issue.id is null or not app_private.has_project_permission(v_issue.project_id, 'reports.edit') then
    raise exception 'Only an authorised CODECO role attaches a file to an issued report' using errcode = '42501';
  end if;
  if octet_length(v_bytes) < 100 or substring(v_bytes from 1 for 2) <> '\x504b'::bytea or p_file_name !~* '\.docx$' then
    raise exception 'The attachment is a Word (.docx) file' using errcode = '22023';
  end if;
  v_file := app_private.store_database_file(v_issue.project_id, p_file_name, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', v_bytes, 'report', v_issue.record_code);
  v_meta := jsonb_build_object('file_id', v_file, 'original_name', p_file_name, 'sha256', encode(extensions.digest(v_bytes, 'sha256'), 'hex'),
    'attached_by', (select auth.uid()), 'attached_by_name', (select display_name from public.profiles where id = (select auth.uid())), 'attached_at', now(),
    'note', nullif(trim(coalesce(p_note, '')), ''), 'official', false, 'feeds_records', false);
  update public.report_issues set edited_word_file_id = v_file, edited_word = v_meta where id = p_issue_id;
  return v_meta;
end;
$$;
revoke all on function public.attach_edited_word(uuid, text, text, text) from public, anon;
grant execute on function public.attach_edited_word(uuid, text, text, text) to authenticated;

create or replace function public.store_report_job_file(p_job_id uuid, p_file_name text, p_mime text, p_base64 text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_job public.report_generation_jobs;
begin
  select * into v_job from public.report_generation_jobs where id = p_job_id and user_id = (select auth.uid());
  if v_job.id is null or v_job.status <> 'running' then raise exception 'Not a running report job of this user' using errcode = '42501'; end if;
  return app_private.store_database_file(v_job.project_id, p_file_name, p_mime, decode(p_base64, 'base64'), 'export', null);
end;
$$;
revoke all on function public.store_report_job_file(uuid, text, text, text) from public, anon;
grant execute on function public.store_report_job_file(uuid, text, text, text) to authenticated;
