-- "Reminder before deadline (hours)" of a project counted for portal items only: actions and issues were always
-- reminded 24 hours ahead. Both reminder functions now read the project's own setting, with 24 hours when it is not set.
-- They are patched in place, because refresh_project_notifications was extended by later migrations. No stored record changes.
do $migration$
declare
  v_function regprocedure;
  v_definition text;
  v_fixed constant text := '(action|finding)\.due_at <= now\(\) \+ interval ''24 hours''';
begin
  foreach v_function in array array[
    'public.refresh_project_notifications(uuid)'::regprocedure,
    'public.refresh_all_project_notifications()'::regprocedure
  ] loop
    v_definition := pg_get_functiondef(v_function);
    if position('notification_lead_hours' in v_definition) > 0 then continue; end if;
    -- One place for actions and one for issues.
    if (select count(*) from regexp_matches(v_definition, v_fixed, 'g')) <> 2 then
      raise exception '% no longer reminds as expected', v_function;
    end if;
    execute regexp_replace(v_definition, v_fixed,
      '\1.due_at <= now() + make_interval(hours => coalesce((select settings.notification_lead_hours from public.project_settings settings where settings.project_id = \1.project_id), 24))',
      'g');
  end loop;
end;
$migration$;
