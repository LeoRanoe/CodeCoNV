-- V5 · "Send to app" (Word v2.0 §7.3 and §14; mockups 05, 06, 07, 10, 12 and 15 "Not on site? Send to … app"):
-- a contractor, supplier or client representative who is not on site signs in their own portal. The supervisor's form
-- shares the record to the party's portal with requested action 'sign' (share_to_portal, which already notifies as
-- "signature requested"). Here the representative signs it.
--
-- The signature is an acknowledgement (Sign-off Workflow sheet: "Acknowledge Receipt means the person confirms
-- receipt/awareness only"). It is appended to the record's Sign-off Event Log with the handwritten signature and
-- never changes the record's fields or status. The portal item is marked acknowledged.

create or replace function public.sign_in_portal(
  p_share_id uuid,
  p_signature_image text,
  p_position text default null,
  p_comment text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid := (select auth.uid());
  v_share public.portal_shares;
  v_record jsonb;
  v_profile text;
  v_stages jsonb;
  v_stage integer;
  v_last public.record_signoff_events;
  v_event_id uuid;
  v_name text;
  v_party text;
  v_role text;
  v_next text;
  v_kind text;
  v_action text := 'acknowledge';
begin
  if v_actor is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_share from public.portal_shares where id = p_share_id for update;
  if v_share.id is null or not app_private.portal_audience_allowed(v_share.project_id, v_share.audience, v_share.party_id) then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if v_share.status in ('closed', 'withdrawn', 'superseded') then
    raise exception 'This item is closed' using errcode = '55000';
  end if;
  if v_share.requested_action <> 'sign' then
    raise exception 'This item does not ask for a signature' using errcode = '22023';
  end if;
  if v_share.audience = 'contractor' and not app_private.has_project_permission(v_share.project_id, 'portal.contractor.respond') then
    raise exception 'Your portal role is read-only' using errcode = '42501';
  end if;
  if v_share.audience = 'client' and not app_private.has_project_permission(v_share.project_id, 'portal.client.review') then
    raise exception 'Your portal role can view only' using errcode = '42501';
  end if;
  if p_signature_image is null or p_signature_image !~ '^data:image/(png|jpeg|webp);base64,' or char_length(p_signature_image) not between 40 and 200000 then
    raise exception 'Sign in the box first' using errcode = '22023';
  end if;
  if char_length(coalesce(p_position, '')) > 120 or char_length(coalesce(p_comment, '')) > 4000 then
    raise exception 'The text is too long' using errcode = '22023';
  end if;
  if exists (select 1 from public.portal_events event where event.share_id = v_share.id and event.payload ? 'signoff_event_id') then
    raise exception 'This item is already signed' using errcode = '55000';
  end if;

  -- The record's own workflow profile, as record_signoff_action derives it.
  v_record := case v_share.record_type
    when 'register_entry' then (select to_jsonb(item) from public.project_register_entries item where item.id = v_share.record_id and item.project_id = v_share.project_id)
    when 'finding' then (select to_jsonb(item) from public.findings item where item.id = v_share.record_id and item.project_id = v_share.project_id)
    when 'hse' then (select to_jsonb(item) from public.hse_events item where item.id = v_share.record_id and item.project_id = v_share.project_id)
    when 'inspection' then (select to_jsonb(item) from public.inspections item where item.id = v_share.record_id and item.project_id = v_share.project_id)
  end;
  if v_record is null then raise exception 'This item has no record to sign' using errcode = '22023'; end if;
  v_profile := case v_share.record_type
    when 'finding' then case when v_record ->> 'finding_type' = 'ncr' then 'NCR-CORRECTIVE' else 'ISSUE-CLOSEOUT' end
    when 'hse' then case when v_record ->> 'event_type' in ('incident', 'near_miss') then 'HSE-INCIDENT' else 'HSE-OBSERVATION' end
    when 'inspection' then 'INSPECTION-WITNESS'
    else case v_record ->> 'register_type'
      when 'works_ongoing' then 'WO-DAILY' when 'works_completed' then 'WC-COMPLETION' when 'delay_report' then 'PDR-REVIEW'
      when 'delivery' then 'MAT-RECEIPT' when 'technical_instruction' then 'TECH-INSTRUCTION' when 'change_order' then 'CHANGE-APPROVAL'
      when 'agreement' then 'AGREEMENT-ACK' when 'lessons_learned' then 'LESSON-REVIEW' end
  end;
  -- The sign-off log names an HSE record 'hse_event'; the portal names it 'hse'.
  v_kind := case v_share.record_type when 'hse' then 'hse_event' else v_share.record_type end;
  v_stages := app_private.signoff_profile_stages(v_profile);
  -- The profile's acknowledgement stage; a profile whose other party only signs (MAT-RECEIPT: "Supplier / driver signs
  -- (optional)") records it as stage 2.
  select min(stage.key::integer) into v_stage from jsonb_each(coalesce(v_stages, '{}'::jsonb)) stage where stage.value ? 'acknowledge';
  if v_profile is null then
    raise exception 'This record has no sign-off workflow' using errcode = '22023';
  end if;
  v_stage := coalesce(v_stage, 2);
  -- An inspection is witnessed (INSPECTION-WITNESS stage 2); the witness signature does not change the result.
  if v_profile = 'INSPECTION-WITNESS' then v_action := 'witness'; v_stage := 2; end if;

  select display_name into v_name from public.profiles where id = v_actor;
  select name into v_party from public.parties where id = v_share.party_id;
  v_role := case
    when v_share.audience = 'client' then 'Client representative'
    when v_share.record_type = 'inspection' then 'Contractor witness'
    when (select party_type from public.parties where id = v_share.party_id) = 'supplier' then 'Supplier representative'
    else 'Contractor representative' end;

  perform pg_advisory_xact_lock(hashtextextended(v_kind || ':' || v_share.record_id::text || ':signoff', 0));
  select event.* into v_last from public.record_signoff_events event
  where event.record_kind = v_kind and event.record_id = v_share.record_id
  order by event.sequence_number desc limit 1;

  insert into public.record_signoff_events (
    organization_id, project_id, record_kind, record_id, workflow_profile, round_number, stage_number, action,
    actor_user_id, actor_name, actor_organization, actor_role, stage_role, attestation_method, signature_image,
    comments, previous_status, new_status, details
  ) values (
    v_share.organization_id, v_share.project_id, v_kind, v_share.record_id, v_profile,
    coalesce(v_last.round_number, 1), v_stage, v_action,
    v_actor, left(coalesce(nullif(btrim(v_name), ''), 'Portal user'), 120), left(v_party, 160), v_role, v_role, 'account', p_signature_image,
    nullif(btrim(coalesce(p_comment, '')), ''),
    v_last.new_status, coalesce(v_last.new_status, 'Submitted'),
    jsonb_build_object('portal_share_id', v_share.id, 'position', nullif(btrim(coalesce(p_position, '')), ''), 'signed_in', 'portal')
  ) returning id into v_event_id;

  v_next := case when v_share.status in ('assigned', 'published') then 'acknowledged' else v_share.status end;
  insert into public.portal_events (organization_id, project_id, share_id, round, action, actor_user_id, actor_name, actor_side,
    actor_party_id, actor_roles, comment, payload, file_ids, previous_status, resulting_status)
  values (v_share.organization_id, v_share.project_id, v_share.id, v_share.round, 'acknowledge', v_actor, v_name, v_share.audience,
    v_share.party_id, app_private.portal_actor_roles(v_share.project_id, v_actor), nullif(btrim(coalesce(p_comment, '')), ''),
    jsonb_build_object('signed', true, 'signoff_event_id', v_event_id, 'position', nullif(btrim(coalesce(p_position, '')), '')),
    '{}', v_share.status, v_next);
  update public.portal_shares set status = v_next, updated_at = now() where id = v_share.id;
  return v_event_id;
end;
$$;

revoke all on function public.sign_in_portal(uuid, text, text, text) from public, anon;
grant execute on function public.sign_in_portal(uuid, text, text, text) to authenticated;
