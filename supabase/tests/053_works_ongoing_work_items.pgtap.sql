begin;
set local search_path = extensions, pgtap, public;

-- V5-04 · Excel `Works Ongoing` row 16 (field 9) and row 20: the work items are required, and "Other" makes Remarks
-- required; there is no separate free-text field.
select plan(4);

select ok(array_to_string(app_private.spec_violations('works_ongoing', '{}'::jsonb, null, true), '; ') ~ 'What exactly is being worked on',
  'a submitted Works Ongoing record names what is being worked on');
select ok(array_to_string(app_private.spec_violations('works_ongoing', '{"work_items":["Other"]}'::jsonb, null, true), '; ') ~ 'Remarks',
  '"Other" needs Remarks');
select ok(array_to_string(app_private.spec_violations('works_ongoing', '{"work_items":["Other"],"remarks":"Edge formwork at the lift pit"}'::jsonb, null, true), '; ') !~ 'Remarks',
  'Remarks answers "Other"');
select ok(app_private.spec_form_rules() #> '{works_ongoing,required}' @> '["work_items"]'::jsonb
  and not app_private.spec_form_rules() #> '{works_ongoing,required}' @> '["work_item"]'::jsonb,
  'the typed description of a record before v5.0 is no longer required');

select * from finish();
rollback;
