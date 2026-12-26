-- The flow between CODECO, the contractor portal and the client portal (24-12-2026): every message is told once, the
-- turn moves to whoever acts next, and a decision or closing in CODECO reaches the portal items about that record.
-- Only functions and triggers change; no stored record does.

-- 1. Who is told ------------------------------------------------------------------------------------
create or replace function app_private.project_manager_ids(p_project_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select distinct membership.user_id
  from public.project_memberships membership
  join public.project_member_roles member_role
    on member_role.membership_id = membership.id and member_role.project_id = membership.project_id
  join public.roles role on role.id = member_role.role_id and role.scope = 'project'
  where membership.project_id = p_project_id and membership.status = 'active' and role.code = 'project_manager';
$$;
revoke all on function app_private.project_manager_ids(uuid) from public, anon, authenticated;

-- The person who shared the item, or the project managers when that person can no longer open the project. An
-- administrator of the company opens every project without being a member of it.
create or replace function app_private.portal_answer_recipients(p_project_id uuid, p_user_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with sharer as (
    select p_user_id as user_id
    where exists (select 1 from public.project_memberships membership
        where membership.project_id = p_project_id and membership.user_id = p_user_id and membership.status = 'active')
      or exists (select 1
        from public.projects project
        join public.organization_memberships membership
          on membership.organization_id = project.organization_id and membership.user_id = p_user_id and membership.status = 'active'
        join public.organization_member_roles member_role
          on member_role.membership_id = membership.id and member_role.organization_id = membership.organization_id
        join public.roles role on role.id = member_role.role_id and role.scope = 'organization'
        join public.role_permissions grant_row
          on grant_row.role_id = role.id and grant_row.permission_code in ('projects.manage', 'portal.share')
        where project.id = p_project_id)
  )
  select sharer.user_id from sharer
  union
  select manager.user_id from app_private.project_manager_ids(p_project_id) manager(user_id)
  where not exists (select 1 from sharer);
$$;
revoke all on function app_private.portal_answer_recipients(uuid, uuid) from public, anon, authenticated;

-- The source rule of 202612240012, also needed for people other than the signed-in user.
create or replace function app_private.action_from_confidential_hse(p_project_id uuid, p_action_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  -- A follow-up on an action points at that action, so the search goes back to the first source.
  with recursive origin as (
    select action.source_type, action.source_id
    from public.actions action where action.id = p_action_id and action.project_id = p_project_id
    union
    select earlier.source_type, earlier.source_id
    from origin join public.actions earlier
      on origin.source_type = 'action' and earlier.id = origin.source_id and earlier.project_id = p_project_id
  )
  select exists (select 1 from origin join public.hse_events event
    on origin.source_type = 'hse' and event.id = origin.source_id
    where event.confidential);
$$;
revoke all on function app_private.action_from_confidential_hse(uuid, uuid) from public, anon, authenticated;

create or replace function app_private.action_hidden_from_client(p_project_id uuid, p_action_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select app_private.has_project_permission(p_project_id, 'portal.client')
    and not app_private.sees_project_setup(p_project_id)
    and app_private.action_from_confidential_hse(p_project_id, p_action_id);
$$;

-- The latest event is part of the key, so a second message in the same status is told too. Callers write the event
-- before they notify; one event still reaches a person once.
create or replace function app_private.notify_portal_party(p_share public.portal_shares, p_title text, p_body text, p_type text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  -- The client cannot open an action that follows from a confidential HSE record, so the client is not told about it.
  if p_share.audience = 'client' and p_share.record_type = 'action'
    and app_private.action_from_confidential_hse(p_share.project_id, p_share.record_id) then
    return;
  end if;
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id, due_at, dedupe_key)
  select p_share.organization_id, p_share.project_id, membership.user_id, p_type, p_title, p_body, 'portal_share', p_share.id, p_share.due_at,
    'portal:' || p_share.id || ':' || p_share.round || ':' || p_share.status || ':'
      || coalesce((select max(event.sequence) from public.portal_events event where event.share_id = p_share.id), 0) || ':' || membership.user_id
  from public.project_memberships membership
  where membership.project_id = p_share.project_id
    and membership.portal_party_id = p_share.party_id
    and membership.status = 'active'
    and membership.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
    and app_private.user_has_project_permission(membership.user_id, p_share.project_id,
      case p_share.audience when 'contractor' then 'portal.contractor' else 'portal.client' end)
  on conflict do nothing;
end;
$$;

create or replace function app_private.notify_user(p_share public.portal_shares, p_user_id uuid, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null or p_user_id = (select auth.uid()) then return; end if;
  insert into public.notifications (organization_id, project_id, recipient_user_id, notification_type, title, body, source_type, source_id, due_at, dedupe_key)
  select p_share.organization_id, p_share.project_id, recipient.user_id, 'review_requested', p_title, p_body, 'portal_share', p_share.id, p_share.due_at,
    'portal-review:' || p_share.id || ':' || p_share.round || ':' || p_share.status || ':'
      || coalesce((select max(event.sequence) from public.portal_events event where event.share_id = p_share.id), 0) || ':' || recipient.user_id
  from app_private.portal_answer_recipients(p_share.project_id, p_user_id) recipient(user_id)
  where recipient.user_id is distinct from (select auth.uid())
  on conflict do nothing;
end;
$$;

-- 2. One step on a portal item that follows from the record behind it -----------------------------------
create or replace function app_private.move_portal_share(
  p_share public.portal_shares, p_to text, p_action text, p_actor uuid, p_comment text, p_title text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_share public.portal_shares;
  v_actor uuid := coalesce((select auth.uid()), p_actor, p_share.assigned_by);
begin
  update public.portal_shares set status = p_to, updated_at = now(),
    closed_at = case when p_to = 'closed' then now() else closed_at end
  where id = p_share.id returning * into v_share;
  insert into public.portal_events (organization_id, project_id, share_id, round, action, actor_user_id, actor_name, actor_side,
    actor_roles, comment, previous_status, resulting_status)
  values (v_share.organization_id, v_share.project_id, v_share.id, v_share.round, p_action, v_actor,
    (select display_name from public.profiles where id = v_actor), 'codeco', app_private.portal_actor_roles(v_share.project_id, v_actor),
    left(nullif(btrim(coalesce(p_comment, '')), ''), 4000), p_share.status, p_to);
  perform app_private.notify_portal_party(v_share, p_title || coalesce(': ' || v_share.record_code, ''),
    case when p_to = 'withdrawn' then 'This item is no longer available in the portal.' else 'Sign in to the portal to see the update.' end,
    case when p_to = 'returned' then 'review_requested' else 'system' end);
end;
$$;
revoke all on function app_private.move_portal_share(public.portal_shares, text, text, uuid, text, text) from public, anon, authenticated;

-- Whether the item still waits for the client's decision or for a signature in its present round.
create or replace function app_private.portal_share_undecided(p_share public.portal_shares)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select case p_share.requested_action
    when 'approve' then p_share.status not in ('approved', 'rejected')
    when 'sign' then p_share.status = 'returned' or not exists (select 1 from public.portal_events event
      where event.share_id = p_share.id and event.round = p_share.round and event.payload ? 'signoff_event_id')
    else false
  end;
$$;
revoke all on function app_private.portal_share_undecided(public.portal_shares) from public, anon, authenticated;

-- 3. Findings: closed, cancelled, and sent back on CODECO's own screens ------------------------------------
create or replace function app_private.finding_closes_portal_items()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_share public.portal_shares;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status in ('closed', 'cancelled') then
    for v_share in
      select * from public.portal_shares
      where record_type = 'finding' and record_id = new.id and project_id = new.project_id
        and status not in ('closed', 'withdrawn', 'superseded')
        -- The client still decides on what was sent for approval; a cancelled record leaves nothing to decide.
        and not (new.status = 'closed' and requested_action = 'approve' and status not in ('approved', 'rejected'))
      for update
    loop
      perform app_private.move_portal_share(v_share, 'closed', 'close', new.verified_by,
        case new.status when 'closed' then 'The record was verified and closed.' else 'The record was cancelled.' end,
        'Portal item closed');
    end loop;
  -- Depth 2 is the portal's own "return", which reopened the finding and has already told the contractor.
  elsif new.status = 'reopened' and pg_trigger_depth() = 1 then
    for v_share in
      select * from public.portal_shares
      where record_type = 'finding' and record_id = new.id and project_id = new.project_id
        and audience = 'contractor' and status in ('submitted_for_verification', 'responded')
      for update
    loop
      -- The comment of the verification that is being recorded, else the finding's reason; an unchanged reason belongs to
      -- an earlier step.
      perform app_private.move_portal_share(v_share, 'returned', 'return', null,
        coalesce(nullif(btrim(current_setting('app.verification_comment', true)), ''),
          case when new.status_reason is distinct from old.status_reason then nullif(btrim(new.status_reason), '') end,
          'The work was sent back for another round.'),
        'Portal update');
    end loop;
  end if;
  return new;
end;
$$;

-- 4. HSE records and inspections: the client's item closes with the record ----------------------------------
create or replace function app_private.record_closes_client_items()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_share public.portal_shares;
begin
  if new.status is not distinct from old.status or new.status not in ('closed', 'passed', 'cancelled') then
    return new;
  end if;
  for v_share in
    select * from public.portal_shares
    where record_type = case tg_table_name when 'hse_events' then 'hse' else 'inspection' end
      and record_id = new.id and project_id = new.project_id and audience = 'client'
      and status not in ('closed', 'withdrawn', 'superseded', 'approved', 'rejected')
    for update
  loop
    continue when app_private.portal_share_undecided(v_share);
    perform app_private.move_portal_share(v_share, 'closed', 'close', null,
      case new.status when 'cancelled' then 'The record was cancelled.' else 'The record was completed and closed.' end,
      'Portal item closed');
  end loop;
  return new;
end;
$$;
revoke all on function app_private.record_closes_client_items() from public, anon, authenticated;

drop trigger if exists hse_events_close_client_items on public.hse_events;
create trigger hse_events_close_client_items after update of status on public.hse_events
  for each row execute function app_private.record_closes_client_items();
drop trigger if exists inspections_close_client_items on public.inspections;
create trigger inspections_close_client_items after update of status on public.inspections
  for each row execute function app_private.record_closes_client_items();

-- 5. Change orders and other register entries --------------------------------------------------------
-- The contractor hears what was decided, never the amount or CODECO's remarks. A client item is closed when the entry
-- is rejected or cancelled, so that nobody approves something withdrawn; a decision already given stays.
create or replace function app_private.register_entry_moves_portal_items()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_share public.portal_shares;
  v_closes boolean;
  v_text text;
begin
  if new.status is not distinct from old.status or new.status not in ('approved', 'rejected', 'cancelled', 'closed') then
    return new;
  end if;
  v_text := case new.status
    when 'approved' then 'CODECO approved this record.'
    when 'rejected' then 'CODECO did not approve this record.'
    when 'cancelled' then 'The record was cancelled.'
    else 'The record was completed and closed.' end;
  for v_share in
    select * from public.portal_shares
    where record_type = 'register_entry' and record_id = new.id and project_id = new.project_id
      and status not in ('closed', 'withdrawn', 'superseded')
    for update
  loop
    if v_share.audience = 'client' then
      continue when new.status not in ('rejected', 'cancelled') or v_share.status in ('approved', 'rejected');
      v_closes := true;
    else
      -- What still waits for the contractor's signature stays open.
      v_closes := new.status in ('closed', 'cancelled') and not app_private.portal_share_undecided(v_share);
      continue when new.status = 'closed' and not v_closes;
    end if;
    perform app_private.move_portal_share(v_share,
      case when v_closes then 'closed' else v_share.status end,
      case when v_closes then 'close' when new.status = 'approved' then 'approve' when new.status = 'rejected' then 'reject' else 'comment' end,
      null, v_text,
      case
        when new.status = 'cancelled' then 'Portal item cancelled'
        when v_closes then 'Portal item closed'
        when new.status = 'approved' then 'Portal approve'
        else 'Portal reject'
      end);
  end loop;
  return new;
end;
$$;
revoke all on function app_private.register_entry_moves_portal_items() from public, anon, authenticated;

drop trigger if exists project_register_entries_move_portal_items on public.project_register_entries;
create trigger project_register_entries_move_portal_items after update of status on public.project_register_entries
  for each row execute function app_private.register_entry_moves_portal_items();

-- 6. Small changes inside the present definitions ------------------------------------------------------
-- Each text must stand in the function exactly as often as stated; otherwise nothing is applied.
do $patch$
declare
  v_patch record;
  v_old text;
  v_found integer;
begin
  for v_patch in
    select * from (values
      -- A comment is the whole answer when a comment or review was asked: CODECO is next.
      (1, 'public.respond_in_portal(uuid, text, text, jsonb, uuid[])', 1,
        $a$if exists (select 1 from unnest(v_files) file_id$a$,
        $b$if v_action = 'comment' and v_share.requested_action in ('comment', 'review') and v_share.record_type <> 'publication'
      and v_share.status not in ('accepted', 'verified', 'approved', 'rejected') then
    if v_share.status = 'returned' then v_round := v_share.round + 1; end if;
    v_next := 'responded';
  end if;

  if exists (select 1 from unnest(v_files) file_id$b$),
      -- The client's decision on a change order is advice to the project manager, who decides on the record.
      (2, 'public.respond_in_portal(uuid, text, text, jsonb, uuid[])', 1,
        $a$return v_next;$a$,
        $b$if v_share.record_type = 'register_entry' and v_action in ('approve', 'reject') and exists (select 1
      from public.project_register_entries entry where entry.id = v_share.record_id and entry.register_type = 'change_order') then
    perform app_private.notify_user(v_share, manager.user_id,
      'Portal ' || v_action || ': ' || coalesce(v_share.record_code, left(v_share.title, 60)),
      (select name from public.parties where id = v_share.party_id) || ' answered in the ' || v_share.audience || ' portal.')
    from app_private.project_manager_ids(v_share.project_id) manager(user_id);
  end if;
  return v_next;$b$),
      (3, 'public.sign_in_portal(uuid, text, text, text)', 1,
        $a$update public.portal_shares set status = v_next, round = v_round, updated_at = now() where id = v_share.id;$a$,
        $b$update public.portal_shares set status = v_next, round = v_round, updated_at = now() where id = v_share.id returning * into v_share;
  perform app_private.notify_user(v_share, v_share.assigned_by, 'Portal sign: ' || left(v_share.title, 200),
    (select name from public.parties where id = v_share.party_id) || ' answered in the ' || v_share.audience || ' portal.');$b$),
      -- CODECO's answer to a question or a comment that was asked for gives the turn back.
      (4, 'public.review_portal_share(uuid, text, text, uuid[])', 1,
        $a$else v_share.status$a$,
        $b$when 'comment' then case when v_comment is not null and (v_share.status = 'clarification_requested'
      or (v_share.status = 'responded' and v_share.requested_action in ('comment', 'review'))) then 'assigned' else v_share.status end
    else v_share.status$b$),
      (5, 'public.review_portal_share(uuid, text, text, uuid[])', 1,
        $a$if p_action <> 'withdraw' then$a$,
        $b$if p_action = 'withdraw' then
    perform app_private.notify_portal_party(v_share, 'Portal item withdrawn' || coalesce(': ' || v_share.record_code, ''),
      'This item is no longer available in the portal.', 'system');
  else$b$),
      (6, 'public.withdraw_report_issue(uuid, text)', 1,
        $a$update public.portal_shares set status = 'withdrawn', updated_at = now() where id = v_issue.portal_share_id and status = 'published';$a$,
        $b$perform app_private.move_portal_share(share, 'withdrawn', 'withdraw', null, null, 'Portal item withdrawn')
    from public.portal_shares share where share.id = v_issue.portal_share_id and share.status = 'published';$b$),
      (7, 'app_private.action_moves_portal_items()', 1,
        $a$when new.status in ('verified', 'cancelled') then 'closed'$a$,
        $b$when new.status = 'verified' and v_share.requested_action = 'approve' then null
      when new.status in ('verified', 'cancelled') then 'closed'$b$),
      (8, 'app_private.action_moves_portal_items()', 1,
        $a$if v_to = 'returned' then$a$,
        $b$if v_to = 'closed' then
      perform app_private.notify_portal_party(v_share,
        'Portal item closed' || coalesce(': ' || v_share.record_code, ''),
        'Sign in to the portal to see the update.', 'system');
    end if;
    if v_to = 'returned' then$b$),
      -- Only the contractor's work goes back with the action: a client's comment now also stands as 'responded'.
      (9, 'app_private.action_moves_portal_items()', 1,
        $a$and v_share.status in ('submitted_for_verification', 'responded') then 'returned'$a$,
        $b$and v_share.audience = 'contractor' and v_share.status in ('submitted_for_verification', 'responded') then 'returned'$b$),
      -- The verification itself is stored after the record has moved, so its comment travels in a setting that ends with it.
      (10, 'app_private.action_moves_portal_items()', 1,
        $a$else 'The work was sent back for another round.'$a$,
        $b$else coalesce(left(nullif(btrim(current_setting('app.verification_comment', true)), ''), 4000), 'The work was sent back for another round.')$b$),
      (11, 'public.record_verification(uuid, text, uuid, text, text, uuid[], numeric, numeric, text, jsonb)', 1,
        $a$-- The source moves only from "waiting for verification"; anything else is recorded as is.$a$,
        $b$perform set_config('app.verification_comment', case when p_result = 'pass' then '' else coalesce(v_comment, '') end, true);
  -- The source moves only from "waiting for verification"; anything else is recorded as is.$b$),
      (12, 'public.record_verification(uuid, text, uuid, text, text, uuid[], numeric, numeric, text, jsonb)', 1,
        $a$-- A failed verification can leave a linked follow-up action (section 10).$a$,
        $b$perform set_config('app.verification_comment', '', true);
  -- A failed verification can leave a linked follow-up action (section 10).$b$),
      -- The reminders about an answer follow the same person as the answer itself.
      (13, 'app_private.refresh_portal_notifications(uuid)', 2,
        $a$share.project_id, share.assigned_by,$a$,
        $b$share.project_id, app_private.portal_answer_recipients(share.project_id, share.assigned_by),$b$),
      (14, 'app_private.refresh_portal_notifications(uuid)', 1,
        $a$and app_private.user_has_project_permission(membership.user_id, share.project_id, case share.audience when 'contractor' then 'portal.contractor' else 'portal.client' end)$a$,
        $b$and app_private.user_has_project_permission(membership.user_id, share.project_id, case share.audience when 'contractor' then 'portal.contractor' else 'portal.client' end)
    and not (share.audience = 'client' and share.record_type = 'action' and app_private.action_from_confidential_hse(share.project_id, share.record_id))$b$)
    ) as patch(step, signature, expected, old_text, new_text)
    order by step
  loop
    v_old := pg_get_functiondef(v_patch.signature::regprocedure);
    v_found := (length(v_old) - length(replace(v_old, v_patch.old_text, ''))) / length(v_patch.old_text);
    if v_found <> v_patch.expected then
      raise exception '% (step %): the text was found % times instead of %', v_patch.signature, v_patch.step, v_found, v_patch.expected;
    end if;
    execute replace(v_old, v_patch.old_text, v_patch.new_text);
  end loop;
end;
$patch$;
