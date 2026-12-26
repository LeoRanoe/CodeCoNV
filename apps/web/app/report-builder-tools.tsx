"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { CalendarClock, Loader2, RotateCcw, Save, Trash2, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { askConfirm } from "@/app/ask-dialog";
import { useLanguage } from "@/lib/i18n";
import { addReportDays, reportPresetRange, reportPresets } from "@/lib/reports/report-builder.mjs";
import { userFacingError } from "@/lib/user-facing-error";

/** The builder's settings that a template keeps (Word 11.1: "Save as template"). */
export type ReportBuilderSettings = {
  reportChoice: string;
  forms: string[];
  preset: string;
  label: string;
  filter: Record<string, unknown>;
  /** Word 11.1 options; a template saved before they existed has none of them. */
  photoMode?: string;
  signatures?: boolean;
  signoffLog?: boolean;
  openFromBefore?: boolean; groupBy?: string; detail?: string; contractorResponses?: boolean;
  /** What the Word and PDF report keeps beside the shared settings. */
  v12?: { sections: string[]; maxPhotosPerRecord: number; language: "en" | "nl"; anonymize: boolean };
};

type ReportPresetId = "today" | "yesterday" | "this_week" | "last_week" | "this_month" | "last_month";
type Template = { id: string; name: string; settings: ReportBuilderSettings };
/** G05: one delivery of a scheduled report, as the schedule's owner sees it. */
type Delivery = {
  id: string; status: "pending" | "waiting" | "sending" | "sent" | "failed" | "skipped"; attempts: number; recipient_email: string | null;
  failure_reason: string | null; file_name: string | null; sent_at: string | null; updated_at: string;
  report_schedule_runs: { schedule_id: string; period_start: string; period_end: string } | null;
};

type Schedule = {
  id: string;
  name: string;
  template_id: string | null;
  frequency: "workdays" | "weekly" | "monthly";
  weekday: number | null;
  day_of_month: number | null;
  run_time: string;
  recipient_user_ids: string[];
  publish_to_client: boolean;
  active: boolean;
};
type Person = { id: string; name: string; role: string };

const presetLabels: Record<ReportPresetId, { en: string; nl: string }> = {
  today: { en: "Today", nl: "Vandaag" },
  yesterday: { en: "Yesterday", nl: "Gisteren" },
  this_week: { en: "This week", nl: "Deze week" },
  last_week: { en: "Last week", nl: "Vorige week" },
  this_month: { en: "This month", nl: "Deze maand" },
  last_month: { en: "Last month", nl: "Vorige maand" },
};

/** Quick presets of the report builder: Today, Yesterday, This week, Last week, This month, Last month. */
export function ReportPresets({ today, onPick }: { today: string; onPick: (range: { start: string; end: string }, label: string, preset: ReportPresetId) => void }) {
  const { text } = useLanguage();
  return (
    <div className="report-presets" role="group" aria-label={text("Quick periods", "Snelle periodes")}>
      {(reportPresets as ReportPresetId[]).map((id) => (
        <button className="ui-button ui-button--quiet ui-button--md" type="button" key={id} onClick={() => onPick(reportPresetRange(id, today), text(presetLabels[id].en, presetLabels[id].nl), id)}>
          {text(presetLabels[id].en, presetLabels[id].nl)}
        </button>
      ))}
    </div>
  );
}

/** Saved builder settings: save the current choice under a name, apply or remove a saved one. */
export function ReportTemplates({ client, projectId, current, canEdit, onApply, onChanged, reloadKey = 0 }: {
  client: SupabaseClient;
  projectId: string;
  current: ReportBuilderSettings;
  canEdit: boolean;
  onApply: (settings: ReportBuilderSettings) => void;
  onChanged?: (templates: Array<{ id: string; name: string }>) => void;
  /** Another number loads the list again: a template was saved elsewhere on the page. */
  reloadKey?: number;
}) {
  const { text } = useLanguage();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fetchTemplates = useCallback(async () => {
    const result = await client.from("report_templates").select("id,name,settings").eq("project_id", projectId).order("name");
    return result;
  }, [client, projectId]);
  const applyTemplates = useCallback((result: Awaited<ReturnType<typeof fetchTemplates>>) => {
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    const rows = (result.data ?? []) as Template[];
    setTemplates(rows);
    onChanged?.(rows.map((row) => ({ id: row.id, name: row.name })));
  }, [onChanged, text]);
  const load = useCallback(async () => { applyTemplates(await fetchTemplates()); }, [fetchTemplates, applyTemplates]);
  useEffect(() => {
    let alive = true;
    void fetchTemplates().then((result) => { if (alive) applyTemplates(result); });
    return () => { alive = false; };
  }, [fetchTemplates, applyTemplates, reloadKey]);

  const save = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    const existing = templates.find((template) => template.name.toLowerCase() === trimmed.toLowerCase());
    if (existing && !await askConfirm({ title: text(`Replace the template ${existing.name}?`, `Sjabloon ${existing.name} vervangen?`), action: text("Replace", "Vervangen"), danger: true })) return;
    setBusy(true);
    setError("");
    setMessage("");
    const result = existing
      ? await client.from("report_templates").update({ settings: current }).eq("id", existing.id).select("id").single()
      : await client.from("report_templates").insert({ project_id: projectId, name: trimmed, settings: current });
    setBusy(false);
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    setName("");
    setMessage(text("Template saved. You can choose it under Schedules.", "Sjabloon opgeslagen. Je kunt het kiezen onder Planning."));
    await load();
  };

  const remove = async (id: string, templateName: string) => {
    if (!await askConfirm({ title: text(`Delete template ${templateName}?`, `Sjabloon ${templateName} verwijderen?`), action: text("Delete", "Verwijderen"), danger: true })) return;
    setBusy(true);
    setError("");
    setMessage("");
    const result = await client.from("report_templates").delete().eq("id", id).select("id").single();
    setBusy(false);
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    await load();
  };

  return (
    <fieldset className="report-templates">
      <legend>{text("Templates", "Sjablonen")}</legend>
      {templates.length ? (
        <ul>
          {templates.map((template) => (
            <li key={template.id}>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => { onApply(template.settings); setError(""); setMessage(text(`Template applied: ${template.name}.`, `Sjabloon toegepast: ${template.name}.`)); }}>{template.name}</button>
              {canEdit ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void remove(template.id, template.name)} aria-label={text(`Delete template ${template.name}`, `Sjabloon ${template.name} verwijderen`)}><Trash2 size={14} /></button> : null}
            </li>
          ))}
        </ul>
      ) : <small>{text("No saved templates yet.", "Nog geen opgeslagen sjablonen.")}</small>}
      {canEdit ? (
        <div className="report-template-save">
          <input aria-label={text("Template name", "Naam sjabloon")} value={name} maxLength={120} placeholder={text("Name of the template", "Naam van het sjabloon")} onChange={(event) => setName(event.target.value)} />
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || name.trim().length < 2} onClick={() => void save()}>
            {busy ? <Loader2 className="spin" size={14} /> : <Save size={14} />} {text("Save as template", "Opslaan als sjabloon")}
          </button>
        </div>
      ) : null}
      {error ? <p className="field-error" role="alert">{error}</p> : message ? <p className="form-helper" role="status">{message}</p> : null}
    </fieldset>
  );
}

const weekdayNames = [
  { value: 1, en: "Monday", nl: "Maandag" },
  { value: 2, en: "Tuesday", nl: "Dinsdag" },
  { value: 3, en: "Wednesday", nl: "Woensdag" },
  { value: 4, en: "Thursday", nl: "Donderdag" },
  { value: 5, en: "Friday", nl: "Vrijdag" },
];

/**
 * Schedules (Word 11.1): "daily report every working day at 18:00, weekly every Monday 08:00", with the
 * users who are told when it is due. The scheduler runs at 08:00 and 18:00 project time.
 */
export function ReportSchedules({ client, projectId, templates, people, canEdit, canPublish }: {
  client: SupabaseClient;
  projectId: string;
  templates: Array<{ id: string; name: string }>;
  people: Person[];
  canEdit: boolean;
  /** Only an authorized CODECO user may let a schedule publish to the Client Portal. */
  canPublish: boolean;
}) {
  const { text } = useLanguage();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [frequency, setFrequency] = useState<Schedule["frequency"]>("workdays");
  const [weekday, setWeekday] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [runTime, setRunTime] = useState("18:00");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [publish, setPublish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [notSent, setNotSent] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetch("/api/reports/v12").then((response) => (response.ok ? response.json() : null)).then((answer) => { if (alive && answer) setNotSent(answer.schedules === false); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  // G05: the latest deliveries with their status; a failed or waiting one can be sent again.
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const fetchDeliveries = useCallback(async () => client.from("report_schedule_deliveries")
    .select("id,status,attempts,recipient_email,failure_reason,file_name,sent_at,updated_at,report_schedule_runs(schedule_id,period_start,period_end)")
    .eq("project_id", projectId).order("created_at", { ascending: false }).limit(20), [client, projectId]);
  useEffect(() => {
    let alive = true;
    void fetchDeliveries().then((result) => { if (alive && !result.error) setDeliveries((result.data ?? []) as unknown as Delivery[]); });
    return () => { alive = false; };
  }, [fetchDeliveries]);
  const sendAgain = async (delivery: Delivery) => {
    setBusy(true);
    setError("");
    const result = await client.rpc("retry_report_delivery", { p_delivery_id: delivery.id });
    setBusy(false);
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    const fresh = await fetchDeliveries();
    if (!fresh.error) setDeliveries((fresh.data ?? []) as unknown as Delivery[]);
  };
  const deliveryStatus = (status: Delivery["status"]) => ({
    pending: text("Queued", "In de wachtrij"), waiting: text("Waiting for PDF and Word", "Wacht op PDF en Word"), sending: text("Sending", "Wordt verstuurd"),
    sent: text("Sent", "Verstuurd"), failed: text("Failed", "Mislukt"), skipped: text("Not sent: no access", "Niet verstuurd: geen toegang"),
  })[status] ?? status;

  const fetchSchedules = useCallback(async () => {
    return client.from("report_schedules").select("id,name,template_id,frequency,weekday,day_of_month,run_time,recipient_user_ids,publish_to_client,active").eq("project_id", projectId).order("name");
  }, [client, projectId]);
  const applySchedules = useCallback((result: Awaited<ReturnType<typeof fetchSchedules>>) => {
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    setSchedules((result.data ?? []) as Schedule[]);
  }, [text]);
  const load = useCallback(async () => { applySchedules(await fetchSchedules()); }, [fetchSchedules, applySchedules]);
  useEffect(() => {
    let alive = true;
    void fetchSchedules().then((result) => { if (alive) applySchedules(result); });
    return () => { alive = false; };
  }, [fetchSchedules, applySchedules]);

  const create = async () => {
    if (name.trim().length < 2 || !recipients.length) return;
    setBusy(true);
    setError("");
    setMessage("");
    const result = await client.from("report_schedules").insert({
      project_id: projectId,
      name: name.trim(),
      template_id: templateId || null,
      frequency,
      weekday: frequency === "weekly" ? weekday : null,
      day_of_month: frequency === "monthly" ? dayOfMonth : null,
      run_time: runTime,
      recipient_user_ids: recipients,
      publish_to_client: publish && canPublish,
    });
    setBusy(false);
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    setName("");
    setRecipients([]);
    setMessage(text("Scheduled.", "Gepland."));
    await load();
  };

  const toggleActive = async (schedule: Schedule) => {
    setBusy(true);
    setError("");
    setMessage("");
    const result = await client.from("report_schedules").update({ active: !schedule.active }).eq("id", schedule.id).select("id").single();
    setBusy(false);
    if (result.error) setError(userFacingError(result.error, text));
    await load();
  };

  const remove = async (id: string, scheduleName: string) => {
    if (!await askConfirm({ title: text(`Delete schedule ${scheduleName}?`, `Planning ${scheduleName} verwijderen?`), note: text("No more reports are sent for it.", "Er worden geen rapporten meer voor verstuurd."), action: text("Delete", "Verwijderen"), danger: true })) return;
    setBusy(true);
    setError("");
    setMessage("");
    const result = await client.from("report_schedules").delete().eq("id", id).select("id").single();
    setBusy(false);
    if (result.error) setError(userFacingError(result.error, text));
    await load();
  };

  const describe = (schedule: Schedule) => {
    const time = schedule.run_time.slice(0, 5);
    if (schedule.frequency === "workdays") return text(`Every working day at ${time}`, `Elke werkdag om ${time}`);
    if (schedule.frequency === "weekly") {
      const day = weekdayNames.find((item) => item.value === schedule.weekday);
      return text(`Every ${day?.en ?? "week"} at ${time}`, `Elke ${(day?.nl ?? "week").toLowerCase()} om ${time}`);
    }
    return text(`Day ${schedule.day_of_month} of the month at ${time}`, `Dag ${schedule.day_of_month} van de maand om ${time}`);
  };

  // The same periods as the scheduler (report_schedule_period in 202611280002).
  const periodNote = {
    workdays: text("Period: the day itself.", "Periode: de dag zelf."),
    weekly: text("Period: the last full week, Monday to Sunday.", "Periode: de laatste volle week, maandag tot en met zondag."),
    monthly: text("Period: the last full month.", "Periode: de laatste volle maand."),
  }[frequency];
  const incomplete = name.trim().length < 2 || !recipients.length;

  return (
    <details className="report-fold report-fold-bordered">
    <summary><CalendarClock size={15} aria-hidden="true" /> {text("Schedules", "Planning")}{schedules.length ? ` (${schedules.length})` : ""}</summary>
    <fieldset className="report-schedules" aria-label={text("Schedules", "Planning")}>
      {notSent ? <p className="form-helper" role="note">{text("Scheduled reports are not sent yet: the PDF or e-mail service is not connected. Download the report yourself until then.", "Geplande rapporten worden nog niet verstuurd: de PDF- of e-maildienst is niet aangesloten. Download het rapport tot die tijd zelf.")}</p> : null}
      {schedules.length ? (
        <ul>
          {schedules.map((schedule) => (
            <li key={schedule.id}>
              <strong>{schedule.name}{schedule.active ? null : <> <span className="ui-status-badge portal-badge-neutral">{text("Paused", "Gepauzeerd")}</span></>}</strong>
              <span>{describe(schedule)} · {schedule.recipient_user_ids.length} {text("recipients", "ontvangers")}{schedule.publish_to_client ? ` · ${text("publish to client portal", "publiceren naar opdrachtgeversportaal")}` : ""}{templates.find((template) => template.id === schedule.template_id) ? ` · ${templates.find((template) => template.id === schedule.template_id)!.name}` : ""}</span>
              {canEdit ? (
                <>
                  <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void toggleActive(schedule)}>{schedule.active ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />} {schedule.active ? text("Pause", "Pauzeren") : text("Resume", "Hervatten")}</button>
                  <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void remove(schedule.id, schedule.name)} aria-label={text(`Delete schedule ${schedule.name}`, `Planning ${schedule.name} verwijderen`)}><Trash2 size={14} /></button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : <small>{text("No schedules yet.", "Nog geen planning.")}</small>}
      {deliveries.length ? (
        <div className="report-deliveries" data-report-deliveries>
          <h3>{text("Recent deliveries", "Recente verzendingen")}</h3>
          <p className="form-helper">{text("Send again puts the report in the queue. It goes out with the next run, at 08:00 or 18:00.", "Opnieuw versturen zet het rapport in de wachtrij. Het gaat mee met de volgende ronde, om 08:00 of 18:00.")}</p>
          <ul>
            {deliveries.map((delivery) => {
              const schedule = schedules.find((item) => item.id === delivery.report_schedule_runs?.schedule_id);
              return (
                <li key={delivery.id} data-delivery-status={delivery.status}>
                  <strong>{schedule?.name ?? text("Schedule", "Planning")}</strong>
                  <span>{delivery.report_schedule_runs ? `${delivery.report_schedule_runs.period_start}${delivery.report_schedule_runs.period_end !== delivery.report_schedule_runs.period_start ? ` – ${delivery.report_schedule_runs.period_end}` : ""} · ` : ""}{delivery.recipient_email ?? "–"} · {deliveryStatus(delivery.status)}{delivery.status === "failed" ? ` (${delivery.attempts}×)${delivery.attempts < 3 ? ` · ${text("tried again automatically with the next run", "wordt met de volgende ronde automatisch opnieuw geprobeerd")}` : ""}` : ""}</span>
                  {delivery.status === "sent" && schedule?.publish_to_client ? <small>{text("Check this report, then publish it to the client portal.", "Controleer dit rapport en publiceer het daarna in het opdrachtgeversportaal.")}</small> : null}
                  {delivery.failure_reason && delivery.status !== "sent" ? <small>{delivery.failure_reason}</small> : null}
                  {canEdit && (delivery.status === "failed" || delivery.status === "waiting") ? (
                    <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => void sendAgain(delivery)}><RotateCcw size={14} /> {text("Send again", "Opnieuw versturen")}</button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {canEdit ? (
        <div className="report-schedule-form">
          <label className="form-field"><span>{text("Name", "Naam")}</span><input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} /></label>
          <label className="form-field"><span>{text("Template", "Sjabloon")}</span>
            <select value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
              <option value="">{text("Standard report", "Standaardrapport")}</option>
              {templates.map((template) => <option value={template.id} key={template.id}>{template.name}</option>)}
            </select>
          </label>
          <label className="form-field"><span>{text("Repeat", "Herhaling")}</span>
            <select value={frequency} onChange={(event) => setFrequency(event.target.value as Schedule["frequency"])}>
              <option value="workdays">{text("Every working day", "Elke werkdag")}</option>
              <option value="weekly">{text("Every week", "Elke week")}</option>
              <option value="monthly">{text("Every month", "Elke maand")}</option>
            </select>
          </label>
          {frequency === "weekly" ? (
            <label className="form-field"><span>{text("Day", "Dag")}</span>
              <select value={weekday} onChange={(event) => setWeekday(Number(event.target.value))}>
                {weekdayNames.map((day) => <option value={day.value} key={day.value}>{text(day.en, day.nl)}</option>)}
              </select>
            </label>
          ) : null}
          {frequency === "monthly" ? (
            <label className="form-field"><span>{text("Day of the month", "Dag van de maand")}</span>
              <input type="number" min={1} max={28} value={dayOfMonth} onChange={(event) => setDayOfMonth(Math.min(28, Math.max(1, Number(event.target.value) || 1)))} />
            </label>
          ) : null}
          <label className="form-field"><span>{text("Time", "Tijd")}</span>
            <select value={runTime} onChange={(event) => setRunTime(event.target.value)}>
              <option value="08:00">08:00</option>
              <option value="18:00">18:00</option>
            </select>
          </label>
          <p className="form-helper report-schedule-note">{templateId ? "" : text("The standard report holds all forms. ", "Het standaardrapport bevat alle formulieren. ")}{periodNote}</p>
          <fieldset className="report-recipients">
            <legend>{text("Send to", "Verstuur naar")}</legend>
            {people.map((person) => (
              <label className="check-field" key={person.id}>
                <input type="checkbox" checked={recipients.includes(person.id)} onChange={() => setRecipients((current) => current.includes(person.id) ? current.filter((id) => id !== person.id) : [...current, person.id])} />
                {person.name}{person.role ? ` · ${person.role}` : ""}
              </label>
            ))}
          </fieldset>
          {canPublish ? (
            <label className="check-field"><input type="checkbox" checked={publish} onChange={(event) => setPublish(event.target.checked)} /> {text("Publish to client portal after review", "Na controle publiceren naar opdrachtgeversportaal")}</label>
          ) : null}
          <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || incomplete} onClick={() => void create()}>
            {busy ? <Loader2 className="spin" size={14} /> : <CalendarClock size={14} />} {text("Schedule report", "Rapport plannen")}
          </button>
          {incomplete && !message ? <p className="form-helper report-schedule-note">{text("Fill in a name and choose who receives it.", "Vul een naam in en kies wie het krijgt.")}</p> : null}
        </div>
      ) : null}
      {error ? <p className="field-error" role="alert">{error}</p> : message ? <p className="form-helper" role="status">{message}</p> : null}
    </fieldset>
    </details>
  );
}

export { addReportDays };
