-- An action's own status reaches its portal items, as findings already do (202611240004):
-- * verified or cancelled closes what is still open about the action in the portals;
-- * sent back from ready_for_verification returns the contractor's submission for another round.
-- A client's approve/reject decision stays as decided. Every move is written to portal_events, so the contractor and the client see who did it.

create or replace function app_private.action_moves_portal_items()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_share public.portal_shares;
  v_actor uuid := (select auth.uid());
  v_to text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  for v_share in
    select * from public.portal_shares
    where record_type = 'action' and record_id = new.id and project_id = new.project_id
      and status not in ('closed', 'withdrawn', 'superseded', 'approved', 'rejected')
    for update
  loop
    v_to := case
      when new.status in ('verified', 'cancelled') then 'closed'
      when old.status = 'ready_for_verification' and new.status in ('open', 'accepted', 'in_progress')
        and v_share.status in ('submitted_for_verification', 'responded') then 'returned'
    end;
    continue when v_to is null;
    update public.portal_shares set status = v_to, updated_at = now(),
      closed_at = case when v_to = 'closed' then now() else closed_at end
    where id = v_share.id;
    insert into public.portal_events (organization_id, project_id, share_id, round, action, actor_user_id, actor_name, actor_side,
      comment, previous_status, resulting_status)
    values (v_share.organization_id, v_share.project_id, v_share.id, v_share.round,
      case v_to when 'closed' then 'close' else 'return' end, coalesce(v_actor, v_share.assigned_by),
      (select display_name from public.profiles where id = coalesce(v_actor, v_share.assigned_by)), 'codeco',
      case
        when new.status = 'verified' then 'The work was verified and the action closed.'
        when new.status = 'cancelled' then 'The action was cancelled.'
        else 'The work was sent back for another round.'
      end,
      v_share.status, v_to);
    if v_to = 'returned' then
      perform app_private.notify_portal_party(v_share,
        'Portal update' || coalesce(': ' || v_share.record_code, ''),
        'Sign in to the portal to see the update.', 'review_requested');
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function app_private.action_moves_portal_items() from public, anon, authenticated;

drop trigger if exists actions_move_portal_items on public.actions;
create trigger actions_move_portal_items after update of status on public.actions
  for each row execute function app_private.action_moves_portal_items();

-- Bring items already out of step in line: verified or cancelled actions whose portal item is still open.
update public.portal_shares share set status = 'closed', closed_at = now(), updated_at = now()
from public.actions action
where share.record_type = 'action' and share.record_id = action.id and share.project_id = action.project_id
  and action.status in ('verified', 'cancelled')
  and share.status not in ('closed', 'withdrawn', 'superseded', 'approved', 'rejected');
