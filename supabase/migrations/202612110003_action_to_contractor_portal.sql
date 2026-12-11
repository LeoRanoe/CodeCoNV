-- Client request 11-12-2026: the project manager assigns work to a contractor; the contractor
-- sees it in its own portal. A new action whose responsible party is a contractor with an active
-- portal account is shared with that portal straight away ("Uitvoeren en melden", same deadline).
-- The action is saved whatever happens here: a role without portal.share, or a sharing error,
-- leaves it to CODECO to share by hand from the action.

create or replace function app_private.share_new_action_with_contractor()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.owner_party_id is null
    or not exists (select 1 from public.parties party
      where party.id = new.owner_party_id and party.active and party.party_type in ('contractor', 'subcontractor'))
    or not exists (select 1 from public.project_memberships membership
      where membership.project_id = new.project_id and membership.portal_party_id = new.owner_party_id and membership.status = 'active')
    or not app_private.has_project_permission(new.project_id, 'portal.share') then
    return new;
  end if;
  begin
    perform public.share_to_portal(new.project_id, 'contractor', new.owner_party_id, 'action', new.id,
      new.title, new.description, 'implement', new.priority, new.due_at, '{}'::uuid[], null);
  exception when others then
    raise warning 'Action % was not shared with the contractor portal: %', new.action_number, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function app_private.share_new_action_with_contractor() from public, anon, authenticated;

drop trigger if exists actions_share_with_contractor on public.actions;
create trigger actions_share_with_contractor after insert on public.actions
  for each row execute function app_private.share_new_action_with_contractor();
