import { siteDeadline } from "@/lib/actions/action-center.mjs";
import { downloadBlob } from "@/lib/browser/download";
import type { SupabaseClient } from "@supabase/supabase-js";
import { constructionDisciplines } from "@/lib/forms/disciplines";
import { anchorChecklistLibrary, legacyAnchorPrompts } from "@/lib/checklists/anchor-library";
import { normalizeExternalShareToken } from "@/lib/external-share/token.mjs";
import { schemaFeatureMissing } from "@/lib/supabase/schema-compatibility.mjs";
import { pageAll, pageAllIn } from "@/lib/supabase/page-all.mjs";
import { todayOnSite } from "@/lib/reports/day-overview";
import { isPhotoFile, photoSourceIds } from "@/lib/media/photo-library.mjs";
import type { SpecConfiguration } from "@/lib/forms/spec-forms";
import { mergeSpecConfiguration, settingsKey } from "@/lib/forms/spec-configuration";

export type ChecklistItem = {
  id: string;
  template_id: string;
  section: string;
  prompt: string;
  response_type: "yes_no_na" | "pass_fail_na" | "number" | "text";
  required: boolean;
  sort_order: number;
  unit: string | null;
  minimum_value: number | null;
  maximum_value: number | null;
  failure_severity: "low" | "medium" | "high" | "critical";
  guidance: string | null;
};

export type ChecklistTemplate = {
  id: string;
  project_id: string | null;
  module: "inspection" | "hse" | "delivery" | "test";
  code: string;
  name: string;
  description: string | null;
  version_number: number;
  status: "draft" | "published" | "retired";
  items: ChecklistItem[];
};

export type ChecklistLibraryTemplate = {
  code: string;
  module: "inspection" | "hse" | "delivery" | "test";
  category: string;
  name: string;
  description: string;
  prompts: string[];
  sort_order: number;
};

export type Inspection = {
  id: string;
  created_at?: string;
  building_id: string;
  /** All buildings this one numbered record belongs to; the first remains building_id. */
  building_ids?: string[];
  location_node_id: string | null;
  template_id: string;
  inspection_number: string;
  title: string;
  status: "planned" | "in_progress" | "passed" | "failed" | "ready_for_reinspection" | "cancelled";
  planned_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  /** Who signed the completed checklist, and the signature they wrote for it. */
  signed_by?: string | null;
  signed_at?: string | null;
  signature_image?: string | null;
  /** Who carries the inspection out; set when it is planned for someone. */
  executed_by?: string | null;
  /** Fields of the client's developer specification (lib/forms/spec-forms.ts). */
  spec?: Record<string, unknown> | null;
};

export type Finding = {
  id: string;
  version?: number;
  building_id: string;
  building_ids?: string[];
  location_node_id: string | null;
  finding_number: string;
  finding_type: "observation" | "deficiency" | "deviation" | "ncr" | "improvement";
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  priority: "low" | "normal" | "high" | "critical";
  status: "draft" | "open" | "assigned" | "in_progress" | "ready_for_verification" | "closed" | "rejected" | "reopened" | "cancelled";
  responsible_party_id: string | null;
  assigned_user_id: string | null;
  due_at: string | null;
  cause: string | null;
  proposed_correction: string | null;
  final_measure: string | null;
  issue_management: {
    issue_type?: string;
    /** The boxes the client's own issue screen added, section by section. */
    issue_category?: string;
    immediate_actions?: string[];
    immediate_action_other?: string;
    responsible_person?: string;
    root_cause?: string;
    latitude?: number | null;
    longitude?: number | null;
    location_label?: string;
    impact_summary?: string;
    action_steps?: string;
    escalation_required?: boolean;
    disposition?: "validated" | "to_be_corrected" | "alternative_solution";
    expected_resolution_date?: string | null;
    source_catalog_subject?: string;
    date_identified?: string | null;
    /** The boxes of the client's own non-conformance report. */
    reference_checklist?: string;
    /**
     * The two lists at the head of the client's own NCR form: what the non-conformance is
     * (workmanship, material, method) and which work it hit (concrete, masonry, flooring).
     * The third list on that sheet, "Source", was struck through by the client.
     */
    ncr_category?: string;
    /** Client, contractor or supervision: who has to act on it. */
    responsible_role?: string | null;
    /** The contractor's representative, signed on the form next to the supervisor. */
    contractor_signed_by?: string;
    contractor_signed_at?: string | null;
    contractor_signature_image?: string | null;
    contractor_signed_position?: string;
    ncr_work_type?: string;
    recommended_action?: "rework" | "repair" | "alternative";
    recommended_action_detail?: string;
    remarks?: string;
    /** Who drew the record up, kept with the record itself instead of derived later. */
    issued_by?: string;
    issued_at?: string | null;
    signed_by?: string;
    signed_at?: string | null;
    /** The job the signer holds — every signature box on the client's form asks for it. */
    signed_position?: string;
    /** The signature that was written on the form, at the moment it was issued. */
    signature_image?: string | null;
    /** The name and the signature the contractor wrote through the shared link. */
    correction_signed_by?: string;
    correction_signed_at?: string | null;
    correction_signed_position?: string;
    correction_signature_image?: string | null;
    completion_signed_by?: string;
    completion_signed_at?: string | null;
    completion_signature_image?: string | null;
    /** The name and the signature written on the Quality Control / Verification box
     * when an NCR is closed, as on the client's own NCR form. */
    verification_signed_by?: string;
    verification_signed_at?: string | null;
    verification_signed_position?: string;
    verification_signature_image?: string | null;
    /**
     * The rest of that box, which the client's own form asks for by name: the day the
     * re-inspection was actually carried out, what was observed, and the outcome the
     * verifier signed for. "Closed" as a status is not the same statement as "the
     * corrective action was inspected on this date and found acceptable".
     */
    qc_inspection_date?: string | null;
    qc_issue_resolved?: boolean;
    qc_remarks?: string;
    verification_comments?: string;
  };
  /** Set by the database when a finding is closed: who verified it, for the QC signature. */
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
};

export type FindingProgressUpdate = {
  id: string;
  finding_id: string;
  progress_percent: number;
  disposition: "validated" | "to_be_corrected" | "alternative_solution";
  note: string;
  inspected_at: string;
  created_at: string;
};

export type HseEvent = {
  id: string;
  building_id: string;
  building_ids?: string[];
  location_node_id: string | null;
  event_number: string;
  event_type: string;
  /** Health, Safety or Environmental: the heading of the client's own HSE form. */
  hse_category?: "health" | "safety" | "environmental" | null;
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  status: string;
  confidential: boolean;
  immediate_measure: string | null;
  occurred_at: string;
  /** Section 1 of the client's HSE screen: the tile that was tapped. */
  issue_type?: string | null;
  /** Section 2: PPE, housekeeping, work at height. */
  issue_category?: string | null;
  /** Section 7: the measures that were already taken on the spot. */
  immediate_actions?: string[] | null;
  immediate_action_other?: string | null;
  responsible_person?: string | null;
  responsible_user_id?: string | null;
  due_at?: string | null;
  priority?: string | null;
  root_cause?: string | null;
  corrective_action?: string | null;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_label?: string | null;
  signed_by?: string | null;
  signed_at?: string | null;
  signature_image?: string | null;
  version?: number;
  /** Client, contractor or supervision: who has to act on it. */
  responsible_role?: string | null;
  contractor_signed_by?: string | null;
  contractor_signed_at?: string | null;
  contractor_signature_image?: string | null;
  contractor_signed_position?: string | null;
  /** Fields of the client's developer specification (lib/forms/spec-forms.ts). */
  spec?: Record<string, unknown> | null;
};

export type RegisterEntry = {
  id: string;
  created_at?: string;
  building_id: string | null;
  building_ids?: string[];
  location_node_id: string | null;
  register_type: string;
  entry_number: string;
  title: string;
  status: string;
  occurred_at: string;
  due_at: string | null;
  details: Record<string, unknown>;
  signed_by?: string | null;
  signed_at?: string | null;
  signature_image?: string | null;
  /** Row version; an edit is refused when somebody else changed the record in the meantime. */
  version?: number;
};

export type FileRecord = {
  id: string;
  building_id: string | null;
  building_ids?: string[];
  folder_id: string | null;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  category: string;
  status: string;
  /**
   * The unique code the database gives every file, so a photo, a drawing or an uploaded
   * document can be looked up the same way as a finding or an inspection. Null only on a
   * database that has not run the numbering migration yet.
   */
  document_code: string | null;
  created_at: string;
};

export type MediaFolder = {
  id: string;
  building_id: string | null;
  parent_id: string | null;
  name: string;
  folder_type: "images" | "drawings" | "mixed";
  status: "active" | "archived";
  created_at: string;
};

export type ExternalShareLink = {
  id: string;
  organization_id: string;
  project_id: string;
  building_id: string | null;
  source_type: "finding" | "action" | "inspection" | "visual";
  source_id: string;
  source_number: string;
  title: string;
  summary: string;
  source_file_id: string | null;
  expires_at: string;
  revoked_at: string | null;
  view_count: number;
  last_viewed_at: string | null;
  created_by: string;
  created_at: string;
};

export type FileLinkRecordType =
  | "registration" | "inspection" | "inspection_response" | "finding" | "finding_update"
  | "hse" | "action" | "report" | "document" | "register_entry";

export type FileLink = {
  id: string;
  file_id: string;
  record_type: FileLinkRecordType;
  record_id: string;
  relationship: "attachment" | "before" | "after" | "evidence" | "original" | "annotation" | "certificate" | "preview";
  created_at: string;
};

/**
 * One confirmed day closeout, used to browse Works ongoing, Works completed and
 * Delays over time instead of only recording them.
 */
export type DailyWorkRecord = {
  id: string;
  building_id: string;
  building_ids?: string[];
  day_report_id: string;
  day_summary: string;
  work_ongoing: string | null;
  work_performed: string;
  progress_percent: number;
  delay_cause: string;
  delay_hours: number;
  delay_reason?: string | null;
  contractor_company?: string | null;
  contractor_signed_by?: string | null;
  contractor_signed_at?: string | null;
  contractor_signature_image?: string | null;
  /** The supervisor who closed the day, signed on the day's own form. */
  signed_by?: string | null;
  signed_at?: string | null;
  signature_image?: string | null;
  tomorrow_plan: string;
  created_at: string;
};

/** One counted line of the Workforce register: a trade of one organisation, or a visitor. */
export type AttendanceRecord = {
  id: string;
  building_id: string;
  day_report_id: string;
  party_id: string;
  discipline: string;
  headcount: number;
  entry_type?: "workforce" | "visitor" | null;
  spec?: Record<string, unknown> | null;
  signed_by?: string | null;
  notes?: string | null;
  created_at: string;
};

export type RevokeExternalShareResult = {
  share_id: string;
  revoked_at: string;
  already_revoked: boolean;
};

export type ReportVersion = {
  id: string;
  revision: number;
  sha256: string;
  snapshot: Record<string, unknown>;
  signed_at: string | null;
  created_at: string;
};

export type ReportReview = { id: string; decision: string; comment: string; created_at: string };
export type ReportSignature = { id: string; report_version_id: string; signer_name: string; signer_role: string; declaration: string; legal_level: string; signed_at: string; signature_image?: string | null };
export type ReportDistribution = { id: string; recipient_name: string; recipient_address: string; channel: string; status: string; sent_at: string | null };
export type DayReportSummary = { id: string; report_date: string; report_number: string; workforce_number?: string | null; status: string; completeness_percent: number; created_at: string; updated_at: string };
export type BackupRun = {
  id: string;
  /** Null for a whole-organization backup; set when one project was exported on its own. */
  project_id: string | null;
  run_type: string;
  status: string;
  schema_version: string;
  size_bytes: number | null;
  sha256: string | null;
  verified_at: string | null;
  created_at: string;
  /** Which copy of the 7 daily / 4 weekly / 3 monthly set this run is currently held as. */
  retention_tier?: "daily" | "weekly" | "monthly" | null;
  /** How many rows the run captured, per table, so a backup can be read before restoring. */
  record_counts?: Record<string, number> | null;
  error_summary?: string | null;
};

export type ProjectSettings = {
  id: string;
  project_id: string;
  report_prefix: string;
  default_language: string;
  max_file_size_mb: number;
  notification_lead_hours: number;
  email_notifications_enabled: boolean;
  push_notifications_enabled: boolean;
  retention_days: number | null;
  branding: Record<string, unknown>;
  modules: Record<string, boolean>;
  signing_workflow: Array<{ role: string; required: boolean }>;
  configuration_status: "setup" | "ready" | "active";
  default_shift_start: string;
  default_shift_end: string;
  disciplines: string[];
  finding_deadlines: Record<"low" | "medium" | "high" | "critical", number>;
  report_sections: string[];
  default_units: Record<string, string>;
  required_location_depth: "building" | "floor" | "room" | "element";
  report_header: string | null;
  report_footer: string | null;
  /** Workflow settings, project lists and the HSE risk matrix of the client's specification. */
  spec_configuration?: SpecConfiguration;
};

export type BoqProgressUpdate = {
  id: string;
  register_entry_id: string;
  building_id: string;
  progress_percent: number;
  quantity_completed: number | null;
  note: string;
  recorded_at: string;
  created_at: string;
};

export type LocationNode = {
  id: string;
  building_id: string;
  parent_id: string | null;
  node_type: "zone" | "floor" | "room" | "element" | "work_package";
  code: string;
  name: string;
  description: string | null;
  status: string;
};

export type ProductionReadinessItem = {
  id: string;
  code: string;
  category: "accounts" | "configuration" | "operations" | "legal" | "acceptance";
  title: string;
  description: string;
  owner_hint: string;
  blocking: boolean;
  status: "todo" | "in_progress" | "done" | "not_applicable";
  evidence: string | null;
  completed_at: string | null;
  sort_order: number;
};

export type VisualCapture = {
  id: string;
  /** Photo purpose, discipline and related record of the client's specification. */
  spec?: Record<string, unknown> | null;
  /** Record ID of the photo, <PROJECT>-PH-<YYYY>-<NNNN> (assigned by the database). */
  capture_number?: string | null;
  building_id: string;
  file_id: string;
  location_node_id: string | null;
  day_report_id: string | null;
  capture_type: "photo" | "panorama";
  title: string;
  description: string | null;
  location_label: string;
  tour_name: string | null;
  tour_order: number | null;
  /** One situation with several photo frames; null means a single-photo stack. */
  stack_id?: string | null;
  captured_at: string;
  status: "active" | "archived";
  created_at: string;
  /** Client-side projection for an older image file that has no visual_captures row yet. */
  derived_from_file?: boolean;
};

export type VisualAnnotation = {
  id: string;
  capture_id: string;
  finding_id: string;
  coordinate_mode: "photo" | "spherical";
  x_ratio: number | null;
  y_ratio: number | null;
  yaw: number | null;
  pitch: number | null;
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  /** Punch-list classification that drives the marker colour. Optional on snapshots cached before it shipped. */
  disposition?: "validated" | "to_be_corrected" | "alternative_solution";
  status: "active" | "void";
  created_at: string;
};

export type DrawingPin = {
  id: string;
  drawing_file_id: string;
  page_number: number;
  x_ratio: number;
  y_ratio: number;
  linked_record_type: "rfi" | "submittal" | "document" | "observation" | "inspection" | "visual" | "registration" | "register_entry" | "hse_event";
  linked_record_id: string;
  linked_record_number: string;
  linked_record_title: string;
  note: string | null;
  status: "active" | "void";
  created_at: string;
  updated_at?: string;
  version?: number;
  /** G02 · L3: an area drawn on the page, [[x, y], ...] (0-1); x_ratio/y_ratio is its centre. */
  area_points?: Array<[number, number]> | null;
};

export type NormalizedPoint = { x: number; y: number };

export type DrawingMarkup = {
  id: string;
  drawing_file_id: string;
  page_number: number;
  markup_type: "freehand" | "cloud" | "arrow" | "text";
  geometry: {
    points?: NormalizedPoint[];
    start?: NormalizedPoint;
    end?: NormalizedPoint;
    position?: NormalizedPoint;
  };
  color: string;
  stroke_width: number;
  text_content: string | null;
  status: "active" | "void";
  created_at: string;
};

export type PeriodReportSnapshot = {
  schema_version: string;
  generated_at: string;
  period: { start_date: string; end_date: string };
  project: Record<string, unknown>;
  day_reports: Array<Record<string, unknown>>;
  day_starts: Array<Record<string, unknown>>;
  day_closeouts: Array<Record<string, unknown>>;
  attendance: Array<Record<string, unknown>>;
  registrations: Array<Record<string, unknown>>;
  inspections: Array<Record<string, unknown>>;
  findings: Array<Record<string, unknown>>;
  hse_events: Array<Record<string, unknown>>;
  register_entries: Array<Record<string, unknown>>;
  visual_captures: Array<Record<string, unknown>>;
  open_actions: Array<Record<string, unknown>>;
  buildings: Array<Record<string, unknown>>;
  parties: Array<Record<string, unknown>>;
  files: Array<Record<string, unknown>>;
  media_folders: Array<Record<string, unknown>>;
  finding_progress_updates: Array<Record<string, unknown>>;
  boq_progress_updates?: Array<Record<string, unknown>>;
  location_nodes?: Array<Record<string, unknown>>;
  project_settings?: Record<string, unknown>;
};

export type OperationSnapshot = {
  templates: ChecklistTemplate[];
  checklistLibrary: ChecklistLibraryTemplate[];
  inspections: Inspection[];
  findings: Finding[];
  findingProgressUpdates: FindingProgressUpdate[];
  hseEvents: HseEvent[];
  registerEntries: RegisterEntry[];
  boqProgressUpdates: BoqProgressUpdate[];
  files: FileRecord[];
  reportVersions: ReportVersion[];
  reportReviews: ReportReview[];
  reportSignatures: ReportSignature[];
  reportDistributions: ReportDistribution[];
  dayReports?: DayReportSummary[];
  backupRuns: BackupRun[];
  settings: ProjectSettings | null;
  locationNodes: LocationNode[];
  productionReadiness: ProductionReadinessItem[];
  visualCaptures: VisualCapture[];
  visualAnnotations: VisualAnnotation[];
  drawingPins: DrawingPin[];
  drawingMarkups: DrawingMarkup[];
  mediaFolders: MediaFolder[];
  // Optional only for offline snapshots cached before link management shipped.
  externalShareLinks?: ExternalShareLink[];
  // Optional only for offline snapshots cached before file linking became visible.
  fileLinks?: FileLink[];
  // Optional only for offline snapshots cached before daily work became browsable.
  dailyWork?: DailyWorkRecord[];
  // Optional only for offline snapshots cached before the workforce became a workspace page.
  attendance?: AttendanceRecord[];
  // Signed Rapid Verify compliance checks; Actions lists the ones that still need follow-up.
  specComplianceChecks?: Array<Record<string, unknown>>;
  _offlineCached?: boolean;
  _offlineSavedAt?: string;
};

export type RecordBuilding = {
  record_type: "inspection" | "finding" | "hse" | "register_entry" | "daily_work" | "attendance" | "visual" | "file" | "action";
  record_id: string;
  building_id: string;
};

function fail(error: { message: string; code?: string } | null) {
  // The SQLSTATE travels with the error so the screen can explain it in plain words
  // (lib/user-facing-error.ts) instead of showing the database's own sentence.
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}

function rpcSignatureMissing(error: { message: string } | null, functionName: string) {
  const message = error?.message.toLowerCase() ?? "";
  return message.includes(functionName.toLowerCase())
    && (message.includes("schema cache") || message.includes("could not find the function"));
}

function legacySettingsCompatibility(branding: unknown) {
  if (!branding || typeof branding !== "object" || Array.isArray(branding)) return {};
  const compatibility = (branding as Record<string, unknown>).client_configuration_compatibility;
  return compatibility && typeof compatibility === "object" && !Array.isArray(compatibility)
    ? compatibility as Partial<ProjectSettings>
    : {};
}

function buildingsForRecord(
  associations: RecordBuilding[],
  recordType: RecordBuilding["record_type"],
  recordId: string,
  primaryBuildingId?: string | null,
) {
  return Array.from(new Set([
    ...(primaryBuildingId ? [primaryBuildingId] : []),
    ...associations
      .filter((association) => association.record_type === recordType && association.record_id === recordId)
      .map((association) => association.building_id),
  ]));
}

/** Calls that ask for the same report at the same moment share one request. */
const dayReportRequests = new Map<string, Promise<string>>();

async function requestProjectDayReport(client: SupabaseClient, projectId: string, reportDate: string) {
  const idempotencyKey = `report:${projectId}:${reportDate}`;
  // Every member who may write a record can ensure the report of the day; the report itself
  // stays closed to roles without reports.read (migration 202610280001).
  const ensured = await client.rpc("ensure_day_report_for_record", {
    p_project_id: projectId,
    p_report_date: reportDate,
    p_idempotency_key: idempotencyKey,
  });
  if (!ensured.error) {
    if (typeof ensured.data !== "string" || !ensured.data) throw new Error("The daily report could not be prepared.");
    return ensured.data;
  }
  if (!rpcSignatureMissing(ensured.error, "ensure_day_report_for_record")) fail(ensured.error);
  const result = await client.rpc("create_day_report", {
    p_project_id: projectId,
    p_report_date: reportDate,
    p_idempotency_key: idempotencyKey,
  });
  fail(result.error);
  const createdId = (result.data as { id?: string } | null)?.id;
  if (!createdId) throw new Error("The daily report could not be prepared.");
  return createdId;
}

export async function ensureProjectDayReport(
  client: SupabaseClient,
  projectId: string,
  reportId?: string | null,
) {
  if (reportId) return reportId;
  const reportDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Paramaribo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const key = `${projectId}:${reportDate}`;
  const pending = dayReportRequests.get(key);
  if (pending) return pending;
  const request = requestProjectDayReport(client, projectId, reportDate).finally(() => {
    dayReportRequests.delete(key);
  });
  dayReportRequests.set(key, request);
  return request;
}

export type ReportWorkflow = { reportVersions: ReportVersion[]; reportReviews: ReportReview[]; reportSignatures: ReportSignature[]; reportDistributions: ReportDistribution[] };

/** The fixed versions, reviews, declarations and distributions of one day report. */
export async function loadReportWorkflow(client: SupabaseClient, reportId: string): Promise<ReportWorkflow> {
  const [versions, reviews, signatures, distributions] = await Promise.all([
    client.from("report_versions").select("id,revision,sha256,snapshot,signed_at,created_at").eq("day_report_id", reportId).order("revision", { ascending: false }),
    client.from("report_reviews").select("id,decision,comment,created_at").eq("day_report_id", reportId).order("created_at", { ascending: false }),
    client.from("report_signatures").select("id,report_version_id,signer_name,signer_role,declaration,legal_level,signed_at,signature_image").eq("day_report_id", reportId).order("signed_at", { ascending: false }),
    client.from("report_distributions").select("id,recipient_name,recipient_address,channel,status,sent_at").eq("day_report_id", reportId).order("created_at", { ascending: false }),
  ]);
  // The written signature on a report version is new; without that column the report
  // history still has to load.
  const signatureResult = schemaFeatureMissing(signatures.error, ["signature_image"])
    ? await client.from("report_signatures").select("id,report_version_id,signer_name,signer_role,declaration,legal_level,signed_at").eq("day_report_id", reportId).order("signed_at", { ascending: false })
    : signatures;
  [versions, reviews, signatureResult, distributions].forEach((result) => fail(result.error));
  return {
    reportVersions: (versions.data ?? []) as ReportVersion[],
    reportReviews: (reviews.data ?? []) as ReportReview[],
    reportSignatures: (signatureResult.data ?? []) as ReportSignature[],
    reportDistributions: (distributions.data ?? []) as ReportDistribution[],
  };
}

export async function loadProjectOperations(
  client: SupabaseClient,
  projectId: string,
  organizationId: string,
  reportId?: string | null,
): Promise<OperationSnapshot> {
  const dayReportPage = (columns: string) => pageAll((from, to) => client.from("day_reports").select(columns).eq("project_id", projectId).order("report_date", { ascending: false }).order("id").range(from, to), 5000);
  const [templateResult, libraryResult, inspectionResult, findingResult, findingProgressResult, hseResult, registerResult, boqProgressResult, fileResult, settingsResult, backupResult, locationResult, readinessResult, visualCaptureResult, visualAnnotationResult, drawingPinResult, drawingMarkupResult, mediaFolderResult, externalShareResult, dayReportResult, fileLinkResult, dailyWorkResult, recordBuildingResult, attendanceResult] = await Promise.all([
    client.from("checklist_templates").select("id,project_id,module,code,name,description,version_number,status").or(`project_id.is.null,project_id.eq.${projectId}`).order("name"),
    client.from("checklist_library_templates").select("code,module,category,name,description,prompts,sort_order").eq("active", true).order("sort_order"),
    pageAll((from, to) => client.from("inspections").select("id,building_id,location_node_id,template_id,inspection_number,title,status,planned_at,started_at,completed_at,executed_by,signed_by,signed_at,signature_image,spec,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(from, to), 10000),
    pageAll((from, to) => client.from("findings").select("id,building_id,location_node_id,finding_number,finding_type,title,description,severity,priority,status,responsible_party_id,assigned_user_id,due_at,cause,proposed_correction,final_measure,issue_management,verified_by,verified_at,version,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(from, to), 20000),
    pageAll((from, to) => client.from("finding_progress_updates").select("id,finding_id,progress_percent,disposition,note,inspected_at,created_at").eq("project_id", projectId).order("inspected_at", { ascending: false }).order("id").range(from, to), 20000),
    pageAll((from, to) => client.from("hse_events").select(`${hseSignedColumns},${hseExtraColumns}`).eq("project_id", projectId).order("occurred_at", { ascending: false }).order("id").range(from, to), 10000),
    pageAll((from, to) => client.from("project_register_entries").select("id,building_id,location_node_id,register_type,entry_number,title,status,occurred_at,due_at,details,signed_by,signed_at,signature_image,version,created_at").eq("project_id", projectId).order("occurred_at", { ascending: false }).order("id").range(from, to), 20000),
    pageAll((from, to) => client.from("boq_progress_updates").select("id,register_entry_id,building_id,progress_percent,quantity_completed,note,recorded_at,created_at").eq("project_id", projectId).order("recorded_at", { ascending: false }).order("id").range(from, to), 20000),
    pageAll((from, to) => client.from("files").select("id,building_id,folder_id,original_name,mime_type,size_bytes,category,status,document_code,created_at").eq("project_id", projectId).neq("status", "deleted").order("created_at", { ascending: false }).order("id").range(from, to), 20000),
    client.from("project_settings").select("id,project_id,report_prefix,default_language,max_file_size_mb,notification_lead_hours,email_notifications_enabled,push_notifications_enabled,retention_days,branding,modules,signing_workflow,configuration_status,default_shift_start,default_shift_end,disciplines,finding_deadlines,report_sections,default_units,required_location_depth,report_header,report_footer").eq("project_id", projectId).maybeSingle(),
    pageAll((from, to) => client.from("backup_runs").select("id,project_id,run_type,status,schema_version,size_bytes,sha256,verified_at,created_at,retention_tier,record_counts,error_summary").eq("organization_id", organizationId).order("created_at", { ascending: false }).order("id").range(from, to), 200),
    pageAll((from, to) => client.from("location_nodes").select("id,building_id,parent_id,node_type,code,name,description,status").eq("project_id", projectId).order("sort_order").order("id").range(from, to), 5000),
    client.from("production_readiness_items").select("id,code,category,title,description,owner_hint,blocking,status,evidence,completed_at,sort_order").eq("organization_id", organizationId).order("sort_order"),
    pageAll((from, to) => client.from("visual_captures").select("id,building_id,file_id,location_node_id,day_report_id,capture_type,title,description,location_label,tour_name,tour_order,stack_id,spec,capture_number,captured_at,status,created_at").eq("project_id", projectId).order("captured_at", { ascending: false }).order("id").range(from, to), 10000),
    pageAll((from, to) => client.from("visual_annotations").select("id,capture_id,finding_id,coordinate_mode,x_ratio,y_ratio,yaw,pitch,title,description,severity,disposition,status,created_at").eq("project_id", projectId).order("created_at").order("id").range(from, to), 20000),
    pageAll((from, to) => client.from("drawing_pins").select("id,drawing_file_id,page_number,x_ratio,y_ratio,linked_record_type,linked_record_id,linked_record_number,linked_record_title,note,status,created_at,updated_at,version,area_points").eq("project_id", projectId).order("created_at").order("id").range(from, to), 20000),
    pageAll((from, to) => client.from("drawing_markups").select("id,drawing_file_id,page_number,markup_type,geometry,color,stroke_width,text_content,status,created_at").eq("project_id", projectId).order("created_at").order("id").range(from, to), 20000),
    pageAll((from, to) => client.from("media_folders").select("id,building_id,parent_id,name,folder_type,status,created_at").eq("project_id", projectId).eq("status", "active").order("name").order("id").range(from, to), 5000),
    pageAll((from, to) => client.from("external_share_links").select("id,organization_id,project_id,building_id,source_type,source_id,source_number,title,summary,source_file_id,expires_at,revoked_at,view_count,last_viewed_at,created_by,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(from, to), 5000),
    dayReportPage("id,report_date,report_number,status,completeness_percent,created_at,updated_at,workforce_number"),
    pageAll((from, to) => client.from("file_links").select("id,file_id,record_type,record_id,relationship,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(from, to), 50000),
    pageAll((from, to) => client.from("day_closeouts").select("id,building_id,day_report_id,day_summary,work_ongoing,work_performed,progress_percent,delay_cause,delay_hours,delay_reason,contractor_company,contractor_signed_by,contractor_signed_at,contractor_signature_image,signed_by,signed_at,signature_image,tomorrow_plan,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(from, to), 5000),
    pageAll((from, to) => client.from("record_buildings").select("record_type,record_id,building_id").eq("project_id", projectId).order("id").range(from, to), 50000),
    pageAll((from, to) => client.from("attendance_entries").select("id,building_id,day_report_id,party_id,discipline,headcount,entry_type,signed_by,notes,spec,created_at").eq("project_id", projectId).gt("headcount", 0).order("created_at", { ascending: false }).order("id").range(from, to), 20000),
  ]);
  // The specification's project settings and the restricted incident data (readable with
  // hse.manage only) are newer than the rest; a database or a role without them reads nothing.
  const [specConfigurationResult, hseSensitiveResult] = await Promise.all([
    client.from("project_settings").select("spec_configuration").eq("project_id", projectId).maybeSingle(),
    pageAll((from, to) => client.from("hse_event_sensitive").select("event_id,data").eq("project_id", projectId).order("event_id").range(from, to), 10000),
  ]);
  // Shown as empty after a failed load, the lists, approvers and folders would be saved away.
  if (!schemaFeatureMissing(specConfigurationResult.error, ["spec_configuration", "project_settings"])) fail(specConfigurationResult.error);
  const specConfiguration = (specConfigurationResult.error ? {} : (specConfigurationResult.data?.spec_configuration ?? {})) as SpecConfiguration;
  // The form would show the restricted incident fields empty and save them away.
  if (!schemaFeatureMissing(hseSensitiveResult.error, ["hse_event_sensitive"])) fail(hseSensitiveResult.error);
  const hseSensitive = new Map(((hseSensitiveResult.error ? [] : hseSensitiveResult.data ?? []) as Array<{ event_id: string; data: Record<string, unknown> }>).map((row) => [row.event_id, row.data]));
  // Visitors and the signature arrived with later migrations; a database behind them still
  // lists the counted crew, and one without access to the table simply shows no history.
  const attendanceCoreResult = attendanceResult.error && schemaFeatureMissing(attendanceResult.error, ["entry_type", "signed_by", "spec"])
    ? await pageAll((from, to) => client.from("attendance_entries").select("id,building_id,day_report_id,party_id,discipline,headcount,created_at").eq("project_id", projectId).gt("headcount", 0).order("created_at", { ascending: false }).order("id").range(from, to), 20000)
    : attendanceResult;
  const compatibleAttendanceResult = attendanceCoreResult.error ? { data: [], error: null } : attendanceCoreResult;
  const registerWithoutSignatureResult = schemaFeatureMissing(registerResult.error, ["signed_by", "signed_at", "signature_image"])
    ? await client.from("project_register_entries").select("id,building_id,location_node_id,register_type,entry_number,title,status,occurred_at,due_at,details,created_at").eq("project_id", projectId).order("occurred_at", { ascending: false }).limit(5000)
    : registerResult;
  const compatibleRegisterResult = schemaFeatureMissing(registerWithoutSignatureResult.error, ["location_node_id"])
    ? await client.from("project_register_entries").select("id,building_id,register_type,entry_number,title,status,occurred_at,due_at,details,created_at").eq("project_id", projectId).order("occurred_at", { ascending: false }).limit(5000)
    : registerWithoutSignatureResult;
  // Retention tier and record counts arrive with the automated-backup migration. A database
  // that has not run it yet must still show its backup history, without those two columns.
  const compatibleBackupResult = schemaFeatureMissing(backupResult.error, ["retention_tier", "record_counts", "error_summary"])
    ? await client.from("backup_runs").select("id,project_id,run_type,status,schema_version,size_bytes,sha256,verified_at,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(200)
    : backupResult;

  // The signature on an inspection and the HSE heading are new columns; a database that
  // has not run that migration yet still has to load its records.
  const compatibleInspectionResult = schemaFeatureMissing(inspectionResult.error, ["signed_by", "signed_at", "signature_image", "spec"])
    ? await client.from("inspections").select("id,building_id,location_node_id,template_id,inspection_number,title,status,planned_at,started_at,completed_at,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(100)
    : inspectionResult;
  // The twelve boxes of the client's HSE screen are newer still, so the load steps back
  // one column set at a time instead of failing on the first database that is behind.
  // The responsible party and the contractor signature (19-11-2026) are the newest columns.
  const hseWithoutExtraResult = schemaFeatureMissing(hseResult.error, hseExtraColumns.split(","))
    ? await pageAll((from, to) => client.from("hse_events").select(hseSignedColumns).eq("project_id", projectId).order("occurred_at", { ascending: false }).order("id").range(from, to), 10000)
    : hseResult;
  const hseWithoutSignatureResult = schemaFeatureMissing(hseWithoutExtraResult.error, ["signed_by", "signed_at", "signature_image"])
    ? await client.from("hse_events").select("id,building_id,location_node_id,event_number,event_type,hse_category,title,description,severity,status,confidential,immediate_measure,occurred_at,issue_type,issue_category,immediate_actions,immediate_action_other,responsible_person,responsible_user_id,due_at,priority,root_cause,corrective_action,notes,latitude,longitude,location_label").eq("project_id", projectId).order("occurred_at", { ascending: false }).limit(100)
    : hseWithoutExtraResult;
  const hseWithoutIssueFormResult = schemaFeatureMissing(hseWithoutSignatureResult.error, [
    "issue_type", "issue_category", "immediate_actions", "immediate_action_other",
    "responsible_person", "responsible_user_id", "due_at", "priority", "root_cause",
    "corrective_action", "notes", "latitude", "longitude", "location_label",
  ])
    ? await client.from("hse_events").select("id,building_id,location_node_id,event_number,event_type,hse_category,title,description,severity,status,confidential,immediate_measure,occurred_at").eq("project_id", projectId).order("occurred_at", { ascending: false }).limit(100)
    : hseWithoutSignatureResult;
  const compatibleHseResult = schemaFeatureMissing(hseWithoutIssueFormResult.error, ["hse_category"])
    ? await client.from("hse_events").select("id,building_id,location_node_id,event_number,event_type,title,description,severity,status,confidential,immediate_measure,occurred_at").eq("project_id", projectId).order("occurred_at", { ascending: false }).limit(100)
    : hseWithoutIssueFormResult;
  // A database that has not been given the document numbering yet still has to load; the
  // files then simply carry no code until the migration has run.
  const compatibleFileResult = schemaFeatureMissing(fileResult.error, ["document_code"])
    ? await client.from("files").select("id,building_id,folder_id,original_name,mime_type,size_bytes,category,status,created_at").eq("project_id", projectId).neq("status", "deleted").order("created_at", { ascending: false }).limit(500)
    : fileResult;
  const compatibleVisualCaptureResult = schemaFeatureMissing(visualCaptureResult.error, ["stack_id", "spec", "capture_number"])
    ? await client.from("visual_captures").select("id,building_id,file_id,location_node_id,day_report_id,capture_type,title,description,location_label,tour_name,tour_order,captured_at,status,created_at").eq("project_id", projectId).order("captured_at", { ascending: false }).limit(250)
    : visualCaptureResult;
  const compatibleBoqProgressResult = schemaFeatureMissing(boqProgressResult.error, ["boq_progress_updates"])
    ? { data: [], error: null }
    : boqProgressResult;
  // File links only enrich the UI. A snapshot must still load when a role cannot read them.
  const compatibleFileLinkResult = fileLinkResult.error ? { data: [], error: null } : fileLinkResult;
  // A database one migration behind still shows the old delay rows. The required signature
  // applies only when a newly updated closeout records a delay.
  // The supervisor's signature arrives with a later migration than the contractor's, so a
  // database one step behind steps back once, and one two steps behind steps back twice.
  const dailyWorkWithoutSignatureResult = schemaFeatureMissing(dailyWorkResult.error, ["signed_by", "signed_at", "signature_image"])
    ? await client.from("day_closeouts").select("id,building_id,day_report_id,day_summary,work_ongoing,work_performed,progress_percent,delay_cause,delay_hours,delay_reason,contractor_company,contractor_signed_by,contractor_signed_at,contractor_signature_image,tomorrow_plan,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(400)
    : dailyWorkResult;
  const dailyWorkWithoutContractorResult = schemaFeatureMissing(dailyWorkWithoutSignatureResult.error, [
    "delay_reason", "contractor_company", "contractor_signed_by", "contractor_signed_at", "contractor_signature_image",
  ])
    ? await client.from("day_closeouts").select("id,building_id,day_report_id,day_summary,work_ongoing,work_performed,progress_percent,delay_cause,delay_hours,tomorrow_plan,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(400)
    : dailyWorkWithoutSignatureResult;
  // Daily work only enriches the workspace; a database without the table must not break the snapshot.
  const compatibleDailyWorkResult = dailyWorkWithoutContractorResult.error ? { data: [], error: null } : dailyWorkWithoutContractorResult;
  const compatibleRecordBuildingResult = recordBuildingResult.error ? { data: [], error: null } : recordBuildingResult;
  const compatibleVisualAnnotationResult = schemaFeatureMissing(visualAnnotationResult.error, ["disposition"])
    ? await client.from("visual_annotations").select("id,capture_id,finding_id,coordinate_mode,x_ratio,y_ratio,yaw,pitch,title,description,severity,status,created_at").eq("project_id", projectId).order("created_at").limit(1000)
    : visualAnnotationResult;
  const legacySettingsSchema = schemaFeatureMissing(settingsResult.error, [
    "project_settings", "configuration_status", "default_shift_start", "default_shift_end",
    "disciplines", "finding_deadlines", "report_sections", "default_units",
    "required_location_depth", "report_header", "report_footer",
  ]);
  const compatibleSettingsResult = legacySettingsSchema
    ? await client.from("project_settings").select("id,project_id,report_prefix,default_language,max_file_size_mb,notification_lead_hours,email_notifications_enabled,push_notifications_enabled,retention_days,branding,modules,signing_workflow").eq("project_id", projectId).maybeSingle()
    : settingsResult;
  // V5-02: the Workforce Record ID arrived with migration 202611270003.
  const compatibleDayReportResult = schemaFeatureMissing(dayReportResult.error, ["workforce_number"])
    ? await dayReportPage("id,report_date,report_number,status,completeness_percent,created_at,updated_at")
    : dayReportResult;
  [templateResult, libraryResult, compatibleInspectionResult, findingResult, findingProgressResult, compatibleHseResult, compatibleRegisterResult, compatibleBoqProgressResult, compatibleFileResult, compatibleSettingsResult, compatibleBackupResult, locationResult, readinessResult, compatibleVisualCaptureResult, compatibleVisualAnnotationResult, drawingPinResult, drawingMarkupResult, mediaFolderResult, externalShareResult, compatibleDayReportResult].forEach((result) => fail(result.error));
  const templateRows = (templateResult.data ?? []) as Omit<ChecklistTemplate, "items">[];
  const itemResult = templateRows.length
    ? await pageAllIn(templateRows.map((template) => template.id), (ids, from, to) => client.from("checklist_items").select("id,template_id,section,prompt,response_type,required,sort_order,unit,minimum_value,maximum_value,failure_severity,guidance").in("template_id", ids).order("sort_order").order("id").range(from, to))
    : { data: [], error: null };
  fail(itemResult.error);

  const reportWorkflow = reportId
    ? await loadReportWorkflow(client, reportId)
    : { reportVersions: [], reportReviews: [], reportSignatures: [], reportDistributions: [] };
  const items = (itemResult.data ?? []) as ChecklistItem[];
  const recordBuildings = (compatibleRecordBuildingResult.data ?? []) as RecordBuilding[];
  const inspectionRows = (compatibleInspectionResult.data ?? []) as Inspection[];
  const findingRows = (findingResult.data ?? []) as Finding[];
  const hseRows = (compatibleHseResult.data ?? []) as HseEvent[];
  const registerRows = (compatibleRegisterResult.data ?? []) as RegisterEntry[];
  const fileRows = (compatibleFileResult.data ?? []) as FileRecord[];
  const storedVisualCaptureRows = (compatibleVisualCaptureResult.data ?? []) as VisualCapture[];
  const capturedFileIds = new Set(storedVisualCaptureRows.map((capture) => capture.file_id));
  const sourceFileIds = photoSourceIds(storedVisualCaptureRows);
  // Files are the durable source of truth for project images. Older media-library uploads
  // predate visual_captures, so project them into Visual Evidence and materialise a capture
  // only if somebody adds a marker. This repairs history without a data migration.
  const historicalImageCaptures = fileRows
    // A drawing or a document saved as an image is no photo (the library and the overview use one rule).
    .filter((file) => isPhotoFile(file) && !capturedFileIds.has(file.id) && !sourceFileIds.has(file.id))
    .map((file): VisualCapture => ({
      id: `file:${file.id}`,
      building_id: file.building_id ?? "",
      file_id: file.id,
      location_node_id: null,
      day_report_id: null,
      capture_type: "photo",
      title: file.original_name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
      description: null,
      location_label: "",
      tour_name: null,
      tour_order: null,
      stack_id: null,
      captured_at: file.created_at,
      status: "active",
      created_at: file.created_at,
      derived_from_file: true,
    }));
  const dailyWorkRows = (compatibleDailyWorkResult.data ?? []) as DailyWorkRecord[];
  return {
    templates: templateRows.map((template) => ({ ...template, items: items.filter((item) => item.template_id === template.id) })),
    checklistLibrary: [
      ...((libraryResult.data ?? []) as ChecklistLibraryTemplate[]),
      ...anchorChecklistLibrary
        .filter((builtIn) => !(libraryResult.data ?? []).some((row) => row.code === builtIn.code))
        .map((builtIn) => ({ ...builtIn, prompts: [...builtIn.prompts] })),
    ].sort((left, right) => left.sort_order - right.sort_order),
    inspections: inspectionRows.map((record) => ({ ...record, building_ids: buildingsForRecord(recordBuildings, "inspection", record.id, record.building_id) })),
    findings: findingRows.map((record) => ({ ...record, due_at: siteDeadline(record.due_at, record.issue_management?.expected_resolution_date), building_ids: buildingsForRecord(recordBuildings, "finding", record.id, record.building_id) })),
    findingProgressUpdates: (findingProgressResult.data ?? []) as FindingProgressUpdate[],
    hseEvents: hseRows.map((record) => ({
      ...record,
      ...(hseSensitive.has(record.id) ? { spec: { ...(record.spec ?? {}), ...hseSensitive.get(record.id) } } : {}),
      building_ids: buildingsForRecord(recordBuildings, "hse", record.id, record.building_id),
    })),
    registerEntries: registerRows.map((entry) => ({
      ...entry,
      building_ids: buildingsForRecord(recordBuildings, "register_entry", entry.id, entry.building_id),
      location_node_id: entry.location_node_id
        ?? (typeof entry.details === "object" && entry.details && "location_node_id" in entry.details
          ? String(entry.details.location_node_id || "") || null
          : null),
    })) as RegisterEntry[],
    boqProgressUpdates: (compatibleBoqProgressResult.data ?? []) as BoqProgressUpdate[],
    files: fileRows.map((record) => ({ ...record, building_ids: buildingsForRecord(recordBuildings, "file", record.id, record.building_id) })),
    settings: compatibleSettingsResult.data ? {
      configuration_status: "setup",
      default_shift_start: "07:00",
      default_shift_end: "16:00",
      disciplines: [...constructionDisciplines],
      finding_deadlines: { low: 14, medium: 7, high: 3, critical: 1 },
      report_sections: ["management", "workforce", "work", "logistics", "quality", "hse", "documents", "visual", "boq"],
      default_units: { length: "m", area: "m2", volume: "m3", weight: "kg", temperature: "C" },
      required_location_depth: "building",
      report_header: null,
      report_footer: null,
      ...compatibleSettingsResult.data,
      ...(legacySettingsSchema ? legacySettingsCompatibility(compatibleSettingsResult.data.branding) : {}),
      spec_configuration: specConfiguration,
    } as ProjectSettings : null,
    backupRuns: (compatibleBackupResult.data ?? []) as BackupRun[],
    ...reportWorkflow,
    dayReports: (compatibleDayReportResult.data ?? []) as unknown as DayReportSummary[],
    locationNodes: (locationResult.data ?? []) as LocationNode[],
    productionReadiness: (readinessResult.data ?? []) as ProductionReadinessItem[],
    visualCaptures: [...storedVisualCaptureRows, ...historicalImageCaptures],
    visualAnnotations: (compatibleVisualAnnotationResult.data ?? []) as VisualAnnotation[],
    drawingPins: (drawingPinResult.data ?? []) as DrawingPin[],
    drawingMarkups: (drawingMarkupResult.data ?? []) as DrawingMarkup[],
    mediaFolders: (mediaFolderResult.data ?? []) as MediaFolder[],
    externalShareLinks: (externalShareResult.data ?? []) as ExternalShareLink[],
    fileLinks: (compatibleFileLinkResult.data ?? []) as FileLink[],
    dailyWork: dailyWorkRows.map((record) => ({ ...record, building_ids: buildingsForRecord(recordBuildings, "daily_work", record.id, record.building_id) })),
    attendance: (compatibleAttendanceResult.data ?? []) as AttendanceRecord[],
    specComplianceChecks: await loadComplianceChecksForActions(client, projectId),
  };
}

/** The signed spec compliance checks that can still need follow-up (Word chapter 9, last row of the table). */
async function loadComplianceChecksForActions(client: SupabaseClient, projectId: string) {
  const result = await client.from("spec_compliance_checks")
    .select("id,check_number,subject_kind,subject_file_id,subject_record_id,subject_label,requirement_label,clause,overall_result,signed_by,signed_at,follow_up_finding_id,follow_up_kind,resolved_at")
    .eq("project_id", projectId).order("signed_at", { ascending: false }).limit(200);
  // A database before migration 202611270009 has no follow-up columns yet.
  if (result.error && /follow_up_kind|resolved_at/.test(result.error.message ?? "")) {
    const older = await client.from("spec_compliance_checks")
      .select("id,check_number,subject_kind,subject_file_id,subject_record_id,subject_label,requirement_label,clause,overall_result,signed_by,signed_at,follow_up_finding_id")
      .eq("project_id", projectId).order("signed_at", { ascending: false }).limit(200);
    return older.error ? [] : ((older.data ?? []) as Array<Record<string, unknown>>);
  }
  // A role that may not read the checks simply has none in its list.
  return result.error ? [] : ((result.data ?? []) as Array<Record<string, unknown>>);
}

export async function createMediaFolder(client: SupabaseClient, input: {
  projectId: string;
  buildingId?: string | null;
  parentId?: string | null;
  name: string;
  folderType?: MediaFolder["folder_type"];
}) {
  const result = await client.rpc("create_media_folder", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId || null,
    p_parent_id: input.parentId || null,
    p_name: input.name,
    p_folder_type: input.folderType ?? "images",
  });
  fail(result.error);
  return result.data as MediaFolder;
}

/**
 * The folder an upload files itself in: the one that already carries the name, or a new one.
 * Looked up on the server because the folder list on screen can be a moment behind, and every
 * upload used to add one more folder with the same name.
 */
export async function ensureMediaFolder(client: SupabaseClient, input: {
  projectId: string;
  buildingId?: string | null;
  name: string;
  folderType?: MediaFolder["folder_type"];
}) {
  let query = client.from("media_folders").select("id,name").eq("project_id", input.projectId).eq("status", "active").is("parent_id", null).ilike("name", input.name.replace(/[\\%_]/g, "\\$&")).limit(5);
  query = input.buildingId ? query.eq("building_id", input.buildingId) : query.is("building_id", null);
  const found = await query;
  const existing = found.error ? null : found.data?.[0];
  if (existing) return existing as Pick<MediaFolder, "id" | "name">;
  return createMediaFolder(client, input);
}

/** Asset-library mutations stay on the existing project-scoped tables and their RLS. */
export async function updateMediaFolder(client: SupabaseClient, folderId: string, patch: {
  name?: string;
  parentId?: string | null;
  buildingId?: string | null;
  status?: MediaFolder["status"];
}) {
  const values: Record<string, unknown> = {};
  if (patch.name !== undefined) values.name = patch.name.trim();
  if (patch.parentId !== undefined) values.parent_id = patch.parentId || null;
  if (patch.buildingId !== undefined) values.building_id = patch.buildingId || null;
  if (patch.status !== undefined) values.status = patch.status;
  const result = await client.from("media_folders").update(values).eq("id", folderId).select("id,building_id,parent_id,name,folder_type,status,created_at").single();
  fail(result.error);
  return result.data as MediaFolder;
}

export async function updateProjectFile(client: SupabaseClient, fileId: string, patch: {
  name?: string;
  folderId?: string | null;
}) {
  // The building of a file never changes; its folder and its name do.
  const values: Record<string, unknown> = {};
  if (patch.name !== undefined) values.original_name = patch.name.trim();
  if (patch.folderId !== undefined) values.folder_id = patch.folderId || null;
  const result = await client.from("files").update(values).eq("id", fileId).select("id,building_id,folder_id,original_name,mime_type,size_bytes,category,status,document_code,created_at").single();
  const compatibleResult = schemaFeatureMissing(result.error, ["document_code"])
    ? await client.from("files").update(values).eq("id", fileId).select("id,building_id,folder_id,original_name,mime_type,size_bytes,category,status,created_at").single()
    : result;
  fail(compatibleResult.error);
  return compatibleResult.data as FileRecord;
}

/** Takes files out of the library, all of them or none; the database refuses a file that a record uses. */
export async function removeLibraryFiles(client: SupabaseClient, fileIds: string[]) {
  fail((await client.rpc("remove_library_files", { p_file_ids: fileIds })).error);
}

export async function createExternalShareLink(client: SupabaseClient, projectId: string, sourceType: "finding" | "action" | "inspection" | "visual", sourceId: string) {
  const result = await client.rpc("create_external_share_link", {
    p_project_id: projectId,
    p_source_type: sourceType,
    p_source_id: sourceId,
    p_expires_days: 14,
  });
  fail(result.error);
  const data = result.data as { share_id?: string; token?: string; expires_at?: string } | null;
  const token = normalizeExternalShareToken(data?.token);
  if (!data?.share_id || !data.expires_at || !token) {
    throw new Error("De database heeft geen geldige externe toegangscode aangemaakt. Probeer opnieuw.");
  }
  return { share_id: data.share_id, token, expires_at: data.expires_at };
}

export async function revokeExternalShareLink(client: SupabaseClient, shareId: string): Promise<RevokeExternalShareResult> {
  const result = await client.rpc("revoke_external_share_link", {
    p_share_id: shareId,
  });
  if (rpcSignatureMissing(result.error, "revoke_external_share_link")) {
    const current = await client.from("external_share_links").select("id,revoked_at").eq("id", shareId).single();
    fail(current.error);
    if (!current.data) throw new Error("De externe link bestaat niet meer.");
    if (current.data.revoked_at) {
      return { share_id: current.data.id, revoked_at: current.data.revoked_at, already_revoked: true };
    }
    const revokedAt = new Date().toISOString();
    const fallback = await client.from("external_share_links")
      .update({ revoked_at: revokedAt })
      .eq("id", shareId)
      .select("id,revoked_at")
      .single();
    fail(fallback.error);
    if (!fallback.data?.revoked_at) throw new Error("De externe link kon niet worden ingetrokken.");
    return { share_id: fallback.data.id, revoked_at: fallback.data.revoked_at, already_revoked: false };
  }
  fail(result.error);
  const data = result.data as Partial<RevokeExternalShareResult> | null;
  if (!data?.share_id || !data.revoked_at || typeof data.already_revoked !== "boolean") {
    throw new Error("De externe link kon niet veilig worden ingetrokken. Probeer opnieuw.");
  }
  return data as RevokeExternalShareResult;
}

/**
 * Assign one numbered record to all selected buildings. Older databases simply keep the
 * primary building, which is deliberately still written on every source table.
 */
export async function setRecordBuildings(
  client: SupabaseClient,
  input: {
    projectId: string;
    recordType: RecordBuilding["record_type"];
    recordId: string;
    buildingIds: string[];
  },
) {
  const buildingIds = Array.from(new Set(input.buildingIds.filter(Boolean)));
  if (!buildingIds.length) return [] as RecordBuilding[];
  const result = await client.rpc("set_record_buildings", {
    p_project_id: input.projectId,
    p_record_type: input.recordType,
    p_record_id: input.recordId,
    p_building_ids: buildingIds,
  });
  if (rpcSignatureMissing(result.error, "set_record_buildings")) return [] as RecordBuilding[];
  fail(result.error);
  return (result.data ?? []) as RecordBuilding[];
}

export async function startInspection(client: SupabaseClient, input: { projectId: string; buildingId: string; buildingIds?: string[]; locationNodeId?: string; reportId?: string | null; templateId: string; title: string; spec?: Record<string, unknown>; /** Kept by the caller, so the same start tried again is one inspection. */ startKey?: string }) {
  const reportId = await ensureProjectDayReport(client, input.projectId, input.reportId);
  // One key for every attempt below, so a retry or an older signature never starts a second inspection.
  const idempotencyKey = `inspection:${input.startKey ?? crypto.randomUUID()}`;
  const base = {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_day_report_id: reportId,
    p_template_id: input.templateId,
    p_title: input.title,
    p_idempotency_key: idempotencyKey,
  };
  // V5-06: the classification of card 1 is checked and stored by the server with the start, together with
  // the checklist revision (migration 202611270004).
  let storedWithStart = Boolean(input.spec);
  let result = input.spec
    ? await client.rpc("start_project_inspection", { ...base, p_location_node_id: input.locationNodeId || null, p_spec: input.spec })
    : await client.rpc("start_project_inspection", { ...base, p_location_node_id: input.locationNodeId || null });
  if (input.spec && rpcSignatureMissing(result.error, "start_project_inspection")) {
    storedWithStart = false;
    result = await client.rpc("start_project_inspection", { ...base, p_location_node_id: input.locationNodeId || null });
  }
  if (rpcSignatureMissing(result.error, "start_project_inspection")) {
    result = await client.rpc("start_project_inspection", base);
  }
  fail(result.error);
  let created = { ...(result.data as Inspection), location_node_id: (result.data as Inspection).location_node_id ?? input.locationNodeId ?? null };
  // An older database: the form values follow in a second write, as before.
  if (input.spec && !storedWithStart) {
    await updateInspectionSpec(client, created.id, input.spec);
    created = { ...created, spec: input.spec } as Inspection;
  }
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "inspection", recordId: created.id, buildingIds: input.buildingIds ?? [input.buildingId] });
  return { ...created, building_ids: input.buildingIds ?? [input.buildingId] };
}

/** People an inspection can be planned for: project people who manage inspections (Word 14, WD-192). */
export async function loadInspectionExecutors(client: SupabaseClient, projectId: string) {
  const result = await client.rpc("list_inspection_executors", { p_project_id: projectId });
  if (result.error) return [] as Array<{ id: string; name: string }>;
  return ((result.data ?? []) as Array<{ user_id: string; display_name: string }>).map((row) => ({ id: row.user_id, name: row.display_name }));
}

/** Plans an inspection for a colleague at a given time; the colleague is notified by the database. */
export async function planInspection(client: SupabaseClient, input: { projectId: string; buildingId: string; buildingIds?: string[]; locationNodeId?: string; templateId: string; title: string; plannedAt: string; executedBy: string }) {
  const result = await client.rpc("plan_project_inspection", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_template_id: input.templateId,
    p_title: input.title,
    p_planned_at: input.plannedAt,
    p_executed_by: input.executedBy,
    p_idempotency_key: `inspection-plan:${crypto.randomUUID()}`,
    p_location_node_id: input.locationNodeId || null,
  });
  fail(result.error);
  const created = result.data as Inspection;
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "inspection", recordId: created.id, buildingIds: input.buildingIds ?? [input.buildingId] });
  return { ...created, building_ids: input.buildingIds ?? [input.buildingId] };
}

/** Moves a planned inspection to another time and/or colleague. */
export async function rescheduleInspection(client: SupabaseClient, input: { inspectionId: string; plannedAt: string; executedBy: string }) {
  const result = await client.rpc("reschedule_project_inspection", { p_inspection_id: input.inspectionId, p_planned_at: input.plannedAt, p_executed_by: input.executedBy });
  fail(result.error);
  return result.data as Inspection;
}

/**
 * The answers already stored for one inspection, so a checklist that was left open can be
 * continued instead of started over. Returns an empty map when nothing was saved yet.
 */
export async function loadInspectionResponses(client: SupabaseClient, inspectionId: string) {
  const result = await client
    .from("inspection_responses")
    .select("checklist_item_id,result,numeric_value,text_value,notes")
    .eq("inspection_id", inspectionId)
    .limit(500);
  fail(result.error);
  const rows = (result.data ?? []) as Array<{
    checklist_item_id: string;
    result: string;
    numeric_value: number | null;
    text_value: string | null;
    notes: string | null;
  }>;
  return Object.fromEntries(rows.map((row) => [row.checklist_item_id, {
    result: row.result,
    notes: row.notes ?? "",
    numericValue: row.numeric_value ?? undefined,
    textValue: row.text_value ?? undefined,
  }]));
}

type InspectionAnswers = Record<string, { result: string; notes: string; numericValue?: number; textValue?: string }>;

/**
 * Stores a set of checklist answers in one request, in one transaction. An environment that does
 * not have the batch function yet (PGRST202) falls back to one request per answer.
 */
async function storeInspectionAnswers(client: SupabaseClient, inspection: Pick<Inspection, "id">, entries: Array<[string, InspectionAnswers[string]]>) {
  if (!entries.length) return;
  const batch = await client.rpc("save_inspection_responses", {
    p_inspection_id: inspection.id,
    p_responses: entries.map(([itemId, answer]) => ({
      checklist_item_id: itemId,
      result: answer.result,
      numeric_value: answer.result === "value" ? answer.numericValue ?? null : null,
      text_value: answer.result === "text" ? answer.textValue?.trim() || null : null,
      notes: answer.notes,
    })),
  });
  if (!batch.error) return;
  if (batch.error.code !== "PGRST202") fail(batch.error);
  for (const [itemId, answer] of entries) {
    const saved = await client.rpc("save_inspection_response", {
      p_inspection_id: inspection.id,
      p_checklist_item_id: itemId,
      p_result: answer.result,
      p_numeric_value: answer.result === "value" ? answer.numericValue ?? null : null,
      p_text_value: answer.result === "text" ? answer.textValue?.trim() || null : null,
      p_notes: answer.notes,
      p_idempotency_key: `inspection-response:${inspection.id}:${itemId}`,
    });
    fail(saved.error);
  }
}

/** Stores the answers given so far without completing the inspection, so a checklist can be left and resumed. */
export async function saveInspectionAnswers(client: SupabaseClient, inspection: Pick<Inspection, "id">, answers: InspectionAnswers) {
  await storeInspectionAnswers(client, inspection, Object.entries(answers).filter(([, answer]) => answer.result));
}

export async function finishInspection(
  client: SupabaseClient,
  inspection: Inspection,
  answers: InspectionAnswers,
) {
  await storeInspectionAnswers(client, inspection, Object.entries(answers));
  const completed = await client.rpc("complete_project_inspection", { p_inspection_id: inspection.id });
  fail(completed.error);
  return completed.data as Inspection;
}

/**
 * The signature under a completed checklist. "Geen optie om te ondertekenen!" stood beside
 * the inspection screen: an inspection is the one record that says somebody stood there and
 * checked it, so it carries the name and the signature of that person.
 */
export async function signInspection(client: SupabaseClient, inspectionId: string, signature: { name: string; signedAt: string; image: string }) {
  const result = await client.from("inspections").update({
    signed_by: signature.name,
    signed_at: signature.signedAt,
    signature_image: signature.image,
  }).eq("id", inspectionId);
  // A database without the signature columns must not lose the completed checklist.
  if (schemaFeatureMissing(result.error, ["signed_by", "signed_at", "signature_image"])) return;
  fail(result.error);
}

export async function createFinding(client: SupabaseClient, input: {
  projectId: string;
  buildingId: string;
  buildingIds?: string[];
  reportId?: string | null;
  type: string;
  title: string;
  description: string;
  severity: string;
  responsiblePartyId?: string;
  /** The colleague who has to act on it, from section 8 of the client's issue screen. */
  assignedUserId?: string;
  responsiblePerson?: string;
  issueType?: string;
  /** Section 2: what the issue is about — PPE, workmanship, planning. */
  issueCategory?: string;
  /** Section 7: what was already done on the spot, ticked instead of typed. */
  immediateActions?: string[];
  immediateActionOther?: string;
  /** Section 10: why it happened, as far as it is known when the issue is written. */
  rootCause?: string;
  /** Section 5: where on earth it was seen, next to where in the works it was seen. */
  latitude?: number | null;
  longitude?: number | null;
  locationLabel?: string;
  impactSummary?: string;
  actionSteps?: string;
  escalationRequired?: boolean;
  disposition?: "validated" | "to_be_corrected" | "alternative_solution";
  expectedResolutionDate?: string;
  sourceCatalogSubject?: string;
  /** "Date Identified" from the client's issue log; falls back to the record date. */
  dateIdentified?: string;
  /** The reference checklist or earlier NCR number the client writes at the top of the form. */
  referenceChecklist?: string;
  /** The category and work-type lists at the head of the client's own NCR form. */
  ncrCategory?: string;
  ncrWorkType?: string;
  /** "Recommended Action by Engineer" on the client's non-conformance report. */
  recommendedAction?: "rework" | "repair" | "alternative";
  recommendedActionDetail?: string;
  remarks?: string;
  /** Who drew this record up, so the register never has to guess it afterwards. */
  issuedBy?: string;
  /** The engineer signs the NCR before it goes to the contractor. */
  signedBy?: string;
  signedAt?: string;
  /** The job the engineer holds, printed under the signature on the client's own form. */
  signedPosition?: string;
  /** The written signature itself, drawn on the form at the moment of signing. */
  signatureImage?: string | null;
  locationNodeId?: string;
  idempotencyKey?: string;
  /**
   * Boxes added to the issue and NCR forms after the RPC was written: who is responsible
   * (client, contractor or supervision) and the contractor's own signature. They live in
   * the same issue box, so no database change is needed to keep them.
   */
  extraIssueManagement?: Record<string, unknown>;
}) {
  const reportId = await ensureProjectDayReport(client, input.projectId, input.reportId);
  const result = await client.rpc("create_project_finding", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_day_report_id: reportId,
    p_inspection_id: null,
    p_inspection_response_id: null,
    p_finding_type: input.type,
    p_title: input.title,
    p_description: input.description,
    p_severity: input.severity,
    p_responsible_party_id: input.responsiblePartyId || null,
    p_assigned_user_id: input.assignedUserId || null,
    p_idempotency_key: input.idempotencyKey ?? `finding:${crypto.randomUUID()}`,
    p_issue_management: {
      issue_type: input.issueType || "quality",
      issue_category: input.issueCategory?.trim() || "",
      immediate_actions: input.immediateActions ?? [],
      immediate_action_other: input.immediateActionOther?.trim() || "",
      responsible_person: input.responsiblePerson?.trim() || "",
      root_cause: input.rootCause?.trim() || "",
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      location_label: input.locationLabel?.trim() || "",
      impact_summary: input.impactSummary?.trim() || "",
      action_steps: input.actionSteps?.trim() || "",
      escalation_required: Boolean(input.escalationRequired),
      disposition: input.disposition || "to_be_corrected",
      expected_resolution_date: input.expectedResolutionDate || null,
      source_catalog_subject: input.sourceCatalogSubject || null,
      date_identified: input.dateIdentified || null,
      reference_checklist: input.referenceChecklist?.trim() || "",
      ncr_category: input.ncrCategory?.trim() || "",
      ncr_work_type: input.ncrWorkType?.trim() || "",
      recommended_action: input.recommendedAction || null,
      recommended_action_detail: input.recommendedActionDetail?.trim() || "",
      remarks: input.remarks?.trim() || "",
      issued_by: input.issuedBy?.trim() || "",
      issued_at: new Date().toISOString(),
      signed_by: input.signedBy?.trim() || "",
      signed_at: input.signedAt || null,
      signed_position: input.signedPosition?.trim() || "",
      signature_image: input.signatureImage || null,
      location_node_id: input.locationNodeId || null,
      ...(input.extraIssueManagement ?? {}),
    },
  });
  fail(result.error);
  const created = result.data as Finding;
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "finding", recordId: created.id, buildingIds: input.buildingIds ?? [input.buildingId] });
  return { ...created, building_ids: input.buildingIds ?? [input.buildingId] };
}

export async function linkFileToRecord(
  client: SupabaseClient,
  input: {
    organizationId: string;
    projectId: string;
    fileId: string;
    recordType: "finding" | "action" | "inspection" | "hse" | "registration" | "register_entry";
    recordId: string;
    relationship?: "attachment" | "before" | "after" | "evidence";
  },
) {
  const userResult = await client.auth.getUser();
  fail(userResult.error);
  if (!userResult.data.user) throw new Error("Je sessie is verlopen.");
  const result = await client.from("file_links").upsert({
    organization_id: input.organizationId,
    project_id: input.projectId,
    file_id: input.fileId,
    record_type: input.recordType,
    record_id: input.recordId,
    relationship: input.relationship ?? "attachment",
    created_by: userResult.data.user.id,
  }, { onConflict: "file_id,record_type,record_id,relationship", ignoreDuplicates: true });
  fail(result.error);
}

/**
 * `correction` is the contractor's proposed corrective action: the box the contractor
 * fills in on the client's own NCR form before the repair starts. `verificationSignedBy`
 * and `verificationSignatureImage` are the written signature under the Quality Control /
 * Verification box, required by the database when an NCR closes.
 */
export type QualityControlVerification = {
  /** The job the verifier holds, printed under the signature on the client's own form. */
  verification_signed_position?: string;
  verification_comments?: string;
  /** The day the re-inspection was actually carried out, not the day it was typed in. */
  qc_inspection_date?: string;
  qc_issue_resolved?: boolean;
  qc_remarks?: string;
};

export async function transitionFinding(
  client: SupabaseClient,
  findingId: string,
  nextStatus: string,
  note: string,
  finalMeasure = "",
  correction = "",
  verificationSignedBy = "",
  verificationSignatureImage = "",
  verification: QualityControlVerification = {},
) {
  const base = {
    p_finding_id: findingId,
    p_next_status: nextStatus,
    p_note: note,
    p_cause: null,
    p_correction: correction || null,
    p_final_measure: finalMeasure || null,
  };
  const details = Object.fromEntries(Object.entries(verification).filter(([, value]) => value !== undefined && value !== ""));
  const withSignature = Boolean(verificationSignedBy || verificationSignatureImage);
  const signed = withSignature ? {
    ...base,
    p_verification_signed_by: verificationSignedBy || null,
    p_verification_signature_image: verificationSignatureImage || null,
  } : base;
  const withDetails = Object.keys(details).length > 0;
  const result = await client.rpc("transition_project_finding", withDetails
    ? { ...signed, p_verification_details: details }
    : signed);
  // A database that does not know the rest of the Quality Control box yet still has to
  // close the NCR: it then records the same signature, one box shorter, instead of
  // refusing the close-out.
  if (withDetails && schemaFeatureMissing(result.error, ["p_verification_details"])) {
    return transitionFinding(client, findingId, nextStatus, note, finalMeasure, correction, verificationSignedBy, verificationSignatureImage);
  }
  // Older still: a database without the written signature at all.
  if (withSignature && schemaFeatureMissing(result.error, ["p_verification_signed_by", "p_verification_signature_image"])) {
    const fallback = await client.rpc("transition_project_finding", base);
    fail(fallback.error);
    return fallback.data as Finding;
  }
  fail(result.error);
  return result.data as Finding;
}

/**
 * The boxes added to the HSE screen on 19-11-2026: who is responsible (client, contractor or
 * supervision) and the contractor's own signature. They are written after the record itself,
 * so a database that has not received the columns yet still stores the HSE record.
 */
const hseSignedColumns = "id,building_id,location_node_id,event_number,event_type,hse_category,title,description,severity,status,confidential,immediate_measure,occurred_at,issue_type,issue_category,immediate_actions,immediate_action_other,responsible_person,responsible_user_id,due_at,priority,root_cause,corrective_action,notes,latitude,longitude,location_label,signed_by,signed_at,signature_image,version";
const hseExtraColumns = "responsible_role,contractor_signed_by,contractor_signed_at,contractor_signature_image,contractor_signed_position,spec";

export type HseExtraFields = {
  responsible_role?: string | null;
  contractor_signed_by?: string;
  contractor_signed_at?: string | null;
  contractor_signature_image?: string | null;
  contractor_signed_position?: string;
  /** Fields of the client's developer specification (lib/forms/spec-forms.ts). */
  spec?: Record<string, unknown>;
};

async function writeHseExtraFields(client: SupabaseClient, eventId: string, extra: HseExtraFields | undefined) {
  if (!extra) return;
  const update = Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== undefined)) as HseExtraFields;
  // Without ink there is no contractor signature to write; a stored one is never cleared here.
  if (!update.contractor_signature_image) {
    delete update.contractor_signature_image;
    delete update.contractor_signed_at;
    delete update.contractor_signed_by;
  }
  if (!Object.keys(update).length) return;
  const result = await client.from("hse_events").update(update).eq("id", eventId);
  if (!schemaFeatureMissing(result.error, ["responsible_role", "contractor_signed_by", "contractor_signed_at", "contractor_signature_image", "contractor_signed_position", "spec"])) fail(result.error);
}

export async function createHseEvent(client: SupabaseClient, input: { projectId: string; buildingId: string; buildingIds?: string[]; locationNodeId?: string; reportId?: string | null; type: string; title: string; description: string; severity: string; immediateMeasure: string; confidential: boolean; category?: string; issueType?: string; issueCategory?: string; immediateActions?: string[]; immediateActionOther?: string; responsiblePerson?: string; responsibleUserId?: string; dueAt?: string | null; rootCause?: string; correctiveAction?: string; notes?: string; latitude?: number | null; longitude?: number | null; locationLabel?: string; signedBy?: string; signedAt?: string; signatureImage?: string | null; idempotencyKey?: string; /** For a record that waited on the device. */ occurredAt?: string; extra?: HseExtraFields }) {
  const reportId = await ensureProjectDayReport(client, input.projectId, input.reportId);
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  const idempotencyKey = input.idempotencyKey ?? `hse:${crypto.randomUUID()}`;
  // The twelve boxes of the client's own HSE screen. A database that has not been given
  // them yet still records the event, one signature down, with the boxes it does know.
  let result = await client.rpc("create_project_hse_event", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_day_report_id: reportId,
    p_event_type: input.type,
    p_title: input.title,
    p_description: input.description,
    p_severity: input.severity,
    p_immediate_measure: input.immediateMeasure,
    p_confidential: input.confidential,
    p_occurred_at: occurredAt,
    p_idempotency_key: idempotencyKey,
    p_location_node_id: input.locationNodeId || null,
    p_hse_category: input.category || null,
    p_issue_type: input.issueType || null,
    p_issue_category: input.issueCategory || null,
    p_immediate_actions: input.immediateActions ?? [],
    p_immediate_action_other: input.immediateActionOther || null,
    p_responsible_person: input.responsiblePerson || null,
    p_responsible_user_id: input.responsibleUserId || null,
    p_due_at: input.dueAt || null,
    p_root_cause: input.rootCause || null,
    p_corrective_action: input.correctiveAction || null,
    p_notes: input.notes || null,
    p_latitude: input.latitude ?? null,
    p_longitude: input.longitude ?? null,
    p_location_label: input.locationLabel || null,
  });
  // An older database knows the seven kinds it was written with, so a plain observation
  // and an "other" are filed as the observation they are.
  const fallbackType = input.type === "observation" || input.type === "other" ? "positive_observation" : input.type;
  if (rpcSignatureMissing(result.error, "create_project_hse_event")) result = await client.rpc("create_project_hse_event", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_day_report_id: reportId,
    p_event_type: fallbackType,
    p_title: input.title,
    p_description: input.description,
    p_severity: input.severity,
    p_immediate_measure: input.immediateMeasure,
    p_confidential: input.confidential,
    p_occurred_at: occurredAt,
    p_idempotency_key: idempotencyKey,
    p_location_node_id: input.locationNodeId || null,
    p_hse_category: input.category || null,
  });
  if (rpcSignatureMissing(result.error, "create_project_hse_event")) result = await client.rpc("create_project_hse_event", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_day_report_id: reportId,
    p_event_type: fallbackType,
    p_title: input.title,
    p_description: input.description,
    p_severity: input.severity,
    p_immediate_measure: input.immediateMeasure,
    p_confidential: input.confidential,
    p_occurred_at: occurredAt,
    p_idempotency_key: idempotencyKey,
    p_location_node_id: input.locationNodeId || null,
  });
  if (rpcSignatureMissing(result.error, "create_project_hse_event")) {
    result = await client.rpc("create_project_hse_event", {
      p_project_id: input.projectId,
      p_building_id: input.buildingId,
      p_day_report_id: reportId,
      p_event_type: fallbackType,
      p_title: input.title,
      p_description: input.description,
      p_severity: input.severity,
      p_immediate_measure: input.immediateMeasure,
      p_confidential: input.confidential,
      p_occurred_at: occurredAt,
      p_idempotency_key: idempotencyKey,
    });
  }
  fail(result.error);
  const created = { ...(result.data as HseEvent), location_node_id: (result.data as HseEvent).location_node_id ?? input.locationNodeId ?? null };
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "hse", recordId: created.id, buildingIds: input.buildingIds ?? [input.buildingId] });
  if (input.signatureImage && input.signedBy && input.signedAt) {
    const signatureResult = await client.from("hse_events").update({
      signed_by: input.signedBy,
      signed_at: input.signedAt,
      signature_image: input.signatureImage,
    }).eq("id", created.id);
    if (!schemaFeatureMissing(signatureResult.error, ["signed_by", "signed_at", "signature_image"])) fail(signatureResult.error);
  }
  await writeHseExtraFields(client, created.id, input.extra);
  return {
    ...created,
    ...(input.extra ?? {}),
    building_ids: input.buildingIds ?? [input.buildingId],
    signed_by: input.signedBy ?? null,
    signed_at: input.signedAt ?? null,
    signature_image: input.signatureImage ?? null,
  };
}

export async function createRegisterEntry(client: SupabaseClient, input: { projectId: string; buildingId: string | null; buildingIds?: string[]; locationNodeId?: string; reportId?: string | null; type: string; title: string; responsiblePartyId?: string; dueAt?: string | null; details: Record<string, unknown>; signedBy?: string; signedAt?: string; signatureImage?: string | null; idempotencyKey?: string; /** For a record that waited on the device. */ occurredAt?: string }) {
  const reportId = await ensureProjectDayReport(client, input.projectId, input.reportId);
  const result = await client.rpc("create_project_register_entry", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId || null,
    p_day_report_id: reportId,
    p_register_type: input.type,
    p_title: input.title,
    p_occurred_at: input.occurredAt ?? new Date().toISOString(),
    p_due_at: input.dueAt ? `${input.dueAt}T23:59:59-03:00` : null,
    p_responsible_party_id: input.responsiblePartyId || null,
    p_details: { ...input.details, location_node_id: input.locationNodeId || null },
    p_idempotency_key: input.idempotencyKey ?? `register:${crypto.randomUUID()}`,
  });
  fail(result.error);
  const created = result.data as RegisterEntry;
  const buildingIds = input.buildingIds ?? (input.buildingId ? [input.buildingId] : []);
  if (buildingIds.length) await setRecordBuildings(client, { projectId: input.projectId, recordType: "register_entry", recordId: created.id, buildingIds });
  if (input.signatureImage && input.signedBy && input.signedAt) {
    const signatureResult = await client.from("project_register_entries").update({
      signed_by: input.signedBy,
      signed_at: input.signedAt,
      signature_image: input.signatureImage,
    }).eq("id", created.id);
    if (!schemaFeatureMissing(signatureResult.error, ["signed_by", "signed_at", "signature_image"])) fail(signatureResult.error);
  }
  return {
    ...created,
    building_ids: buildingIds,
    signed_by: input.signedBy ?? null,
    signed_at: input.signedAt ?? null,
    signature_image: input.signatureImage ?? null,
  };
}

export async function updateInspectionRecord(client: SupabaseClient, input: {
  projectId: string;
  id: string;
  buildingId: string;
  buildingIds: string[];
  locationNodeId?: string;
  title: string;
}) {
  let result = await client.from("inspections").update({
    building_id: input.buildingId,
    location_node_id: input.locationNodeId || null,
    title: input.title.trim(),
  }).eq("id", input.id).select("id,building_id,location_node_id,template_id,inspection_number,title,status,planned_at,started_at,completed_at,signed_by,signed_at,signature_image").single();
  if (schemaFeatureMissing(result.error, ["signed_by", "signed_at", "signature_image"])) {
    result = await client.from("inspections").update({
      building_id: input.buildingId,
      location_node_id: input.locationNodeId || null,
      title: input.title.trim(),
    }).eq("id", input.id).select("id,building_id,location_node_id,template_id,inspection_number,title,status,planned_at,started_at,completed_at").single();
  }
  fail(result.error);
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "inspection", recordId: input.id, buildingIds: input.buildingIds });
  return { ...(result.data as Inspection), building_ids: input.buildingIds };
}

export async function updateFindingRecord(client: SupabaseClient, input: {
  projectId: string;
  id: string;
  buildingId: string;
  buildingIds: string[];
  locationNodeId?: string;
  title: string;
  description: string;
  severity: Finding["severity"];
  priority: Finding["priority"];
  responsiblePartyId?: string;
  assignedUserId?: string;
  dueAt?: string | null;
  issueManagement: Finding["issue_management"];
}) {
  const result = await client.from("findings").update({
    building_id: input.buildingId,
    location_node_id: input.locationNodeId || null,
    title: input.title.trim(),
    description: input.description.trim(),
    severity: input.severity,
    priority: input.priority,
    responsible_party_id: input.responsiblePartyId || null,
    assigned_user_id: input.assignedUserId || null,
    due_at: input.dueAt || null,
    issue_management: input.issueManagement,
  }).eq("id", input.id).select("id,building_id,location_node_id,finding_number,finding_type,title,description,severity,priority,status,responsible_party_id,assigned_user_id,due_at,cause,proposed_correction,final_measure,issue_management,verified_by,verified_at,created_at").single();
  fail(result.error);
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "finding", recordId: input.id, buildingIds: input.buildingIds });
  return { ...(result.data as Finding), building_ids: input.buildingIds };
}

export async function updateHseRecord(client: SupabaseClient, input: {
  projectId: string;
  id: string;
  buildingId: string;
  buildingIds: string[];
  locationNodeId?: string;
  type: string;
  category?: string;
  title: string;
  description: string;
  severity: HseEvent["severity"];
  confidential: boolean;
  immediateMeasure: string;
  issueType?: string;
  issueCategory?: string;
  immediateActions?: string[];
  immediateActionOther?: string;
  responsiblePerson?: string;
  responsibleUserId?: string;
  dueAt?: string | null;
  rootCause?: string;
  correctiveAction?: string;
  notes?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationLabel?: string;
  signature?: { name: string; signedAt: string; image: string } | null;
  extra?: HseExtraFields;
}) {
  const modernUpdate = {
    building_id: input.buildingId,
    location_node_id: input.locationNodeId || null,
    event_type: input.type,
    hse_category: input.category || null,
    title: input.title.trim(),
    description: input.description.trim(),
    severity: input.severity,
    confidential: input.confidential,
    immediate_measure: input.immediateMeasure || null,
    issue_type: input.issueType || null,
    issue_category: input.issueCategory || null,
    immediate_actions: input.immediateActions ?? [],
    immediate_action_other: input.immediateActionOther || null,
    responsible_person: input.responsiblePerson || null,
    responsible_user_id: input.responsibleUserId || null,
    due_at: input.dueAt || null,
    root_cause: input.rootCause || null,
    corrective_action: input.correctiveAction || null,
    notes: input.notes || null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    location_label: input.locationLabel || null,
    signed_by: input.signature?.name || null,
    signed_at: input.signature?.signedAt || null,
    signature_image: input.signature?.image || null,
  };
  let result = await client.from("hse_events").update(modernUpdate).eq("id", input.id).select("id,building_id,location_node_id,event_number,event_type,hse_category,title,description,severity,status,confidential,immediate_measure,occurred_at,issue_type,issue_category,immediate_actions,immediate_action_other,responsible_person,responsible_user_id,due_at,priority,root_cause,corrective_action,notes,latitude,longitude,location_label,signed_by,signed_at,signature_image").single();
  if (schemaFeatureMissing(result.error, ["signed_by", "signed_at", "signature_image"])) {
    const { signed_by: _signedBy, signed_at: _signedAt, signature_image: _signatureImage, ...withoutSignature } = modernUpdate;
    void _signedBy; void _signedAt; void _signatureImage;
    result = await client.from("hse_events").update(withoutSignature).eq("id", input.id).select("id,building_id,location_node_id,event_number,event_type,hse_category,title,description,severity,status,confidential,immediate_measure,occurred_at,issue_type,issue_category,immediate_actions,immediate_action_other,responsible_person,responsible_user_id,due_at,priority,root_cause,corrective_action,notes,latitude,longitude,location_label").single();
  }
  fail(result.error);
  await writeHseExtraFields(client, input.id, input.extra);
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "hse", recordId: input.id, buildingIds: input.buildingIds });
  return { ...(result.data as HseEvent), ...(input.extra ?? {}), building_ids: input.buildingIds };
}

export async function updateRegisterRecord(client: SupabaseClient, input: {
  projectId: string;
  id: string;
  buildingId: string | null;
  buildingIds: string[];
  locationNodeId?: string;
  title: string;
  dueAt?: string | null;
  details: Record<string, unknown>;
  signature?: { name: string; signedAt: string; image: string } | null;
  /** The version the edit started from; a record changed since then is not overwritten. */
  expectedVersion?: number;
}) {
  const modernUpdate = {
    building_id: input.buildingId,
    location_node_id: input.locationNodeId || null,
    title: input.title.trim(),
    // The end of the chosen day on site, as createRegisterEntry stores it.
    due_at: input.dueAt ? `${input.dueAt}T23:59:59-03:00` : null,
    details: { ...input.details, location_node_id: input.locationNodeId || null },
    signed_by: input.signature?.name || null,
    signed_at: input.signature?.signedAt || null,
    signature_image: input.signature?.image || null,
  };
  const sameVersion = <T extends { eq: (column: string, value: number) => T }>(query: T) => (input.expectedVersion === undefined ? query : query.eq("version", input.expectedVersion));
  let result = await sameVersion(client.from("project_register_entries").update(modernUpdate).eq("id", input.id)).select("id,building_id,location_node_id,register_type,entry_number,title,status,occurred_at,due_at,details,signed_by,signed_at,signature_image,version").single();
  if (schemaFeatureMissing(result.error, ["signed_by", "signed_at", "signature_image"])) {
    const { signed_by: _signedBy, signed_at: _signedAt, signature_image: _signatureImage, ...withoutSignature } = modernUpdate;
    void _signedBy; void _signedAt; void _signatureImage;
    result = await sameVersion(client.from("project_register_entries").update(withoutSignature).eq("id", input.id)).select("id,building_id,location_node_id,register_type,entry_number,title,status,occurred_at,due_at,details").single();
  }
  // Nothing matched the version we started from: somebody else saved or answered the record first.
  if (input.expectedVersion !== undefined && (result.error as { code?: string } | null)?.code === "PGRST116") throw new Error("This record was changed by someone else");
  fail(result.error);
  await setRecordBuildings(client, { projectId: input.projectId, recordType: "register_entry", recordId: input.id, buildingIds: input.buildingIds });
  return { ...(result.data as RegisterEntry), building_ids: input.buildingIds };
}

export async function withdrawWorkspaceRecord(
  client: SupabaseClient,
  kind: "inspection" | "finding" | "hse" | "register_entry",
  recordId: string,
  reason: string,
) {
  const explanation = reason.trim();
  if (explanation.length < 5) throw new Error("A withdrawal reason of at least five characters is required.");
  const table = kind === "inspection" ? "inspections"
    : kind === "finding" ? "findings"
      : kind === "hse" ? "hse_events"
        : "project_register_entries";
  let update: Record<string, unknown> = kind === "inspection"
    ? { status: "cancelled", cancellation_reason: explanation }
    : kind === "finding"
      ? { status: "cancelled", status_reason: explanation }
      : kind === "hse"
        ? { status: "cancelled", closed_at: new Date().toISOString(), closure_reason: explanation }
        : { status: "cancelled" };
  if (kind === "register_entry") {
    const current = await client.from("project_register_entries").select("details").eq("id", recordId).single();
    fail(current.error);
    const details = current.data?.details && typeof current.data.details === "object" ? current.data.details : {};
    update = { status: "cancelled", details: { ...details, withdrawal_reason: explanation, withdrawn_at: new Date().toISOString() } };
  }
  // The row is asked back: without the right the rules of the database match no row, which by itself is no error.
  const result = await client.from(table).update(update).eq("id", recordId).select("id").single();
  fail(result.error);
}

export async function respondToControlledDocument(client: SupabaseClient, entryId: string, response: {
  decision: string;
  comments: string;
  respondentName: string;
  respondentPosition: string;
  respondentCompany: string;
  /** The recipient's handwritten signature (PNG data URL); the database records who captured it and when. */
  signatureImage?: string | null;
}) {
  const result = await client.rpc("respond_to_controlled_project_document", {
    p_entry_id: entryId,
    p_response: {
      decision: response.decision,
      comments: response.comments.trim(),
      respondent_name: response.respondentName.trim(),
      respondent_position: response.respondentPosition.trim(),
      respondent_company: response.respondentCompany.trim(),
      ...(response.signatureImage ? { signature_image: response.signatureImage } : {}),
      response_date: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date()),
    },
    p_idempotency_key: `controlled-response:${crypto.randomUUID()}`,
  });
  fail(result.error);
  return result.data as RegisterEntry;
}

export async function recordFindingProgress(client: SupabaseClient, input: {
  findingId: string;
  progressPercent: number;
  disposition: "validated" | "to_be_corrected" | "alternative_solution";
  note: string;
}) {
  const result = await client.rpc("record_finding_progress", {
    p_finding_id: input.findingId,
    p_progress_percent: input.progressPercent,
    p_disposition: input.disposition,
    p_note: input.note.trim(),
    p_inspected_at: new Date().toISOString(),
    p_idempotency_key: `finding-progress:${crypto.randomUUID()}`,
  });
  fail(result.error);
  return result.data as FindingProgressUpdate;
}

export async function importProjectBoq(client: SupabaseClient, input: {
  projectId: string;
  buildingId: string;
  reportId?: string | null;
  items: Array<Record<string, unknown>>;
}) {
  const reportId = await ensureProjectDayReport(client, input.projectId, input.reportId);
  const result = await client.rpc("import_project_boq", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_day_report_id: reportId,
    p_items: input.items,
    p_idempotency_key: `boq-import:${crypto.randomUUID()}`,
  });
  fail(result.error);
  return Number(result.data ?? 0);
}

export async function recordBoqProgress(client: SupabaseClient, input: {
  registerEntryId: string;
  progressPercent: number;
  quantityCompleted?: number | null;
  note: string;
  recordedAt?: string;
}) {
  const result = await client.rpc("record_boq_progress", {
    p_register_entry_id: input.registerEntryId,
    p_progress_percent: input.progressPercent,
    p_quantity_completed: input.quantityCompleted ?? null,
    p_note: input.note.trim(),
    p_recorded_at: input.recordedAt || new Date().toISOString(),
  });
  if (!result.error) return result.data as BoqProgressUpdate;
  if (!rpcSignatureMissing(result.error, "record_boq_progress")) fail(result.error);

  const entryResult = await client.from("project_register_entries")
    .select("id,project_id,building_id,details")
    .eq("id", input.registerEntryId)
    .eq("register_type", "boq")
    .single();
  fail(entryResult.error);
  if (!entryResult.data) throw new Error("BOQ line not found.");
  const recordedAt = input.recordedAt || new Date().toISOString();
  const details = entryResult.data.details && typeof entryResult.data.details === "object"
    ? entryResult.data.details as Record<string, unknown>
    : {};
  const updateResult = await client.from("project_register_entries").update({
    details: {
      ...details,
      progress_percent: input.progressPercent,
      quantity_completed: input.quantityCompleted ?? null,
      progress_updated_at: recordedAt,
      progress_note: input.note.trim(),
    },
  }).eq("id", input.registerEntryId).select("id").single();
  fail(updateResult.error);
  return {
    id: `legacy-${input.registerEntryId}-${recordedAt}`,
    register_entry_id: input.registerEntryId,
    building_id: entryResult.data.building_id,
    progress_percent: input.progressPercent,
    quantity_completed: input.quantityCompleted ?? null,
    note: input.note.trim(),
    recorded_at: recordedAt,
    created_at: recordedAt,
  };
}

export async function reviewReport(client: SupabaseClient, reportId: string, decision: "approved" | "returned", comment: string) {
  const result = await client.rpc("review_day_report", { p_day_report_id: reportId, p_decision: decision, p_comment: comment, p_idempotency_key: `review:${crypto.randomUUID()}` });
  fail(result.error);
  return result.data;
}

export async function signReport(client: SupabaseClient, reportId: string, role: string, name: string, declaration: string, signatureImage?: string | null) {
  let result = await client.rpc("sign_report_version", {
    p_day_report_id: reportId,
    p_signer_role: role,
    p_signer_name: name,
    p_declaration: declaration,
    p_legal_level: "contract_pending",
    p_signature_image: signatureImage || null,
  });
  // A database that has not been given the written signature yet still has to be able to
  // record the declaration; the signature then simply is not stored with it.
  if (rpcSignatureMissing(result.error, "sign_report_version")) {
    result = await client.rpc("sign_report_version", { p_day_report_id: reportId, p_signer_role: role, p_signer_name: name, p_declaration: declaration, p_legal_level: "contract_pending" });
  }
  fail(result.error);
  return result.data;
}

export async function recordDistribution(client: SupabaseClient, reportId: string, name: string, address: string, channel: string) {
  const result = await client.rpc("record_report_distribution", { p_day_report_id: reportId, p_recipient_name: name, p_recipient_address: address, p_channel: channel, p_delivery_confirmed: false });
  fail(result.error);
  return result.data;
}

export async function startRevision(client: SupabaseClient, reportId: string, reason: string) {
  const result = await client.rpc("start_report_revision", { p_day_report_id: reportId, p_reason: reason });
  fail(result.error);
  return result.data;
}

export async function createChecklist(client: SupabaseClient, input: { organizationId: string; projectId: string; module: string; code: string; name: string; prompts: string[] }) {
  const result = await client.rpc("create_project_checklist", {
    p_project_id: input.projectId,
    p_module: input.module,
    p_code: input.code,
    p_name: input.name,
    p_prompts: input.prompts,
  });
  fail(result.error);
  if (!result.data) throw new Error("De checklist kon niet worden aangemaakt.");
  return (result.data as ChecklistTemplate).id;
}

export async function uploadChecklist(client: SupabaseClient, input: { projectId: string; module: string; code: string; name: string; items: Record<string, unknown>[] }) {
  const result = await client.rpc("upload_project_checklist", {
    p_project_id: input.projectId,
    p_module: input.module,
    p_code: input.code,
    p_name: input.name,
    p_items: input.items,
  });
  fail(result.error);
  if (!result.data) throw new Error("De checklist kon niet worden geüpload.");
  return result.data as ChecklistTemplate;
}

export async function installChecklistLibraryTemplate(client: SupabaseClient, projectId: string, libraryCode: string) {
  const result = await client.rpc("install_checklist_library_template", {
    p_project_id: projectId,
    p_library_code: libraryCode,
  });
  if (!result.error) return result.data as ChecklistTemplate;

  const legacyPrompts = legacyAnchorPrompts(libraryCode);
  if (!legacyPrompts) {
    fail(result.error);
  }
  const builtIn = anchorChecklistLibrary.find((item) => item.code === libraryCode);
  if (!builtIn || !legacyPrompts) {
    throw new Error(result.error.message);
  }
  const fallback = await client.rpc("create_project_checklist", {
    p_project_id: projectId,
    p_module: builtIn.module,
    p_code: builtIn.code,
    p_name: builtIn.name,
    p_prompts: legacyPrompts,
  });
  fail(fallback.error);
  return fallback.data as ChecklistTemplate;
}

export async function saveProjectSettings(client: SupabaseClient, settings: ProjectSettings, update: Partial<ProjectSettings>) {
  // Only what differs from the row on screen: a rule somebody else changed in the meantime stays.
  const changes = Object.fromEntries(Object.entries(update).filter(([key, value]) => settingsKey(value) !== settingsKey(settings[key as keyof ProjectSettings])));
  if (!Object.keys(changes).length) return settings;
  const result = await client.from("project_settings").update(changes).eq("id", settings.id).select("*").single();
  if (!result.error) return result.data as ProjectSettings;
  if (!schemaFeatureMissing(result.error, [
    "project_settings", "configuration_status", "default_shift_start", "default_shift_end",
    "disciplines", "finding_deadlines", "report_sections", "default_units",
    "required_location_depth", "report_header", "report_footer",
  ])) fail(result.error);

  const legacyKeys: Array<keyof ProjectSettings> = [
    "report_prefix",
    "default_language",
    "max_file_size_mb",
    "notification_lead_hours",
    "email_notifications_enabled",
    "push_notifications_enabled",
    "retention_days",
    "modules",
    "signing_workflow",
  ];
  const legacyUpdate: Record<string, unknown> = {};
  legacyKeys.forEach((key) => {
    if (key in update) legacyUpdate[key] = update[key];
  });
  const compatibility = {
    ...legacySettingsCompatibility(settings.branding),
    ...update,
  };
  delete compatibility.branding;
  legacyUpdate.branding = {
    ...settings.branding,
    ...(update.branding ?? {}),
    client_configuration_compatibility: compatibility,
  };

  const legacyResult = await client.from("project_settings")
    .update(legacyUpdate)
    .eq("id", settings.id)
    .select("id,project_id,report_prefix,default_language,max_file_size_mb,notification_lead_hours,email_notifications_enabled,push_notifications_enabled,retention_days,branding,modules,signing_workflow")
    .single();
  fail(legacyResult.error);
  return {
    ...settings,
    ...update,
    ...legacyResult.data,
  } as ProjectSettings;
}

export async function createLocationNode(client: SupabaseClient, input: { organizationId: string; projectId: string; buildingId: string; parentId?: string; type: string; code: string; name: string; description?: string }) {
  const userResult = await client.auth.getUser();
  fail(userResult.error);
  if (!userResult.data.user) throw new Error("Je sessie is verlopen.");
  const result = await client.from("location_nodes").insert({
    organization_id: input.organizationId,
    project_id: input.projectId,
    building_id: input.buildingId,
    parent_id: input.parentId || null,
    node_type: input.type,
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    description: input.description?.trim() || null,
    created_by: userResult.data.user.id,
  });
  fail(result.error);
}

export async function updateProductionReadiness(
  client: SupabaseClient,
  itemId: string,
  status: ProductionReadinessItem["status"],
  evidence: string,
) {
  const result = await client.rpc("update_production_readiness_item", {
    p_item_id: itemId,
    p_status: status,
    p_evidence: evidence,
  });
  fail(result.error);
  return result.data as ProductionReadinessItem;
}

export async function createVisualCapture(client: SupabaseClient, input: {
  projectId: string;
  buildingId: string;
  locationNodeId?: string;
  dayReportId?: string | null;
  fileId: string;
  captureType: VisualCapture["capture_type"];
  title: string;
  description?: string;
  locationLabel: string;
  tourName?: string;
  tourOrder?: number | null;
  stackId?: string | null;
  capturedAt?: string;
  /** Specification fields asked at capture time (photo purpose …). */
  spec?: Record<string, unknown> | null;
}) {
  const result = await client.rpc("create_visual_capture", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_location_node_id: input.locationNodeId || null,
    p_day_report_id: input.dayReportId || null,
    p_file_id: input.fileId,
    p_capture_type: input.captureType,
    p_title: input.title,
    p_description: input.description || null,
    p_location_label: input.locationLabel,
    p_tour_name: input.tourName || null,
    p_tour_order: input.tourOrder ?? null,
    p_captured_at: input.capturedAt || new Date().toISOString(),
  });
  fail(result.error);
  const capture = result.data as VisualCapture;
  if (input.stackId && capture?.id) {
    // Signed-in users may only read visual_captures; the stack is set through its function.
    const stackResult = await client.rpc("set_visual_capture_stack", { p_capture_id: capture.id, p_stack_id: input.stackId });
    // A database without 202610310001 keeps the photo and loses only the grouping, as before.
    if (!schemaFeatureMissing(stackResult.error, ["set_visual_capture_stack"])) fail(stackResult.error);
  }
  if (input.spec && Object.keys(input.spec).length && capture?.id) {
    // The purpose chosen when the photo was taken; the photo itself is kept when this fails.
    const specResult = await client.rpc("set_visual_capture_spec", { p_capture_id: capture.id, p_spec: input.spec });
    if (!specResult.error) return { ...capture, spec: input.spec, stack_id: input.stackId || capture.stack_id || null };
  }
  return { ...capture, stack_id: input.stackId || capture.stack_id || null };
}

export async function updateVisualCaptureDetails(client: SupabaseClient, captureId: string, input: {
  title: string;
  description: string;
}) {
  const result = await client.rpc("update_visual_capture_details", {
    p_capture_id: captureId,
    p_title: input.title.trim(),
    p_description: input.description.trim(),
  });
  fail(result.error);
}

export async function updateVisualCaptureSpec(client: SupabaseClient, captureId: string, spec: Record<string, unknown>) {
  const result = await client.rpc("set_visual_capture_spec", { p_capture_id: captureId, p_spec: spec });
  fail(result.error);
}

export async function updateVisualCaptureStack(client: SupabaseClient, captureId: string, input: {
  stackId: string;
  buildingId: string;
  title: string;
  description: string;
  capturedAt: string;
}) {
  const result = await client.rpc("set_visual_capture_stack", {
    p_capture_id: captureId,
    p_stack_id: input.stackId,
    p_building_id: input.buildingId || null,
    p_title: input.title.trim(),
    p_description: input.description.trim(),
    p_captured_at: input.capturedAt,
  });
  fail(result.error);
}

export async function createVisualAnnotationFinding(client: SupabaseClient, input: {
  captureId: string;
  coordinateMode: VisualAnnotation["coordinate_mode"];
  xRatio?: number | null;
  yRatio?: number | null;
  yaw?: number | null;
  pitch?: number | null;
  findingType: Finding["finding_type"];
  title: string;
  description: string;
  severity: Finding["severity"];
  responsiblePartyId?: string;
  /** Building the marker belongs to; may differ from the building the photo was filed under. */
  buildingId?: string;
  /** Every building the finding covers; one image can show more than one. */
  buildingIds?: string[];
  /** Needed only to associate those buildings with the finding the marker creates. */
  projectId?: string;
  disposition?: "validated" | "to_be_corrected" | "alternative_solution";
  /** The handwritten signature under the finding this marker creates. */
  signedBy?: string;
  signedAt?: string;
  signatureImage?: string | null;
}) {
  const result = await client.rpc("create_visual_annotation_finding", {
    p_capture_id: input.captureId,
    p_coordinate_mode: input.coordinateMode,
    p_x_ratio: input.xRatio ?? null,
    p_y_ratio: input.yRatio ?? null,
    p_yaw: input.yaw ?? null,
    p_pitch: input.pitch ?? null,
    p_finding_type: input.findingType,
    p_title: input.title,
    p_description: input.description,
    p_severity: input.severity,
    p_responsible_party_id: input.responsiblePartyId || null,
    p_idempotency_key: `visual-annotation:${crypto.randomUUID()}`,
    p_building_id: input.buildingId || null,
    p_disposition: input.disposition || "to_be_corrected",
  });
  fail(result.error);
  const annotation = result.data as VisualAnnotation;
  let signatureStored = true;
  // The routine files the finding under one building. The association list is what makes
  // the same numbered record visible under every building the marker covers.
  if (input.projectId && input.buildingIds?.length && annotation?.finding_id) {
    await setRecordBuildings(client, {
      projectId: input.projectId,
      recordType: "finding",
      recordId: annotation.finding_id,
      buildingIds: input.buildingIds,
    }).catch(() => undefined);
  }
  // The routine that creates the marker and its finding predates signing, and it stores
  // the finding's signature in issue_management like every other finding does. Writing it
  // here keeps a marker-born issue signed the same way a typed one is, without changing a
  // routine that other screens depend on.
  if (input.signedBy && annotation?.finding_id) {
    const current = await client.from("findings").select("issue_management").eq("id", annotation.finding_id).maybeSingle();
    if (!schemaFeatureMissing(current.error, ["issue_management"])) {
      fail(current.error);
      const existing = (current.data?.issue_management ?? {}) as Record<string, unknown>;
      const signed = await client.from("findings").update({
        issue_management: {
          ...existing,
          signed_by: input.signedBy.trim(),
          signed_at: input.signedAt || new Date().toISOString(),
          signature_image: input.signatureImage || null,
        },
      }).eq("id", annotation.finding_id).select("id");
      if (!schemaFeatureMissing(signed.error, ["issue_management"])) {
        fail(signed.error);
        // Whoever may create an issue may not always change it. The marker and the issue stand, so this is told, not thrown: a retry would file both twice.
        signatureStored = Boolean(signed.data?.length);
      }
    }
  }
  return { ...annotation, signatureStored };
}

export async function linkVisualAnnotationToFinding(client: SupabaseClient, input: {
  captureId: string;
  findingId: string;
  coordinateMode: VisualAnnotation["coordinate_mode"];
  xRatio?: number | null;
  yRatio?: number | null;
  yaw?: number | null;
  pitch?: number | null;
  description: string;
}) {
  const result = await client.rpc("create_visual_annotation_for_finding", {
    p_capture_id: input.captureId,
    p_finding_id: input.findingId,
    p_coordinate_mode: input.coordinateMode,
    p_x_ratio: input.xRatio ?? null,
    p_y_ratio: input.yRatio ?? null,
    p_yaw: input.yaw ?? null,
    p_pitch: input.pitch ?? null,
    p_description: input.description,
    p_idempotency_key: `visual-existing-finding:${crypto.randomUUID()}`,
  });
  fail(result.error);
  return result.data as VisualAnnotation;
}

export async function createDrawingPin(client: SupabaseClient, input: {
  drawingFileId: string;
  pageNumber: number;
  xRatio: number;
  yRatio: number;
  linkedRecordType: DrawingPin["linked_record_type"];
  linkedRecordId: string;
  note?: string;
  idempotencyKey?: string;
}) {
  const result = await client.rpc("create_drawing_pin", {
    p_drawing_file_id: input.drawingFileId,
    p_page_number: input.pageNumber,
    p_x_ratio: input.xRatio,
    p_y_ratio: input.yRatio,
    p_linked_record_type: input.linkedRecordType,
    p_linked_record_id: input.linkedRecordId,
    p_note: input.note || null,
    p_idempotency_key: input.idempotencyKey ?? `drawing-pin:${crypto.randomUUID()}`,
  });
  fail(result.error);
  return result.data as DrawingPin;
}

/**
 * V5-03 · Form Steps & Location L3/L4: a form record keeps one active pin, on the drawing revision that was chosen.
 * The same spot again changes nothing (a retry or a second save); a new spot on the same page moves the pin; another
 * drawing, page or "no pin" voids the old one, so its history stays.
 */
export async function saveRecordDrawingPin(client: SupabaseClient, input: {
  recordType: "observation" | "inspection" | "register_entry" | "hse_event";
  recordId: string;
  location: { fileId: string; pageNumber: number; xRatio: number; yRatio: number; area?: Array<[number, number]> } | null;
  pins: DrawingPin[];
}) {
  const active = input.pins.filter((pin) => pin.linked_record_type === input.recordType && pin.linked_record_id === input.recordId && pin.status === "active");
  const location = input.location;
  const same = location ? active.find((pin) => pin.drawing_file_id === location.fileId && pin.page_number === location.pageNumber) : undefined;
  for (const pin of active) {
    if (pin === same) continue;
    await voidDrawingPin(client, { pinId: pin.id, reason: location ? "The record was placed on another drawing or page" : "The pin was removed from the record" });
  }
  if (!location) return null;
  const area = location.area?.length && location.area.length >= 3 ? location.area : null;
  const sameArea = (pin: DrawingPin) => JSON.stringify(pin.area_points ?? null) === JSON.stringify(area);
  // G02: the area is stored with the pin; its centre is the pin (set by the database from the corners).
  const withArea = async (pin: DrawingPin) => (sameArea(pin) ? pin : setDrawingPinArea(client, { pinId: pin.id, points: area }));
  if (same) {
    if (Math.abs(same.x_ratio - location.xRatio) < 1e-6 && Math.abs(same.y_ratio - location.yRatio) < 1e-6 && sameArea(same)) return same;
    if (area) return withArea(same);
    // First without its old area: the database keeps an area whole on the page, which would hold the pin back.
    await withArea(same);
    return moveDrawingPin(client, { pinId: same.id, xRatio: location.xRatio, yRatio: location.yRatio });
  }
  const created = await createDrawingPin(client, {
    drawingFileId: location.fileId,
    pageNumber: location.pageNumber,
    xRatio: location.xRatio,
    yRatio: location.yRatio,
    linkedRecordType: input.recordType,
    linkedRecordId: input.recordId,
    idempotencyKey: `record-pin:${input.recordType}:${input.recordId}:${location.fileId}:${location.pageNumber}:${location.xRatio.toFixed(6)}:${location.yRatio.toFixed(6)}`.slice(0, 200),
  });
  return area ? withArea(created) : created;
}

/** G02: gives a pin its area (or none); the database checks the corners and puts the pin at their centre. */
export async function setDrawingPinArea(client: SupabaseClient, input: { pinId: string; points: Array<[number, number]> | null }) {
  const result = await client.rpc("set_drawing_pin_area", { p_pin_id: input.pinId, p_points: input.points });
  fail(result.error);
  return result.data as DrawingPin;
}

/** The location a record's active pin gives back to its form (Form Steps & Location L4). */
export function recordPinLocation(pins: DrawingPin[], files: FileRecord[], recordType: DrawingPin["linked_record_type"], recordId: string) {
  const pin = pins.find((item) => item.linked_record_type === recordType && item.linked_record_id === recordId && item.status === "active");
  if (!pin) return null;
  const file = files.find((item) => item.id === pin.drawing_file_id);
  return { fileId: pin.drawing_file_id, fileName: file?.original_name ?? pin.linked_record_number, pageNumber: pin.page_number, xRatio: Number(pin.x_ratio), yRatio: Number(pin.y_ratio), ...(pin.area_points?.length ? { area: pin.area_points } : {}) };
}

/** An area drawn with the pin moves along in the same database step (202612240016). */
export async function moveDrawingPin(client: SupabaseClient, input: { pinId: string; xRatio: number; yRatio: number }) {
  const result = await client.rpc("move_drawing_pin", {
    p_pin_id: input.pinId,
    p_x_ratio: input.xRatio,
    p_y_ratio: input.yRatio,
  });
  fail(result.error);
  return result.data as DrawingPin;
}

export async function voidDrawingPin(client: SupabaseClient, input: { pinId: string; reason: string }) {
  const result = await client.rpc("void_drawing_pin", { p_pin_id: input.pinId, p_reason: input.reason });
  fail(result.error);
  return result.data as DrawingPin;
}

export async function createDrawingMarkup(client: SupabaseClient, input: {
  drawingFileId: string;
  pageNumber: number;
  markupType: DrawingMarkup["markup_type"];
  geometry: DrawingMarkup["geometry"];
  color: string;
  strokeWidth: number;
  textContent?: string;
}) {
  const result = await client.rpc("create_drawing_markup", {
    p_drawing_file_id: input.drawingFileId,
    p_page_number: input.pageNumber,
    p_markup_type: input.markupType,
    p_geometry: input.geometry,
    p_color: input.color,
    p_stroke_width: input.strokeWidth,
    p_text_content: input.textContent || null,
    p_idempotency_key: `drawing-markup:${crypto.randomUUID()}`,
  });
  fail(result.error);
  return result.data as DrawingMarkup;
}

export async function voidDrawingMarkup(client: SupabaseClient, markupId: string, reason: string) {
  const result = await client.rpc("void_drawing_markup", {
    p_markup_id: markupId,
    p_reason: reason,
  });
  fail(result.error);
  return result.data as DrawingMarkup;
}

export async function buildPeriodReportSnapshot(
  client: SupabaseClient,
  projectId: string,
  startDate: string,
  endDate: string,
) {
  let result = await client.rpc("build_client_period_report_snapshot", {
    p_project_id: projectId,
    p_start_date: startDate,
    p_end_date: endDate,
  });
  if (rpcSignatureMissing(result.error, "build_client_period_report_snapshot")) {
    result = await client.rpc("build_period_report_snapshot", {
      p_project_id: projectId,
      p_start_date: startDate,
      p_end_date: endDate,
    });
  }
  fail(result.error);
  return result.data as PeriodReportSnapshot;
}

export async function createProjectParty(client: SupabaseClient, input: { organizationId: string; projectId: string; code: string; name: string; type: string }) {
  const userResult = await client.auth.getUser();
  fail(userResult.error);
  if (!userResult.data.user) throw new Error("Je sessie is verlopen.");
  const result = await client.from("parties").insert({
    organization_id: input.organizationId,
    project_id: input.projectId,
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    party_type: input.type,
    created_by: userResult.data.user.id,
  });
  fail(result.error);
}

async function sha256Hex(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("");
}

/**
 * A backup the user asks for by hand, verified the same way the nightly one is: the export
 * is checksummed in the browser and that checksum is written back, so a file that arrives
 * damaged can be told apart from one that was never complete.
 *
 * The scope is the client's choice. One project is what a supervisor wants before a
 * handover; the whole organization is what an administrator wants before a migration, and
 * it is the only export that also carries the members, roles and settings around a project.
 */
export async function downloadManualBackup(client: SupabaseClient, organizationId: string, projectId: string | null) {
  const rateLimit = await client.rpc("consume_security_rate_limit", { p_action_code: "manual_backup", p_max_requests: 5, p_window_minutes: 60 });
  fail(rateLimit.error);
  if (rateLimit.data !== true) throw new Error("Too many backup downloads. Try again in an hour");
  const result = await client.rpc("create_manual_backup_export", { p_organization_id: organizationId, p_project_id: projectId, p_idempotency_key: `manual:${crypto.randomUUID()}` });
  fail(result.error);
  const manifest = result.data as Record<string, unknown>;
  const text = JSON.stringify(manifest, null, 2);
  const bytes = new TextEncoder().encode(text);
  const sha256 = await sha256Hex(bytes);
  const verified = await client.rpc("verify_manual_backup_export", { p_backup_run_id: manifest.backup_run_id, p_sha256: sha256, p_size_bytes: bytes.byteLength });
  fail(verified.error);
  downloadBlob(new Blob([text], { type: "application/json" }), `codeco-${projectId ? "project" : "organisation"}-backup-${todayOnSite()}.json`);
  return {
    manifest,
    sha256,
    size: bytes.byteLength,
    scope: projectId ? "project" as const : "organization" as const,
    recordCounts: (manifest.record_counts ?? {}) as Record<string, number>,
  };
}

export async function validateBackupDryRun(client: SupabaseClient, file: File) {
  const rateLimit = await client.rpc("consume_security_rate_limit", { p_action_code: "restore_dry_run", p_max_requests: 10, p_window_minutes: 60 });
  fail(rateLimit.error);
  if (rateLimit.data !== true) throw new Error("Too many restore tests. Try again later");
  const manifest = JSON.parse(await file.text()) as Record<string, unknown>;
  const result = await client.rpc("dry_run_backup_restore", { p_manifest: manifest });
  fail(result.error);
  return result.data as BackupRun;
}

/** The project's people (members and company staff) by name, for the specification's pickers. */
export async function loadProjectPeople(client: SupabaseClient, projectId: string) {
  const result = await client.rpc("list_project_people", { p_project_id: projectId });
  // A database without the function (or offline) offers no register; pickers then accept a typed name.
  if (result.error) return [] as Array<{ id: string; name: string; role: string }>;
  return ((result.data ?? []) as Array<{ user_id: string; display_name: string; role_name: string | null }>).map((row) => ({ id: row.user_id, name: row.display_name, role: row.role_name ?? "" }));
}

/** One linked action record per follow-up row (owner and due date each), linked to its source. */
export async function createRecordFollowUpAction(client: SupabaseClient, input: {
  projectId: string;
  sourceType: "hse" | "meeting" | "registration" | "finding";
  sourceId: string;
  buildingId: string | null;
  ownerUserId?: string | null;
  ownerPartyId?: string | null;
  title: string;
  description: string;
  dueDate: string;
  idempotencyKey: string;
}) {
  const result = await client.rpc("create_record_follow_up_action", {
    p_project_id: input.projectId,
    p_source_type: input.sourceType,
    p_source_id: input.sourceId,
    p_building_id: input.buildingId,
    p_owner_party_id: input.ownerPartyId || null,
    p_owner_user_id: input.ownerUserId || null,
    p_title: input.title.slice(0, 240),
    p_description: input.description.slice(0, 4000),
    p_due_at: input.dueDate ? new Date(`${input.dueDate}T17:00:00-03:00`).toISOString() : null,
    p_idempotency_key: input.idempotencyKey,
  });
  if (result.error) throw new Error(result.error.message);
  return result.data as { id: string; action_number: string };
}

/** Lessons approved for sharing in any project of the organisation (workbook: across projects). */
export async function loadSharedLessons(client: SupabaseClient, organizationId: string) {
  const result = await client.rpc("list_shared_lessons", { p_organization_id: organizationId });
  if (result.error) return [];
  return (result.data ?? []) as Array<{ entry_id: string; project_id: string; project_name: string; project_code: string; entry_number: string; title: string; occurred_at: string; details: Record<string, unknown> }>;
}

/**
 * Saves the keys one settings section owns (Workflows & lists, Document settings) on top of what is stored now. The
 * version catches a save of somebody else between the reading and the writing; the newer row is then read again.
 * `seen` is what the section opened with: with it, only the values changed since then are written.
 */
export async function saveSpecConfiguration(client: SupabaseClient, projectId: string, patch: Partial<SpecConfiguration>, seen?: Partial<SpecConfiguration>) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await client.from("project_settings").select("id,version,spec_configuration").eq("project_id", projectId).maybeSingle();
    fail(current.error);
    if (!current.data) throw new Error("This project has no settings yet. Ask the CODECO administrator");
    const saved = await client.from("project_settings")
      .update({ spec_configuration: mergeSpecConfiguration(current.data.spec_configuration as SpecConfiguration | null, patch, seen) })
      .eq("id", current.data.id).eq("version", current.data.version).select("id").maybeSingle();
    fail(saved.error);
    if (saved.data) return;
  }
  throw new Error("Nothing was saved. Changing this needs the right to set up the project");
}

/** The specification fields of an inspection (discipline, inspected work, contractor witness). */
export async function updateInspectionSpec(client: SupabaseClient, inspectionId: string, spec: Record<string, unknown>) {
  const result = await client.from("inspections").update({ spec }).eq("id", inspectionId).select("id").single();
  fail(result.error);
}
