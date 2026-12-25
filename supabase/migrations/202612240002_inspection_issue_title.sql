-- The issue made of a failed checklist point got a Dutch title, also in the English interface. "Fail" is the word on the
-- checklist in both languages. Only issues made from now on; nothing stored is rewritten.
create or replace function public.complete_project_inspection(p_inspection_id uuid)
returns public.inspections
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := (select auth.uid());
  v_inspection public.inspections;
  v_response record;
  v_missing integer;
  v_failed integer;
begin
  select inspection.* into v_inspection from public.inspections inspection where inspection.id = p_inspection_id for update;
  if not found or not app_private.has_project_permission(v_inspection.project_id, 'inspections.manage') then
    raise exception 'Inspection not found or not editable' using errcode = '42501';
  end if;
  select count(*) into v_missing from public.checklist_items item
    where item.template_id = v_inspection.template_id and item.required
      and not exists (select 1 from public.inspection_responses response where response.inspection_id = v_inspection.id and response.checklist_item_id = item.id);
  if v_missing > 0 then raise exception '% required inspection answers are missing', v_missing using errcode = '23514'; end if;
  select count(*) into v_failed from public.inspection_responses response
    where response.inspection_id = v_inspection.id and response.is_nonconforming;

  for v_response in
    select response.*, item.prompt, item.failure_severity
    from public.inspection_responses response
    join public.checklist_items item on item.id = response.checklist_item_id
    where response.inspection_id = v_inspection.id and response.is_nonconforming
      and not exists (select 1 from public.findings finding where finding.inspection_response_id = response.id)
  loop
    perform public.create_project_finding(
      v_inspection.project_id, v_inspection.building_id, v_inspection.day_report_id,
      v_inspection.id, v_response.id, 'deficiency',
      'Fail: ' || left(v_response.prompt, 180),
      coalesce(v_response.notes, v_response.prompt), v_response.failure_severity,
      null, null, 'inspection-finding:' || v_response.id::text
    );
  end loop;

  update public.inspections set
    status = case when v_failed > 0 then 'failed' else 'passed' end,
    completed_at = now(), executed_by = coalesce(executed_by, v_actor)
  where id = v_inspection.id returning * into v_inspection;
  return v_inspection;
end;
$$;
