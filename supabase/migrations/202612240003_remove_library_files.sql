-- "Remove" in the library never worked: the browser may not change the status of a file. This function does it, for whoever
-- manages files, and only for a file nothing else uses. The file is marked as deleted and stays in storage.

create or replace function app_private.validate_browser_file_state()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if (select auth.role()) = 'authenticated' then
    if tg_op = 'INSERT' and (
      new.status <> 'pending' or new.storage_object_key is not null or new.storage_parent_key is not null
      or new.sha256 is not null or new.size_bytes <> 0 or new.content_verified_at is not null
    ) then
      raise exception 'Browser may only reserve pending file metadata' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (
      new.storage_provider is distinct from old.storage_provider
      or new.storage_object_key is distinct from old.storage_object_key
      or new.storage_parent_key is distinct from old.storage_parent_key
      or new.sha256 is distinct from old.sha256
      or new.size_bytes is distinct from old.size_bytes
      or new.content_verified_at is distinct from old.content_verified_at
      -- Only remove_library_files() names the file it is removing.
      or (new.status is distinct from old.status
        and not (new.status = 'deleted' and coalesce(current_setting('codeco.removing_file', true), '') = old.id::text))
    ) then
      raise exception 'Only the storage service may change file storage state' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.remove_library_files(p_file_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := (select auth.uid());
  v_file public.files;
  v_capture_id uuid;
  v_reference record;
  v_used boolean;
  v_removed integer := 0;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  for v_file in select file.* from public.files file where file.id = any (p_file_ids) order by file.id for update loop
    if not app_private.has_project_permission(v_file.project_id, 'files.manage') then
      raise exception 'File not found or not accessible' using errcode = '42501';
    end if;
    continue when v_file.status = 'deleted';

    select capture.id into v_capture_id from public.visual_captures capture where capture.file_id = v_file.id;
    v_used := exists (select 1 from public.visual_annotations note where note.capture_id = v_capture_id)
      or exists (select 1 from public.portal_shares share where share.record_id in (v_file.id, v_capture_id))
      or exists (select 1 from public.external_share_links link where link.source_id in (v_file.id, v_capture_id))
      -- Attachments of a register record and the photos of a fixed report are named inside the record.
      or exists (select 1 from public.project_register_entries entry where entry.project_id = v_file.project_id and entry.details::text like '%' || v_file.id::text || '%')
      or exists (select 1 from public.report_versions version where version.project_id = v_file.project_id
        and (version.snapshot::text like '%' || v_file.id::text || '%' or version.snapshot::text like '%' || v_capture_id::text || '%'));
    -- Every table that points at a file, also one added later.
    for v_reference in
      select con.conrelid::regclass as source, att.attname as field
      from pg_constraint con
      cross join lateral unnest(con.conkey, con.confkey) pair(field_number, target_number)
      join pg_attribute target on target.attrelid = con.confrelid and target.attnum = pair.target_number and target.attname = 'id'
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = pair.field_number
      where con.contype = 'f' and con.confrelid = 'public.files'::regclass and con.conrelid <> 'public.visual_captures'::regclass
    loop
      exit when v_used;
      execute format('select exists (select 1 from %s where %I = $1)', v_reference.source, v_reference.field) into v_used using v_file.id;
    end loop;
    if v_used then
      raise exception 'A file that belongs to a record cannot be removed' using errcode = '23514', detail = v_file.original_name;
    end if;

    perform set_config('codeco.removing_file', v_file.id::text, true);
    update public.files set status = 'deleted', deleted_at = now(), deleted_by = v_actor where id = v_file.id;
    perform set_config('codeco.removing_file', '', true);
    update public.visual_captures set status = 'archived' where id = v_capture_id;
    v_removed := v_removed + 1;
  end loop;
  return v_removed;
end;
$$;

revoke all on function public.remove_library_files(uuid[]) from public, anon;
grant execute on function public.remove_library_files(uuid[]) to authenticated;
