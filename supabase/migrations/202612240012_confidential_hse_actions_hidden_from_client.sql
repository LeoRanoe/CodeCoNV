-- An action that follows from a confidential HSE record carries that record's story in its title. The client portal
-- could read it in the list of contractor tasks. The contractor who owns it and CODECO still see it. No stored record changes.
create or replace function app_private.action_hidden_from_client(p_project_id uuid, p_action_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  -- A follow-up on an action points at that action, so the search goes back to the first source.
  with recursive origin as (
    select action.source_type, action.source_id
    from public.actions action where action.id = p_action_id and action.project_id = p_project_id
    union
    select earlier.source_type, earlier.source_id
    from origin join public.actions earlier
      on origin.source_type = 'action' and earlier.id = origin.source_id and earlier.project_id = p_project_id
  )
  select app_private.has_project_permission(p_project_id, 'portal.client')
    and not app_private.sees_project_setup(p_project_id)
    and exists (select 1 from origin join public.hse_events event
      on origin.source_type = 'hse' and event.id = origin.source_id
      where event.confidential);
$$;
revoke all on function app_private.action_hidden_from_client(uuid, uuid) from public, anon;
grant execute on function app_private.action_hidden_from_client(uuid, uuid) to authenticated;

do $patch$
declare
  v_old text := pg_get_functiondef('public.portal_project_status(uuid)'::regprocedure);
  v_new text;
begin
  v_new := replace(v_old,
    $a$and share.record_type <> 'document'$a$,
    $b$and share.record_type <> 'document'
        and not (share.record_type = 'action' and app_private.action_hidden_from_client(p_project_id, share.record_id))$b$);
  if v_new = v_old then raise exception 'portal_project_status: the list was not found'; end if;
  execute v_new;
end;
$patch$;

-- The files and events of a share follow this rule, and the updates of an action follow the next one.
alter policy portal_shares_select on public.portal_shares
  using (app_private.portal_internal(project_id)
    or (status <> 'withdrawn' and app_private.portal_audience_allowed(project_id, audience, party_id)
      and not (record_type = 'action' and app_private.action_hidden_from_client(project_id, record_id))));
alter policy actions_select on public.actions
  using (app_private.has_project_permission(project_id, 'actions.read')
    or (owner_user_id = (select auth.uid()) and app_private.can_access_project(project_id)
      and not app_private.action_hidden_from_client(project_id, id)));
-- The notification of an assigned action repeats its title.
alter policy notifications_select on public.notifications
  using (recipient_user_id = (select auth.uid())
    and not (source_type = 'action' and app_private.action_hidden_from_client(project_id, source_id)));
