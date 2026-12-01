-- A Technical Instruction assigned on submission asks the contractor to implement, not only to acknowledge.
-- Word §6.2 ("TI acknowledge/questions/implementation"), §17.3 (the TI is acknowledged and answered in the
-- portal, then accepted by CODECO) and workbook profile TECH-INSTRUCTION ("contractor acknowledges receipt ...
-- responds/implements"). With 'acknowledge' the portal and respond_in_portal() offered only a comment after
-- the receipt, so an automatically assigned TI could not be answered. Receipt is still acknowledged first
-- (every assigned share starts with that step). Shares that already exist are left as they are: a supervisor
-- may have asked for acknowledgement only on purpose, and the source of an existing share is not recorded.

create or replace function app_private.assign_record_on_submission()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_spec jsonb;
  v_target record;
  v_contact record;
  v_record_type text;
  v_requested text;
  v_due_text text;
  v_due timestamptz;
  v_contact_user uuid;
begin
  if (select auth.uid()) is null or not app_private.has_project_permission(new.project_id, 'portal.share') then
    return null;
  end if;

  if tg_table_name = 'findings' then
    if new.finding_type <> 'ncr' or new.status in ('draft', 'closed', 'cancelled', 'rejected') then return null; end if;
    v_spec := coalesce(new.issue_management -> 'spec', '{}'::jsonb);
    select * into v_target from app_private.portal_party_of_ref(new.project_id, v_spec ->> 'action_owner_ref');
    if v_target.party_id is null and new.responsible_party_id is not null then
      select * into v_target from app_private.portal_party_of_ref(new.project_id, 'party:' || new.responsible_party_id);
    end if;
    v_record_type := 'finding';
    v_requested := 'implement';
    v_due_text := v_spec ->> 'target_date';
  else
    if new.register_type <> 'technical_instruction' or new.status in ('draft', 'closed', 'cancelled', 'rejected') then return null; end if;
    v_spec := coalesce(new.details -> 'spec', '{}'::jsonb);
    if v_spec ->> 'workflow_status' in ('Closed', 'Cancelled') then return null; end if;
    select * into v_target from app_private.portal_party_of_ref(new.project_id, v_spec ->> 'issued_to_ref');
    v_record_type := 'register_entry';
    v_requested := 'implement';
    v_due_text := v_spec ->> 'response_required_by';
  end if;

  if v_target.party_id is null then return null; end if;
  v_contact_user := v_target.contact_user_id;
  if v_contact_user is null then
    select * into v_contact from app_private.portal_party_of_ref(new.project_id, v_spec ->> 'action_owner_ref');
    if v_contact.party_id = v_target.party_id then v_contact_user := v_contact.contact_user_id; end if;
  end if;
  if exists (select 1 from public.portal_shares share
      where share.project_id = new.project_id and share.party_id = v_target.party_id and share.audience = 'contractor'
        and share.record_type = v_record_type and share.record_id = new.id and share.status not in ('closed', 'withdrawn', 'superseded')) then
    return null;
  end if;
  if coalesce(v_due_text, '') ~ '^\d{4}-\d{2}-\d{2}' then
    v_due := (left(v_due_text, 10) || ' 17:00')::timestamp at time zone 'America/Paramaribo';
  end if;

  begin
    perform public.share_to_portal(new.project_id, 'contractor', v_target.party_id, v_record_type, new.id,
      left(coalesce(nullif(trim(new.title), ''), 'Record'), 240), null, v_requested, 'normal', v_due, '{}'::uuid[], v_contact_user);
  exception when others then
    -- The record is saved either way; the assignment can still be made by hand.
    raise warning 'Automatic portal assignment skipped: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function app_private.assign_record_on_submission() from public, anon, authenticated;
