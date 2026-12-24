/**
 * The records of one site day as the lines of the Overview (Latest recorded work, Recent
 * activity) and the counts of the report check, newest first. The Overview used to read
 * site_registrations, which no form writes any more, so both panels stayed empty.
 */
import { recordSpec } from "../forms/spec-facets.ts";
import { buildDayOverview } from "../reports/day-overview.ts";
import { logContext } from "./form-logs.mjs";

export function dayEntries(snapshot, day, buildings = []) {
  const data = snapshot ?? {};
  const overview = buildDayOverview(day, data);
  const context = logContext({ ...data, buildings });
  /** @param {{ note?: string; number?: string; recordId?: string; headcount?: number }} [extra] */
  const line = (kind, tab, type, record, at, extra = {}) => ({
    id: `${tab}:${record.id}`,
    recordId: record.id,
    tab,
    kind,
    type,
    number: "",
    title: record.title ?? "",
    note: "",
    at: at ?? "",
    location: context.location(record, recordSpec(record)),
    person: context.author(record),
    critical: [record.severity, record.priority].includes("critical"),
    ...extra,
  });

  // One day log can hold both what is ongoing and what was completed; it is one record.
  const dayLogs = new Map([...overview.worksOngoing, ...overview.worksCompleted].map((record) => [record.id, record]));
  // The crew is stored per trade; the form is one count per building.
  const crews = new Map();
  for (const record of overview.workforce.entries) {
    const crew = crews.get(record.building_id) ?? { ...record, headcount: 0 };
    crew.headcount += Number(record.headcount) || 0;
    if (record.created_at > crew.created_at) crew.created_at = record.created_at;
    crews.set(record.building_id, crew);
  }

  return [
    ...[...dayLogs.values()].map((record) => line("activity", "daily", "day_log", record, record.created_at, { note: record.work_performed || record.work_ongoing || "" })),
    // A line taken off the form stays stored as 0.
    ...[...crews.values()].filter((record) => record.headcount > 0).map((record) => line("note", "workforce", "workforce", record, record.created_at, { headcount: record.headcount })),
    ...overview.issues.map((record) => line("finding", "findings", record.finding_type, record, record.created_at, { number: record.finding_number })),
    ...overview.ncrs.map((record) => line("finding", "ncr", "ncr", record, record.created_at, { number: record.finding_number })),
    ...overview.hse.map((record) => line("finding", "hse", record.event_type, record, record.occurred_at, { number: record.event_number })),
    // A planned inspection has not happened yet.
    ...overview.inspections.filter((record) => record.status !== "planned").map((record) => line("inspection", "inspections", "inspection", record, record.completed_at ?? record.started_at, { number: record.inspection_number })),
    ...Object.values(overview.registers).flat()
      // A purchase order is a list the project imports, not something recorded on site.
      .filter((record) => record.status !== "draft" && record.register_type !== "purchase_order")
      .map((record) => line(["works_ongoing", "works_completed"].includes(record.register_type) ? "activity" : "note", "registers", record.register_type, record, record.occurred_at, { number: record.entry_number })),
    // The photo library opens on the file, not on the capture.
    ...overview.photos.map((record) => line("photo", "files", "photo", record, record.captured_at, { recordId: record.file_id, number: record.capture_number ?? "" })),
  ].sort((left, right) => String(right.at).localeCompare(String(left.at)));
}
