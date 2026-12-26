-- Something is overdue once its day on site is over, the rule the app already uses for the work list.
-- The client portal called it overdue from the exact time, so one project showed two different counts
-- between that time and midnight. Only the two comparisons change.

CREATE OR REPLACE FUNCTION public.portal_project_status(p_project_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if not (app_private.has_project_permission(p_project_id, 'portal.client')
      or app_private.has_project_permission(p_project_id, 'records.read')) then
    raise exception 'Only the client portal and project staff see the project status' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'actions', (
      select jsonb_build_object(
        'open', count(*) filter (where status in ('open', 'accepted')),
        'inProgress', count(*) filter (where status = 'in_progress'),
        'ready', count(*) filter (where status = 'ready_for_verification'),
        'done', count(*) filter (where status = 'verified'),
        'overdue', count(*) filter (where status not in ('verified', 'cancelled') and (due_at at time zone 'America/Paramaribo')::date < (now() at time zone 'America/Paramaribo')::date))
      from public.actions where project_id = p_project_id),
    'findings', (
      select jsonb_build_object(
        'open', count(*) filter (where status in ('open', 'assigned', 'in_progress', 'reopened')),
        'ready', count(*) filter (where status = 'ready_for_verification'),
        'closed', count(*) filter (where status = 'closed'),
        'overdue', count(*) filter (where status not in ('draft', 'closed', 'rejected', 'cancelled') and (due_at at time zone 'America/Paramaribo')::date < (now() at time zone 'America/Paramaribo')::date))
      from public.findings where project_id = p_project_id),
    'inspections', (
      select jsonb_build_object(
        'planned', count(*) filter (where status in ('planned', 'in_progress', 'ready_for_reinspection')),
        'passed', count(*) filter (where status = 'passed'),
        'failed', count(*) filter (where status = 'failed'))
      from public.inspections where project_id = p_project_id),
    'contractorTasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', share.id,
        'code', share.record_code,
        'title', share.title,
        'party', party.name,
        'recordType', share.record_type,
        'requestedAction', share.requested_action,
        'status', share.status,
        'dueAt', share.due_at,
        'assignedAt', share.assigned_at
      ) order by (share.status in ('closed', 'accepted', 'verified', 'approved', 'superseded')), share.due_at nulls last, share.assigned_at desc)
      from public.portal_shares share
      join public.parties party on party.id = share.party_id
      where share.project_id = p_project_id
        and share.audience = 'contractor'
        and share.status <> 'withdrawn'
        and share.record_type <> 'document'
        and not (share.record_type = 'action' and app_private.action_hidden_from_client(p_project_id, share.record_id))
        and not (share.record_type = 'hse' and exists (
          select 1 from public.hse_events event where event.id = share.record_id and event.confidential))
    ), '[]'::jsonb)
  );
end;
$function$;
