/**
 * V5-11 · Word §11.1 report builder filters: "building / area, level, discipline, contractor / company, status (open /
 * closed / all), priority / severity". Discipline, type, status value and priority are the spec facets
 * (lib/forms/spec-facets.ts); this adds the place, the company and open / closed. One function serves the preview, the
 * PDF, the Word file, the Excel workbook, the published version and the scheduled report, so they hold the same records.
 */

import { siteDay } from "./day-overview.ts";

// A failed inspection is not closed: it still waits for its re-inspection.
const closedStates = new Set(["closed", "cancelled", "withdrawn", "approved", "accepted", "passed", "completed", "verified", "rejected", "submitted"]);
const formSections = ["findings", "hse_events", "register_entries", "inspections", "visual_captures"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** Whether a scope filter narrows anything. */
export function reportScopeActive(scope) {
  return Boolean(scope && (text(scope.building) || text(scope.level) || text(scope.contractor) || (scope.state && scope.state !== "all")));
}

function recordBuildings(row) {
  return Array.isArray(row.building_ids) && row.building_ids.length ? row.building_ids : row.building_id ? [row.building_id] : [];
}

function specOf(row) {
  const spec = row.issue_management?.spec ?? row.details?.spec ?? row.spec;
  return spec && typeof spec === "object" ? spec : {};
}

/** The location node and every node under it (a level and its zones and rooms). */
function underLevel(nodes, levelId) {
  const keep = new Set([levelId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const node of nodes) {
      if (node.parent_id && keep.has(node.parent_id) && !keep.has(node.id)) { keep.add(node.id); grew = true; }
    }
  }
  return keep;
}

/** A record is of a company when the company is its responsible party, its crew / contractor or its supplier. */
function ofCompany(row, partyId) {
  if (row.responsible_party_id === partyId || row.party_id === partyId) return true;
  const spec = specOf(row);
  const refs = [spec.crew_refs, spec.crew_ref, spec.supplier_ref, spec.responsible_contractor_ref, spec.action_owner_ref, spec.responsible_party_ref].flat().filter(Boolean).map(String);
  return refs.includes(`party:${partyId}`);
}

function isClosed(row) {
  const status = text(row.status).toLowerCase();
  const workflow = text(specOf(row).workflow_status).toLowerCase();
  return closedStates.has(status) || workflow === "closed";
}

/**
 * The snapshot with only the records of the chosen building, level, company and open / closed state. Sections that
 * are not records of a form (the day reports, the project's parties and buildings) stay as they are.
 * @template {Record<string, any>} T
 * @param {T} snapshot
 * @param {{ building?: string, level?: string, contractor?: string, state?: "all" | "open" | "closed" }} scope
 * @returns {T}
 */
export function scopeReportSnapshot(snapshot, scope) {
  if (!reportScopeActive(scope)) return snapshot;
  const nodes = Array.isArray(snapshot.location_nodes) ? snapshot.location_nodes : [];
  const levels = text(scope.level) ? underLevel(nodes, text(scope.level)) : null;
  const keep = (row) => {
    if (text(scope.building) && !recordBuildings(row).includes(text(scope.building))) return false;
    if (levels && !levels.has(row.location_node_id)) return false;
    if (text(scope.contractor) && !ofCompany(row, text(scope.contractor))) return false;
    if (scope.state === "open" && isClosed(row)) return false;
    if (scope.state === "closed" && !isClosed(row)) return false;
    return true;
  };
  /** @type {Record<string, any>} */
  const next = { ...snapshot };
  for (const section of formSections) if (Array.isArray(snapshot[section])) next[section] = snapshot[section].filter(keep);
  if (Array.isArray(snapshot.attendance)) {
    next.attendance = snapshot.attendance.filter((row) => (!text(scope.building) || row.building_id === text(scope.building))
      && (!text(scope.contractor) || row.party_id === text(scope.contractor)));
  }
  if (Array.isArray(snapshot.open_actions)) {
    next.open_actions = snapshot.open_actions.filter((row) => (!text(scope.building) || !row.building_id || row.building_id === text(scope.building))
      && (!text(scope.contractor) || row.owner_party_id === text(scope.contractor)));
  }
  return /** @type {T} */ (next);
}

/**
 * The records of a period as the day overview counts them: an inspection belongs to the day it was done, not the day its
 * form was made, and a withdrawn record is not in a report.
 * @template {Record<string, any>} T
 * @param {T} snapshot
 * @param {Array<Record<string, any>>} inspections every inspection of the project
 * @param {string} start
 * @param {string} end
 * @returns {T}
 */
export function periodRecords(snapshot, inspections, start, end) {
  const live = (row) => row.status !== "cancelled";
  /** @type {Record<string, any>} */
  const next = { ...snapshot };
  for (const section of ["findings", "hse_events", "register_entries"]) if (Array.isArray(snapshot[section])) next[section] = snapshot[section].filter(live);
  const loaded = new Map((snapshot.inspections ?? []).map((row) => [row.id, row]));
  next.inspections = inspections.filter((row) => {
    const day = siteDay(row.completed_at ?? row.started_at ?? row.planned_at ?? row.created_at);
    return live(row) && day >= start && day <= end;
  }).map((row) => loaded.get(row.id) ?? row);
  return /** @type {T} */ (next);
}

/** Counts per form for the on-screen preview (Word §11.1 "preview on screen → PDF or Excel"). */
export function reportPreviewCounts(snapshot) {
  const list = (key) => (Array.isArray(snapshot[key]) ? snapshot[key] : []);
  const registers = {};
  for (const entry of list("register_entries")) registers[entry.register_type] = (registers[entry.register_type] ?? 0) + 1;
  return {
    issues: list("findings").filter((row) => row.finding_type !== "ncr").length,
    ncr: list("findings").filter((row) => row.finding_type === "ncr").length,
    hse: list("hse_events").filter((row) => !["incident", "near_miss", "stop_work"].includes(row.event_type)).length,
    hse_incident: list("hse_events").filter((row) => ["incident", "near_miss", "stop_work"].includes(row.event_type)).length,
    inspections: list("inspections").length,
    photos: list("visual_captures").length,
    workforce: list("attendance").reduce((sum, row) => sum + (Number(row.headcount) || 0), 0),
    actions: list("open_actions").length,
    registers,
  };
}
