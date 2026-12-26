-- A contractor or client who signs in to a portal could ask the data interface for the list of companies on the
-- project, its settings, and who the other members are. The portal screens never show these. From now on such an
-- account reads its own company and its own membership, and the names of CODECO's people and of its own company.
-- Only row rules and one lookup function change; no stored record does.
create or replace function app_private.sees_project_setup(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select app_private.can_access_project(p_project_id) and (
    app_private.has_project_permission(p_project_id, 'records.read')
    or app_private.portal_internal(p_project_id)
    or not (app_private.has_project_permission(p_project_id, 'portal.contractor')
      or app_private.has_project_permission(p_project_id, 'portal.client')));
$$;
revoke all on function app_private.sees_project_setup(uuid) from public, anon;
grant execute on function app_private.sees_project_setup(uuid) to authenticated;

alter policy parties_select on public.parties
  using (app_private.sees_project_setup(project_id) or id = app_private.portal_party(project_id));
alter policy project_settings_select on public.project_settings
  using (app_private.sees_project_setup(project_id));
alter policy project_memberships_select on public.project_memberships
  using (user_id = (select auth.uid()) or app_private.sees_project_setup(project_id));
alter policy project_member_roles_select on public.project_member_roles
  using (app_private.sees_project_setup(project_id)
    or exists (select 1 from public.project_memberships own where own.id = membership_id and own.user_id = (select auth.uid())));

create or replace function app_private.can_view_profile(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p_user_id = (select auth.uid())
    or exists (
      select 1
      from public.project_memberships mine
      join public.project_memberships theirs on theirs.project_id = mine.project_id
      where mine.user_id = (select auth.uid())
        and mine.status = 'active'
        and theirs.user_id = p_user_id
        and theirs.status = 'active'
        and (theirs.portal_party_id is null or theirs.portal_party_id = mine.portal_party_id
          or app_private.sees_project_setup(mine.project_id))
    );
$$;
