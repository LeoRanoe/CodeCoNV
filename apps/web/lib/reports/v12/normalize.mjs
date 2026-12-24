/**
 * Rapportsjablonen v1.2 §5, R2 and R7: one canonical record list per form, built from the period snapshot the server
 * returns for the requesting user (public.build_client_period_report_snapshot, RLS) or for a schedule's recipient
 * (public.scheduled_report_snapshot). Field names are those of the Excel v5.0 (spec keys of lib/forms/spec-forms.ts).
 *
 * - Drafts never count (R2): a row with status "draft" (or Excel status "Draft" on a register record) is dropped here,
 *   before any figure, sentence, table, photo or export sees it.
 * - Statuses are mapped to their Excel meaning: open = Open / Assigned / In Progress / Pending Verification,
 *   closed = Closed (and Cancelled leaves the open count without counting as closed).
 * - Inspection results keep the Excel values; the report vocabulary of the addendum maps them (see inspectionOutcome).
 */
import { projectDayOf } from "./format.mjs";

const text = (value) => (typeof value === "string" ? value.trim() : value === null || value === undefined ? "" : String(value));
const list = (value) => (Array.isArray(value) ? value : []);
const object = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
const join = (value) => (Array.isArray(value) ? value.map(text).filter(Boolean).join(", ") : text(value));
const number = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
};

/** Excel v5.0 Status (recordStatuses) from the stored workflow status, or from the app's internal status. */
const internalToExcel = {
  draft: "Draft", open: "Open", submitted: "Open", assigned: "Assigned", in_progress: "In Progress", action_required: "Assigned",
  in_review: "Pending Verification", ready_for_verification: "Pending Verification", pending_verification: "Pending Verification",
  resolved: "Pending Verification", verified: "Closed", closed: "Closed", completed: "Closed", cancelled: "Cancelled", approved: "Closed",
};
export function excelStatus(row, spec) {
  const workflow = text(spec.workflow_status);
  if (workflow) return workflow;
  return internalToExcel[text(row.status).toLowerCase()] ?? (text(row.status) ? text(row.status).replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "Open");
}
export const isOpenStatus = (status) => ["Open", "Assigned", "In Progress", "Pending Verification", "On Hold"].includes(status);

/**
 * §5 Inspecties: pass rate = Pass (incl. Pass with comments) ÷ total. Excel v5.0 results → report outcome:
 * Accepted → Pass, Accepted with Comments → Pass with comments, Rejected / Re-inspection Required → Fail.
 * Not Ready for Inspection and Cancelled are not an outcome of a held inspection and stay out of the total.
 */
export function inspectionOutcome(result) {
  const value = text(result);
  if (value === "Accepted" || value === "Pass") return "Pass";
  if (value === "Accepted with Comments" || value === "Pass with comments") return "Pass with comments";
  if (value === "Rejected" || value === "Re-inspection Required" || value === "Fail") return "Fail";
  return "";
}

/** §5 HSE-risicoverdeling (Risk & Severity Scales): the rating stored by the form, else likelihood × severity. */
const likelihoodScore = { Rare: 1, Unlikely: 2, Possible: 3, Likely: 4, "Almost Certain": 5 };
const severityScore = { Insignificant: 1, Minor: 2, Moderate: 3, Major: 4, Catastrophic: 5 };
export function riskRating(spec) {
  const stored = text(spec.risk_rating);
  if (stored) return stored;
  const score = (likelihoodScore[text(spec.risk_likelihood)] ?? 0) * (severityScore[text(spec.risk_severity)] ?? 0);
  if (!score) return "";
  return score >= 15 ? "Critical" : score >= 10 ? "High" : score >= 5 ? "Medium" : "Low";
}

const incidentTypes = new Set(["incident", "near_miss", "stop_work"]);

/**
 * @param {Record<string, any>} snapshot  period snapshot (plus optional `history` with the same keys for KPIs over time)
 * @returns {{ records: Record<string, any[]>, names: (id: string) => string, project: Record<string, any> }}
 */
export function normalizeSnapshot(snapshot) {
  const names = new Map([...list(snapshot.buildings), ...list(snapshot.parties), ...list(snapshot.location_nodes)]
    .map((item) => [String(item.id), text(item.name) || text(item.code) || String(item.id)]));
  const nameOf = (id) => (id ? names.get(String(id)) ?? "" : "");
  const dayReport = new Map(list(snapshot.day_reports).map((report) => [String(report.id), text(report.report_date)]));
  // V5-02: the Workforce Record ID of a report date lives on its day report (<PROJECT>-WF-<YYYY>-<NNNN>).
  const workforceNumber = new Map(list(snapshot.day_reports).map((report) => [String(report.id), text(report.workforce_number)]));
  const files = new Map(list(snapshot.files).map((file) => [String(file.id), file]));

  const base = (form, row, spec, { recordId, title, day, created, closed, due, contractor, discipline, description, remarks }) => {
    const status = excelStatus(row, spec);
    return {
      form,
      id: String(row.id),
      recordId: text(recordId) || String(row.id).slice(0, 8),
      title: text(title),
      status,
      isDraft: text(row.status).toLowerCase() === "draft" || status === "Draft",
      isOpen: isOpenStatus(status),
      isClosed: status === "Closed",
      day: projectDayOf(day) || projectDayOf(row.created_at),
      createdDay: projectDayOf(created ?? row.created_at),
      closedDay: projectDayOf(closed ?? row.closed_at ?? ""),
      dueDay: projectDayOf(due ?? row.due_at ?? ""),
      building: nameOf(row.building_id) || text(spec.building_area) || "",
      location: [nameOf(row.building_id), nameOf(row.location_node_id), text(spec.exact_location ?? spec.location_detail)].filter(Boolean).join(" · "),
      contractor: text(contractor) || nameOf(row.responsible_party_id ?? row.party_id),
      discipline: text(discipline ?? spec.discipline),
      description: text(description),
      remarks: text(remarks),
      createdBy: text(row.created_by),
      version: Number(row.version) || 1,
      spec,
      raw: row,
    };
  };

  const records = {
    workforce: [], works_ongoing: [], works_completed: [], delivery: [], inspection: [], issue: [], ncr: [], hse: [], hse_incident: [],
    delay_report: [], technical_instruction: [], change_order: [], agreement: [], lessons_learned: [], photo: [], action: [],
  };

  for (const row of list(snapshot.attendance)) {
    if (text(row.entry_type || "workforce") !== "workforce" || number(row.headcount) === 0) continue;
    const spec = object(row.spec);
    const record = base("workforce", row, spec, {
      recordId: workforceNumber.get(String(row.day_report_id)) || spec.record_id || row.entry_number,
      title: "Workforce",
      day: dayReport.get(String(row.day_report_id)) || spec.report_date || row.created_at,
      contractor: nameOf(row.party_id) || text(row.crew),
      discipline: row.discipline,
      remarks: spec.remarks ?? row.notes,
    });
    record.number = number(row.headcount) ?? 0;
    record.recordGroup = text(row.day_report_id) || record.day;
    records.workforce.push(record);
  }

  for (const row of list(snapshot.register_entries)) {
    const details = object(row.details);
    const spec = object(details.spec);
    const type = text(row.register_type);
    const form = { works_ongoing: "works_ongoing", works_completed: "works_completed", delivery: "delivery", delay_report: "delay_report",
      technical_instruction: "technical_instruction", change_order: "change_order", agreement: "agreement", lessons_learned: "lessons_learned" }[type];
    if (!form) continue;
    const day = {
      works_ongoing: spec.report_date, works_completed: spec.completion_date, delivery: spec.delivery_at, delay_report: spec.delay_start_at,
      technical_instruction: spec.instruction_date, change_order: spec.request_date, agreement: spec.agreement_at, lessons_learned: spec.recorded_on,
    }[form] ?? row.occurred_at;
    const record = base(form, row, spec, {
      recordId: row.entry_number,
      title: row.title || spec.title || details.subject,
      day: day || row.occurred_at,
      created: row.created_at,
      due: spec.due_date || spec.response_required_by || spec.target_recovery_date || row.due_at,
      contractor: join(spec.crew) || text(spec.responsible_party) || text(spec.supplier) || text(spec.issued_to),
      discipline: spec.discipline,
      description: spec.change_description || spec.detailed_cause || spec.description || details.description,
      remarks: spec.remarks,
    });
    // A Change Order whose Approval status is still Draft is a concept (R2), whatever the record status says.
    if (form === "change_order" && text(spec.approval_status) === "Draft") record.isDraft = true;
    records[form].push(record);
  }

  for (const row of list(snapshot.findings)) {
    const spec = object(object(row.issue_management).spec);
    const form = text(row.finding_type) === "ncr" ? "ncr" : "issue";
    const record = base(form, row, spec, {
      recordId: row.finding_number,
      title: row.title,
      day: spec.raised_at || spec.identified_at || row.created_at,
      created: spec.raised_at || spec.identified_at || row.created_at,
      closed: row.closed_at || row.verified_at,
      due: spec.target_date || row.due_at,
      contractor: text(spec.responsible_contractor) || nameOf(row.responsible_party_id),
      discipline: spec.discipline,
      description: row.description || spec.description,
    });
    record.priority = text(spec.priority) || cap(row.priority);
    record.severity = text(spec.severity) || cap(row.severity);
    records[form].push(record);
  }

  for (const row of list(snapshot.hse_events)) {
    const spec = object(row.spec);
    const incident = incidentTypes.has(text(row.event_type));
    const form = incident ? "hse_incident" : "hse";
    const record = base(form, row, spec, {
      recordId: row.event_number,
      title: row.title,
      day: spec.incident_at || spec.observed_at || row.occurred_at,
      created: spec.incident_at || spec.observed_at || row.occurred_at || row.created_at,
      closed: row.closed_at,
      due: spec.due_date || row.due_at,
      contractor: text(spec.responsible_contractor) || nameOf(row.responsible_party_id),
      description: row.description || spec.detailed_description,
    });
    record.risk = riskRating(spec);
    record.incidentType = text(spec.incident_type) || (text(row.event_type) === "near_miss" ? "Near Miss" : "");
    record.incidentSeverity = text(spec.incident_severity);
    record.injury = text(spec.injury_classification);
    record.confidential = Boolean(row.confidential);
    records[form].push(record);
  }

  for (const row of list(snapshot.inspections)) {
    const spec = object(row.spec);
    const record = base("inspection", row, spec, {
      recordId: row.inspection_number,
      title: row.title,
      day: row.completed_at || row.started_at || row.planned_at || row.created_at,
      created: row.created_at,
      closed: row.completed_at,
      due: spec.reinspection_date,
      contractor: text(spec.responsible_contractor),
      discipline: spec.discipline,
      description: spec.findings,
    });
    record.result = text(spec.inspection_result);
    record.outcome = inspectionOutcome(record.result);
    records.inspection.push(record);
  }

  for (const row of list(snapshot.visual_captures)) {
    const spec = object(row.spec);
    const record = base("photo", row, spec, { recordId: row.capture_number, title: row.title, day: row.captured_at, description: row.description });
    record.capturedAt = text(row.captured_at);
    record.location = [nameOf(row.building_id), text(row.location_label)].filter(Boolean).join(" · ");
    record.caption = text(row.description) || text(row.title) || text(spec.photo_category);
    record.file = files.get(String(row.file_id)) ?? null;
    record.fileId = text(row.file_id);
    record.sourceRecordId = text(spec.source_record_id ?? spec.record_number);
    records.photo.push(record);
  }

  for (const row of list(snapshot.open_actions)) {
    const record = base("action", row, {}, { recordId: row.action_number, title: row.title, day: row.due_at || row.created_at, due: row.due_at, contractor: nameOf(row.owner_party_id) });
    record.isOpen = !["verified", "cancelled", "closed"].includes(text(row.status));
    record.owner = nameOf(row.owner_party_id) || text(row.owner_name) || "";
    record.source = text(row.source_type);
    records.action.push(record);
  }

  // R2 and R7 in depth: drafts never count, and a row of another project never enters a report even if a caller passed it.
  const projectId = text(object(snapshot.project).id);
  for (const key of Object.keys(records)) records[key] = records[key].filter((record) => !record.isDraft && (!projectId || !record.raw.project_id || String(record.raw.project_id) === projectId));
  return { records, names: nameOf, project: object(snapshot.project) };
}

function cap(value) {
  const t = text(value);
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}
