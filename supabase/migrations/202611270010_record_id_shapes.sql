-- V5 · Excel `START HERE` row 29 "Record IDs": <PROJECT CODE>-<FORM CODE>-<YYYY>-<NNNN> for every form.
-- 1. Change Orders and Technical Instructions were created as CO-001 and TI-<PROJECT>-001: the old-shape rule of
--    assign_v5_record_id only knew four-digit numbers. A new record of a v5 form in a session now always gets its v5
--    number unless it already carries one.
-- 2. A near miss is a record of the HSE Incident Registration form (spec_form_of: incident and near_miss), so its form
--    code is INC, not HSE.
-- Existing numbers are not changed: links, exports and reports that name them keep working.

create or replace function public.v5_form_code(p_table text, p_type text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_table = 'findings' then case when p_type = 'ncr' then 'NCR' else 'ISS' end
    when p_table = 'hse_events' then case when p_type in ('incident', 'near_miss') then 'INC' else 'HSE' end
    when p_table = 'inspections' then 'INS'
    when p_table = 'project_register_entries' then case p_type
      when 'delivery' then 'MAT'
      when 'technical_instruction' then 'TI'
      when 'change_order' then 'CO'
      when 'delay_report' then 'PDR'
      when 'lessons_learned' then 'LL'
      when 'agreement' then 'AGR'
      when 'works_ongoing' then 'WO'
      when 'works_completed' then 'WC'
      else null end
    else null end
$$;

create or replace function public.assign_v5_record_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_type text;
  v_code text;
  v_project text;
  v_year text;
  v_prefix text;
  v_next integer;
  v_number text;
  v_supplied text;
begin
  if tg_table_name = 'findings' then v_type := new.finding_type; v_supplied := new.finding_number;
  elsif tg_table_name = 'hse_events' then v_type := new.event_type; v_supplied := new.event_number;
  elsif tg_table_name = 'project_register_entries' then v_type := new.register_type; v_supplied := new.entry_number;
  else v_type := null; v_supplied := new.inspection_number;
  end if;
  -- A row written without a session (a restore, an import, a seed) keeps the number it brings. In a session, a v5
  -- form gets its v5 number when the creation functions of earlier releases hand in one of their own shapes
  -- (Q-2026-0001, WO-0001, CO-001, TI-<PROJECT>-001) (V5, START HERE row 29).
  v_code := public.v5_form_code(tg_table_name, v_type);
  if v_code is null then
    return new;
  end if;
  select upper(btrim(project.code)) into v_project from public.projects project where project.id = new.project_id;
  if coalesce(v_project, '') = '' then
    return new;
  end if;
  if coalesce(btrim(v_supplied), '') <> '' then
    -- Only the shapes the earlier creation functions generate are replaced; a number handed in on purpose stays.
    if (select auth.uid()) is null
      or not (v_supplied ~ '^[A-Z]{1,4}-([0-9]{4}-)?[0-9]{4}$'
        or (v_code = 'CO' and v_supplied ~ '^CO-[0-9]{3,}$')
        or (v_code = 'TI' and left(v_supplied, 3) = 'TI-'
          and substring(v_supplied from 4) ~ ('^' || regexp_replace(v_project, '[^A-Z0-9-]+', '', 'g') || '-[0-9]{3,}$'))) then
      return new;
    end if;
  end if;
  v_year := to_char(timezone('America/Paramaribo', now()), 'YYYY');
  v_prefix := v_project || '-' || v_code || '-' || v_year || '-';
  perform pg_advisory_xact_lock(hashtextextended('v5-record-id:' || v_prefix, 0));

  if tg_table_name = 'findings' then
    select coalesce(max(substring(x.finding_number from '([0-9]+)$')::integer), 0) + 1 into v_next
      from public.findings x
      where x.project_id = new.project_id and left(x.finding_number, length(v_prefix)) = v_prefix;
    v_number := v_prefix || lpad(v_next::text, 4, '0');
    new.finding_number := v_number;
  elsif tg_table_name = 'hse_events' then
    select coalesce(max(substring(x.event_number from '([0-9]+)$')::integer), 0) + 1 into v_next
      from public.hse_events x
      where x.project_id = new.project_id and left(x.event_number, length(v_prefix)) = v_prefix;
    v_number := v_prefix || lpad(v_next::text, 4, '0');
    new.event_number := v_number;
  elsif tg_table_name = 'inspections' then
    select coalesce(max(substring(x.inspection_number from '([0-9]+)$')::integer), 0) + 1 into v_next
      from public.inspections x
      where x.project_id = new.project_id and left(x.inspection_number, length(v_prefix)) = v_prefix;
    v_number := v_prefix || lpad(v_next::text, 4, '0');
    new.inspection_number := v_number;
  else
    select coalesce(max(substring(x.entry_number from '([0-9]+)$')::integer), 0) + 1 into v_next
      from public.project_register_entries x
      where x.project_id = new.project_id and left(x.entry_number, length(v_prefix)) = v_prefix;
    v_number := v_prefix || lpad(v_next::text, 4, '0');
    new.entry_number := v_number;
  end if;
  return new;
end;
$function$;
