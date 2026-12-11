begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5-02 · Excel `START HERE` row 29 and `Workforce` row 3: a Workforce record gets <PROJECT>-WF-<YYYY>-<NNNN> from the
-- database, one sequence per project and year, when its first count is stored; it never changes.
select plan(7);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000051a1', 'authenticated', 'authenticated', 'admin51@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000051b1', 'authenticated', 'authenticated', 'super51@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000051b2', 'authenticated', 'authenticated', 'pm51@example.test', now(), now()),
  ('00000000-0000-0000-0000-0000000051c1', 'authenticated', 'authenticated', 'cont51@example.test', now(), now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000051b1', 'Sam Supervisor'),
  ('00000000-0000-0000-0000-0000000051b2', 'Pia Manager'),
  ('00000000-0000-0000-0000-0000000051c1', 'Alex Contractor')
on conflict (id) do update set display_name = excluded.display_name;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000051a1","role":"authenticated"}';
set local role authenticated;
select public.bootstrap_organization('Org Fifty-One', 'wf-org-51', 'Ada Admin');
select public.create_project_workspace((select id from public.organizations where slug = 'wf-org-51'),
  'WF51', 'Dialog project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');
reset role;
set local request.jwt.claims = '{}';

create temporary table ids on commit drop as
select project.id as project_id, project.organization_id,
  (select building.id from public.buildings building where building.project_id = project.id limit 1) as building_id
from public.projects project where project.code = 'WF51';
grant select on ids to authenticated;

insert into public.parties (organization_id, project_id, code, name, party_type, created_by)
select organization_id, project_id, 'CA', 'Contractor A NV', 'contractor', '00000000-0000-0000-0000-0000000051a1' from ids;

insert into public.day_reports (organization_id, project_id, report_date, report_number, idempotency_key, created_by)
select organization_id, project_id, day::date, 'DR-' || to_char(day, 'YYYYMMDD'), 'wf51-day-' || to_char(day, 'YYYYMMDD'), '00000000-0000-0000-0000-0000000051b1'
from ids, (values ('2026-12-30'::date), ('2026-12-31'::date), ('2027-01-02'::date), ('2026-12-29'::date)) days(day);

create function pg_temp.count_day(p_day date, p_discipline text, p_headcount integer) returns void language sql as $$
  insert into public.attendance_entries (organization_id, project_id, building_id, day_report_id, party_id, discipline, shift_start, shift_end, headcount, idempotency_key, created_by)
  select ids.organization_id, ids.project_id, ids.building_id, report.id, party.id, p_discipline, '07:00', '16:00', p_headcount,
    'wf51:' || p_day || ':' || p_discipline, '00000000-0000-0000-0000-0000000051b1'
  from ids
  join public.day_reports report on report.project_id = ids.project_id and report.report_date = p_day
  join public.parties party on party.project_id = ids.project_id and party.code = 'CA';
$$;
create function pg_temp.wf(p_day date) returns text language sql as $$
  select workforce_number from public.day_reports where project_id = (select project_id from ids) and report_date = p_day
$$;

select is(pg_temp.wf('2026-12-30'), null, 'a day without a count has no Workforce number');
select pg_temp.count_day('2026-12-31', 'Mason', 4);
select pg_temp.count_day('2026-12-30', 'Mason', 3);
select is(pg_temp.wf('2026-12-31'), 'WF51-WF-2026-0001', 'the first counted day of the year is 0001');
select is(pg_temp.wf('2026-12-30'), 'WF51-WF-2026-0002', 'the next count takes the next number, in the order it was stored');
select pg_temp.count_day('2026-12-31', 'Carpenter / formwork', 2);
select is(pg_temp.wf('2026-12-31'), 'WF51-WF-2026-0001', 'another row of the same day keeps the day''s number');
select pg_temp.count_day('2027-01-02', 'Mason', 5);
select is(pg_temp.wf('2027-01-02'), 'WF51-WF-2027-0001', 'a new year starts a new sequence');
select is(pg_temp.wf('2026-12-29'), null, 'a day that was never counted still has none');
select throws_ok(
  $$update public.day_reports set workforce_number = 'WF51-WF-2026-0099' where report_date = '2026-12-31' and project_id = (select project_id from ids)$$,
  '22023', null, 'the number does not change afterwards'
);

select * from finish();
rollback;
