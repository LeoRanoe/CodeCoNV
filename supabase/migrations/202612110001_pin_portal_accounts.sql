-- Portal accounts without email (client request 11-12-2026): CODECO creates a contractor or
-- client account in the app with a name and a PIN. The name is the login name; the PIN is stored
-- as a bcrypt hash. The auth user behind it has a generated address that never receives mail and
-- a random password nobody knows; /api/auth/pin signs it in after verify_pin_login says yes.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.pin_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  login_name text not null check (char_length(trim(login_name)) between 2 and 60),
  login_key text generated always as (lower(regexp_replace(trim(login_name), '\s+', ' ', 'g'))) stored,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists pin_accounts_login_key_idx on public.pin_accounts (login_key);
create index if not exists pin_accounts_organization_idx on public.pin_accounts (organization_id);
alter table public.pin_accounts enable row level security;
-- No policies: only the functions below read or write this table.
revoke all on public.pin_accounts from anon, authenticated;

-- Attempts per client address, so one address cannot walk through many login names.
create table if not exists app_private.pin_login_attempts (
  client_key text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists pin_login_attempts_key_idx on app_private.pin_login_attempts (client_key, attempted_at);

create or replace function app_private.pin_role_allowed(p_role_code text)
returns boolean
language sql
immutable
as $$
  select p_role_code in ('contractor_admin', 'contractor_representative', 'contractor_readonly',
    'client_viewer', 'client_reviewer', 'client_approver', 'client_admin');
$$;

create or replace function app_private.check_pin(p_pin text)
returns void
language plpgsql
immutable
as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{4,8}$' then
    raise exception 'A PIN has 4 to 8 digits' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.create_pin_account(
  p_organization_id uuid,
  p_project_id uuid,
  p_user_id uuid,
  p_login_name text,
  p_pin text,
  p_role_code text,
  p_party_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := (select auth.uid());
  v_party public.parties;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not app_private.has_organization_permission(p_organization_id, 'members.manage') then
    raise exception 'Missing members.manage permission' using errcode = '42501';
  end if;
  if not app_private.pin_role_allowed(p_role_code) then
    raise exception 'A PIN account is a contractor or client portal account' using errcode = '22023';
  end if;
  perform app_private.check_pin(p_pin);
  if char_length(trim(coalesce(p_login_name, ''))) not between 2 and 60 then
    raise exception 'The name has 2 to 60 characters' using errcode = '22023';
  end if;
  select * into v_party from public.parties where id = p_party_id and project_id = p_project_id and active;
  if v_party.id is null then raise exception 'The organisation is not a party of this project' using errcode = '22023'; end if;
  if (p_role_code like 'client_%') <> (v_party.party_type = 'client') then
    raise exception 'A client account belongs to the client, a contractor account to a contractor' using errcode = '22023';
  end if;
  if exists (select 1 from public.pin_accounts where login_key = lower(regexp_replace(trim(p_login_name), '\s+', ' ', 'g'))) then
    raise exception 'This name is already in use' using errcode = '23505';
  end if;

  perform public.provision_internal_user(p_organization_id, p_user_id, trim(p_login_name), p_role_code, p_project_id);
  perform public.set_project_member_portal_party(p_project_id, p_user_id, p_party_id);

  insert into public.pin_accounts (user_id, organization_id, project_id, login_name, pin_hash, created_by)
  values (p_user_id, p_organization_id, p_project_id, trim(p_login_name),
    extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), v_actor);

  insert into public.audit_events (organization_id, project_id, actor_user_id, operation, table_name, record_id, new_values)
  values (p_organization_id, p_project_id, v_actor, 'INSERT', 'pin_accounts', p_user_id,
    jsonb_build_object('login_name', trim(p_login_name), 'role_code', p_role_code, 'party_id', p_party_id));

  return jsonb_build_object('userId', p_user_id, 'loginName', trim(p_login_name), 'roleCode', p_role_code, 'partyId', p_party_id);
end;
$$;
revoke all on function public.create_pin_account(uuid, uuid, uuid, text, text, text, uuid) from public, anon;
grant execute on function public.create_pin_account(uuid, uuid, uuid, text, text, text, uuid) to authenticated;

create or replace function public.set_pin_account_pin(p_user_id uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_account public.pin_accounts;
begin
  select * into v_account from public.pin_accounts where user_id = p_user_id for update;
  if v_account.user_id is null then raise exception 'PIN account not found' using errcode = 'P0002'; end if;
  if not app_private.has_organization_permission(v_account.organization_id, 'members.manage') then
    raise exception 'Missing members.manage permission' using errcode = '42501';
  end if;
  perform app_private.check_pin(p_pin);
  update public.pin_accounts
  set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), failed_attempts = 0, locked_until = null, updated_at = now()
  where user_id = p_user_id;
  insert into public.audit_events (organization_id, project_id, actor_user_id, operation, table_name, record_id, new_values)
  values (v_account.organization_id, v_account.project_id, (select auth.uid()), 'UPDATE', 'pin_accounts', p_user_id,
    jsonb_build_object('pin_changed', true));
end;
$$;
revoke all on function public.set_pin_account_pin(uuid, text) from public, anon;
grant execute on function public.set_pin_account_pin(uuid, text) to authenticated;

create or replace function public.list_pin_accounts(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if not app_private.has_organization_permission(p_organization_id, 'members.manage') then
    raise exception 'Missing members.manage permission' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', account.user_id,
      'loginName', account.login_name,
      'projectId', account.project_id,
      'projectName', project.name,
      'partyId', membership.portal_party_id,
      'partyName', party.name,
      'partyType', party.party_type,
      'roleCode', role_row.code,
      'roleName', role_row.name,
      'status', coalesce(membership.status, 'revoked'),
      'locked', account.locked_until is not null and account.locked_until > now(),
      'lastLoginAt', account.last_login_at
    ) order by lower(account.login_name))
    from public.pin_accounts account
    join public.projects project on project.id = account.project_id
    left join public.project_memberships membership on membership.project_id = account.project_id and membership.user_id = account.user_id
    left join public.parties party on party.id = membership.portal_party_id
    left join lateral (
      select role.code, role.name
      from public.project_member_roles member_role
      join public.roles role on role.id = member_role.role_id
      where member_role.membership_id = membership.id
      limit 1
    ) role_row on true
    where account.organization_id = p_organization_id
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.list_pin_accounts(uuid) from public, anon;
grant execute on function public.list_pin_accounts(uuid) to authenticated;

-- Called only by the server route with the service key. Five wrong PINs lock the account for
-- fifteen minutes; ten in a row lock it until CODECO sets a new PIN. One client address gets 30
-- attempts per fifteen minutes over all names.
create or replace function public.verify_pin_login(p_login_name text, p_pin text, p_client_key text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_account public.pin_accounts;
  v_active boolean;
  v_failed integer;
begin
  delete from app_private.pin_login_attempts where attempted_at < now() - interval '1 day';
  if (select count(*) from app_private.pin_login_attempts
      where client_key = coalesce(p_client_key, '') and attempted_at > now() - interval '15 minutes') >= 30 then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  insert into app_private.pin_login_attempts (client_key) values (coalesce(p_client_key, ''));

  select * into v_account from public.pin_accounts
  where login_key = lower(regexp_replace(trim(coalesce(p_login_name, '')), '\s+', ' ', 'g'))
  for update;
  if v_account.user_id is null then return jsonb_build_object('status', 'invalid'); end if;
  if v_account.failed_attempts >= 10 then return jsonb_build_object('status', 'blocked'); end if;
  if v_account.locked_until is not null and v_account.locked_until > now() then
    return jsonb_build_object('status', 'locked', 'lockedUntil', v_account.locked_until);
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4,8}$' or extensions.crypt(p_pin, v_account.pin_hash) <> v_account.pin_hash then
    v_failed := v_account.failed_attempts + 1;
    update public.pin_accounts
    set failed_attempts = v_failed,
        locked_until = case when v_failed % 5 = 0 then now() + interval '15 minutes' else locked_until end,
        updated_at = now()
    where user_id = v_account.user_id;
    return case when v_failed >= 10 then jsonb_build_object('status', 'blocked')
      when v_failed % 5 = 0 then jsonb_build_object('status', 'locked', 'lockedUntil', now() + interval '15 minutes')
      else jsonb_build_object('status', 'invalid') end;
  end if;

  select exists (
    select 1 from public.project_memberships membership
    join public.organization_memberships org_membership
      on org_membership.organization_id = membership.organization_id and org_membership.user_id = membership.user_id
    where membership.project_id = v_account.project_id and membership.user_id = v_account.user_id
      and membership.status = 'active' and org_membership.status = 'active'
  ) into v_active;
  if not v_active then return jsonb_build_object('status', 'inactive'); end if;

  update public.pin_accounts set failed_attempts = 0, locked_until = null, last_login_at = now(), updated_at = now()
  where user_id = v_account.user_id;
  return jsonb_build_object('status', 'ok', 'userId', v_account.user_id);
end;
$$;
revoke all on function public.verify_pin_login(text, text, text) from public, anon, authenticated;
grant execute on function public.verify_pin_login(text, text, text) to service_role;
