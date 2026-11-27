begin;
set local search_path = extensions, pgtap, public;

-- V5-08 · Excel `HSE Incident Registration` row 21, `Risk & Severity Scales` rows 21-26: a submitted incident
-- carries one of the incident's own five levels; the observation scale is not accepted for a new submission.
select plan(5);

select ok(
  array_to_string(app_private.spec_violations('hse_incident', '{"incident_severity":"Major"}'::jsonb, null, true), '; ') ~ 'severity',
  'a value of the observation scale is not an incident severity'
);
select ok(
  array_to_string(app_private.spec_violations('hse_incident', '{"incident_severity":"Level 3 - Serious"}'::jsonb, null, true), '; ') !~ 'severity',
  'Level 3 - Serious is an incident severity'
);
select is(
  app_private.spec_form_rules() #> '{hse_incident,options,incident_severity}',
  '["Level 1 - Minor","Level 2 - Moderate","Level 3 - Serious","Level 4 - Major","Level 5 - Critical"]'::jsonb,
  'the server holds the five levels of the Risk & Severity Scales sheet'
);
select ok(
  app_private.spec_form_rules() #> '{hse,options,risk_severity}' is null,
  'the HSE observation keeps its project-configurable severity list'
);

select ok(
  array_to_string(app_private.spec_violations('hse_incident', '{"incident_severity":"Major","description":"edited"}'::jsonb, '{"incident_severity":"Major"}'::jsonb, false), '; ') !~ 'severity',
  'an incident stored with the old scale stays editable while its severity is unchanged'
);

select * from finish();
rollback;
