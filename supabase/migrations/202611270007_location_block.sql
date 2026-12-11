-- V5-03 · Excel `Form Steps & Location` rows 5 and 11-15 (L1-L4), `START HERE` row 28, Word §3 and §4.3: every form with a
-- location uses the same Location block: choose the drawing (Project Documents, latest For Construction revision) ->
-- Building / area and Level / floor are taken from the drawing -> the pin gives the exact spot -> detail text.
-- 1. A drawing in the Project Documents register names its level (floor) as well as its building(s), so the form can
--    take both from it (L1/L3). Nullable: drawings registered before keep working; the form then asks for the level.
-- 2. A form record's pin is stored in drawing_pins (document, revision file, page, x/y), now also for register entries
--    (Works Ongoing/Completed, PDR, Delivery, TI, CO, LL, Agreements) and HSE observations / incidents. The pin points
--    at the file of the revision that was chosen, so it stays on that revision when a newer one is issued (L2).
-- 3. A supervisor who may write the record may pin it; pins of documents and photos still need files.manage.

alter table public.project_documents add column if not exists level_node_id uuid references public.location_nodes(id) on delete set null;
comment on column public.project_documents.level_node_id is
  'The level (floor) a drawing shows; with building_ids it fills Building / area and Level / floor of a form''s Location block.';

alter table public.drawing_pins drop constraint if exists drawing_pins_linked_record_type_check;
alter table public.drawing_pins add constraint drawing_pins_linked_record_type_check
  check (linked_record_type = any (array['rfi', 'submittal', 'document', 'observation', 'inspection', 'visual', 'registration', 'register_entry', 'hse_event']));

drop policy if exists drawing_pins_select on public.drawing_pins;
create policy drawing_pins_select on public.drawing_pins for select to authenticated using (
  (app_private.has_project_permission(project_id, 'files.read') or app_private.has_project_permission(project_id, 'files.manage')
    or linked_record_type in ('register_entry', 'hse_event', 'observation', 'inspection'))
  and case linked_record_type
    when 'rfi' then app_private.has_project_permission(project_id, 'records.read') or app_private.has_project_permission(project_id, 'records.edit')
    when 'submittal' then app_private.has_project_permission(project_id, 'records.read') or app_private.has_project_permission(project_id, 'records.edit')
    when 'document' then app_private.has_project_permission(project_id, 'records.read') or app_private.has_project_permission(project_id, 'records.edit') or app_private.has_project_permission(project_id, 'files.read')
    when 'observation' then app_private.has_project_permission(project_id, 'findings.read') or app_private.has_project_permission(project_id, 'findings.manage') or app_private.has_project_permission(project_id, 'findings.verify')
    when 'inspection' then app_private.has_project_permission(project_id, 'inspections.read') or app_private.has_project_permission(project_id, 'inspections.manage')
    when 'visual' then app_private.has_project_permission(project_id, 'files.read') or app_private.has_project_permission(project_id, 'files.manage')
    when 'registration' then app_private.has_project_permission(project_id, 'records.read') or app_private.has_project_permission(project_id, 'records.edit')
    when 'register_entry' then app_private.has_project_permission(project_id, 'records.read') or app_private.has_project_permission(project_id, 'records.edit')
    when 'hse_event' then app_private.has_project_permission(project_id, 'hse.read') or app_private.has_project_permission(project_id, 'hse.manage')
    else false
  end
);

create or replace function public.create_drawing_pin(p_drawing_file_id uuid, p_page_number integer, p_x_ratio numeric, p_y_ratio numeric, p_linked_record_type text, p_linked_record_id uuid, p_note text, p_idempotency_key text)
 RETURNS drawing_pins
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'app_private'
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_file public.files;
  v_pin public.drawing_pins;
  v_number text;
  v_title text;
  v_allowed boolean := false;
begin
  select pin.* into v_pin
  from public.drawing_pins pin
  where pin.created_by = v_actor and pin.idempotency_key = p_idempotency_key;
  if found then return v_pin; end if;

  select file.* into v_file
  from public.files file
  where file.id = p_drawing_file_id
  for update;
  if not found or v_file.building_id is null or v_file.status <> 'available' or v_file.category <> 'drawing'
    or v_file.mime_type not in ('application/pdf','image/jpeg','image/png','image/webp') then
    raise exception 'An available PDF, JPEG, PNG or WebP drawing is required' using errcode = '23514';
  end if;
  -- A form record (Location block, Form Steps & Location L3) is pinned by whoever may write that record; the other pins
  -- (documents, photos, RFIs) still need files.manage.
  if v_actor is null or (p_linked_record_type not in ('register_entry', 'hse_event', 'observation', 'inspection')
      and not app_private.has_project_permission(v_file.project_id, 'files.manage')) then
    raise exception 'Missing files.manage permission' using errcode = '42501';
  end if;
  if p_page_number not between 1 and 10000 or p_x_ratio not between 0 and 1 or p_y_ratio not between 0 and 1 then
    raise exception 'Invalid drawing page or pin coordinates' using errcode = '22023';
  end if;
  if v_file.mime_type <> 'application/pdf' and p_page_number <> 1 then
    raise exception 'Image drawings only have page 1' using errcode = '22023';
  end if;

  if p_linked_record_type in ('rfi','submittal') then
    v_allowed := app_private.has_project_permission(v_file.project_id, 'records.read')
      or app_private.has_project_permission(v_file.project_id, 'records.edit');
    select entry.entry_number, entry.title into v_number, v_title
    from public.project_register_entries entry
    where entry.id = p_linked_record_id
      and entry.project_id = v_file.project_id
      and entry.register_type = p_linked_record_type;
  elsif p_linked_record_type = 'document' then
    select entry.entry_number, entry.title into v_number, v_title
    from public.project_register_entries entry
    where entry.id = p_linked_record_id
      and entry.project_id = v_file.project_id
      and entry.register_type = 'document';
    if found then
      v_allowed := app_private.has_project_permission(v_file.project_id, 'records.read')
        or app_private.has_project_permission(v_file.project_id, 'records.edit');
    else
      select 'FILE', file.original_name into v_number, v_title
      from public.files file
      where file.id = p_linked_record_id
        and file.project_id = v_file.project_id
        and file.status = 'available'
        and file.category in ('document','certificate');
      v_allowed := app_private.has_project_permission(v_file.project_id, 'files.read')
        or app_private.has_project_permission(v_file.project_id, 'files.manage');
    end if;
  elsif p_linked_record_type = 'observation' then
    v_allowed := app_private.has_project_permission(v_file.project_id, 'findings.manage')
      or app_private.has_project_permission(v_file.project_id, 'findings.create')
      or app_private.has_project_permission(v_file.project_id, 'findings.read') and app_private.has_project_permission(v_file.project_id, 'files.manage')
      or app_private.has_project_permission(v_file.project_id, 'findings.verify');
    select finding.finding_number, finding.title into v_number, v_title
    from public.findings finding
    where finding.id = p_linked_record_id and finding.project_id = v_file.project_id;
  elsif p_linked_record_type = 'inspection' then
    v_allowed := app_private.has_project_permission(v_file.project_id, 'inspections.manage')
      or app_private.has_project_permission(v_file.project_id, 'inspections.read') and app_private.has_project_permission(v_file.project_id, 'files.manage');
    select inspection.inspection_number, inspection.title into v_number, v_title
    from public.inspections inspection
    where inspection.id = p_linked_record_id and inspection.project_id = v_file.project_id;
  elsif p_linked_record_type = 'visual' then
    v_allowed := app_private.has_project_permission(v_file.project_id, 'files.read')
      or app_private.has_project_permission(v_file.project_id, 'files.manage');
    select case when capture.capture_type = 'panorama' then '360' else 'PHOTO' end,
      capture.title into v_number, v_title
    from public.visual_captures capture
    where capture.id = p_linked_record_id
      and capture.project_id = v_file.project_id
      and capture.status = 'active';
  elsif p_linked_record_type = 'registration' then
    -- The field record the supervisor is writing. The pin is named after the record type
    -- and the day it belongs to, exactly as it reads in the daily work register.
    v_allowed := app_private.has_project_permission(v_file.project_id, 'records.read')
      or app_private.has_project_permission(v_file.project_id, 'records.edit');
    select upper(registration.registration_type) || ' · '
        || to_char(coalesce(report.report_date, (registration.occurred_at at time zone 'America/Paramaribo')::date), 'DD-MM-YYYY'),
      registration.title
    into v_number, v_title
    from public.site_registrations registration
    left join public.day_reports report on report.id = registration.day_report_id
    where registration.id = p_linked_record_id
      and registration.project_id = v_file.project_id
      and registration.status <> 'cancelled';
  elsif p_linked_record_type = 'register_entry' then
    v_allowed := app_private.has_project_permission(v_file.project_id, 'records.create')
      or app_private.has_project_permission(v_file.project_id, 'records.edit');
    select entry.entry_number, entry.title into v_number, v_title
    from public.project_register_entries entry
    where entry.id = p_linked_record_id and entry.project_id = v_file.project_id;
  elsif p_linked_record_type = 'hse_event' then
    v_allowed := app_private.has_project_permission(v_file.project_id, 'hse.manage')
      or app_private.has_project_permission(v_file.project_id, 'records.create');
    select event.event_number, event.title into v_number, v_title
    from public.hse_events event
    where event.id = p_linked_record_id and event.project_id = v_file.project_id;
  else
    raise exception 'Invalid linked record type' using errcode = '22023';
  end if;

  if not v_allowed then
    raise exception 'Missing permission for linked record' using errcode = '42501';
  end if;
  if v_number is null or v_title is null then
    raise exception 'Linked project record was not found' using errcode = 'P0002';
  end if;

  insert into public.drawing_pins (
    organization_id, project_id, building_id, drawing_file_id, page_number,
    x_ratio, y_ratio, linked_record_type, linked_record_id,
    linked_record_number, linked_record_title, note, idempotency_key, created_by
  ) values (
    v_file.organization_id, v_file.project_id, v_file.building_id,
    v_file.id, p_page_number, p_x_ratio, p_y_ratio, p_linked_record_type,
    p_linked_record_id, v_number, v_title, nullif(btrim(p_note), ''),
    p_idempotency_key, v_actor
  ) returning * into v_pin;
  return v_pin;
end;
$function$;

-- The level of a drawing is set in the Project Documents register, by who may change the register. The level must be a
-- floor of one of the drawing's buildings.
create or replace function public.set_document_level(p_document_id uuid, p_level_node_id uuid)
returns public.project_documents
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_document public.project_documents;
begin
  select document.* into v_document from public.project_documents document where document.id = p_document_id for update;
  if v_document.id is null or not app_private.has_project_permission(v_document.project_id, 'documents.manage') then
    raise exception 'No right to change the document register' using errcode = '42501';
  end if;
  if p_level_node_id is not null and not exists (
    select 1 from public.location_nodes node
    where node.id = p_level_node_id and node.project_id = v_document.project_id and node.node_type = 'floor'
      and (coalesce(cardinality(v_document.building_ids), 0) = 0 or node.building_id = any (v_document.building_ids))
  ) then
    raise exception 'The level is not a floor of this drawing''s building' using errcode = '22023';
  end if;
  update public.project_documents set level_node_id = p_level_node_id where id = p_document_id returning * into v_document;
  return v_document;
end;
$$;

revoke all on function public.set_document_level(uuid, uuid) from public, anon;
grant execute on function public.set_document_level(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
