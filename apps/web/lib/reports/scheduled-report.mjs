/**
 * V5-09 · Word §11.1: the report a schedule sends. The content comes from public.scheduled_report_snapshot (built with the
 * recipient's own rights); the template's forms and filters are applied with the same functions as the report builder,
 * and the workbook is the builder's period workbook, so a scheduled report reads like one made by hand.
 */
import { periodReportWorkbook } from "./period-report-xlsx.mjs";
import { filterPeriodSnapshot } from "../forms/spec-facets.ts";
import { scopeReportSnapshot } from "./report-scope.mjs";

const registerForms = {
  works_ongoing: "works_ongoing",
  works_completed: "works_completed",
  delays: "delay_report",
  materials_delivery: "delivery",
  technical_instructions: "technical_instruction",
  change_order: "change_order",
  agreements_made: "agreement",
  lessons_learned: "lessons_learned",
};
const incidentTypes = new Set(["incident", "near_miss", "stop_work"]);

/**
 * The snapshot with only the forms the template selected (the builder's form ids). No selection keeps every form.
 * @param {Record<string, any>} snapshot
 * @param {string[] | undefined} forms
 */
export function scheduledReportForms(snapshot, forms) {
  if (!Array.isArray(forms) || !forms.length) return snapshot;
  const chosen = new Set(forms);
  const registerTypes = new Set(Object.entries(registerForms).filter(([form]) => chosen.has(form)).map(([, type]) => type));
  const list = (key) => (Array.isArray(snapshot[key]) ? snapshot[key] : []);
  return {
    ...snapshot,
    visual_captures: chosen.has("photos") ? list("visual_captures") : [],
    register_entries: list("register_entries").filter((entry) => registerTypes.has(entry.register_type)),
    findings: list("findings").filter((finding) => (finding.finding_type === "ncr" ? chosen.has("ncr") : chosen.has("issues"))),
    hse_events: list("hse_events").filter((event) => (incidentTypes.has(event.event_type) ? chosen.has("hse_incident") : chosen.has("hse"))),
    inspections: chosen.has("inspections") ? list("inspections") : [],
    attendance: chosen.has("workforce") ? list("attendance") : [],
    open_actions: chosen.has("deadlines") ? list("open_actions") : [],
  };
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("");
}

/**
 * The file a delivery sends: the period workbook of the scheduled report.
 * @param {{ snapshot: Record<string, any>, template?: Record<string, any>, schedule: { name: string }, project?: { code?: string, name?: string }, period: { start: string, end: string, due_at: string } }} payload
 * @param {{ language?: "en" | "nl", now?: Date }} [options]
 */
export async function buildScheduledReport(payload, { language = "en", now = new Date() } = {}) {
  const template = payload.template ?? {};
  const scoped = scheduledReportForms(payload.snapshot, template.forms);
  const faceted = template.filter && typeof template.filter === "object" ? filterPeriodSnapshot(scoped, template.filter) : scoped;
  const filtered = scopeReportSnapshot(faceted, template.filter?.scope ?? {});
  const title = `${payload.schedule.name} · ${payload.period.start === payload.period.end ? payload.period.start : `${payload.period.start} – ${payload.period.end}`}`;
  const { scope = {}, ...facets } = template.filter && typeof template.filter === "object" ? template.filter : {};
  const filterText = [...Object.entries(facets), ...Object.entries(scope).filter(([key, value]) => !(key === "state" && value === "all"))]
    .filter(([, value]) => (Array.isArray(value) ? value.length : Boolean(value)))
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : String(value)}`)
    .join("; ");
  const blob = await periodReportWorkbook({ ...filtered, generated_at: now.toISOString() }, {
    title,
    language,
    filters: filterText,
    cutoff: now.toISOString(),
    groupBy: template.groupBy ?? "none",
    detail: template.detail ?? "full",
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const safe = `${payload.project?.code ? `${payload.project.code} ` : ""}${payload.schedule.name} ${payload.period.end}`.replace(/[^A-Za-z0-9 ._-]+/g, "-").trim();
  return { fileName: `${safe}.xlsx`, bytes, sha256: await sha256Hex(bytes), title, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
}
