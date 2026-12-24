-- The report prefix of the project rules was saved and shown, but every day report was still numbered DR-<date>.
-- New day reports take the project's own prefix. Reports that exist keep their number.
create or replace function app_private.apply_report_prefix()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_prefix text;
begin
  if new.report_number = 'DR-' || to_char(new.report_date, 'YYYYMMDD') then
    select settings.report_prefix into v_prefix from public.project_settings settings where settings.project_id = new.project_id;
    new.report_number := coalesce(nullif(v_prefix, ''), 'DR') || substr(new.report_number, 3);
  end if;
  return new;
end;
$$;
revoke all on function app_private.apply_report_prefix() from public, anon, authenticated;

drop trigger if exists day_reports_apply_prefix on public.day_reports;
create trigger day_reports_apply_prefix before insert on public.day_reports
  for each row execute function app_private.apply_report_prefix();
