-- Client request 11-12-2026: the client follows the status of all work, not only what CODECO
-- published. This gives a client portal account the counts per status and the list of tasks
-- assigned to contractors (code, title, contractor, status, deadline): statuses, not the records,
-- their descriptions, files or comments.

create or replace function public.portal_project_status(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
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
        'overdue', count(*) filter (where status not in ('verified', 'cancelled') and due_at < now()))
      from public.actions where project_id = p_project_id),
    'findings', (
      select jsonb_build_object(
        'open', count(*) filter (where status in ('open', 'assigned', 'in_progress', 'reopened')),
        'ready', count(*) filter (where status = 'ready_for_verification'),
        'closed', count(*) filter (where status = 'closed'),
        'overdue', count(*) filter (where status not in ('draft', 'closed', 'rejected', 'cancelled') and due_at < now()))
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
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.portal_project_status(uuid) from public, anon;
grant execute on function public.portal_project_status(uuid) to authenticated;
