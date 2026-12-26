-- "Remove" in the library also keeps a photo that is named only in a verification, and the untouched
-- original of a marked photo. Neither has a foreign key to the file. No existing data changes.
do $patch$
declare
  v_old text;
  v_new text;
begin
  v_old := pg_get_functiondef('public.remove_library_files(uuid[])'::regprocedure);
  v_new := replace(v_old,
    $a$v_used := exists (select 1 from public.visual_annotations note where note.capture_id = v_capture_id)$a$,
    $b$v_used := exists (select 1 from public.visual_annotations note where note.capture_id = v_capture_id)
      or exists (select 1 from public.verifications verification where v_file.id = any (verification.file_ids))
      or exists (select 1 from public.visual_captures marked where marked.project_id = v_file.project_id
        and marked.status = 'active' and marked.spec #>> '{_original,file_id}' = v_file.id::text)$b$);
  if v_new = v_old then raise exception 'remove_library_files: the check was not found'; end if;
  execute v_new;
end;
$patch$;
