-- Gecombineerde audit 28-11-2026 (v5/integratie).
--
-- G02 · Excel `Form Steps & Location` L3: "places a pin or draws an area … Store document ID, revision, page, x/y (0–1,
--   relative to page) or polygon." A record's pin may carry an area: a polygon of 3-200 points, each [x, y] relative to
--   the page (0-1). The pin's own x/y is the centre of the area, so every reader of pins keeps working.
-- G03 · L3 "Pin fills / suggests the Exact location text (grid / room) when the drawing has grid metadata; otherwise user
--   completes text." A drawing in the Project Documents register can carry its grid: the column and row labels and the
--   part of the page they span. Without it the supervisor types the exact location (now required on Photos too).
-- G05 · Rapportsjablonen v1.2 §2 (scheduled reports are mailed as PDF and Word): without the conversion service a
--   delivery is not sent as something else. It waits ('waiting', with the reason) and is sent when the service is back;
--   a delivery that failed three times can be put back in the queue by whoever may edit the schedules.

-- ---------------------------------------------------------------- G02 area on the drawing
alter table public.drawing_pins add column if not exists area_points jsonb;
alter table public.drawing_pins drop constraint if exists drawing_pins_area_points_check;
alter table public.drawing_pins add constraint drawing_pins_area_points_check
  check (area_points is null or (jsonb_typeof(area_points) = 'array' and jsonb_array_length(area_points) between 3 and 200));
comment on column public.drawing_pins.area_points is
  'Form Steps & Location L3: the area drawn on the drawing page, [[x, y], ...] relative to the page (0-1); x_ratio/y_ratio is its centre.';

create or replace function public.set_drawing_pin_area(p_pin_id uuid, p_points jsonb)
returns public.drawing_pins
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_pin public.drawing_pins;
  v_point jsonb;
  v_x numeric;
  v_y numeric;
  v_sum_x numeric := 0;
  v_sum_y numeric := 0;
  v_count integer := 0;
  v_allowed boolean;
begin
  select pin.* into v_pin from public.drawing_pins pin where pin.id = p_pin_id for update;
  if not found then raise exception 'Drawing pin not found' using errcode = 'P0002'; end if;
  -- The same people who may place a form record's pin (202611270007) may give it an area; other pins need files.manage.
  v_allowed := app_private.has_project_permission(v_pin.project_id, 'files.manage')
    or case v_pin.linked_record_type
      when 'register_entry' then app_private.has_project_permission(v_pin.project_id, 'records.create') or app_private.has_project_permission(v_pin.project_id, 'records.edit')
      when 'hse_event' then app_private.has_project_permission(v_pin.project_id, 'hse.manage') or app_private.has_project_permission(v_pin.project_id, 'records.create')
      when 'observation' then app_private.has_project_permission(v_pin.project_id, 'findings.manage') or app_private.has_project_permission(v_pin.project_id, 'findings.create') or app_private.has_project_permission(v_pin.project_id, 'findings.verify')
      when 'inspection' then app_private.has_project_permission(v_pin.project_id, 'inspections.manage')
      else false end;
  if (select auth.uid()) is null or not v_allowed then
    raise exception 'No right to change this pin' using errcode = '42501';
  end if;
  if v_pin.status <> 'active' then raise exception 'Only an active drawing pin can be changed' using errcode = '23514'; end if;

  if p_points is null or p_points = 'null'::jsonb then
    update public.drawing_pins set area_points = null where id = v_pin.id returning * into v_pin;
    return v_pin;
  end if;
  if jsonb_typeof(p_points) <> 'array' or jsonb_array_length(p_points) not between 3 and 200 then
    raise exception 'An area needs 3 to 200 points' using errcode = '22023';
  end if;
  for v_point in select value from jsonb_array_elements(p_points) loop
    if jsonb_typeof(v_point) <> 'array' or jsonb_array_length(v_point) <> 2
      or jsonb_typeof(v_point -> 0) <> 'number' or jsonb_typeof(v_point -> 1) <> 'number' then
      raise exception 'Every point of an area is [x, y]' using errcode = '22023';
    end if;
    v_x := (v_point ->> 0)::numeric;
    v_y := (v_point ->> 1)::numeric;
    if v_x not between 0 and 1 or v_y not between 0 and 1 then
      raise exception 'Area points are relative to the page (0-1)' using errcode = '22023';
    end if;
    v_sum_x := v_sum_x + v_x;
    v_sum_y := v_sum_y + v_y;
    v_count := v_count + 1;
  end loop;
  update public.drawing_pins
  set area_points = p_points, x_ratio = round(v_sum_x / v_count, 6), y_ratio = round(v_sum_y / v_count, 6)
  where id = v_pin.id
  returning * into v_pin;
  return v_pin;
end;
$$;
revoke all on function public.set_drawing_pin_area(uuid, jsonb) from public, anon;
grant execute on function public.set_drawing_pin_area(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------- G03 grid metadata of a drawing
alter table public.project_documents add column if not exists drawing_grid jsonb;
alter table public.project_documents drop constraint if exists project_documents_drawing_grid_check;
alter table public.project_documents add constraint project_documents_drawing_grid_check check (
  drawing_grid is null or (
    jsonb_typeof(drawing_grid) = 'object'
    and jsonb_typeof(drawing_grid -> 'columns') = 'array' and jsonb_array_length(drawing_grid -> 'columns') between 1 and 60
    and jsonb_typeof(drawing_grid -> 'rows') = 'array' and jsonb_array_length(drawing_grid -> 'rows') between 1 and 60
  )
);
comment on column public.project_documents.drawing_grid is
  'Form Steps & Location L3: the drawing''s grid, {columns: [labels], rows: [labels], left, top, right, bottom} (page ratios); a pin then fills the Exact location (grid / room).';

create or replace function public.set_document_grid(p_document_id uuid, p_grid jsonb)
returns public.project_documents
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_document public.project_documents;
  v_left numeric;
  v_top numeric;
  v_right numeric;
  v_bottom numeric;
begin
  select document.* into v_document from public.project_documents document where document.id = p_document_id for update;
  if v_document.id is null or not app_private.has_project_permission(v_document.project_id, 'documents.manage') then
    raise exception 'No right to change the document register' using errcode = '42501';
  end if;
  if p_grid is not null and p_grid <> 'null'::jsonb then
    if jsonb_typeof(p_grid) <> 'object' or jsonb_typeof(p_grid -> 'columns') <> 'array' or jsonb_typeof(p_grid -> 'rows') <> 'array'
      or jsonb_array_length(p_grid -> 'columns') not between 1 and 60 or jsonb_array_length(p_grid -> 'rows') not between 1 and 60
      or exists (select 1 from jsonb_array_elements(p_grid -> 'columns') label where jsonb_typeof(label) <> 'string' or length(label #>> '{}') not between 1 and 12)
      or exists (select 1 from jsonb_array_elements(p_grid -> 'rows') label where jsonb_typeof(label) <> 'string' or length(label #>> '{}') not between 1 and 12) then
      raise exception 'A grid has 1-60 column labels and 1-60 row labels of at most 12 characters' using errcode = '22023';
    end if;
    v_left := coalesce((p_grid ->> 'left')::numeric, 0);
    v_top := coalesce((p_grid ->> 'top')::numeric, 0);
    v_right := coalesce((p_grid ->> 'right')::numeric, 1);
    v_bottom := coalesce((p_grid ->> 'bottom')::numeric, 1);
    if v_left < 0 or v_top < 0 or v_right > 1 or v_bottom > 1 or v_left >= v_right or v_top >= v_bottom then
      raise exception 'The grid lies on the page: 0 <= left < right <= 1 and 0 <= top < bottom <= 1' using errcode = '22023';
    end if;
    p_grid := jsonb_build_object('columns', p_grid -> 'columns', 'rows', p_grid -> 'rows', 'left', v_left, 'top', v_top, 'right', v_right, 'bottom', v_bottom);
  else
    p_grid := null;
  end if;
  update public.project_documents set drawing_grid = p_grid where id = p_document_id returning * into v_document;
  return v_document;
end;
$$;
revoke all on function public.set_document_grid(uuid, jsonb) from public, anon;
grant execute on function public.set_document_grid(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------- G05 a delivery waits for the conversion service
alter table public.report_schedule_deliveries drop constraint if exists report_schedule_deliveries_status_check;
alter table public.report_schedule_deliveries add constraint report_schedule_deliveries_status_check
  check (status in ('pending', 'waiting', 'sending', 'sent', 'failed', 'skipped'));
drop index if exists public.report_schedule_deliveries_open_idx;
create index if not exists report_schedule_deliveries_open_idx on public.report_schedule_deliveries (status, created_at) where status in ('pending', 'waiting', 'failed');

-- The scheduler cannot make PDF and Word now: open deliveries wait with the reason; no attempt is used up.
create or replace function public.hold_report_deliveries(p_reason text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_count integer;
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler may hold deliveries' using errcode = '42501';
  end if;
  update public.report_schedule_deliveries
  set status = 'waiting', failure_reason = left(coalesce(nullif(btrim(p_reason), ''), 'Waiting for the document conversion service'), 500), updated_at = now()
  where status in ('pending', 'waiting') or (status = 'failed' and attempts < 3);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.hold_report_deliveries(text) from public, anon, authenticated;
grant execute on function public.hold_report_deliveries(text) to service_role;

-- Waiting deliveries are claimed like pending ones once the scheduler can make the files again.
create or replace function public.claim_report_deliveries(p_limit integer default 10)
returns setof public.report_schedule_deliveries
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.role()) is distinct from 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Only the scheduler may send reports' using errcode = '42501';
  end if;
  return query
  update public.report_schedule_deliveries delivery
  set status = 'sending', attempts = delivery.attempts + 1, claimed_at = now(), updated_at = now()
  where delivery.id in (
    select open.id from public.report_schedule_deliveries open
    where (open.status in ('pending', 'waiting', 'failed') and open.attempts < 3)
       or (open.status = 'sending' and open.claimed_at < now() - interval '10 minutes' and open.attempts < 3)
    order by open.created_at
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update skip locked
  )
  returning delivery.*;
end;
$$;
revoke all on function public.claim_report_deliveries(integer) from public, anon, authenticated;
grant execute on function public.claim_report_deliveries(integer) to service_role;

-- Recovery: a delivery that failed (three attempts) or waits goes back to the queue; the next scheduler run sends it.
create or replace function public.retry_report_delivery(p_delivery_id uuid)
returns public.report_schedule_deliveries
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare v_delivery public.report_schedule_deliveries;
begin
  select delivery.* into v_delivery from public.report_schedule_deliveries delivery where delivery.id = p_delivery_id for update;
  if v_delivery.id is null or not app_private.has_project_permission(v_delivery.project_id, 'reports.edit') then
    raise exception 'No right to send this report again' using errcode = '42501';
  end if;
  if v_delivery.status not in ('failed', 'waiting') then
    raise exception 'Only a failed or waiting delivery can be sent again' using errcode = '22023';
  end if;
  update public.report_schedule_deliveries
  set status = 'pending', attempts = 0, claimed_at = null, updated_at = now()
  where id = p_delivery_id
  returning * into v_delivery;
  return v_delivery;
end;
$$;
revoke all on function public.retry_report_delivery(uuid) from public, anon;
grant execute on function public.retry_report_delivery(uuid) to authenticated;

notify pgrst, 'reload schema';
