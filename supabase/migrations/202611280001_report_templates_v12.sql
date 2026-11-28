-- Rapportsjablonen v1.2 (28-11-2026): Word + PDF report templates without AI.
--
-- 1. project_settings.report_template_settings: Project Admin (project.configure) sets logo, company details for the
--    footer (B5), thresholds (B6), holidays per year (§9), FX rate + date (§9), milestones, PM "Issued by" (B2),
--    anonymisation on client publication (B3), report language (B1) and photo limits per type.
-- 2. report_sentence_defaults: the approved start set of §6.2/6.4/6.5 (71 codes, verbatim). report_sentence_variants:
--    the project's own versions (§6.1 "elke wijziging krijgt een versie"): edit, add or switch off a variant; every
--    change is a new row, the previous one is superseded, never deleted; at least one active variant per code (§6.3).
-- 3. report_issues: an issued report version: Word and PDF of the same generation frozen together with hashes, the
--    settings, sentence choices, library version, own text (with author and time) and the authorisation scope. A
--    later issue of the same report is the next version; earlier ones stay (A10).
-- 4. report_file_contents: the bytes of a frozen issue file ('database' storage provider), readable exactly where the
--    file row is readable (files RLS), so the Client Portal and direct routes keep the file restrictions.
-- 5. report_exports: who exported which report when (§12.2). report_generation_jobs: one job per idempotency key, so a
--    retried or doubled request never generates twice; status visible to the user.

alter table public.project_settings add column if not exists report_template_settings jsonb not null default '{}'::jsonb;

alter table public.files drop constraint if exists files_storage_provider_check;
alter table public.files add constraint files_storage_provider_check check (storage_provider = any (array['vercel_blob','google_drive','database']));

create or replace function public.set_report_template_settings(p_project_id uuid, p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_clean jsonb := coalesce(p_settings, '{}'::jsonb);
  v_key text;
begin
  if not app_private.has_project_permission(p_project_id, 'project.configure') then
    raise exception 'Only the Project Admin changes the report settings' using errcode = '42501';
  end if;
  for v_key in select jsonb_object_keys(v_clean) loop
    if v_key not in ('logo','companyLine','companyDetails','thresholds','holidays','fx','milestones','pmIssuedBy','anonymizeOnPublish','language','photoLimits','colors') then
      raise exception 'Unknown report setting %', v_key using errcode = '22023';
    end if;
  end loop;
  if v_clean ? 'logo' and jsonb_typeof(v_clean->'logo') = 'string' and (v_clean->>'logo') !~ '^data:image/(png|jpeg);base64,' then
    raise exception 'The logo is a PNG or JPEG image' using errcode = '22023';
  end if;
  if v_clean ? 'logo' and octet_length(v_clean->>'logo') > 2000000 then
    raise exception 'The logo is at most 1.5 MB' using errcode = '22023';
  end if;
  if v_clean ? 'fx' and jsonb_typeof(v_clean->'fx') = 'object' and (v_clean->'fx') ? 'rate'
     and ((v_clean->'fx'->>'rate')::numeric <= 0 or coalesce(v_clean->'fx'->>'date', '') !~ '^\d{4}-\d{2}-\d{2}$') then
    raise exception 'An exchange rate needs a positive rate and its date' using errcode = '22023';
  end if;
  update public.project_settings set report_template_settings = v_clean, updated_at = now(), version = version + 1
  where project_id = p_project_id;
  if not found then raise exception 'The project has no settings yet' using errcode = 'P0002'; end if;
  return v_clean;
end;
$$;
revoke all on function public.set_report_template_settings(uuid, jsonb) from public, anon;
grant execute on function public.set_report_template_settings(uuid, jsonb) to authenticated;

create table if not exists public.report_sentence_defaults (
  code text not null check (code ~ '^[SDWMCNHI][0-9]{2}$'),
  letter text not null check (letter in ('A','B','C','D','E','F')),
  language text not null default 'en' check (language in ('en','nl')),
  text text not null check (char_length(text) between 2 and 2000),
  primary key (code, letter, language)
);
alter table public.report_sentence_defaults enable row level security;
drop policy if exists report_sentence_defaults_select on public.report_sentence_defaults;
create policy report_sentence_defaults_select on public.report_sentence_defaults for select to authenticated using (true);
grant select on public.report_sentence_defaults to authenticated;

insert into public.report_sentence_defaults (code, letter, language, text) values
  ('S01', 'A', 'en', 'On {{date}} works were carried out on {{project}}. The weather was {{weather}} with {{rain_mm}} mm rainfall; {{hours_lost}} working hours were lost due to weather.'),
  ('S02', 'A', 'en', 'No working time was lost due to weather.'),
  ('S03', 'A', 'en', 'A total of {{workers_total}} workers were on site, of which {{top_discipline_count}} {{top_discipline}}.'),
  ('S04', 'A', 'en', 'During {{period}} an average of {{workers_avg}} workers were on site per working day (peak {{workers_peak}} on {{peak_date}}), totalling {{man_days}} man-days.'),
  ('S05', 'A', 'en', 'Progress was recorded on {{activities_count}} activities. {{activities_completed}} activities were completed.'),
  ('S06', 'A', 'en', '{{deliveries}} material deliveries were received; {{rejected}} were rejected.'),
  ('S07', 'A', 'en', '{{inspections}} inspections were held: {{pass}} passed, {{fail}} failed (pass rate {{pass_rate}} %).'),
  ('S08', 'A', 'en', '{{issues_new}} new issues were raised and {{issues_closed}} were closed. {{issues_open}} issues remain open, of which {{issues_overdue}} are overdue.'),
  ('S09', 'A', 'en', '{{ncr_open}} non-conformance reports are open ({{ncr_major}} major, {{ncr_critical}} critical).'),
  ('S10', 'A', 'en', 'No non-conformances were raised or open in this period.'),
  ('S11', 'A', 'en', '{{hse_obs}} HSE observations were recorded ({{hse_high}} high or critical risk).'),
  ('S12', 'A', 'en', 'No HSE incidents occurred. Days since last lost time injury: {{days_since_lti}}.'),
  ('S13', 'A', 'en', '{{incidents}} HSE incident(s) were registered; see section {{section_ref}} for details and corrective actions.'),
  ('S14', 'A', 'en', 'Delays totalling {{delay_days}} working days were reported, of which {{delay_cp_days}} days affect the critical path. Main cause: {{main_cause}}.'),
  ('S15', 'A', 'en', 'Utility outages (EBS power / SWM water) caused {{outage_hours}} hours of lost time.'),
  ('S16', 'A', 'en', '{{co_count}} change orders are in this period: {{co_approved}} approved, {{co_pending}} pending. Approved cost impact: SRD {{co_srd}} and USD {{co_usd}}; approved time impact {{co_days}} days.'),
  ('S17', 'A', 'en', '{{ti_count}} technical instructions were issued; {{ti_unack}} have not yet been acknowledged by the contractor.'),
  ('S18', 'A', 'en', '{{actions_due}} actions are due within the next 7 days; see the open actions list.'),
  ('S19', 'A', 'en', 'This report was compiled from records submitted by CODECO Supervision up to {{cutoff}}.'),
  ('D01', 'A', 'en', 'This daily supervision report covers the works on {{project}} on {{weekday}} {{date}}.'),
  ('D01', 'B', 'en', 'On {{weekday}} {{date}}, CODECO Supervision monitored the works on {{project}}.'),
  ('D01', 'C', 'en', 'Site activities on {{project}} were followed by CODECO Supervision on {{date}}; the main observations are summarised below.'),
  ('D02', 'A', 'en', 'The weather was {{weather}} and no working time was lost.'),
  ('D02', 'B', 'en', 'Weather conditions ({{weather}}) allowed the works to continue without interruption.'),
  ('D02', 'C', 'en', 'The weather had no impact on progress today.'),
  ('D03', 'A', 'en', '{{weather}} with {{rain_mm}} mm of rainfall caused the loss of {{hours_lost}} working hours.'),
  ('D03', 'B', 'en', 'Works were interrupted for {{hours_lost}} hours due to rain ({{rain_mm}} mm).'),
  ('D03', 'C', 'en', 'Rainfall of {{rain_mm}} mm limited the outdoor works; {{hours_lost}} hours were lost.'),
  ('D04', 'A', 'en', '{{workers_total}} workers were present on site, the largest group being {{top_discipline}} ({{top_discipline_count}}).'),
  ('D04', 'B', 'en', 'The contractor(s) deployed {{workers_total}} workers today across {{discipline_count}} disciplines.'),
  ('D04', 'C', 'en', 'Manpower on site totalled {{workers_total}}, with {{top_discipline}} as the main trade.'),
  ('D05', 'A', 'en', 'Manpower was noticeably lower than the 7-day average of {{workers_avg7}} workers.'),
  ('D05', 'B', 'en', 'With {{workers_total}} workers, site attendance was below the recent average of {{workers_avg7}}.'),
  ('D06', 'A', 'en', 'Progress was recorded on {{activities_count}} activities, mainly in {{top_area}}.'),
  ('D06', 'B', 'en', 'Works continued on {{activities_count}} activities; {{activities_completed}} were completed today.'),
  ('D06', 'C', 'en', 'The main activities today were {{top_activities}}.'),
  ('D07', 'A', 'en', 'No new issues were raised today.'),
  ('D07', 'B', 'en', 'No issues requiring follow-up were identified today.'),
  ('D07', 'C', 'en', 'No new site issues were recorded.'),
  ('D08', 'A', 'en', '{{issues_new}} new issue(s) were raised, including “{{top_issue_title}}” ({{top_issue_priority}}).'),
  ('D08', 'B', 'en', 'Supervision raised {{issues_new}} issue(s) today; the most important is “{{top_issue_title}}”.'),
  ('D08', 'C', 'en', '{{issues_new}} issue(s) were recorded and assigned to {{top_issue_party}}.'),
  ('D09', 'A', 'en', 'Attention: {{overdue_total}} items are overdue; the oldest ({{overdue_oldest_id}}) is {{overdue_oldest_days}} days late.'),
  ('D09', 'B', 'en', '{{overdue_total}} follow-up items have passed their due date and require action by the contractor.'),
  ('D09', 'C', 'en', 'The contractor is reminded that {{overdue_total}} items are overdue.'),
  ('D10', 'A', 'en', 'No HSE incidents occurred.'),
  ('D10', 'B', 'en', 'The day passed without HSE incidents; {{days_since_lti}} days without lost time injury.'),
  ('D10', 'C', 'en', 'No accidents or near misses were reported.'),
  ('D11', 'A', 'en', 'An HSE incident occurred: “{{incident_title}}” ({{incident_severity}}). See section {{section_ref}}.'),
  ('D11', 'B', 'en', '{{incidents}} HSE incident(s) were registered; details and the immediate response are given in section {{section_ref}}.'),
  ('D12', 'A', 'en', 'A delay of {{delay_duration}} was reported for {{delay_activity}} due to {{delay_cause}}.'),
  ('D12', 'B', 'en', '{{delay_activity}} was delayed by {{delay_duration}} ({{delay_cause}}); recovery action: {{recovery_action}}.'),
  ('D13', 'A', 'en', 'An {{utility}} outage of {{outage_hours}} hours affected the works.'),
  ('D13', 'B', 'en', 'Works were hindered by a {{utility}} outage lasting {{outage_hours}} hours.'),
  ('D14', 'A', 'en', 'This report is based on records submitted up to {{cutoff}}.'),
  ('D14', 'B', 'en', 'All figures are taken from records submitted by CODECO Supervision up to {{cutoff}}.'),
  ('D14', 'C', 'en', 'Data cut-off: {{cutoff}}.'),
  ('W01', 'A', 'en', 'This report summarises progress on {{project}} for week {{week}} ({{period}}).'),
  ('W01', 'B', 'en', 'Week {{week}} ({{period}}) on {{project}} is summarised below.'),
  ('W01', 'C', 'en', 'The following report covers the works carried out in week {{week}}.'),
  ('W02', 'A', 'en', 'Overall, the works progressed according to plan; no delays affecting the critical path were reported.'),
  ('W02', 'B', 'en', 'No critical delays were recorded this week and the project remains on schedule.'),
  ('W02', 'C', 'en', 'Progress this week was in line with the planning.'),
  ('W03', 'A', 'en', 'Some delays ({{delay_days}} working days in total) occurred, without impact on the critical path.'),
  ('W03', 'B', 'en', 'Minor delays were reported, mainly due to {{main_cause}}; the critical path is not affected.'),
  ('W03', 'C', 'en', 'Delays of {{delay_days}} days were recorded, which can be absorbed within the planning.'),
  ('W04', 'A', 'en', 'The project is behind schedule: {{delay_cp_days}} days of delay affect the critical path, mainly due to {{main_cause}}.'),
  ('W04', 'B', 'en', 'Critical path delays of {{delay_cp_days}} days were reported this week. Recovery measures: {{recovery_actions}}.'),
  ('W04', 'C', 'en', 'Attention is required for {{delay_cp_days}} days of critical path delay caused by {{main_cause}}.'),
  ('W05', 'A', 'en', 'Average manpower increased to {{workers_avg}} workers per day ({{trend_pct}} % more than last week).'),
  ('W05', 'B', 'en', 'The contractor increased the workforce this week to an average of {{workers_avg}}, up from {{workers_avg_prev}}.'),
  ('W06', 'A', 'en', 'Average manpower decreased to {{workers_avg}} workers per day ({{trend_pct}} % less than last week).'),
  ('W06', 'B', 'en', 'Site manpower dropped to an average of {{workers_avg}} workers, compared with {{workers_avg_prev}} last week.'),
  ('W07', 'A', 'en', 'Manpower remained stable at an average of {{workers_avg}} workers per day.'),
  ('W07', 'B', 'en', 'An average of {{workers_avg}} workers were present per working day, similar to last week.'),
  ('W08', 'A', 'en', 'The quality of the works was good: {{pass_rate}} % of the {{inspections}} inspections passed.'),
  ('W08', 'B', 'en', '{{inspections}} inspections were held with a pass rate of {{pass_rate}} %.'),
  ('W08', 'C', 'en', 'Inspections confirmed good workmanship ({{pass}} of {{inspections}} passed).'),
  ('W09', 'A', 'en', 'Quality requires attention: only {{pass_rate}} % of the inspections passed and {{ncr_new}} NCR(s) were raised.'),
  ('W09', 'B', 'en', '{{fail}} inspections failed this week; the contractor must improve workmanship on {{top_fail_activity}}.'),
  ('W09', 'C', 'en', 'The number of rejected inspections ({{fail}}) is a concern and is followed up through {{ncr_new}} NCR(s).'),
  ('W10', 'A', 'en', 'Good progress was made on open items: {{issues_closed}} issues were closed against {{issues_new}} new.'),
  ('W10', 'B', 'en', 'The number of open issues decreased from {{issues_open_prev}} to {{issues_open}}.'),
  ('W11', 'A', 'en', 'The number of open issues increased from {{issues_open_prev}} to {{issues_open}}; the contractor’s response time needs to improve.'),
  ('W11', 'B', 'en', '{{issues_new}} new issues were raised while only {{issues_closed}} were closed.'),
  ('W12', 'A', 'en', '{{days_since_lti}} days have now passed without a lost time injury.'),
  ('W12', 'B', 'en', 'The site has worked {{days_since_lti}} days without a lost time injury.'),
  ('W13', 'A', 'en', 'For next week, the main focus is on {{lookahead_activities}}.'),
  ('W13', 'B', 'en', '{{actions_due}} actions fall due next week.'),
  ('W13', 'C', 'en', 'Next week the contractor is expected to close {{actions_due}} open actions and continue with {{lookahead_activities}}.'),
  ('M01', 'A', 'en', 'This monthly report presents the progress of {{project}} for {{month}}.'),
  ('M01', 'B', 'en', 'The works on {{project}} during {{month}} are summarised in this report.'),
  ('M01', 'C', 'en', 'This report covers {{month}} and compares the results with {{prev_month}}.'),
  ('M02', 'A', 'en', 'Compared with {{prev_month}}, manpower {{trend_word}} to an average of {{workers_avg}} workers and {{activities_completed}} activities were completed.'),
  ('M02', 'B', 'en', 'In {{month}}, {{activities_completed}} activities were completed with an average of {{workers_avg}} workers per day ({{trend_word}} compared with {{prev_month}}).'),
  ('M03', 'A', 'en', 'Milestone “{{milestone}}” was achieved on {{milestone_date}}.'),
  ('M03', 'B', 'en', 'The project reached milestone “{{milestone}}” on {{milestone_date}}.'),
  ('M04', 'A', 'en', 'Milestone “{{milestone}}” is at risk due to {{delay_cp_days}} days of critical delay.'),
  ('M04', 'B', 'en', 'Unless recovery measures are effective, milestone “{{milestone}}” will not be met.'),
  ('M05', 'A', 'en', 'The inspection pass rate was {{pass_rate}} % ({{prev_pass_rate}} % last month); {{ncr_closed}} NCRs were closed and {{ncr_open}} remain open.'),
  ('M05', 'B', 'en', 'Quality indicators: pass rate {{pass_rate}} %, {{ncr_open}} open NCRs, {{issues_open}} open issues.'),
  ('M06', 'A', 'en', 'Cumulative approved change orders amount to SRD {{co_srd_cum}} and USD {{co_usd_cum}}, with {{co_days_cum}} days extension of time.'),
  ('M06', 'B', 'en', 'To date, change orders worth SRD {{co_srd_cum}} and USD {{co_usd_cum}} have been approved by the Project Manager.'),
  ('M07', 'A', 'en', 'The focus for {{next_month}} is on {{lookahead_activities}}.'),
  ('M07', 'B', 'en', 'In {{next_month}}, the contractor is expected to {{lookahead_activities}} and close the {{overdue_total}} overdue items.'),
  ('C01', 'A', 'en', 'This change order concerns “{{change_title}}”, requested by {{originator}} on {{request_date}}.'),
  ('C01', 'B', 'en', 'Change order {{co_id}} was raised on {{request_date}} following a request by {{originator}}.'),
  ('C01', 'C', 'en', 'The following change, requested by {{originator}}, is described in this change order: “{{change_title}}”.'),
  ('C02', 'A', 'en', 'The change was approved by {{pm_name}} (Project Manager) on {{approval_date}} for {{currency}} {{approved_amount}} and {{approved_days}} days.'),
  ('C02', 'B', 'en', 'Approval was given by the Project Manager, {{pm_name}}, on {{approval_date}}.'),
  ('C03', 'A', 'en', 'This change order is pending final approval by the Project Manager.'),
  ('C03', 'B', 'en', 'Final approval by the Project Manager has not yet been given.'),
  ('C04', 'A', 'en', 'The change was rejected by the Project Manager on {{approval_date}}. Reason: {{decision_comment}}.'),
  ('C04', 'B', 'en', 'The Project Manager did not approve this change ({{approval_date}}).'),
  ('C05', 'A', 'en', 'The change has no cost impact.'),
  ('C05', 'B', 'en', 'No time extension is associated with this change.'),
  ('N01', 'A', 'en', 'A {{severity}} non-conformance was raised on {{date_raised}} for {{location}}.'),
  ('N01', 'B', 'en', 'NCR {{ncr_id}} records a {{severity}} deviation from {{requirement_ref}}, detected during {{detected_during}}.'),
  ('N01', 'C', 'en', 'During {{detected_during}} a non-conformance was found at {{location}}.'),
  ('N02', 'A', 'en', 'Because of the critical nature of this non-conformance, the affected work must be stopped immediately.'),
  ('N02', 'B', 'en', 'Work on the affected element is stopped until the disposition has been agreed.'),
  ('N03', 'A', 'en', 'The corrective action is overdue by {{days_overdue}} days.'),
  ('N03', 'B', 'en', 'The target completion date of {{target_date}} has passed without closure.'),
  ('N04', 'A', 'en', 'The corrective action was verified by {{verified_by}} on {{verified_date}} and the NCR is closed.'),
  ('N04', 'B', 'en', 'Following verification on {{verified_date}}, this NCR has been closed.'),
  ('H01', 'A', 'en', 'On {{incident_date}} at {{incident_time}} an incident of type “{{incident_type}}” occurred at {{location}}.'),
  ('H01', 'B', 'en', 'This report describes the {{incident_type}} that occurred on {{incident_date}} at {{location}}.'),
  ('H02', 'A', 'en', 'No person was injured.'),
  ('H02', 'B', 'en', 'The incident did not result in injury.'),
  ('H03', 'A', 'en', 'The incident resulted in a lost time injury; the injured person was {{injury_followup}}.'),
  ('H03', 'B', 'en', 'This is a lost time injury; the counter of days without LTI has been reset.'),
  ('H04', 'A', 'en', 'The {{notified_party}} was notified on {{notified_date}}.'),
  ('H04', 'B', 'en', 'Notification to the {{notified_party}} took place on {{notified_date}}.'),
  ('H05', 'A', 'en', 'The investigation is ongoing; findings will be reported separately.'),
  ('H05', 'B', 'en', 'Root cause investigation has not yet been completed.'),
  ('I01', 'A', 'en', 'The inspection result is Pass: all {{items}} checklist items complied.'),
  ('I01', 'B', 'en', 'The inspected work complies with the requirements ({{ok}} of {{items}} items OK).'),
  ('I02', 'A', 'en', 'The work was accepted with comments; {{not_ok}} item(s) require minor correction.'),
  ('I02', 'B', 'en', 'The inspection was passed subject to the comments listed below.'),
  ('I03', 'A', 'en', 'The inspection result is Fail: {{not_ok}} of {{items}} items did not comply. Re-inspection is planned for {{reinspection_date}}.'),
  ('I03', 'B', 'en', 'The work was rejected; the contractor must correct the items listed and request re-inspection.'),
  ('I04', 'A', 'en', 'Non-conformance {{ncr_id}} was raised as a result of this inspection.'),
  ('I04', 'B', 'en', 'The findings are followed up through {{ncr_id}}.')
on conflict (code, letter, language) do update set text = excluded.text;

create table if not exists public.report_sentence_variants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  code text not null check (code ~ '^[SDWMCNHI][0-9]{2}$'),
  letter text not null check (letter in ('A','B','C','D','E','F')),
  language text not null default 'en' check (language in ('en','nl')),
  text text not null check (char_length(text) between 2 and 2000),
  active boolean not null default true,
  revision integer not null check (revision > 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  superseded_at timestamptz,
  foreign key (project_id, organization_id) references public.projects(id, organization_id)
);
create unique index if not exists report_sentence_variants_current on public.report_sentence_variants (project_id, code, letter, language) where superseded_at is null;
create index if not exists report_sentence_variants_history on public.report_sentence_variants (project_id, code, letter, language, revision);
alter table public.report_sentence_variants enable row level security;
drop policy if exists report_sentence_variants_select on public.report_sentence_variants;
create policy report_sentence_variants_select on public.report_sentence_variants for select to authenticated
  using (app_private.has_project_permission(project_id, 'reports.read') or app_private.has_project_permission(project_id, 'project.configure'));
grant select on public.report_sentence_variants to authenticated;

-- The project's library version: the number of saved changes (0 = the approved start set).
create or replace function public.report_sentence_library_version(p_project_id uuid)
returns integer language sql stable security invoker set search_path = pg_catalog, public as $$
  select count(*)::integer from public.report_sentence_variants where project_id = p_project_id;
$$;
grant execute on function public.report_sentence_library_version(uuid) to authenticated;

create or replace function public.save_report_sentence_variant(p_project_id uuid, p_code text, p_letter text, p_language text, p_text text, p_active boolean)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := (select auth.uid());
  v_org uuid;
  v_revision integer;
  v_id uuid;
  v_active_count integer;
  v_language text := coalesce(nullif(p_language, ''), 'en');
begin
  if not app_private.has_project_permission(p_project_id, 'project.configure') then
    raise exception 'Only the Project Admin changes the sentence library' using errcode = '42501';
  end if;
  if not exists (select 1 from public.report_sentence_defaults where code = p_code) then
    raise exception 'Unknown sentence code %', p_code using errcode = '22023';
  end if;
  if p_letter is null or p_letter !~ '^[A-F]$' then raise exception 'A variant letter is A to F' using errcode = '22023'; end if;
  if p_text is null or char_length(trim(p_text)) < 2 then raise exception 'A sentence needs text' using errcode = '22023'; end if;
  select organization_id into v_org from public.projects where id = p_project_id;
  perform pg_advisory_xact_lock(hashtext(p_project_id::text || p_code));
  select coalesce(max(revision), 0) + 1 into v_revision from public.report_sentence_variants
    where project_id = p_project_id and code = p_code and letter = p_letter and language = v_language;
  update public.report_sentence_variants set superseded_at = now()
    where project_id = p_project_id and code = p_code and letter = p_letter and language = v_language and superseded_at is null;
  insert into public.report_sentence_variants (organization_id, project_id, code, letter, language, text, active, revision, created_by)
  values (v_org, p_project_id, p_code, p_letter, v_language, trim(p_text), coalesce(p_active, true), v_revision, v_actor)
  returning id into v_id;
  -- §6.3 Beheer: at least one variant per code stays active (project version where present, else the start set).
  if v_language = 'en' then
    select count(*) into v_active_count from (
      select defaults.letter from public.report_sentence_defaults defaults
      where defaults.code = p_code and defaults.language = 'en'
        and not exists (select 1 from public.report_sentence_variants own where own.project_id = p_project_id and own.code = p_code
          and own.letter = defaults.letter and own.language = 'en' and own.superseded_at is null)
      union all
      select own.letter from public.report_sentence_variants own where own.project_id = p_project_id and own.code = p_code
        and own.language = 'en' and own.superseded_at is null and own.active
    ) active_letters;
    if v_active_count < 1 then
      raise exception 'At least one variant of % stays active', p_code using errcode = '23514';
    end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.save_report_sentence_variant(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.save_report_sentence_variant(uuid, text, text, text, text, boolean) to authenticated;

create table if not exists public.report_issues (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  report_type text not null check (char_length(report_type) between 2 and 40),
  report_key text not null,
  period_start date not null,
  period_end date not null,
  record_id uuid,
  record_code text,
  version integer not null check (version > 0),
  status text not null default 'issued' check (status in ('issued','superseded','withdrawn')),
  title text not null,
  issued_by uuid not null references auth.users(id),
  issued_by_name text,
  issued_at timestamptz not null default now(),
  settings jsonb not null default '{}'::jsonb,
  sentence_choices jsonb not null default '{}'::jsonb,
  library_version integer not null default 0,
  own_text jsonb not null default '{}'::jsonb,
  scope jsonb not null default '{}'::jsonb,
  docx_file_id uuid not null references public.files(id),
  pdf_file_id uuid not null references public.files(id),
  docx_sha256 text not null check (docx_sha256 ~ '^[a-f0-9]{64}$'),
  pdf_sha256 text not null check (pdf_sha256 ~ '^[a-f0-9]{64}$'),
  edited_word_file_id uuid references public.files(id),
  portal_share_id uuid,
  withdrawn_at timestamptz,
  unique (project_id, report_key, version),
  check (period_end >= period_start),
  foreign key (project_id, organization_id) references public.projects(id, organization_id)
);
create index if not exists report_issues_project_idx on public.report_issues (project_id, report_type, period_start desc);
alter table public.report_issues enable row level security;
drop policy if exists report_issues_select on public.report_issues;
create policy report_issues_select on public.report_issues for select to authenticated
  using (app_private.has_project_permission(project_id, 'reports.read'));
grant select on public.report_issues to authenticated;

-- An issued report is never changed: only its status moves (superseded by a later version, or withdrawn).
create or replace function app_private.report_issue_frozen()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  if (new.docx_sha256, new.pdf_sha256, new.docx_file_id, new.pdf_file_id, new.version, new.settings, new.own_text, new.sentence_choices, new.report_key)
     is distinct from (old.docx_sha256, old.pdf_sha256, old.docx_file_id, old.pdf_file_id, old.version, old.settings, old.own_text, old.sentence_choices, old.report_key) then
    raise exception 'An issued report version is frozen; issue a new version instead' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists report_issue_frozen on public.report_issues;
create trigger report_issue_frozen before update on public.report_issues for each row execute function app_private.report_issue_frozen();

create table if not exists public.report_file_contents (
  file_id uuid primary key references public.files(id),
  content bytea not null,
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.report_file_contents enable row level security;
drop policy if exists report_file_contents_select on public.report_file_contents;
create policy report_file_contents_select on public.report_file_contents for select to authenticated
  using (exists (select 1 from public.files file where file.id = report_file_contents.file_id and file.status = 'available'));
grant select on public.report_file_contents to authenticated;
create or replace function app_private.report_file_contents_frozen()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  raise exception 'Report file contents are frozen' using errcode = '42501';
end;
$$;
drop trigger if exists report_file_contents_frozen on public.report_file_contents;
create trigger report_file_contents_frozen before update or delete on public.report_file_contents for each row execute function app_private.report_file_contents_frozen();

-- Issues a report version: stores the Word and PDF of one generation as files (provider 'database'; no document_code,
-- which is unique per project and belongs to the record itself), the issue row with
-- hashes and settings, supersedes the previous version of the same report, and optionally publishes the PDF (with the
-- Word file attached) to the Client Portal of the given client party through share_to_portal (the existing route).
create or replace function public.issue_report_version(
  p_project_id uuid, p_report_type text, p_report_key text, p_period_start date, p_period_end date, p_record_id uuid, p_record_code text,
  p_title text, p_settings jsonb, p_sentence_choices jsonb, p_library_version integer, p_own_text jsonb, p_scope jsonb,
  p_docx_name text, p_docx_base64 text, p_pdf_name text, p_pdf_base64 text, p_client_party_id uuid default null, p_publication_type text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := (select auth.uid());
  v_project public.projects;
  v_docx bytea := decode(p_docx_base64, 'base64');
  v_pdf bytea := decode(p_pdf_base64, 'base64');
  v_docx_sha text;
  v_pdf_sha text;
  v_version integer;
  v_issue_id uuid := gen_random_uuid();
  v_docx_file uuid := gen_random_uuid();
  v_pdf_file uuid := gen_random_uuid();
  v_share uuid;
  v_claims text;
  v_claim_role text;
begin
  select * into v_project from public.projects where id = p_project_id;
  if v_project.id is null or not app_private.has_project_permission(p_project_id, 'reports.edit') then
    raise exception 'Only an authorised CODECO role issues a report' using errcode = '42501';
  end if;
  if p_client_party_id is not null and not app_private.has_project_permission(p_project_id, 'portal.share') then
    raise exception 'Only an authorised CODECO role publishes to the Client Portal' using errcode = '42501';
  end if;
  if octet_length(v_docx) < 100 or octet_length(v_pdf) < 100 or substring(v_pdf from 1 for 5) <> '\x255044462d'::bytea or substring(v_docx from 1 for 2) <> '\x504b'::bytea then
    raise exception 'The issue needs the Word and PDF file of one generation' using errcode = '22023';
  end if;
  v_docx_sha := encode(extensions.digest(v_docx, 'sha256'), 'hex');
  v_pdf_sha := encode(extensions.digest(v_pdf, 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtext(p_project_id::text || p_report_key));
  select coalesce(max(version), 0) + 1 into v_version from public.report_issues where project_id = p_project_id and report_key = p_report_key;

  -- This function is the storage service of database-stored report files: it computed the hashes from the bytes above,
  -- so for these two rows it acts with the storage role (the browser guard on files.status) and then restores the
  -- caller's role for everything that follows (portal publication runs as the caller).
  v_claims := current_setting('request.jwt.claims', true);
  v_claim_role := current_setting('request.jwt.claim.role', true);
  perform set_config('request.jwt.claims', (coalesce(nullif(v_claims, ''), '{}')::jsonb || '{"role":"service_role"}')::text, true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  insert into public.files (id, organization_id, project_id, storage_object_key, original_name, mime_type, size_bytes, sha256, status, category, created_by, storage_provider, document_code)
  values
    (v_docx_file, v_project.organization_id, p_project_id, 'report-issue/' || v_issue_id || '/docx', p_docx_name, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', octet_length(v_docx), v_docx_sha, 'available', 'report', v_actor, 'database', null),
    (v_pdf_file, v_project.organization_id, p_project_id, 'report-issue/' || v_issue_id || '/pdf', p_pdf_name, 'application/pdf', octet_length(v_pdf), v_pdf_sha, 'available', 'report', v_actor, 'database', null);
  insert into public.report_file_contents (file_id, content, sha256) values (v_docx_file, v_docx, v_docx_sha), (v_pdf_file, v_pdf, v_pdf_sha);
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  perform set_config('request.jwt.claim.role', coalesce(v_claim_role, ''), true);

  update public.report_issues set status = 'superseded' where project_id = p_project_id and report_key = p_report_key and status = 'issued';
  insert into public.report_issues (id, organization_id, project_id, report_type, report_key, period_start, period_end, record_id, record_code, version, title,
    issued_by, issued_by_name, settings, sentence_choices, library_version, own_text, scope, docx_file_id, pdf_file_id, docx_sha256, pdf_sha256)
  values (v_issue_id, v_project.organization_id, p_project_id, p_report_type, p_report_key, p_period_start, p_period_end, p_record_id, p_record_code, v_version, p_title,
    v_actor, (select display_name from public.profiles where id = v_actor), coalesce(p_settings, '{}'), coalesce(p_sentence_choices, '{}'), coalesce(p_library_version, 0),
    coalesce(p_own_text, '{}'), coalesce(p_scope, '{}'), v_docx_file, v_pdf_file, v_docx_sha, v_pdf_sha);

  if p_client_party_id is not null then
    v_share := public.share_to_portal(p_project_id, 'client', p_client_party_id, 'publication', v_pdf_file, p_title,
      'Version ' || v_version || ' · Word and PDF of the same issue', 'information', 'normal', null, array[v_docx_file], null,
      coalesce(p_publication_type, 'other'), p_period_start, p_period_end);
    update public.report_issues set portal_share_id = v_share where id = v_issue_id;
  end if;
  return jsonb_build_object('issue_id', v_issue_id, 'version', v_version, 'docx_file_id', v_docx_file, 'pdf_file_id', v_pdf_file,
    'docx_sha256', v_docx_sha, 'pdf_sha256', v_pdf_sha, 'portal_share_id', v_share);
end;
$$;
revoke all on function public.issue_report_version(uuid, text, text, date, date, uuid, text, text, jsonb, jsonb, integer, jsonb, jsonb, text, text, text, text, uuid, text) from public, anon;
grant execute on function public.issue_report_version(uuid, text, text, date, date, uuid, text, text, jsonb, jsonb, integer, jsonb, jsonb, text, text, text, text, uuid, text) to authenticated;

create or replace function public.withdraw_report_issue(p_issue_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_issue public.report_issues;
begin
  select * into v_issue from public.report_issues where id = p_issue_id;
  if v_issue.id is null or not app_private.has_project_permission(v_issue.project_id, 'reports.edit') then
    raise exception 'Only an authorised CODECO role withdraws an issued report' using errcode = '42501';
  end if;
  update public.report_issues set status = 'withdrawn', withdrawn_at = now() where id = p_issue_id;
  if v_issue.portal_share_id is not null then
    update public.portal_shares set status = 'withdrawn', updated_at = now() where id = v_issue.portal_share_id and status = 'published';
  end if;
end;
$$;
revoke all on function public.withdraw_report_issue(uuid, text) from public, anon;
grant execute on function public.withdraw_report_issue(uuid, text) to authenticated;

create table if not exists public.report_exports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  user_id uuid not null references auth.users(id),
  report_type text not null,
  kind text not null check (kind in ('preview','docx','pdf','xlsx','zip','issue','schedule')),
  period_start date,
  period_end date,
  record_code text,
  anonymized boolean not null default false,
  include_photos boolean not null default true,
  file_name text,
  sha256 text,
  size_bytes integer,
  created_at timestamptz not null default now(),
  foreign key (project_id, organization_id) references public.projects(id, organization_id)
);
create index if not exists report_exports_project_idx on public.report_exports (project_id, created_at desc);
alter table public.report_exports enable row level security;
drop policy if exists report_exports_select on public.report_exports;
create policy report_exports_select on public.report_exports for select to authenticated
  using (user_id = (select auth.uid()) or app_private.has_project_permission(project_id, 'project.configure'));
grant select on public.report_exports to authenticated;

create or replace function public.log_report_export(p_project_id uuid, p_report_type text, p_kind text, p_period_start date, p_period_end date, p_record_code text,
  p_anonymized boolean, p_include_photos boolean, p_file_name text, p_sha256 text, p_size_bytes integer)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_id uuid;
begin
  if not app_private.has_project_permission(p_project_id, 'reports.read') then
    raise exception 'No access to the reports of this project' using errcode = '42501';
  end if;
  insert into public.report_exports (organization_id, project_id, user_id, report_type, kind, period_start, period_end, record_code, anonymized, include_photos, file_name, sha256, size_bytes)
  select organization_id, p_project_id, (select auth.uid()), p_report_type, p_kind, p_period_start, p_period_end, p_record_code, coalesce(p_anonymized, false), coalesce(p_include_photos, true), p_file_name, p_sha256, p_size_bytes
  from public.projects where id = p_project_id
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.log_report_export(uuid, text, text, date, date, text, boolean, boolean, text, text, integer) from public, anon;
grant execute on function public.log_report_export(uuid, text, text, date, date, text, boolean, boolean, text, text, integer) to authenticated;

create table if not exists public.report_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  user_id uuid not null references auth.users(id),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  request jsonb not null,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts integer not null default 0,
  result jsonb,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key),
  foreign key (project_id, organization_id) references public.projects(id, organization_id)
);
alter table public.report_generation_jobs enable row level security;
drop policy if exists report_generation_jobs_select on public.report_generation_jobs;
create policy report_generation_jobs_select on public.report_generation_jobs for select to authenticated using (user_id = (select auth.uid()));
grant select on public.report_generation_jobs to authenticated;

-- Claims (or re-claims after a failure or a stale run) the job of an idempotency key; returns the job and whether this call runs it.
create or replace function public.claim_report_generation_job(p_project_id uuid, p_idempotency_key text, p_request jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_job public.report_generation_jobs; v_run boolean := false;
begin
  if not app_private.has_project_permission(p_project_id, 'reports.read') then
    raise exception 'No access to the reports of this project' using errcode = '42501';
  end if;
  insert into public.report_generation_jobs (organization_id, project_id, user_id, idempotency_key, request)
  select organization_id, p_project_id, (select auth.uid()), p_idempotency_key, p_request from public.projects where id = p_project_id
  on conflict (user_id, idempotency_key) do nothing;
  select * into v_job from public.report_generation_jobs where user_id = (select auth.uid()) and idempotency_key = p_idempotency_key for update;
  if v_job.status in ('queued','failed') or (v_job.status = 'running' and v_job.updated_at < now() - interval '5 minutes') then
    update public.report_generation_jobs set status = 'running', attempts = attempts + 1, updated_at = now() where id = v_job.id returning * into v_job;
    v_run := true;
  end if;
  return jsonb_build_object('id', v_job.id, 'status', v_job.status, 'run', v_run, 'result', v_job.result, 'attempts', v_job.attempts, 'failure_reason', v_job.failure_reason);
end;
$$;
revoke all on function public.claim_report_generation_job(uuid, text, jsonb) from public, anon;
grant execute on function public.claim_report_generation_job(uuid, text, jsonb) to authenticated;

create or replace function public.finish_report_generation_job(p_job_id uuid, p_ok boolean, p_result jsonb, p_failure text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.report_generation_jobs set status = case when p_ok then 'done' else 'failed' end, result = p_result, failure_reason = p_failure, updated_at = now()
  where id = p_job_id and user_id = (select auth.uid());
end;
$$;
revoke all on function public.finish_report_generation_job(uuid, boolean, jsonb, text) from public, anon;
grant execute on function public.finish_report_generation_job(uuid, boolean, jsonb, text) to authenticated;

-- Only the grants above: no browser role writes these tables directly (default privileges would grant everything).
revoke all on public.report_sentence_defaults, public.report_sentence_variants, public.report_issues, public.report_file_contents,
  public.report_exports, public.report_generation_jobs from anon, authenticated;
grant select on public.report_sentence_defaults, public.report_sentence_variants, public.report_issues, public.report_file_contents,
  public.report_exports, public.report_generation_jobs to authenticated;
