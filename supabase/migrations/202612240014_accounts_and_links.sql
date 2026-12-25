-- Closed accounts, new PINs, answers through a share link and a lost authenticator. Functions and triggers only: no
-- existing row is changed.

-- 1. A new PIN and a suspended or revoked account end the open sessions, in the same transaction. Supabase offers no
--    sign-out by user id (admin.signOut needs the person's own token); removing the session row is what it does itself,
--    and the refresh tokens go with it.
create or replace function app_private.end_open_sessions()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  delete from auth.sessions where user_id = new.user_id;
  return null;
end;
$$;
revoke all on function app_private.end_open_sessions() from public, anon, authenticated;

drop trigger if exists end_sessions_after_new_pin on public.pin_accounts;
create trigger end_sessions_after_new_pin
after update of pin_hash on public.pin_accounts
for each row when (new.pin_hash is distinct from old.pin_hash)
execute function app_private.end_open_sessions();

drop trigger if exists end_sessions_after_closing on public.organization_memberships;
create trigger end_sessions_after_closing
after update of status on public.organization_memberships
for each row when (new.status is distinct from old.status and new.status in ('suspended', 'revoked'))
execute function app_private.end_open_sessions();

-- 2. A share link stays valid after its maker left: it is the only way in for a contractor without an account. A project
--    manager already sees every active link at the issue and can withdraw it. The answer, however, was only announced to
--    the maker; when that person no longer has access it now goes to the project managers.
create or replace function app_private.redirect_share_answer()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  -- The rule of the portals (202612240013): the person who shared, or the project managers when that person has no access
  -- any more. A project manager has access, so the insert below is not redirected again.
  if new.recipient_user_id in (select app_private.portal_answer_recipients(new.project_id, new.recipient_user_id)) then return new; end if;
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id)
  select new.organization_id, new.project_id, manager.user_id, new.notification_type, new.title, new.body, new.source_type, new.source_id
  from app_private.portal_answer_recipients(new.project_id, new.recipient_user_id) manager(user_id);
  if found then return null; end if;
  return new;
end;
$$;
revoke all on function app_private.redirect_share_answer() from public, anon, authenticated;

drop trigger if exists redirect_share_answer on public.notifications;
create trigger redirect_share_answer
before insert on public.notifications
-- Only the share workflow on the server: a browser session must not reach other recipients through this function.
for each row when (new.source_type = 'external_share_response' and current_user not in ('authenticated', 'anon'))
execute function app_private.redirect_share_answer();

-- 3. Whether the caller may reset the two-step verification of this person: a member administrator, for somebody else in
--    the organisation, who holds no right anywhere that the caller does not hold. The authenticator belongs to the whole
--    account, so rights in another organisation count too.
create or replace function public.can_reset_second_step(p_organization_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(p_user_id <> (select auth.uid()), false)
    and app_private.has_organization_permission(p_organization_id, 'members.manage')
    and exists (
      select 1 from public.organization_memberships membership
      where membership.organization_id = p_organization_id and membership.user_id = p_user_id and membership.status <> 'revoked'
    )
    and not exists (
      select 1
      from public.organization_memberships membership
      join public.organization_member_roles member_role on member_role.membership_id = membership.id
      join public.role_permissions permission on permission.role_id = member_role.role_id
      where membership.user_id = p_user_id and membership.status <> 'revoked'
        and not app_private.has_organization_permission(membership.organization_id, permission.permission_code)
    )
    and not exists (
      select 1
      from public.project_memberships membership
      join public.project_member_roles member_role on member_role.membership_id = membership.id
      join public.role_permissions permission on permission.role_id = member_role.role_id
      where membership.user_id = p_user_id and membership.status <> 'revoked'
        and not app_private.has_project_permission(membership.project_id, permission.permission_code)
    );
$$;
revoke all on function public.can_reset_second_step(uuid, uuid) from public, anon;
grant execute on function public.can_reset_second_step(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
