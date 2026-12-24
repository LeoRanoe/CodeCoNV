-- An approved, signed or sent day report has a fixed version. The day log and the project start behind it could still
-- be changed, so the live record and the fixed version said different things. From approval on they change only after
-- start_report_revision, which sets the report back to in_progress. Existing rows are not touched.
begin;

create or replace function app_private.guard_fixed_day_report()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  -- Maintenance and restores run without a signed-in user.
  if (select auth.uid()) is null then
    return new;
  end if;
  -- Lock first, read the status after: this waits for an approval that is under way, so its snapshot and this row
  -- cannot differ.
  perform 1 from public.day_reports report
  where report.id in (new.day_report_id, case when tg_op = 'UPDATE' then old.day_report_id end)
  for share;
  if exists (
    select 1 from public.day_reports report
    where report.id in (new.day_report_id, case when tg_op = 'UPDATE' then old.day_report_id end)
      and report.status in ('approved', 'signed', 'sent')
  ) then
    raise exception 'This day report is approved. Start a revision before changing the day' using errcode = '55000';
  end if;
  return new;
end;
$$;

revoke all on function app_private.guard_fixed_day_report() from public, anon, authenticated;

drop trigger if exists day_closeouts_fixed_report on public.day_closeouts;
create trigger day_closeouts_fixed_report before insert or update on public.day_closeouts
  for each row execute function app_private.guard_fixed_day_report();

drop trigger if exists day_start_checks_fixed_report on public.day_start_checks;
create trigger day_start_checks_fixed_report before insert or update on public.day_start_checks
  for each row execute function app_private.guard_fixed_day_report();

commit;
