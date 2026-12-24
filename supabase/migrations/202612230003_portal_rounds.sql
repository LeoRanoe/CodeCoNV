-- Portal corrections (audit 23-12-2026, no. 26). Replaces functions only: no table or row is changed.
--
-- 1. A returned or reopened portal item can be signed or acknowledged again, in its new round.
-- 2. No "overdue" reminders for an item that asked for a signature or receipt and got it.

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
  v_round integer;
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
  -- A returned item is signed again in a new round; a reopened item already has its new round.
  v_round := case when v_share.status = 'returned' then v_share.round + 1 else v_share.round end;
  if exists (select 1 from public.portal_events event
      where event.share_id = v_share.id and event.round = v_round and event.payload ? 'signoff_event_id') then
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

  v_next := case when v_share.status in ('assigned', 'published', 'returned') then 'acknowledged' else v_share.status end;
  insert into public.portal_events (organization_id, project_id, share_id, round, action, actor_user_id, actor_name, actor_side,
    actor_party_id, actor_roles, comment, payload, file_ids, previous_status, resulting_status)
  values (v_share.organization_id, v_share.project_id, v_share.id, v_round, 'acknowledge', v_actor, v_name, v_share.audience,
    v_share.party_id, app_private.portal_actor_roles(v_share.project_id, v_actor), nullif(btrim(coalesce(p_comment, '')), ''),
    jsonb_build_object('signed', true, 'signoff_event_id', v_event_id, 'position', nullif(btrim(coalesce(p_position, '')), '')),
    '{}', v_share.status, v_next);
  update public.portal_shares set status = v_next, round = v_round, updated_at = now() where id = v_share.id;
  return v_event_id;
end;
$$;
revoke all on function public.sign_in_portal(uuid, text, text, text) from public, anon;
grant execute on function public.sign_in_portal(uuid, text, text, text) to authenticated;

create or replace function public.respond_in_portal(
  p_share_id uuid,
  p_action text,
  p_comment text,
  p_payload jsonb,
  p_file_ids uuid[]
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := (select auth.uid());
  v_share public.portal_shares;
  v_next text;
  v_round integer;
  v_action text := p_action;
  v_files uuid[] := array(select distinct file_id from unnest(coalesce(p_file_ids, '{}')) file_id where file_id is not null);
  v_comment text := nullif(trim(coalesce(p_comment, '')), '');
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_action_row public.actions;
  v_previous text;
begin
  select * into v_share from public.portal_shares where id = p_share_id for update;
  if v_share.id is null or not app_private.portal_audience_allowed(v_share.project_id, v_share.audience, v_share.party_id) then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if v_share.status in ('closed','withdrawn','superseded') then
    raise exception 'This item is closed' using errcode = '55000';
  end if;
  if jsonb_typeof(v_payload) <> 'object' then raise exception 'Invalid response' using errcode = '22023'; end if;
  v_round := v_share.round;
  v_next := v_share.status;
  v_previous := v_share.status;

  if v_share.audience = 'contractor' then
    if not app_private.has_project_permission(v_share.project_id, 'portal.contractor.respond') then
      raise exception 'Your portal role is read-only' using errcode = '42501';
    end if;
    if v_action not in ('acknowledge','comment','respond','submit_evidence','mark_complete') then
      raise exception 'This step is not available in the contractor portal' using errcode = '22023';
    end if;
    if v_action <> 'acknowledge' and v_comment is null and v_payload = '{}'::jsonb and cardinality(v_files) = 0 then
      raise exception 'Add a response, details or a file' using errcode = '22023';
    end if;
    if v_share.status in ('accepted','verified') and v_action not in ('comment') then
      raise exception 'CODECO has accepted this item' using errcode = '55000';
    end if;
    -- A returned item is answered by a new round; the earlier round stays in the log (7.1 step 6).
    if v_share.status = 'returned' and v_action in ('respond','submit_evidence','mark_complete') then
      v_round := v_share.round + 1;
      if v_action = 'respond' then v_action := 'resubmit'; end if;
    end if;
    -- An item that only asks for a receipt is answered again with a receipt.
    if v_share.status = 'returned' and v_action = 'acknowledge' and v_share.requested_action in ('acknowledge','information') then
      v_round := v_share.round + 1;
    end if;
    v_next := case v_action
      when 'acknowledge' then case when v_share.status = 'assigned' or v_round > v_share.round then 'acknowledged' else v_share.status end
      when 'comment' then v_share.status
      when 'mark_complete' then 'submitted_for_verification'
      else 'responded'
    end;
  else
    if v_action not in ('acknowledge','comment','request_clarification','approve','reject') then
      raise exception 'This step is not available in the client portal' using errcode = '22023';
    end if;
    if not app_private.has_project_permission(v_share.project_id, 'portal.client.review') then
      raise exception 'Your portal role can view only' using errcode = '42501';
    end if;
    if v_action in ('approve','reject') then
      if not app_private.has_project_permission(v_share.project_id, 'portal.client.approve') then
        raise exception 'Approval needs the client approver role' using errcode = '42501';
      end if;
      if v_share.requested_action <> 'approve' then
        raise exception 'This item was not routed for approval' using errcode = '22023';
      end if;
    end if;
    if v_share.status in ('approved','rejected') and v_action <> 'comment' then
      raise exception 'A decision is already recorded' using errcode = '55000';
    end if;
    if v_action in ('reject','request_clarification','comment') and v_comment is null then
      raise exception 'A comment is required' using errcode = '22023';
    end if;
    v_next := case v_action
      when 'acknowledge' then case when v_share.status in ('assigned','published') then 'acknowledged' else v_share.status end
      when 'comment' then v_share.status
      when 'request_clarification' then 'clarification_requested'
      when 'approve' then 'approved'
      else 'rejected'
    end;
    -- A publication stays published; the acknowledgement is an event, not a new state.
    if v_share.record_type = 'publication' then v_next := v_share.status; end if;
  end if;

  if exists (select 1 from unnest(v_files) file_id
      where not exists (select 1 from public.files file where file.id = file_id and file.project_id = v_share.project_id
        and file.created_by = v_actor and file.status = 'available')) then
    raise exception 'Only your own uploaded files can be attached' using errcode = '22023';
  end if;
  insert into public.portal_share_files (share_id, organization_id, project_id, file_id, source, added_by)
  select v_share.id, v_share.organization_id, v_share.project_id, file_id, 'response', v_actor from unnest(v_files) file_id
  on conflict do nothing;

  update public.portal_shares set status = v_next, round = v_round, updated_at = now() where id = v_share.id returning * into v_share;
  insert into public.portal_events (organization_id, project_id, share_id, round, action, actor_user_id, actor_name, actor_side,
    actor_party_id, actor_roles, comment, payload, file_ids, previous_status, resulting_status)
  values (v_share.organization_id, v_share.project_id, v_share.id, v_round, v_action, v_actor,
    (select display_name from public.profiles where id = v_actor), v_share.audience, v_share.party_id,
    app_private.portal_actor_roles(v_share.project_id, v_actor), v_comment, v_payload, v_files,
    v_previous, v_next);

  -- A contractor marking an action complete sends it to verification, never to closed (9).
  if v_share.record_type = 'action' and v_action = 'mark_complete' then
    select * into v_action_row from public.actions where id = v_share.record_id for update;
    if v_action_row.status in ('open','accepted') then
      update public.actions set status = 'in_progress' where id = v_action_row.id;
      v_action_row.status := 'in_progress';
    end if;
    if v_action_row.status = 'in_progress' then
      update public.actions set status = 'ready_for_verification' where id = v_action_row.id;
    end if;
  end if;

  perform app_private.notify_user(v_share, v_share.assigned_by,
    'Portal ' || replace(v_action, '_', ' ') || ': ' || coalesce(v_share.record_code, left(v_share.title, 60)),
    (select name from public.parties where id = v_share.party_id) || ' answered in the ' || v_share.audience || ' portal.');
  return v_next;
end;
$$;
revoke all on function public.respond_in_portal(uuid, text, text, jsonb, uuid[]) from public, anon;
grant execute on function public.respond_in_portal(uuid, text, text, jsonb, uuid[]) to authenticated;

create or replace function app_private.refresh_portal_notifications(p_project_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer := 0;
  v_rows integer := 0;
  v_lead interval := make_interval(hours => coalesce((select notification_lead_hours from public.project_settings where project_id = p_project_id), 24));
  v_review_days integer := coalesce(nullif((select spec_configuration ->> 'document_review_days' from public.project_settings where project_id = p_project_id), '')::integer, 7);
begin
  -- Due soon / overdue: to the organisation's portal users. Previews carry only the code (8.1).
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id, due_at, dedupe_key)
  select share.organization_id, share.project_id, membership.user_id,
    case when share.due_at < now() then 'action_overdue' else 'action_due' end,
    case when share.due_at < now() then 'Portal item overdue' else 'Portal item due soon' end || coalesce(': ' || share.record_code, ''),
    'Sign in to the portal to open it.', 'portal_share', share.id, share.due_at,
    'portal-due:' || share.id || ':' || share.round || ':' || case when share.due_at < now() then 'overdue' else 'due' end || ':' || membership.user_id
  from public.portal_shares share
  join public.project_memberships membership
    on membership.project_id = share.project_id and membership.portal_party_id = share.party_id and membership.status = 'active'
  where share.project_id = p_project_id
    and share.due_at is not null and share.due_at <= now() + v_lead
    and share.status in ('assigned','acknowledged','returned','clarification_requested')
    -- Signed or acknowledged is the whole answer when that is all that was asked.
    and not (share.status = 'acknowledged' and share.requested_action in ('acknowledge','sign','information'))
    and not (share.audience = 'client' and share.status = 'clarification_requested')
    and app_private.user_has_project_permission(membership.user_id, share.project_id, case share.audience when 'contractor' then 'portal.contractor' else 'portal.client' end)
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  -- Escalation: an overdue portal item is reported to the CODECO user who assigned it.
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id, due_at, dedupe_key)
  select share.organization_id, share.project_id, share.assigned_by, 'action_overdue',
    'Overdue at ' || party.name || coalesce(': ' || share.record_code, ''), share.title, 'portal_share', share.id, share.due_at,
    'portal-escalate:' || share.id || ':' || share.round
  from public.portal_shares share
  join public.parties party on party.id = share.party_id
  where share.project_id = p_project_id and share.due_at < now()
    and share.status in ('assigned','acknowledged','returned')
    and not (share.status = 'acknowledged' and share.requested_action in ('acknowledge','sign','information'))
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  -- Answers waiting for CODECO longer than the lead time.
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id, dedupe_key)
  select share.organization_id, share.project_id, share.assigned_by, 'review_requested',
    'Portal answer waiting for review' || coalesce(': ' || share.record_code, ''), share.title, 'portal_share', share.id,
    'portal-waiting:' || share.id || ':' || share.round || ':' || share.status
  from public.portal_shares share
  where share.project_id = p_project_id
    and share.status in ('responded','submitted_for_verification','approved','rejected','clarification_requested')
    and share.updated_at < now() - v_lead
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  -- Document reviews pending longer than the review period (section 14).
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id, dedupe_key)
  select document.organization_id, document.project_id, membership.user_id, 'review_requested',
    'Document review overdue: ' || coalesce(document.document_number, left(document.title, 60)),
    'Revision ' || revision.revision || ' is waiting for review.', 'project_document', document.id,
    'document-overdue:' || revision.id || ':' || membership.user_id
  from public.project_document_revisions revision
  join public.project_documents document on document.id = revision.document_id
  join public.project_memberships membership on membership.project_id = document.project_id and membership.status = 'active'
  where document.project_id = p_project_id
    and revision.review_status in ('submitted','under_review')
    and revision.superseded_at is null
    and revision.uploaded_at < now() - make_interval(days => v_review_days)
    and app_private.user_has_project_permission(membership.user_id, document.project_id, 'documents.review')
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;
  return v_count;
end;
$$;
revoke all on function app_private.refresh_portal_notifications(uuid) from public, anon, authenticated;
