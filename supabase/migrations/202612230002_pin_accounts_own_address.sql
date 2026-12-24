-- Account takeover through a PIN (audit 23-12-2026, no. 1). Replaces functions only: no table or row is changed.
--
-- 1. A PIN account can only be made for, changed on and signed in to the generated pin-<id>@pin.codeco.invalid
--    address. Before, a members.manage user could attach a PIN to an existing user and sign in as that user.
-- 2. The account list shows "locked" after ten wrong PINs too; that lock has no end date.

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
  if not exists (select 1 from auth.users where id = p_user_id and lower(email) like 'pin-%@pin.codeco.invalid') then
    raise exception 'This user is not a PIN account' using errcode = '22023';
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
  if not exists (select 1 from auth.users where id = p_user_id and lower(email) like 'pin-%@pin.codeco.invalid') then
    raise exception 'This user is not a PIN account' using errcode = '22023';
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
      'locked', account.failed_attempts >= 10 or (account.locked_until is not null and account.locked_until > now()),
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
  if not exists (select 1 from auth.users where id = v_account.user_id and lower(email) like 'pin-%@pin.codeco.invalid') then
    return jsonb_build_object('status', 'inactive');
  end if;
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
