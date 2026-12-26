-- The administrator puts a project away (archive) or throws it away (delete), and can bring both back.
-- Signed records and their history are never erased: a deleted project is taken out of everybody's sight instead.
-- Its members are suspended, which closes the app, both portals and the PIN sign-in, and its code comes free for a new project.

alter table public.projects
  add column deleted_at timestamptz,
  add column deleted_by uuid references auth.users(id),
  add column deleted_code text,
  add column deleted_memberships uuid[],
  add constraint projects_deleted_check check (deleted_at is null or (status = 'archived' and deleted_code is not null));

create or replace function app_private.validate_project_information()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.timezone is distinct from old.timezone
      and not exists (select 1 from pg_catalog.pg_timezone_names zone where zone.name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  -- Whoever sets up a project may change its details, not put it away or bring it back.
  if ((new.status = 'archived') is distinct from (old.status = 'archived')
      or (new.deleted_at, new.deleted_by, new.deleted_code, new.deleted_memberships)
        is distinct from (old.deleted_at, old.deleted_by, old.deleted_code, old.deleted_memberships))
      and (select auth.uid()) is not null
      and not app_private.has_organization_permission(old.organization_id, 'projects.manage') then
    raise exception 'Only the administrator can archive, delete or restore a project' using errcode = '42501';
  end if;
  new.name := btrim(new.name);
  new.location := btrim(coalesce(new.location, ''));
  new.client_name := nullif(btrim(coalesce(new.client_name, '')), '');
  new.currency := nullif(upper(btrim(coalesce(new.currency, ''))), '');
  return new;
end;
$$;

/** The project, locked, for somebody who may put projects away. */
create function app_private.project_to_put_away(p_project_id uuid)
returns public.projects
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_project public.projects;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if v_project.id is null or not app_private.has_organization_permission(v_project.organization_id, 'projects.manage') then
    raise exception 'Only the administrator can archive, delete or restore a project' using errcode = '42501';
  end if;
  return v_project;
end;
$$;

create function public.archive_project(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform app_private.project_to_put_away(p_project_id);
  update public.projects set status = 'archived' where id = p_project_id and status <> 'archived';
  update public.report_schedules set active = false where project_id = p_project_id and active;
end;
$$;

create function public.delete_project(p_project_id uuid, p_confirm_name text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_project public.projects := app_private.project_to_put_away(p_project_id);
  v_members uuid[];
begin
  if v_project.deleted_at is not null then return; end if;
  if lower(btrim(coalesce(p_confirm_name, ''))) <> lower(v_project.name) then
    raise exception 'The typed name is not the name of this project' using errcode = '23514';
  end if;
  with suspended as (
    update public.project_memberships set status = 'suspended'
    where project_id = p_project_id and status = 'active' returning id
  )
  select coalesce(array_agg(id), '{}') into v_members from suspended;
  update public.external_share_links set revoked_at = now() where project_id = p_project_id and revoked_at is null;
  update public.report_schedules set active = false where project_id = p_project_id and active;
  update public.projects
  set status = 'archived', deleted_at = now(), deleted_by = (select auth.uid()), deleted_code = code,
      -- A code is unique per company and 40 characters at most.
      code = left(code, 31) || '~' || left(id::text, 8), deleted_memberships = v_members
  where id = p_project_id;
end;
$$;

/** Brings a finished, archived or deleted project back and answers with its code, which gets a number when a newer project uses it. */
create function public.restore_project(p_project_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_project public.projects := app_private.project_to_put_away(p_project_id);
  v_code text := coalesce(v_project.deleted_code, v_project.code);
  v_number integer := 1;
begin
  if v_project.status not in ('archived', 'completed') then return v_project.code; end if;
  while exists (select 1 from public.projects other
      where other.organization_id = v_project.organization_id and other.id <> p_project_id and other.code = v_code) loop
    v_number := v_number + 1;
    v_code := left(v_project.deleted_code, 36) || '-' || v_number;
  end loop;
  update public.project_memberships set status = 'active'
  where project_id = p_project_id and status = 'suspended' and id = any (v_project.deleted_memberships);
  update public.projects
  set status = 'active', code = v_code, deleted_at = null, deleted_by = null, deleted_code = null, deleted_memberships = null
  where id = p_project_id;
  return v_code;
end;
$$;

revoke all on function app_private.project_to_put_away(uuid) from public, anon, authenticated;
revoke all on function public.archive_project(uuid) from public, anon;
revoke all on function public.delete_project(uuid, text) from public, anon;
revoke all on function public.restore_project(uuid) from public, anon;
grant execute on function public.archive_project(uuid) to authenticated;
grant execute on function public.delete_project(uuid, text) to authenticated;
grant execute on function public.restore_project(uuid) to authenticated;

-- Lessons of a deleted project leave the shared list with it.
CREATE OR REPLACE FUNCTION public.list_shared_lessons(p_organization_id uuid)
 RETURNS TABLE(entry_id uuid, project_id uuid, project_name text, project_code text, entry_number text, title text, occurred_at timestamp with time zone, details jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'app_private'
AS $function$
  select entry.id, project.id, project.name, project.code, entry.entry_number, entry.title, entry.occurred_at,
    jsonb_build_object(
      'spec', coalesce(entry.details -> 'spec', '{}'::jsonb) - array['action_owner_ref', 'reviewed_by_user_id'],
      'issue', entry.details -> 'issue', 'cause', entry.details -> 'cause',
      'solution_improvement', entry.details -> 'solution_improvement', 'expected_results', entry.details -> 'expected_results',
      'project_phase', entry.details -> 'project_phase'
    )
  from public.project_register_entries entry
  join public.projects project on project.id = entry.project_id
  where project.organization_id = p_organization_id
    and project.deleted_at is null
    and entry.register_type = 'lessons_learned'
    and entry.status <> 'cancelled'
    and entry.details #>> '{spec,review_status}' in ('Submitted (shared)', 'Approved for Sharing')
    and (select auth.uid()) is not null
    and exists (select 1 from public.projects own
      where own.organization_id = p_organization_id and app_private.sees_project_setup(own.id))
    and (
      exists (select 1 from public.organization_memberships membership
        where membership.organization_id = p_organization_id and membership.user_id = (select auth.uid()) and membership.status = 'active')
      or exists (select 1 from public.project_memberships membership
        where membership.organization_id = p_organization_id and membership.user_id = (select auth.uid()) and membership.status = 'active')
    )
  order by entry.occurred_at desc
  limit 500;
$function$

;
