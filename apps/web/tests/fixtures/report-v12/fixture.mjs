/**
 * Synthetic test set for Rapportsjablonen v1.2 (A4, A5, A6, A13, A14). Project CDC-2026-014, ISO week 2026-W47
 * (Mon 16-11-2026 – Sun 22-11-2026) with three working days, two contractors, four disciplines, SRD and USD, plus a
 * previous week for trends, a draft of each kind and a row of another project (both must never count).
 *
 * The hand counts this set is checked against are in tests/report-v12-kpis.test.mjs (expected values written out).
 */
export const SUPERVISOR_USER = "00000000-0000-4000-8000-0000000000a5";
export const PROJECT = "11111111-1111-4111-8111-111111111111";
export const OTHER_PROJECT = "99999999-9999-4999-8999-999999999999";
const A = "aaaaaaaa-0000-4000-8000-00000000000a";
const B = "bbbbbbbb-0000-4000-8000-00000000000b";
const BLOCK_A = "a0000000-0000-4000-8000-0000000000a1";
const BLOCK_B = "b0000000-0000-4000-8000-0000000000b1";

let seq = 0;
const id = (prefix) => `${prefix}${String(++seq).padStart(12, "0")}`.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/, "$1-$2-$3-$4-$5");
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const day = (date, n) => ({ id: uuid(9000 + n), report_date: date, project_id: PROJECT, workforce_number: `CDC-2026-014-WF-2026-${String(n).padStart(4, "0")}` });
const dayReports = [day("2026-11-10", 1), day("2026-11-11", 2), day("2026-11-16", 3), day("2026-11-17", 4), day("2026-11-18", 5), day("2026-11-25", 6)];
const dr = (date) => dayReports.find((report) => report.report_date === date).id;

let n = 0;
const wf = (date, party, discipline, headcount, notes = null) => ({ id: uuid(100 + ++n), project_id: PROJECT, day_report_id: dr(date), party_id: party, discipline, headcount, entry_type: "workforce", notes, spec: {}, created_at: `${date}T12:00:00Z`, version: 1 });

export const attendance = [
  wf("2026-11-10", A, "Mason", 6), wf("2026-11-10", B, "Electrician", 4),
  wf("2026-11-11", A, "Mason", 7), wf("2026-11-11", B, "Electrician", 3),
  wf("2026-11-16", A, "Mason", 6, "Two masons left at noon for a funeral."), wf("2026-11-16", A, "Carpenter / formwork", 4), wf("2026-11-16", B, "Electrician", 3),
  wf("2026-11-17", A, "Mason", 5), wf("2026-11-17", A, "Carpenter / formwork", 4), wf("2026-11-17", B, "Electrician", 3), wf("2026-11-17", B, "Plumber", 2),
  wf("2026-11-18", A, "Mason", 7), wf("2026-11-18", A, "Carpenter / formwork", 5), wf("2026-11-18", B, "Electrician", 4), wf("2026-11-18", B, "Plumber", 2),
];

const reg = (type, number, title, spec, extra = {}) => ({
  id: uuid(500 + ++n), project_id: PROJECT, register_type: type, entry_number: number, title, status: "open", building_id: extra.building ?? BLOCK_A,
  occurred_at: extra.occurred ?? null, created_at: extra.created ?? "2026-11-16T12:00:00Z", due_at: extra.due ?? null, version: extra.version ?? 1,
  details: { spec: { workflow_status: "Open", ...spec } }, ...extra.row,
});

export const registerEntries = [
  reg("works_ongoing", "CDC-2026-014-WO-2026-0001", "Masonry Block A", { report_date: "2026-11-16", shift: "Day", weather: "Light rain", rainfall: "12", weather_hours_lost: "2", activity: "Masonry Walls", work_items: ["Block walls"], progress_status: "In Progress", progress_percent: "30", quantity: "25", unit: "m2", crew: ["Alpha Bouw N.V."], start_time: "07:00", remarks: "Rain stopped work at 10:00; walls covered with plastic.", exact_location: "Level 1, grid A-C" }),
  reg("works_ongoing", "CDC-2026-014-WO-2026-0002", "Masonry Block A afternoon", { report_date: "2026-11-16", shift: "Day", weather: "Heavy rain", rainfall: "5", weather_hours_lost: "1", activity: "Masonry Walls", progress_status: "In Progress", progress_percent: "35", quantity: "5", unit: "m2", crew: ["Alpha Bouw N.V."], start_time: "13:00", exact_location: "Level 1, grid A-C" }),
  reg("works_ongoing", "CDC-2026-014-WO-2026-0003", "Masonry Block A day 2", { report_date: "2026-11-17", shift: "Day", weather: "Dry / sunny", rainfall: "0", weather_hours_lost: "0", activity: "Masonry Walls", progress_status: "In Progress", progress_percent: "55", quantity: "30", unit: "m2", crew: ["Alpha Bouw N.V."], start_time: "07:00", exact_location: "Level 1, grid A-C", activity_details: { settlement_mm: "4.5" } }),
  reg("works_ongoing", "CDC-2026-014-WO-2026-0004", "Electrical rough-in Block B", { report_date: "2026-11-18", shift: "Day", weather: "Cloudy", rainfall: "0", weather_hours_lost: "0", activity: "Electrical Rough-in", progress_status: "In Progress", progress_percent: "20", quantity: "40", unit: "m", crew: ["Beta Installatie N.V."], start_time: "07:30", exact_location: "Ground floor" }, { building: BLOCK_B }),
  reg("works_ongoing", "CDC-2026-014-WO-2026-0099", "DRAFT must not count", { report_date: "2026-11-18", weather: "Thunderstorm", rainfall: "100", weather_hours_lost: "8", activity: "Masonry Walls", progress_percent: "99" }, { row: { status: "draft" } }),
  reg("works_ongoing", "OTHER-WO-0001", "Other project must not count", { report_date: "2026-11-18", weather: "Thunderstorm", rainfall: "77", weather_hours_lost: "7", activity: "Masonry Walls" }, { row: { project_id: OTHER_PROJECT } }),
  reg("works_completed", "CDC-2026-014-WC-2026-0001", "Formwork Block A", { completion_date: "2026-11-18", activity: "Formwork", completed_items: ["Column formwork C1-C6"], crew: ["Alpha Bouw N.V."], remarks: "Formwork checked and released for pouring." }),
  reg("delivery", "CDC-2026-014-DEL-2026-0001", "Sand", { delivery_at: "2026-11-17T09:00", supplier: "Sand Supplier N.V.", material_group: "Sand, Aggregates & Fill", material_category: "Sharp sand", ordered_quantity: "100", delivered_quantity: "100", unit: "m3", delivery_status: "Arrived On Time", inspection_result: "Accepted" }),
  reg("delivery", "CDC-2026-014-DEL-2026-0002", "Rebar", { delivery_at: "2026-11-18T10:00", supplier: "Steel Supplier N.V.", material_group: "Reinforcement & Structural Steel", material_category: "Rebar", ordered_quantity: "5", delivered_quantity: "4", unit: "t", delivery_status: "Received with Discrepancy", inspection_result: "Rejected", discrepancy_remarks: "Rusted bars" }),
  reg("delay_report", "CDC-2026-014-PDR-2026-0001", "EBS outage", { delay_start_at: "2026-11-16T09:00", delay_cause_type: "Site & External Conditions", delay_cause_category: "Power Outage (EBS / grid)", delay_duration: "4", duration_unit: "Hours", critical_path: "No", responsible_party: "EBS", recovery_action: "Generator hired", affected_activity_text: "Electrical Rough-in" }),
  reg("delay_report", "CDC-2026-014-PDR-2026-0002", "Rebar held in customs", { delay_start_at: "2026-11-17T08:00", delay_cause_type: "Materials & Procurement", delay_cause_category: "Import / Shipping / Customs Delay", delay_duration: "2", duration_unit: "Working Days", critical_path: "Yes", responsible_party: "Alpha Bouw N.V.", recovery_action: "Second shift on Saturday", milestone_impact: "Roof slab Block A", affected_activity_text: "Concrete slab" }),
  reg("change_order", "CDC-2026-014-CO-2026-0001", "Extra column C7", { request_date: "2026-11-16", change_type: "Scope Change", change_category: "Addition of Work", change_reason: "Client Request", originator: "Client Owner Representative", cost_currency: "SRD", cost_impact: "10000.50", time_impact: "3", time_impact_unit: "Calendar Days", approval_status: "Approved", approved_by: "PM Supervision", approved_on: "2026-11-18", approved_amount: "9500.00", approved_days: "2", instruction_to_proceed: "Issued", assessment: "Within contingency" }),
  reg("change_order", "CDC-2026-014-CO-2026-0002", "Upgrade switchboard", { request_date: "2026-11-17", change_type: "Design Change", change_category: "Substitution", cost_currency: "USD", cost_impact: "2500", time_impact: "2", time_impact_unit: "Working Days", approval_status: "Pending PM Approval", instruction_to_proceed: "Not Issued" }),
  reg("change_order", "CDC-2026-014-CO-2026-0003", "Extra sockets", { request_date: "2026-11-18", change_type: "Scope Change", cost_currency: "USD", cost_impact: "1200", time_impact: "0", approval_status: "Approved", approved_on: "2026-11-18" }),
  reg("change_order", "CDC-2026-014-CO-2026-0004", "CO draft", { request_date: "2026-11-18", cost_currency: "SRD", cost_impact: "99999", approval_status: "Draft" }),
  reg("technical_instruction", "CDC-2026-014-TI-2026-0001", "Lintel detail", { instruction_date: "2026-11-16", response_required_by: "2026-11-18", instruction_type: "Technical Clarification" }),
  reg("technical_instruction", "CDC-2026-014-TI-2026-0002", "Conduit route", { instruction_date: "2026-11-17", response_required_by: "2026-11-20", acknowledged_by: "Beta Installatie N.V. 18-11-2026" }),
  reg("agreement", "CDC-2026-014-AGR-2026-0001", "Saturday shift agreed", { agreement_at: "2026-11-17T10:00", agreement_type: "Schedule", action_required: "Yes", due_date: "2026-11-19", action_owner: "Alpha Bouw N.V.", action_owner_ref: "party:a" }),
];

const finding = (type, number, title, extra) => ({
  id: uuid(700 + ++n), project_id: PROJECT, finding_type: type, finding_number: number, title, description: extra.description ?? "Recorded on site.", status: extra.status ?? "open",
  priority: extra.priority ?? "normal", severity: extra.severity ?? "low", created_at: extra.created, closed_at: extra.closed ?? null,
  verified_by: extra.closed ? SUPERVISOR_USER : null, verified_at: extra.closed ?? null, due_at: extra.due ?? null,
  responsible_party_id: extra.party ?? A, building_id: BLOCK_A, version: 1, issue_management: { spec: { workflow_status: extra.workflow ?? "Open", priority: extra.specPriority, severity: extra.specSeverity, ...extra.spec } },
});

export const findings = [
  finding("deficiency", "CDC-2026-014-ISS-2026-0001", "Cracked blocks at grid B2", { created: "2026-11-16T10:00:00Z", due: "2026-11-20", specPriority: "High", description: "Several blocks at grid B2 show hairline cracks after placing. The contractor must replace them before plastering and report the batch number." }),
  finding("deficiency", "CDC-2026-014-ISS-2026-0002", "Missing barrier at stair", { created: "2026-11-10T10:00:00Z", closed: "2026-11-17T15:00:00Z", status: "closed", workflow: "Closed", specPriority: "Medium" }),
  finding("deficiency", "CDC-2026-014-ISS-2026-0003", "Water ingress at roof edge", { created: "2026-11-18T08:00:00Z", due: "2026-11-30", specPriority: "Critical", description: "Water enters at the roof edge of Block A during rain and runs down the inner wall." }),
  finding("deficiency", "CDC-2026-014-ISS-2026-0099", "DRAFT issue", { created: "2026-11-17T08:00:00Z", status: "draft", workflow: "Draft", specPriority: "Critical" }),
  finding("ncr", "CDC-2026-014-NCR-2026-0001", "Rebar cover too small", { created: "2026-11-17T09:00:00Z", due: "2026-11-25", specSeverity: "Major", description: "Concrete cover of 15 mm measured where 30 mm is required by drawing S-201 rev B.", spec: { ncr_type: "Workmanship", detected_during: "Inspection", requirement_reference: "S-201 rev B", disposition: "Rework", corrective_action: "Adjust spacers" } }),
  finding("ncr", "CDC-2026-014-NCR-2026-0002", "Old formwork tolerance", { created: "2026-10-01T09:00:00Z", due: "2026-10-10", specSeverity: "Minor" }),
];

const hse = (number, type, title, extra) => ({
  id: uuid(800 + ++n), project_id: PROJECT, event_number: number, event_type: type, title, description: extra.description ?? "Recorded on site.", status: extra.status ?? "open", severity: "medium",
  closure_reason: extra.closed ? "Housekeeping restored." : null,
  occurred_at: extra.at, created_at: extra.at, closed_at: extra.closed ?? null, due_at: extra.due ?? null, building_id: BLOCK_A, version: 1, confidential: false, spec: { workflow_status: extra.workflow ?? "Open", ...extra.spec },
});

export const hseEvents = [
  hse("CDC-2026-014-HSE-2026-0001", "observation", "Worker without harness on scaffold", { at: "2026-11-18T11:00:00Z", due: "2026-11-25", spec: { risk_likelihood: "Likely", risk_severity: "Major", risk_rating: "High" } }),
  hse("CDC-2026-014-HSE-2026-0002", "observation", "Housekeeping", { at: "2026-11-16T11:00:00Z", closed: "2026-11-17T12:00:00Z", status: "closed", workflow: "Closed", spec: { risk_rating: "Low" } }),
  hse("CDC-2026-014-INC-2026-0001", "incident", "Hand injury at mixer", { at: "2026-11-17T14:00:00Z", description: "A labourer caught his hand between the mixer drum and the frame while cleaning; he was taken to the clinic.", spec: { incident_at: "2026-11-17T10:30", incident_type: "Injury / Illness", incident_severity: "Level 4 - Major", injury_classification: "Lost Time", injury_nature: "Fracture", body_part: "Hand / Fingers", people_involved: "J. Pinas (labourer)", witnesses: "R. Sabajo", authorities_notified: "Notified", authority: "Arbeidsinspectie", notified_at: "2026-11-17T16:00", investigation_required: "Yes", corrective_actions: [{ action: "Guard on mixer", owner: "Alpha Bouw N.V.", due: "2026-11-20" }] } }),
];

const insp = (number, title, result, date, extra = {}) => ({
  id: uuid(900 + ++n), project_id: PROJECT, inspection_number: number, title, status: result === "Accepted" || result === "Accepted with Comments" ? "passed" : result === "Rejected" ? "failed" : "planned", completed_at: `${date}T15:00:00Z`, created_at: `${date}T08:00:00Z`, building_id: BLOCK_A, version: 1,
  spec: { inspection_type: "Work Inspection", inspection_result: result, checklist_version: "Rev 1", ...extra },
});

export const inspections = [
  insp("CDC-2026-014-INS-2026-0001", "Masonry check", "Accepted", "2026-11-16"),
  insp("CDC-2026-014-INS-2026-0002", "Formwork check", "Accepted with Comments", "2026-11-17"),
  insp("CDC-2026-014-INS-2026-0003", "Rebar check", "Rejected", "2026-11-18", { ncr_reference: "CDC-2026-014-NCR-2026-0001", reinspection_date: "2026-11-20", checklist_items: [{ question: "Cover 30 mm", answer: "Not OK", comment: "15 mm" }, { question: "Laps 40d", answer: "OK" }, { question: "Spacers fixed", answer: "OK" }, { question: "Embedded conduit", answer: "N.A." }] }),
  insp("CDC-2026-014-INS-2026-0004", "Not ready", "Not Ready for Inspection", "2026-11-18"),
];

export const openActions = [
  { id: uuid(1001), project_id: PROJECT, action_number: "ACT-0001", title: "Replace cracked blocks", status: "open", due_at: "2026-11-24T12:00:00Z", source_type: "finding", owner_party_id: A, created_at: "2026-11-16T12:00:00Z", version: 1 },
  { id: uuid(1002), project_id: PROJECT, action_number: "ACT-0002", title: "Submit lift plan", status: "open", due_at: "2026-11-19T12:00:00Z", source_type: "register_entry", owner_party_id: A, created_at: "2026-11-17T12:00:00Z", version: 1 },
  { id: uuid(1003), project_id: PROJECT, action_number: "ACT-0003", title: "Paint test panel", status: "open", due_at: "2026-12-20T12:00:00Z", source_type: "finding", owner_party_id: B, created_at: "2026-11-18T12:00:00Z", version: 1 },
];

export const visualCaptures = Array.from({ length: 3 }, (_, index) => ({
  id: uuid(1100 + index), project_id: PROJECT, capture_number: `CDC-2026-014-PH-2026-000${index + 1}`, capture_type: "photo", status: "active", title: `Photo ${index + 1}`, description: `Masonry progress ${index + 1}`,
  captured_at: `2026-11-1${6 + index}T10:0${index}:00Z`, building_id: BLOCK_A, location_label: "Level 1", file_id: uuid(1200 + index), spec: { photo_category: "Progress" }, version: 1,
}));

export function snapshot() {
  return {
    schema_version: "test", generated_at: "2026-11-23T12:00:00Z", period: { start_date: "2026-10-01", end_date: "2026-11-30" },
    project: { id: PROJECT, code: "CDC-2026-014", name: "Paramaribo Health Centre", client_name: "Ministry of Health" },
    day_reports: dayReports, attendance, register_entries: registerEntries, findings, hse_events: hseEvents, inspections, open_actions: openActions, visual_captures: visualCaptures,
    buildings: [{ id: BLOCK_A, name: "Block A" }, { id: BLOCK_B, name: "Block B" }], parties: [{ id: A, name: "Alpha Bouw N.V." }, { id: B, name: "Beta Installatie N.V." }],
    files: visualCaptures.map((capture) => ({ id: capture.file_id, original_name: `${capture.capture_number}.jpg`, mime_type: "image/jpeg" })), location_nodes: [],
  };
}

export const project = { id: PROJECT, name: "Paramaribo Health Centre", code: "CDC-2026-014", client: "Ministry of Health", contractors: ["Alpha Bouw N.V.", "Beta Installatie N.V."], startDate: "2026-06-01" };
export const ids = { A, B, BLOCK_A, BLOCK_B, id };

// ---------------------------------------------------------------- sign-off log (§8, A7)
import sharp from "sharp";
import { readFileSync } from "node:fs";
const signatureSvg = (label) => `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="120"><path d="M10 90 C 60 10, 110 110, 160 50 S 260 20, 300 80 S 380 60, 410 30" stroke="#1f3a93" stroke-width="5" fill="none"/><text x="12" y="115" font-size="14" fill="#1f3a93" font-family="Arial">${label}</text></svg>`;
const png = async (label) => `data:image/png;base64,${(await sharp(Buffer.from(signatureSvg(label))).png().toBuffer()).toString("base64")}`;
export const SIGNATURES = { supervisor: await png("test signature supervisor"), pm: await png("test signature PM"), contractor: await png("test signature contractor"), hse: await png("test signature HSE officer") };

const recordIdOf = (number) => [...registerEntries, ...findings, ...hseEvents, ...inspections].find((row) => (row.entry_number ?? row.finding_number ?? row.event_number ?? row.inspection_number) === number).id;
let eventSeq = 0;
const event = (number, action, actor, role, organization, at, signature, extra = {}) => ({
  id: uuid(5000 + ++eventSeq), record_id: recordIdOf(number), action, actor_name: actor, actor_role: role, actor_organization: organization, created_at: at,
  signature_image: signature, sequence_number: eventSeq, comments: extra.comments ?? "", submitted_version: { version: extra.version ?? 1 }, new_status: action === "approve" ? "approved" : action === "verify" ? "closed" : "open", ...extra.row,
});

export function signoffEvents() {
  return [
    event("CDC-2026-014-CO-2026-0001", "submit", "S. Supervisor", "Supervisor", "CODECO N.V.", "2026-11-16T13:00:00Z", SIGNATURES.supervisor),
    event("CDC-2026-014-CO-2026-0001", "approve", "P. Manager", "Project Manager (Supervision)", "CODECO N.V.", "2026-11-18T15:00:00Z", SIGNATURES.pm, { comments: "Approved within contingency." }),
    event("CDC-2026-014-CO-2026-0002", "submit", "S. Supervisor", "Supervisor", "CODECO N.V.", "2026-11-17T13:00:00Z", SIGNATURES.supervisor),
    event("CDC-2026-014-NCR-2026-0001", "submit", "S. Supervisor", "Supervisor", "CODECO N.V.", "2026-11-17T09:30:00Z", SIGNATURES.supervisor),
    event("CDC-2026-014-NCR-2026-0001", "acknowledge", "K. Contractor", "Contractor representative", "Alpha Bouw N.V.", "2026-11-17T16:00:00Z", SIGNATURES.contractor, { comments: "Spacers will be replaced before the pour." }),
    // A later revision (v2) of the NCR: a report of version 1 must not show this signature (§8 Na wijziging).
    event("CDC-2026-014-NCR-2026-0001", "verify", "S. Supervisor", "Supervisor", "CODECO N.V.", "2026-11-26T10:00:00Z", SIGNATURES.supervisor, { version: 2 }),
    event("CDC-2026-014-INC-2026-0001", "submit", "H. Officer", "HSE Officer (Supervision)", "CODECO N.V.", "2026-11-17T15:00:00Z", SIGNATURES.hse),
    event("CDC-2026-014-INS-2026-0003", "submit", "S. Supervisor", "Supervisor", "CODECO N.V.", "2026-11-18T15:10:00Z", SIGNATURES.supervisor),
    event("CDC-2026-014-INS-2026-0003", "witness", "K. Contractor", "Contractor representative", "Alpha Bouw N.V.", "2026-11-18T15:12:00Z", SIGNATURES.contractor),
    event("CDC-2026-014-TI-2026-0001", "submit", "S. Supervisor", "Supervisor", "CODECO N.V.", "2026-11-16T09:00:00Z", SIGNATURES.supervisor),
  ];
}
export function signoffs() {
  const map = new Map();
  for (const item of signoffEvents()) map.set(item.record_id, [...(map.get(item.record_id) ?? []), item]);
  return map;
}

// ---------------------------------------------------------------- drawing pin (§7.4–7.7, O-2)
export const DRAWING_FILE = "00000000-0000-4000-8000-000000001301";
export function pins() {
  const ncr = findings.find((row) => row.finding_number === "CDC-2026-014-NCR-2026-0001");
  return new Map([[ncr.id, [{ id: "00000000-0000-4000-8000-000000001302", fileId: DRAWING_FILE, drawingName: "S-201 rev B", page: 1, x: 0.46, y: 0.42, note: "slab edge grid C2" }]]]);
}
export const drawingBytes = () => readFileSync(new URL("./drawing-S201.pdf", import.meta.url));
