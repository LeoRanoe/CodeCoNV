-- An account that signs in with a name and a PIN is a portal account. "Edit rights" could still give it a staff role
-- afterwards, so a short PIN would open the whole project. The rule of create_pin_account now holds for every change.
-- Existing roles are not changed.

create or replace function app_private.keep_pin_account_in_portal()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role_code text;
  v_party_type text;
begin
  select party.party_type into v_party_type
  from public.project_memberships membership
  join public.pin_accounts account on account.user_id = membership.user_id
  left join public.parties party on party.id = membership.portal_party_id
  where membership.id = new.membership_id;
  if not found then return new; end if;

  select code into v_role_code from public.roles where id = new.role_id;
  if not app_private.pin_role_allowed(v_role_code) then
    raise exception 'A PIN account is a contractor or client portal account' using errcode = '22023';
  end if;
  if v_party_type is not null and (v_role_code like 'client_%') <> (v_party_type = 'client') then
    raise exception 'A client account belongs to the client, a contractor account to a contractor' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function app_private.keep_pin_account_in_portal() from public, anon, authenticated;

drop trigger if exists keep_pin_account_in_portal on public.project_member_roles;
create trigger keep_pin_account_in_portal
before insert or update of role_id, membership_id on public.project_member_roles
for each row execute function app_private.keep_pin_account_in_portal();
