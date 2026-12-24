/**
 * Rapportsjablonen v1.2: the one server-side report selection. The API route (user's own rights), the scheduled delivery
 * (recipient's rights) and the publication all call buildServerReport, so preview, Word, PDF, Excel/ZIP and schedule use
 * the same records, filters, calculations and text.
 *
 * Authorisation: every read goes through the Supabase client it is given. The API passes the requesting user's client
 * (RLS + build_client_period_report_snapshot), the scheduler passes the recipient's snapshot (scheduled_report_snapshot).
 * Scope (drafts, other projects, restricted incident details) is applied before any KPI, text, image or export.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildReportModel } from "./model.mjs";
import { libraryFor } from "./sentences.mjs";
import { reportTypeById } from "./report-types.mjs";
import { prepareReportAssets } from "./assets.mjs";
import { renderWordAndPdf } from "./convert.mjs";
import { renderReportDocx } from "./docx.mjs";
import { buildDataPackage } from "./data-package.mjs";
import { filterPeriodSnapshot } from "../../forms/spec-facets.ts";
import { scopeReportSnapshot } from "../report-scope.mjs";
import { specForms } from "../../forms/spec-forms.ts";
import { addDays, projectDayOf } from "./format.mjs";
import { pageAll } from "../../supabase/page-all.mjs";

/**
 * The first day the snapshot reads: the project start (open items, days since LTI, previous period) and at least two
 * months before the period, but never more than the 367 days the database allows up to the period end. Without the
 * last bound a project without a start date (400 days back) or one older than a year gave no report at all.
 */
export function reportHistoryStart(projectStart, periodStart, end) {
  const wanted = [projectStart || addDays(end, -400), addDays(periodStart || end, -62)].sort()[0];
  const floor = addDays(end, -366);
  return wanted < floor ? floor : wanted;
}

const fail = (result) => { if (result?.error) throw Object.assign(new Error(result.error.message), { code: result.error.code }); return result?.data; };

/** The project's library: the approved start set with the project's current own versions (§6.1, A11). */
export async function loadSentenceLibrary(client, projectId, language = "en") {
  const base = libraryFor(language);
  const own = fail(await client.from("report_sentence_variants").select("code,letter,language,text,active,revision").eq("project_id", projectId).is("superseded_at", null).eq("language", language === "nl" ? "nl" : "en"));
  const version = fail(await client.rpc("report_sentence_library_version", { p_project_id: projectId })) ?? 0;
  if (!own?.length) return { ...base, version };
  const codes = base.codes.map((entry) => {
    const variants = new Map(entry.variants.map((variant) => [variant.letter, { ...variant }]));
    for (const row of own.filter((item) => item.code === entry.code)) variants.set(row.letter, { letter: row.letter, text: row.text, active: row.active, revision: row.revision });
    return { ...entry, variants: [...variants.values()].sort((left, right) => left.letter.localeCompare(right.letter)) };
  });
  return { ...base, codes, version };
}

/** The choices of the previous issued report of the same type (§6.3 middel 2). */
export async function previousChoices(client, projectId, reportType, periodStart) {
  const rows = fail(await client.from("report_issues").select("sentence_choices,period_start").eq("project_id", projectId).eq("report_type", reportType).in("status", ["issued", "superseded"]).lt("period_start", periodStart).order("period_start", { ascending: false }).order("version", { ascending: false }).limit(1));
  return rows?.[0]?.sentence_choices ?? {};
}

export async function defaultLogo() {
  return readFile(join(process.cwd(), "public", "codeco-logo-pdf.png")).catch(() => null);
}

/** Restricted incident details (people, injury) leave the snapshot when the reader may not manage HSE (B3, R7). */
export function withoutRestrictedIncidentDetails(snapshot) {
  const sensitive = ["people_involved", "injury_classification", "injury_nature", "body_part", "witnesses", "injury_followup"];
  return {
    ...snapshot,
    hse_events: (snapshot.hse_events ?? []).map((event) => ({ ...event, injury_details: null, spec: Object.fromEntries(Object.entries(event.spec ?? {}).filter(([key]) => !sensitive.includes(key))) })),
  };
}

/** Applies the builder's filters (§2: building/zone and level, discipline, contractor, status, priority) to a snapshot. */
export function applyReportFilters(snapshot, filters = {}) {
  const { building, level, contractor, state, ...facets } = filters ?? {};
  const faceted = filterPeriodSnapshot(snapshot, facets);
  return scopeReportSnapshot(faceted, { building, level, contractor, state: state ?? "all" });
}

/**
 * Reads everything a report needs with the given client and builds the model.
 * @param {import("@supabase/supabase-js").SupabaseClient} client
 * @param {{ projectId: string, type: string, period?: { start: string, end: string }, recordId?: string, options?: Record<string, any>, now?: Date, appUrl?: string, snapshot?: Record<string, any>, canSeeRestricted?: boolean, permissions?: string[], publishing?: boolean }} request
 */
export async function buildServerReport(client, request) {
  const type = reportTypeById(request.type);
  if (!type) throw new Error("REPORT_TYPE_UNKNOWN");
  const now = request.now ?? new Date();
  // G10: "today" is the project day (America/Paramaribo), the same as the model's issue date and cut-off.
  const today = projectDayOf(now.toISOString());
  const project = fail(await client.from("projects").select("id,code,name,client_name,start_date,organization_id").eq("id", request.projectId).maybeSingle());
  if (!project) throw new Error("REPORT_PROJECT_NOT_AVAILABLE");
  const settingsRow = fail(await client.from("project_settings").select("report_template_settings,report_header,report_footer").eq("project_id", request.projectId).maybeSingle());
  const settings = projectReportSettings(settingsRow);
  const parties = fail(await client.from("parties").select("id,name,party_type,active").eq("project_id", request.projectId)) ?? [];

  // History window: from the project start (open items, days since LTI, previous period), never later than a year back.
  const end = type.record ? today : request.period.end;
  const historyStart = reportHistoryStart(project.start_date, request.period?.start ?? end, end);
  let snapshot = request.snapshot;
  if (!snapshot) {
    let result = await client.rpc("build_client_period_report_snapshot", { p_project_id: request.projectId, p_start_date: historyStart, p_end_date: end });
    if (result.error && /build_client_period_report_snapshot/.test(result.error.message)) result = await client.rpc("build_period_report_snapshot", { p_project_id: request.projectId, p_start_date: historyStart, p_end_date: end });
    snapshot = fail(result);
  }
  const permissions = request.permissions ?? (await projectPermissions(client, request.projectId));
  const canSeeRestricted = request.canSeeRestricted ?? permissions.includes("hse.manage");
  if (!canSeeRestricted) snapshot = withoutRestrictedIncidentDetails(snapshot);
  snapshot = applyReportFilters({ ...snapshot, project: { ...(snapshot.project ?? {}), id: project.id } }, request.options?.filters);

  const recordIds = [...(snapshot.findings ?? []), ...(snapshot.hse_events ?? []), ...(snapshot.inspections ?? []), ...(snapshot.register_entries ?? [])].map((row) => row.id);
  const signoffs = new Map();
  for (let index = 0; index < recordIds.length; index += 200) {
    const rows = fail(await pageAll((from, to) => client.from("record_signoff_events").select("id,record_id,record_kind,action,actor_name,actor_role,actor_organization,signature_image,comments,return_reason,submitted_version,created_at,sequence_number,stage_role,details").eq("project_id", request.projectId).in("record_id", recordIds.slice(index, index + 200)).order("sequence_number").order("id").range(from, to))) ?? [];
    for (const row of rows) signoffs.set(row.record_id, [...(signoffs.get(row.record_id) ?? []), row]);
  }
  const language = request.options?.language ?? settings.language ?? "en";
  const library = await loadSentenceLibrary(client, request.projectId, language);
  // O-2: drawing pins of the per-record report's record; O-3: the project's document register (both under RLS).
  const pins = new Map();
  const drawingFiles = new Map();
  if (type.record) {
    const rows = fail(await pageAll((from, to) => client.from("drawing_pins").select("id,drawing_file_id,page_number,x_ratio,y_ratio,note,linked_record_id,status").eq("project_id", request.projectId).neq("status", "void").order("id").range(from, to))) ?? [];
    const fileIds = [...new Set(rows.map((row) => row.drawing_file_id))];
    const files = fileIds.length ? fail(await client.from("files").select("id,original_name,mime_type,storage_provider,storage_object_key,document_code").in("id", fileIds)) ?? [] : [];
    for (const file of files) drawingFiles.set(file.id, file);
    for (const row of rows) {
      if (!drawingFiles.has(row.drawing_file_id)) continue;
      const file = drawingFiles.get(row.drawing_file_id);
      pins.set(row.linked_record_id, [...(pins.get(row.linked_record_id) ?? []), { id: row.id, fileId: row.drawing_file_id, page: row.page_number ?? 1, x: row.x_ratio, y: row.y_ratio, note: row.note ?? "", drawingName: file.document_code || file.original_name }]);
    }
  }
  let documents = [];
  if (type.id === "documents") {
    const docs = fail(await pageAll((from, to) => client.from("project_documents").select("id,document_number,title,discipline,current_revision_id").eq("project_id", request.projectId).order("document_number").order("id").range(from, to))) ?? [];
    const revisionIds = docs.map((doc) => doc.current_revision_id).filter(Boolean);
    const revisions = [];
    for (let index = 0; index < revisionIds.length; index += 200) revisions.push(...(fail(await client.from("project_document_revisions").select("id,revision,review_status,uploaded_at,issue_date").in("id", revisionIds.slice(index, index + 200))) ?? []));
    const byId = new Map(revisions.map((revision) => [revision.id, revision]));
    documents = docs.map((doc) => { const current = byId.get(doc.current_revision_id) ?? {}; return { number: doc.document_number, title: doc.title, discipline: doc.discipline, revision: current.revision, reviewStatus: current.review_status, received: String(current.uploaded_at ?? current.issue_date ?? "").slice(0, 10) }; })
      .filter((doc) => !request.period || !doc.received || doc.received <= request.period.end);
  }
  // B3: names in reports published to the Client Portal are anonymised unless the Project Admin switched it off.
  const options = { ...(request.options ?? {}), ...(request.publishing && settings.anonymizeOnPublish !== false ? { anonymize: true } : {}) };
  // §12.2 Privacy: with "anonymise names" the project's people register is known to the anonymiser, so a member's name
  // in free text (remarks, comments, captions) is replaced as well.
  if (options.anonymize && !options.people) {
    const people = await client.rpc("list_project_people", { p_project_id: request.projectId });
    options.people = people.error ? [] : (people.data ?? []).map((row) => ({ name: row.display_name, role: row.role_name ?? "" }));
  }
  const periodStart = type.record ? "" : request.period.start;
  const choices = options.previousChoices ?? (type.record ? {} : await previousChoices(client, request.projectId, type.id, periodStart));
  const model = buildReportModel({
    type: type.id,
    project: { id: project.id, name: project.name, code: project.code, client: project.client_name ?? parties.find((party) => party.party_type === "client")?.name, contractors: parties.filter((party) => party.active && party.party_type === "contractor").map((party) => party.name), startDate: project.start_date },
    period: request.period, recordId: request.recordId, snapshot, signoffs, settings, pins, documents, appUrl: request.appUrl ?? process.env.NEXT_PUBLIC_SITE_URL ?? "", formFields: specForms,
    options: { ...options, library, previousChoices: choices, generatedAt: options.generatedAt ?? now.toISOString(), language },
  });
  // The photo files of exactly the photos the report shows, read with the caller's rights (the snapshot lists captures,
  // not always their file rows).
  const photoIds = [...new Set(model.sections.flatMap((section) => section.blocks.filter((block) => block.kind === "photos").flatMap((block) => block.photos.map((photo) => photo.fileId))).filter(Boolean))];
  const photoFiles = new Map((snapshot.files ?? []).map((file) => [String(file.id), file]));
  const missingIds = photoIds.filter((id) => !photoFiles.has(id));
  for (let index = 0; index < missingIds.length; index += 200) {
    const rows = fail(await client.from("files").select("id,original_name,mime_type,storage_provider,storage_object_key,status").in("id", missingIds.slice(index, index + 200)).eq("status", "available")) ?? [];
    for (const row of rows) photoFiles.set(String(row.id), row);
  }
  return { model, snapshot, signoffs, settings, project, library, permissions, drawingFiles, photoFiles, anonymized: Boolean(options.anonymize) };
}

/** The report settings with the header and footer of the project rules; a company line set for the reports goes first. */
export function projectReportSettings(row) {
  const settings = row?.report_template_settings ?? {};
  return { ...settings, headerText: row?.report_header ?? "", companyLine: settings.companyLine || row?.report_footer || "" };
}

/** The caller's permission codes on the project (public.my_project_permissions). */
export async function projectPermissions(client, projectId) {
  const result = await client.rpc("my_project_permissions", { p_project_id: projectId });
  if (result.error) return [];
  const data = result.data;
  return Array.isArray(data) ? data.map((item) => (typeof item === "string" ? item : item.permission_code ?? item.permission ?? item.code)).filter(Boolean) : [];
}

/** Photo loader with the caller's rights: only files that came back in the authorised snapshot can be read. */
export function photoLoader(snapshot, readFileBytes, photoFiles) {
  const allowed = photoFiles ?? new Map((snapshot.files ?? []).map((file) => [String(file.id), file]));
  return async (photo) => {
    const file = allowed.get(String(photo.fileId));
    if (!file || !readFileBytes) return null;
    return readFileBytes(file);
  };
}

/**
 * Word + PDF of a built report (the PDF converted from exactly that Word file).
 * @param {any} built
 * @param {{ readFileBytes?: (file: any) => Promise<Uint8Array | null>, env?: Record<string, string | undefined> }} [options]
 */
export async function renderServerReport(built, { readFileBytes, env = process.env } = {}) {
  const assets = await serverReportAssets(built, readFileBytes, env);
  const started = Date.now();
  const { docx, pdf } = await renderWordAndPdf(built.model, assets, { env });
  return { docx, pdf, assets, ms: Date.now() - started };
}

/**
 * Only the Word file, for when the PDF service is down; Word fills in the page numbers of a table of contents itself.
 * @param {any} built
 * @param {any} [options]
 */
export async function renderServerWord(built, { readFileBytes, env = process.env } = {}) {
  return renderReportDocx(built.model, await serverReportAssets(built, readFileBytes, env));
}

async function serverReportAssets(built, readFileBytes, env) {
  const logo = built.settings.logo ?? (await defaultLogo());
  const loadDrawing = async (block) => { const file = built.drawingFiles?.get(block.fileId); if (!file || !readFileBytes) return null; const bytes = await readFileBytes(file); return bytes ? { bytes, mime: file.mime_type } : null; };
  return prepareReportAssets(built.model, { logo, loadPhoto: photoLoader(built.snapshot, readFileBytes, built.photoFiles), loadDrawing, font: env.REPORT_FONT_FAMILY || "Gadugi" });
}

/**
 * The §12.2 ZIP: report_rule_based.docx is the report without own text.
 * @param {any} built
 * @param {{ readFileBytes?: (file: any) => Promise<Uint8Array | null>, anonymize?: boolean, includePhotos?: boolean }} [options]
 */
export async function renderServerDataPackage(built, { readFileBytes, anonymize = false, includePhotos = true } = {}) {
  const ruleBased = { ...built.model, ownText: { executiveSummary: null, narrative: null } };
  const logo = built.settings.logo ?? (await defaultLogo());
  const assets = await prepareReportAssets(ruleBased, { logo, loadPhoto: photoLoader(built.snapshot, readFileBytes, built.photoFiles) });
  const docx = await renderReportDocx(ruleBased, assets);
  return buildDataPackage(built.model, { docx, signoffs: built.signoffs, anonymize, includePhotos, loadPhoto: photoLoader(built.snapshot, readFileBytes, built.photoFiles) });
}

/** Stable key of a report for versions: type + period or record + the options that change the content. */
export function reportKey(model) {
  return [model.type.id, model.meta.record?.id ?? `${model.meta.period.start}_${model.meta.period.end}`].join(":");
}
