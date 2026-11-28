-- V5 · Excel v5.0 Issue row 13 "Responsible party": "Dropdown (project company list) ... Only active companies of this
-- project are shown ... No free-text company names." Row 13.1 "Responsible person": short text, max 100 characters.
-- Project Delay Report row 10: "Same Project Company Register as Issue (13)", with the sheet's Weather / Shared /
-- Undetermined for a delay nobody is to blame for yet.
--
-- A record saved from the v5 form (its spec carries `_rules`) names an active company of its own project: the spec holds
-- the company's name and `responsible_party_ref` = 'party:<id>'. A record of an earlier release keeps the value it has
-- while that value is not changed. Server code without a signed-in user is trusted, as in validate_record_spec.

create or replace function app_private.validate_register_company()
returns trigger
language plpgsql
set search_path = pg_catalog, public, app_private
as $$
declare
  v_path text[] := app_private.spec_path(tg_table_name);
  v_row jsonb := to_jsonb(new);
  v_spec jsonb := v_row #> v_path;
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) #> v_path end;
  v_form text;
  v_name text;
  v_ref text;
begin
  if (select auth.uid()) is null or jsonb_typeof(v_spec) is distinct from 'object' or not (v_spec ? '_rules') then
    return new;
  end if;
  v_form := app_private.spec_form_of(tg_table_name, v_row);
  if v_form is null or v_form not in ('issue', 'delay_report') then
    return new;
  end if;
  if v_form = 'issue' and char_length(coalesce(v_spec ->> 'responsible_person', '')) > 100 then
    raise exception 'The form cannot be saved: Responsible person is at most 100 characters' using errcode = '22023';
  end if;
  v_name := nullif(btrim(coalesce(v_spec ->> 'responsible_party', '')), '');
  v_ref := nullif(btrim(coalesce(v_spec ->> 'responsible_party_ref', '')), '');
  if v_name is null then
    return new;
  end if;
  if tg_op = 'UPDATE'
    and v_name is not distinct from nullif(btrim(coalesce(v_old ->> 'responsible_party', '')), '')
    and v_ref is not distinct from nullif(btrim(coalesce(v_old ->> 'responsible_party_ref', '')), '') then
    return new;
  end if;
  if v_form = 'delay_report' and v_name in ('Weather', 'Shared', 'Undetermined') then
    return new;
  end if;
  if v_ref is null or v_ref !~ '^party:[0-9a-fA-F-]{36}$' or not exists (
    select 1 from public.parties party
    where party.id = substring(v_ref from 7)::uuid
      and party.project_id = new.project_id
      and party.active
      and party.name = v_name
  ) then
    raise exception 'The form cannot be saved: Responsible party: choose an active company of this project''s register'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

-- "zz2": after the spec guard and the workbook check (findings_zz_spec_validate, project_register_entries_zz_spec_validate).
drop trigger if exists findings_zz2_register_company on public.findings;
create trigger findings_zz2_register_company before insert or update of issue_management on public.findings
  for each row execute function app_private.validate_register_company();
drop trigger if exists project_register_entries_zz2_register_company on public.project_register_entries;
create trigger project_register_entries_zz2_register_company before insert or update of details on public.project_register_entries
  for each row execute function app_private.validate_register_company();
