-- The target date of an issue or NCR runs until the end of that day on site. It was stored as midnight UTC, which is
-- the evening before in Paramaribo, so lists and reminders were one day early. Editing a record already stored the
-- end of the day. Only the function changes; no stored record does.
CREATE OR REPLACE FUNCTION public.create_project_finding(p_project_id uuid, p_building_id uuid, p_day_report_id uuid, p_inspection_id uuid, p_inspection_response_id uuid, p_finding_type text, p_title text, p_description text, p_severity text, p_responsible_party_id uuid, p_assigned_user_id uuid, p_idempotency_key text, p_issue_management jsonb)
 RETURNS findings
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_project public.projects;
  v_finding public.findings;
  v_year integer;
  v_sequence integer;
  v_priority text;
  v_due_at timestamptz;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not app_private.has_project_permission(p_project_id, 'findings.create') then
    raise exception 'Missing findings.create permission' using errcode = '42501';
  end if;
  if p_finding_type not in ('observation','deficiency','deviation','ncr','improvement') then
    raise exception 'Invalid finding type' using errcode = '22023';
  end if;
  if p_severity not in ('low','medium','high','critical') then
    raise exception 'Invalid finding severity' using errcode = '22023';
  end if;
  if char_length(trim(p_title)) < 3 or char_length(trim(p_description)) < 3 then
    raise exception 'Finding title and description are required' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_issue_management, '{}'::jsonb)) <> 'object' then
    raise exception 'Issue management fields must be an object' using errcode = '22023';
  end if;

  select finding.* into v_finding
  from public.findings finding
  where finding.project_id = p_project_id
    and finding.created_by = v_actor
    and finding.idempotency_key = p_idempotency_key;
  if found then return v_finding; end if;

  select project.* into v_project
  from public.projects project
  where project.id = p_project_id;
  if not found then raise exception 'Project not found or not accessible' using errcode = 'P0002'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text || ':findings', 0));
  v_year := extract(year from (now() at time zone v_project.timezone))::integer;
  select coalesce(max(substring(finding.finding_number from '([0-9]+)$')::integer), 0) + 1
    into v_sequence
  from public.findings finding
  where finding.project_id = p_project_id
    and finding.finding_number ~ ('^Q-' || v_year || '-[0-9]+$');

  v_priority := case p_severity
    when 'critical' then 'critical'
    when 'high' then 'high'
    when 'medium' then 'normal'
    else 'low'
  end;
  v_due_at := coalesce(
    (nullif(p_issue_management ->> 'expected_resolution_date', '')::date + time '23:59:59') at time zone v_project.timezone,
    now() + case p_severity
      when 'critical' then interval '1 day'
      when 'high' then interval '3 days'
      when 'medium' then interval '7 days'
      else interval '14 days'
    end
  );

  insert into public.findings (
    organization_id, project_id, building_id, day_report_id, inspection_id,
    inspection_response_id, finding_number, finding_type, title, description,
    severity, priority, status, responsible_party_id, assigned_user_id, due_at,
    issue_management, idempotency_key, created_by
  ) values (
    v_project.organization_id, v_project.id, p_building_id, p_day_report_id,
    p_inspection_id, p_inspection_response_id,
    'Q-' || v_year || '-' || lpad(v_sequence::text, 4, '0'), p_finding_type,
    trim(p_title), trim(p_description), p_severity, v_priority,
    case when p_responsible_party_id is not null or p_assigned_user_id is not null
      then 'assigned' else 'open' end,
    p_responsible_party_id, p_assigned_user_id, v_due_at,
    coalesce(p_issue_management, '{}'::jsonb), p_idempotency_key, v_actor
  ) returning * into v_finding;

  insert into public.finding_updates (
    organization_id, project_id, finding_id, update_type, message, to_status, created_by
  ) values (
    v_finding.organization_id, v_finding.project_id, v_finding.id, 'created',
    'Issue created from the controlled client issue-management format; deadline is rule-driven or explicitly supplied.',
    v_finding.status, v_actor
  );

  if p_severity = 'critical' then
    insert into public.notifications (
      organization_id, project_id, recipient_user_id, notification_type,
      title, body, source_type, source_id, due_at
    )
    select distinct
      v_finding.organization_id, v_finding.project_id, membership.user_id,
      'finding_critical', 'Kritieke bevinding ' || v_finding.finding_number,
      v_finding.title, 'finding', v_finding.id, v_finding.due_at
    from public.project_memberships membership
    join public.project_member_roles member_role on member_role.membership_id = membership.id
    join public.role_permissions permission on permission.role_id = member_role.role_id
    where membership.project_id = v_finding.project_id
      and membership.status = 'active'
      and permission.permission_code in ('findings.manage','findings.verify');
  end if;
  return v_finding;
end;
$function$
;
