-- A supervisor may choose the buildings of an issue it recorded itself, and four functions and rules
-- check what the screens already assume. No existing data changes.
do $patch$
declare
  v_old text;
  v_new text;
begin
  -- Recording an issue needs findings.create; setting its buildings right after it asked for findings.manage.
  v_old := pg_get_functiondef('public.set_record_buildings(uuid,text,uuid,uuid[])'::regprocedure);
  v_new := replace(v_old,
    $a$when 'finding' then app_private.has_project_permission(p_project_id, 'findings.manage')$a$,
    $b$when 'finding' then (
      app_private.has_project_permission(p_project_id, 'findings.manage')
      or (
        app_private.has_project_permission(p_project_id, 'findings.create')
        and exists (
          select 1 from public.findings own
          where own.id = p_record_id and own.project_id = p_project_id and own.created_by = v_actor
        )
      )
    )$b$);
  if v_new = v_old then raise exception 'set_record_buildings: the check was not found'; end if;
  execute v_new;

  -- This function runs with the rights of its owner, so the row rules did not ask for the permission.
  v_old := pg_get_functiondef('public.create_site_registration(uuid,uuid,date,text,text,text,text,timestamptz,text,uuid)'::regprocedure);
  v_new := replace(v_old,
    'v_registration := public.create_site_registration(',
    'if not app_private.has_project_permission(p_project_id, ''records.create'') then
    raise exception ''Missing records.create permission'' using errcode = ''42501'';
  end if;
  v_registration := public.create_site_registration(');
  if v_new = v_old then raise exception 'create_site_registration: the call was not found'; end if;
  execute v_new;

  -- A portal account does not list the people of other companies.
  v_old := pg_get_functiondef('public.list_project_people(uuid)'::regprocedure);
  v_new := replace(v_old, 'app_private.can_access_project(p_project_id)', 'app_private.sees_project_setup(p_project_id)');
  if v_new = v_old then raise exception 'list_project_people: the check was not found'; end if;
  execute v_new;

  -- Nor the lessons of all projects.
  v_old := pg_get_functiondef('public.list_shared_lessons(uuid)'::regprocedure);
  v_new := replace(v_old,
    'and (select auth.uid()) is not null',
    'and (select auth.uid()) is not null
    and exists (select 1 from public.projects own
      where own.organization_id = p_organization_id and app_private.sees_project_setup(own.id))');
  if v_new = v_old then raise exception 'list_shared_lessons: the check was not found'; end if;
  execute v_new;

  -- The client's list of contractor tasks leaves out confidential HSE records.
  v_old := pg_get_functiondef('public.portal_project_status(uuid)'::regprocedure);
  v_new := replace(v_old,
    $a$and share.record_type <> 'document'$a$,
    $b$and share.record_type <> 'document'
        and not (share.record_type = 'hse' and exists (
          select 1 from public.hse_events event where event.id = share.record_id and event.confidential))$b$);
  if v_new = v_old then raise exception 'portal_project_status: the list was not found'; end if;
  execute v_new;
end;
$patch$;

-- Work assigned to someone is theirs while they are active in the project.
alter policy actions_select on public.actions
  using (app_private.has_project_permission(project_id, 'actions.read')
    or (owner_user_id = (select auth.uid()) and app_private.can_access_project(project_id)));
alter policy actions_update on public.actions
  using (app_private.has_project_permission(project_id, 'actions.manage')
    or (owner_user_id = (select auth.uid()) and app_private.can_access_project(project_id)))
  with check (app_private.has_project_permission(project_id, 'actions.manage')
    or (owner_user_id = (select auth.uid()) and app_private.can_access_project(project_id)));
alter policy findings_select on public.findings
  using (app_private.has_project_permission(project_id, 'findings.read')
    or (assigned_user_id = (select auth.uid()) and app_private.can_access_project(project_id)));
alter policy findings_update on public.findings
  using (app_private.has_project_permission(project_id, 'findings.manage')
    or (assigned_user_id = (select auth.uid()) and app_private.can_access_project(project_id)))
  with check (app_private.has_project_permission(project_id, 'findings.manage')
    or (assigned_user_id = (select auth.uid()) and app_private.can_access_project(project_id)));
