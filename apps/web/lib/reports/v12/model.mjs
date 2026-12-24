/**
 * Rapportsjablonen v1.2: one canonical report model. Preview, Word, PDF (converted from that Word file), the Excel/ZIP
 * data package and scheduled delivery all render this model, so sections, numbers, text, photos and signatures are the
 * same in every format (R3, A2, A15).
 *
 * Input is the server-authorised snapshot (normalize.mjs drops drafts first) plus the report options of §2.
 */
import { withReportLanguage, projectDayOf, addDays, dayDifference, daysBetween, formatAmount, formatCount, formatDate, formatDateTime, formatDecimal, formatMoney, formatPercent, formatQuantity, isoWeek, isoWeekLabel, missing, monthName, reportFileName } from "./format.mjs";
import { selectRecords, sectionSelected, selectedForms } from "./form-selection.mjs";
import { normalizeSnapshot, inspectionOutcome } from "./normalize.mjs";
import { computeKpis, previousPeriod, delayDays, utilityOf, isCustomsDelay, approvedStatuses, monthWeeks, approvedAmount, approvedDays_ } from "./kpis.mjs";
import { periodFacts } from "./facts.mjs";
import { ruleBasedSummary, defaultThresholds, renderSentence, libraryFor } from "./sentences.mjs";
import { signoffProfiles } from "../../forms/signoff.ts";
import { reportTypeById } from "./report-types.mjs";
import { settlePlurals } from "../../plural.mjs";

export const modelSchemaVersion = "codeco.report-model.v1";
export const companyLine = "CODECO Construction Designers & Consultants N.V. · Paramaribo, Suriname";

// ---------------------------------------------------------------- blocks
const p = (text, extra = {}) => ({ kind: "p", text: String(text ?? ""), ...extra });
const empty = (text) => ({ kind: "empty", text });
const kv = (rows) => ({ kind: "kv", rows: rows.map(([label, value]) => [label, value === undefined || value === null || value === "" ? missing : value]) });
const table = (columns, rows, extra = {}) => ({ kind: "table", columns, rows, ...extra });
const quote = (text, recordId, link) => ({ kind: "quote", text, recordId, link });
const heading = (text) => ({ kind: "subheading", text });
const status = (text) => ({ text, status: statusTone(text) });
// G07: every record a section prints by its ID is remembered, so the data package exports exactly those records.
const linkCell = (record, ctx) => {
  if (ctx.shown && ctx.section) (ctx.shown[ctx.section] ??= new Map()).set(record.id, record);
  return { text: record.recordId, link: recordLink(ctx, record) };
};

/** §4.3 status label colours: green = Closed/Pass, orange = Open/In progress, red = Overdue/Fail/Critical. */
export function statusTone(value) {
  const text = String(value ?? "");
  if (/^(Closed|Pass|Accepted|Approved|Implemented|Completed|Effective|Inspected - Accepted)/i.test(text)) return "green";
  if (/(Overdue|Fail|Critical|Rejected|Re-inspection|Not Effective)/i.test(text)) return "red";
  if (/(Open|Progress|Pending|Assigned|Submitted|On Hold|Returned)/i.test(text)) return "orange";
  return "";
}

/**
 * G09: a link in the report opens the record itself in the app: the project, the module of its form and the record
 * (screen-url.mjs: ?project=&nav=&tab=&record=). The app opens it after sign-in and under the reader's own rights.
 */
const recordTabs = { issue: "findings", ncr: "ncr", inspection: "inspections", hse: "hse", hse_incident: "hse", photo: "files", workforce: "workforce" };
export function recordScreenPath(projectId, record) {
  if (!projectId || !record?.id) return "";
  const query = new URLSearchParams({ project: projectId });
  if (record.form === "action") query.set("nav", "acties");
  else { query.set("nav", "project"); query.set("tab", recordTabs[record.form] ?? "registers"); }
  query.set("record", String(record.id));
  return `/supervisie?${query}`;
}
const recordLink = (ctx, record) => (ctx.appUrl && record?.id ? `${ctx.appUrl}${recordScreenPath(ctx.project.id, record)}` : "");
const val = (value) => (Array.isArray(value) ? value.join(", ") : value === null || value === undefined || value === "" ? missing : String(value));
const inRange = (day, start, end) => Boolean(day) && day >= start && day <= end;

// ---------------------------------------------------------------- anonymisation (§12.2 Privacy, B3)
/** Replaces person names by role + number; company names stay. Person fields are those holding a "user:" reference. */
/**
 * §12.2 Privacy / B3: the role a person is named by when names are anonymised ("Supervisor 1", "Contractor 2",
 * "Worker 1"). Company names are never replaced.
 */
export function anonRole(role) {
  const text = String(role ?? "").replace(/\(.*?\)/g, "").split(",")[0].trim();
  if (!text) return "Person";
  if (/project\s*manager/i.test(text)) return "Project Manager";
  if (/hse/i.test(text)) return "HSE Officer";
  if (/contractor|responsible party|supplier/i.test(text)) return "Contractor";
  if (/supervis/i.test(text)) return "Supervisor";
  if (/client/i.test(text)) return "Client";
  if (/witness/i.test(text)) return "Witness";
  if (/worker/i.test(text)) return "Worker";
  return "Person";
}

/**
 * Replaces person names by role + number; company names stay. One anonymiser per report: the model primes it with
 * every signer and person field, and hands its table to the data package (seed), so Word, PDF, JSON, Excel and the
 * photo index name the same person the same way.
 */
export function makeAnonymiser(enabled, seed = []) {
  const map = new Map();
  const counters = new Map();
  const remember = (key, label) => {
    map.set(key, label);
    const match = /^(.*) (\d+)$/.exec(label);
    if (match) counters.set(match[1], Math.max(counters.get(match[1]) ?? 0, Number(match[2])));
  };
  for (const [key, label] of seed ?? []) remember(key, label);
  return {
    enabled,
    name(name, role = "Person") {
      if (!enabled || !name) return name;
      const key = String(name).trim().toLowerCase();
      if (!key) return name;
      if (!map.has(key)) { const next = (counters.get(role) ?? 0) + 1; counters.set(role, next); map.set(key, `${role} ${next}`); }
      return map.get(key);
    },
    text(value) {
      if (!enabled || !value) return value;
      let out = String(value);
      // Longest names first, whole words only, so "P. Manager" is not half-replaced by "Manager".
      for (const [key, replacement] of [...map].sort((left, right) => right[0].length - left[0].length)) {
        if (key.length < 3) continue;
        out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), replacement);
      }
      return out;
    },
    alias(name, label) { if (enabled && name && label) { const key = String(name).trim().toLowerCase(); if (!map.has(key)) map.set(key, label); } },
    entries: () => [...map],
  };
}
const personRoleOf = { people_involved: "Person", witnesses: "Witness", person_involved: "Person", responsible_person: "Person", action_owner: "Person", issued_to: "Person", acknowledged_by: "Person", verified_by: "Person", agreed_by: "Person", originator: "Person", approved_by: "Person" };

/** A spec value as printed; names of persons (a "user:" ref or a people list) pass the anonymiser. */
function specValue(spec, key, ctx) {
  const value = spec[key];
  if (value === null || value === undefined || value === "") return missing;
  if (Array.isArray(value) && value.length && typeof value[0] === "object") {
    return value.map((item) => Object.entries(item).filter(([name]) => !/(_ref|row_id|_id)$/.test(name)).map(([name, inner]) => `${name}: ${name === "name" || name === "person" || name === "owner" ? ctx.anon.name(String(inner), "Person") : inner}`).join(", ")).join("; ");
  }
  const ref = String(spec[`${key}_ref`] ?? "");
  if (ctx.anon.enabled && (ref.startsWith("user:") || key in personRoleOf && !ref.startsWith("party:"))) {
    if (Array.isArray(value)) return value.map((item) => ctx.anon.name(String(item), personRoleOf[key] ?? "Person")).join(", ");
    if (key === "people_involved" || key === "witnesses") return String(value).split(/[;\n]/).map((item) => item.trim()).filter(Boolean).map((item) => ctx.anon.name(item, personRoleOf[key])).join("; ");
    return ctx.anon.name(String(value), personRoleOf[key] ?? "Person");
  }
  return val(value);
}

/** Registers every person a report can name (signers, prepared/issued by, person fields) before any text is made. */
function primeAnonymiser(anon, { records, signoffs, options }) {
  const events = [...(signoffs?.values?.() ?? [])].flat().sort((left, right) => String(left.created_at ?? "").localeCompare(String(right.created_at ?? "")) || Number(left.sequence_number ?? 0) - Number(right.sequence_number ?? 0));
  for (const who of [options.preparedBy, options.issuedBy]) if (who?.name) anon.name(who.name, anonRole(who.role || "Supervisor"));
  for (const event of events) if (event.actor_name) anon.name(event.actor_name, anonRole(event.actor_role || event.stage_role));
  // The project's people register (members and company staff): their names are found in free text too.
  for (const person of options.people ?? []) if (person?.name) anon.name(String(person.name), anonRole(person.role));
  for (const record of Object.values(records).flat()) {
    const spec = record.spec ?? {};
    for (const [key, value] of Object.entries(spec)) {
      if (value === null || value === undefined || value === "" || key.endsWith("_ref")) continue;
      const ref = String(spec[`${key}_ref`] ?? "");
      if (Array.isArray(value) && value.length && typeof value[0] === "object") {
        for (const row of value) for (const [name, inner] of Object.entries(row ?? {})) if (["name", "person", "owner"].includes(name) && inner) anon.name(String(inner), "Person");
        continue;
      }
      if (!(ref.startsWith("user:") || (key in personRoleOf && !ref.startsWith("party:")))) continue;
      const items = Array.isArray(value) ? value.map(String) : ["people_involved", "witnesses"].includes(key) ? String(value).split(/[;\n]/) : [String(value)];
      for (const item of items.map((entry) => entry.trim()).filter(Boolean)) {
        const label = anon.name(item, personRoleOf[key] ?? "Person");
        // "J. Pinas (labourer)": the bare name gets the same label, so it is also replaced in free text.
        const bare = item.replace(/\s*\(.*?\)\s*$/, "").trim();
        if (bare && bare !== item) anon.alias(bare, label);
      }
    }
  }
}
const actorName = (event, ctx) => (event?.actor_name ? ctx.anon.name(event.actor_name, anonRole(event.actor_role || event.stage_role)) : "");

// ---------------------------------------------------------------- literal text (§6.3 middel 4)
function remarkQuotes(records, ctx) {
  return records.filter((record) => record.remarks).map((record) => quote(ctx.anon.text(record.remarks), record.recordId, recordLink(ctx, record)));
}
function descriptionQuotes(records, ctx, predicate) {
  return records.filter(predicate).filter((record) => record.description).map((record) => quote(ctx.anon.text(record.description.slice(0, 300)), record.recordId, recordLink(ctx, record)));
}
const isSevere = (record) => (record.form === "issue" && ["Critical", "High"].includes(record.priority)) || (record.form === "ncr" && ["Major", "Critical"].includes(record.severity)) || record.form === "hse_incident";

// ---------------------------------------------------------------- photos (§3 Foto's, §7)
function selectPhotos(ctx, sourceRecords) {
  const limit = ctx.photoLimit;
  if (ctx.options.photoMode === "none" || limit.mode === "none" || limit.total === 0) return { photos: [], skipped: 0 };
  // A chosen maximum of 0 means no photos per record (the builder's and the template's setting alike).
  const requested = ctx.options.maxPhotosPerRecord == null ? NaN : Number(ctx.options.maxPhotosPerRecord);
  const perRecord = Number.isFinite(requested) ? Math.min(Math.max(0, requested), limit.perRecord || 50) : limit.perRecord || 50;
  if (perRecord === 0) return { photos: [], skipped: 0 };
  const candidates = [];
  const counts = new Map();
  const perDayBuilding = new Map();
  for (const photo of sourceRecords) {
    const owner = photo.sourceRecordId || photo.recordId;
    const used = counts.get(owner) ?? 0;
    if (used >= perRecord) continue;
    if (limit.perDayPerBuilding && !ctx.options.photoSelection) {
      const key = `${photo.day}|${photo.building}`;
      const n = perDayBuilding.get(key) ?? 0;
      if (n >= Number(ctx.options.photosPerDayPerBuilding ?? limit.perDayPerBuilding)) continue;
      perDayBuilding.set(key, n + 1);
    }
    if (ctx.options.photoSelection && !ctx.options.photoSelection.includes(photo.id)) continue;
    counts.set(owner, used + 1);
    candidates.push(photo);
  }
  const total = Math.min(Number(ctx.options.maxPhotos ?? limit.total) || limit.total, limit.total);
  const chosen = candidates.slice(0, total);
  return {
    skipped: candidates.length - chosen.length,
    photos: chosen.map((photo, index) => ({
      number: index + 1, id: photo.id, fileId: photo.fileId, recordId: photo.sourceRecordId || photo.recordId, photoRecordId: photo.recordId,
      takenAt: photo.capturedAt, takenAtLabel: formatDateTime(photo.capturedAt), location: photo.location || missing, caption: ctx.anon.text(photo.caption) || "",
      link: recordLink(ctx, photo), file: photo.file,
    })),
  };
}
const photoBlock = (selection, mode) => (selection.photos.length ? { kind: "photos", layout: mode, photos: selection.photos, skipped: selection.skipped } : null);

// ---------------------------------------------------------------- signatures (§8)
/**
 * The signature boxes of a report. The supervisor signs as Prepared by / Inspected by / Raised by; there is no reviewer;
 * a CO is approved by the Project Manager (Supervision); there is no client signature. A box without a signature shows
 * "Pending – <role>".
 */
function signatureBox(label, role, signer) {
  if (signer && signer.name && signer.signedAt) {
    return { label, role, name: signer.name, position: signer.role ?? role, company: signer.company ?? "", at: formatDateTime(signer.signedAt), image: signer.image ?? null, pending: false };
  }
  return { label, role, name: signer?.name ?? "", position: signer?.role ?? role, company: signer?.company ?? "", at: "", image: null, pending: true, pendingText: `Pending – ${role}` };
}
/** The sign-off events of exactly the record version printed (§8 Na wijziging). */
function eventsFor(ctx, record) {
  const events = (ctx.signoffs?.get?.(record.id) ?? []).slice().sort((left, right) => Number(left.sequence_number ?? 0) - Number(right.sequence_number ?? 0));
  return events.filter((event) => {
    const submitted = event.submitted_version;
    const version = submitted && typeof submitted === "object" ? Number(submitted.version ?? submitted.record_version ?? 0) : 0;
    return !version || version <= record.version;
  });
}
const signerFromEvent = (event, ctx) => (event ? { name: actorName(event, ctx), role: event.actor_role || event.stage_role || "", company: event.actor_organization || "", signedAt: event.created_at, image: event.signature_image || null } : null);
function signoffLogTable(events, ctx) {
  if (!events.length) return null;
  return table(["#", "Action", "Name", "Role", "Company", "Date/time", "Comment"], events.map((event, index) => [
    String(index + 1), String(event.action ?? "").replace(/_/g, " "), actorName(event, ctx) || missing, event.actor_role || event.stage_role || missing,
    event.actor_organization || missing, formatDateTime(event.created_at), ctx.anon.text(event.comments || event.return_reason || "") || missing,
  ]), { widths: [5, 14, 18, 15, 16, 14, 18] });
}
/** Contractor responses allowed by the Sign-off Workflow sheet (R4): acknowledge, respond, resubmit, witness. */
const contractorActions = new Set(["acknowledge", "respond", "resubmit", "witness", "contractor_response"]);

/**
 * §8 / R4 (O-16): the Sign-off Workflow profile of each form (lib/forms/signoff.ts, the approved Excel v5.0 sheet, also
 * the database's stage table). A contractor (or responsible party) appears in a report only with an action that one of
 * the profile's contractor stages allows — never on Works Ongoing, Works Completed, Workforce or Change Order.
 */
export const formSignoffProfile = {
  works_ongoing: "WO-DAILY", works_completed: "WC-COMPLETION", workforce: "WF-ATTENDANCE", delay_report: "PDR-REVIEW", issue: "ISSUE-CLOSEOUT",
  hse: "HSE-OBSERVATION", delivery: "MAT-RECEIPT", inspection: "INSPECTION-WITNESS", technical_instruction: "TECH-INSTRUCTION",
  change_order: "CHANGE-APPROVAL", ncr: "NCR-CORRECTIVE", agreement: "AGREEMENT-ACK", lessons_learned: "LESSON-REVIEW", hse_incident: "HSE-INCIDENT",
};
const contractorRoles = new Set(["Contractor", "Responsible party", "Party"]);
export function contractorActionsAllowed(form) {
  const profile = signoffProfiles[formSignoffProfile[form]];
  if (!profile) return new Set();
  return new Set(profile.stages.filter((stage) => contractorRoles.has(stage.role?.en)).flatMap((stage) => stage.actions));
}

// ---------------------------------------------------------------- the model
/**
 * @param {{
 *   type: string, project: { id: string, name: string, code?: string, client?: string, contractors?: string[], startDate?: string },
 *   period?: { start: string, end: string }, recordId?: string, snapshot: Record<string, any>,
 *   signoffs?: Map<string, any[]>, settings?: Record<string, any>, options?: Record<string, any>, appUrl?: string,
 * }} input
 */
export function buildReportModel(input) {
  return withReportLanguage(input.options?.language ?? input.settings?.language ?? "en", () => buildModel(input));
}

function buildModel(input) {
  const type = reportTypeById(input.type);
  if (!type) throw new Error(`Unknown report type ${input.type}`);
  const settings = input.settings ?? {};
  const options = input.options ?? {};
  const language = options.language === "nl" ? "nl" : "en";
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const { records: allRecords, names } = normalizeSnapshot(input.snapshot);
  const anon = makeAnonymiser(Boolean(options.anonymize));
  if (anon.enabled) {
    primeAnonymiser(anon, { records: allRecords, signoffs: input.signoffs, options });
    // G04: a known person named in a location or title (e.g. a photo's location label) becomes role + number in every output.
    for (const item of Object.values(allRecords).flat()) {
      item.location = anon.text(item.location);
      item.title = anon.text(item.title);
      item.spec = Object.fromEntries(Object.entries(item.spec ?? {}).map(([key, value]) => [key, /location|title/.test(key) && typeof value === "string" ? anon.text(value) : value]));
    }
  }
  const thresholds = { ...defaultThresholds, ...(settings.thresholds ?? {}) };

  let record = null;
  if (type.record) {
    const pool = type.form === "any" ? Object.values(allRecords).flat() : allRecords[type.form] ?? [];
    record = pool.find((item) => item.id === input.recordId || item.recordId === input.recordId) ?? null;
    if (!record) throw new Error("REPORT_RECORD_NOT_AVAILABLE");
  }
  // G07: the builder's form selection shapes a period report in every output (a per-record report is its record).
  const formSelection = type.record ? null : selectedForms(options.forms);
  const records = selectRecords(allRecords, formSelection, record?.id);
  const period = type.record ? { start: record.day, end: record.day } : input.period;
  if (!period?.start || !period?.end) throw new Error("REPORT_PERIOD_REQUIRED");
  // G10: the issue date, cut-off and "today" are the project day (SRT), not the UTC date of the generation time.
  const today = projectDayOf(generatedAt);
  const cutoff = options.cutoff ?? (period.end < today ? period.end : today);
  const kpis = computeKpis(records, { start: period.start, end: period.end, cutoff, holidays: settings.holidays ?? [], projectStart: input.project.startDate ?? "", weatherAggregation: settings.weatherAggregation });
  const prevRange = previousPeriod(type.id === "monthly" ? "monthly" : "other", period.start, period.end);
  const previous = computeKpis(records, { start: prevRange.start, end: prevRange.end, cutoff: prevRange.end, holidays: settings.holidays ?? [], projectStart: input.project.startDate ?? "", weatherAggregation: settings.weatherAggregation });
  const ctx = {
    type, records, names, kpis, previous, period, cutoff, record, options, settings, language, anon, thresholds,
    project: input.project, appUrl: input.appUrl ?? "", signoffs: input.signoffs ?? new Map(), formFields: input.formFields ?? {},
    pins: input.pins ?? new Map(), documents: formSelection && !formSelection.has("document") ? [] : input.documents ?? options.documents ?? [],
    photoLimit: { ...type.photoLimit, ...(settings.photoLimits?.[type.id] ?? {}) },
  };

  // Sections enabled, in source order, numbered consecutively (WB-03).
  // G07: an explicit list is the selection, also when it is empty (only the sign-off then); no list means every section.
  const enabled = new Set(Array.isArray(options.sections) ? options.sections : type.sections.map((section) => section.id));
  const visible = type.sections.filter((section) => (enabled.has(section.id) && sectionSelected(section.id, formSelection)) || section.id === "signature");
  const numbers = new Map(visible.map((section, index) => [section.id, index + 1]));
  ctx.numbers = numbers;

  // Rule-based summary (§6) — computed before the sections so section_ref can point to a real number.
  const cutoffLabel = `${formatDate(cutoff)} ${cutoff === today ? formatDateTime(generatedAt).slice(11) : "23:59"}`;
  const { facts, values } = type.record ? recordFacts(ctx) : periodFacts({ type: type.plan, kpis, previous, project: input.project, period, cutoffLabel, language, settings });
  values.section_ref = String(numbers.get(type.id === "daily" ? "issues_hse" : "hse") ?? numbers.get("issues_hse") ?? missing);
  const summary = ruleBasedSummary({
    type: type.plan, facts, values, library: options.library ?? libraryFor(language), thresholds, language,
    key: { projectId: input.project.id, reportType: type.id, periodStart: period.start },
    previousChoices: options.previousChoices ?? {}, remark: String(options.remarks?.summary ?? "").slice(0, 1000),
  });

  ctx.shown = {};
  const sections = visible.map((section) => {
    ctx.section = section.id;
    const blocks = (builders[type.id]?.[section.id] ?? builders.common[section.id] ?? (() => []))(ctx, summary).filter(Boolean);
    const hasContent = blocks.some((block) => block.kind !== "remark");
    const nl = language === "nl" ? dutchSection[section.id] : null;
    const out = { id: section.id, number: numbers.get(section.id), title: nl?.[0] ?? section.title, landscape: Boolean(section.landscape), blocks: hasContent || !section.empty ? blocks : [empty(nl?.[1] ?? section.empty)] };
    const remark = String(options.remarks?.[section.id] ?? "").slice(0, 1000);
    if (remark.trim() && section.id !== "summary") out.blocks.push({ kind: "remark", text: remark });
    return out;
  });
  ctx.section = null;

  const ownSummary = cleanOwnText(options.ownText?.executiveSummary);
  const ownNarrative = cleanOwnText(options.ownText?.narrative);
  const version = Number(options.version) || 1;
  const recordReport = Boolean(type.record);
  const periodLabel = type.period === "week" ? `Week ${isoWeek(period.start).week} (${formatDate(period.start)} – ${formatDate(period.end)})`
    : type.period === "month" ? monthName(period.start, language)
      : period.start === period.end ? formatDate(period.start) : `${formatDate(period.start)} – ${formatDate(period.end)}`;
  // §3 Bestandsnaam: CDC-2026-014_CO-0012_v2 — the record ID without the repeated project code.
  const projectPrefix = `${input.project.code ?? ""}-`;
  const shortRecordId = recordReport ? (input.project.code && record.recordId.startsWith(projectPrefix) ? record.recordId.slice(projectPrefix.length) : record.recordId) : "";
  const periodForFile = recordReport ? shortRecordId : type.period === "week" ? isoWeekLabel(period.start) : type.period === "month" ? period.start.slice(0, 7) : period.start === period.end ? period.start : `${period.start}_${period.end}`;

  return {
    schema: modelSchemaVersion,
    type: { id: type.id, label: type.label, slug: type.slug, source: type.source, record: recordReport, cover: type.cover, toc: type.toc, targetMb: type.targetMb },
    meta: {
      project: { id: input.project.id, name: input.project.name, code: input.project.code ?? "", client: input.project.client ?? missing, contractors: input.project.contractors?.length ? input.project.contractors : [missing] },
      period: { ...period, label: periodLabel }, record: record ? { id: record.id, recordId: record.recordId, form: record.form, title: record.title, status: record.status, version: record.version, link: recordLink(ctx, record) } : null,
      reportNumber: type.id === "daily" ? `DSR-${period.start.replace(/-/g, "")}` : recordReport ? record.recordId : "",
      title: recordReport ? `${type.label} ${record.recordId}` : type.label,
      headerRight: [input.project.name, recordReport ? `${type.label}` : type.label, recordReport ? record.recordId : periodLabel].join(" · "),
      version, issueDate: options.issueDate ?? today, generatedAt, generatedLabel: formatDateTime(generatedAt), cutoff, cutoffLabel: formatDate(cutoff),
      filters: describeFilters(options.filters), language,
      preparedBy: options.preparedBy?.name ? { ...options.preparedBy, name: anon.name(options.preparedBy.name, anonRole(options.preparedBy.role || "Supervisor")) } : null,
      issuedBy: settings.pmIssuedBy && options.issuedBy?.name ? { ...options.issuedBy, name: anon.name(options.issuedBy.name, anonRole(options.issuedBy.role || "Project Manager")) } : null,
      anonymized: anon.enabled,
      weekday: values.weekday, companyLine: settings.companyLine || companyLine, companyExtra: settings.companyDetails ?? [],
      fileName: (extension) => reportFileName({ projectCode: input.project.code || "PROJECT", typeSlug: type.slug, periodOrRecord: periodForFile, recordReport, version, extension }),
      fileStem: reportFileName({ projectCode: input.project.code || "PROJECT", typeSlug: type.slug, periodOrRecord: periodForFile, recordReport, version, extension: "x" }).slice(0, -2),
    },
    branding: { logo: settings.logo ?? null, colors: { ...brandColors, ...(settings.colors ?? {}) } },
    summary: { sentences: summary.sentences, ruleBasedText: summary.sentences.map((sentence) => sentence.text).join(" "), choices: summary.choices, libraryVersion: summary.libraryVersion, considered: summary.considered, keyFigures: keyFigures(ctx) },
    ownText: { executiveSummary: ownSummary, narrative: ownNarrative },
    sections,
    kpis: kpiExport(kpis, language), kpisPrevious: kpiExport(previous, language),
    facts, values,
    fx: settings.fx?.rate && settings.fx?.date ? { rate: Number(settings.fx.rate), date: settings.fx.date, from: settings.fx.from ?? "USD", to: settings.fx.to ?? "SRD" } : null,
    records: recordsForExport(ctx),
    sectionRecords: Object.fromEntries(Object.entries(ctx.shown).map(([id, shown]) => [id, [...shown.values()]])),
    documents: ctx.documents,
    anonymisation: anon.enabled ? anon.entries() : [],
  };
}

/** B1 optional Dutch report: section headings and the fixed empty-section sentence (§4.3). Field names stay Excel v5.0. */
const geen = (items) => `Geen ${items} vastgelegd in deze periode.`;
const dutchSection = {
  summary: ["Samenvatting", null], weather: ["Weer en werktijd", geen("weergegevens")], workforce: ["Bezetting", geen("bezetting")],
  works_ongoing: ["Werk in uitvoering", geen("werk in uitvoering")], works_completed: ["Afgerond werk", geen("afgerond werk")], materials: ["Materialen", geen("materiaalleveringen")],
  inspections: ["Inspecties", geen("inspecties")], issues_hse: ["Issues, HSE en incidenten", geen("issues, HSE-observaties of incidenten")],
  instructions: ["Instructies, NCR's, CO's, afspraken", geen("instructies, NCR's, change orders of afspraken")], delays: ["Vertragingen", geen("vertragingen")],
  photos: ["Foto's", geen("foto's")], actions: ["Open acties", geen("open acties")], signature: ["Ondertekening", null], progress: ["Voortgang per activiteit / gebouw", geen("voortgang")],
  quality: ["Kwaliteit: inspecties en NCR's", geen("inspecties of NCR's")], hse: ["HSE", geen("HSE-observaties of incidenten")], issues_ti: ["Issues en technische instructies", geen("issues of technische instructies")],
  change_orders: ["Change orders", geen("change orders")], agreements: ["Gemaakte afspraken", geen("afspraken")], lookahead: ["Vooruitblik / open acties", geen("open acties")],
  kpi_dashboard: ["KPI-overzicht", null], change_orders_agreements: ["Change orders en afspraken", geen("change orders of afspraken")], contractor_performance: ["Prestaties aannemers", geen("aannemersrecords")],
  key_photos: ["Belangrijkste foto's", geen("foto's")], classification: ["Classificatie", null], description: ["Omschrijving", null], cost_time: ["Kosten- en tijdeffect", null],
  instruction_status: ["Instructie en status", null], related: ["Gerelateerde records en bijlagen", "Geen gerelateerde records of bijlagen vastgelegd."], signoff_log: ["Ondertekeningslog", "Geen ondertekeningsacties vastgelegd."],
  nonconformance: ["Non-conformance", null], containment: ["Beheersing en dispositie", null], root_cause: ["Grondoorzaak en corrigerende maatregel", null],
  contractor_response: ["Reactie aannemer", "Geen reactie van de aannemer vastgelegd."], verification: ["Verificatie", "Geen verificatie vastgelegd."], photos_log: ["Foto's en ondertekeningslog", "Geen foto's of ondertekeningsacties vastgelegd."],
  event: ["Beschrijving van de gebeurtenis", null], people: ["Personen en gevolgen", null], response: ["Reactie en melding", null], investigation: ["Onderzoek", null],
  evidence_log: ["Bewijs en ondertekeningslog", "Geen bewijs of ondertekeningsacties vastgelegd."], scope: ["Scope", null], checklist: ["Checklist", "Geen checklistpunten vastgelegd."], result: ["Resultaat", null], follow_up: ["Opvolging", null],
  fields: ["Record", null], documents: ["Documenten en openstaande indieningen", geen("documenten")],
};

export const brandColors = { heading1: "FFC000", heading2: "FFFF00", text: "000000", label: "E7E6E6", border: "A6A6A6", headerFooter: "595959", accent: "FFC000", green: "2E7D32", orange: "E07B00", red: "C62828" };

/** §12.3: own text with paragraphs, bullets and bold; at most 10,000 characters; empty = default text. */
export function cleanOwnText(value) {
  const text = String(value ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return null;
  return text.slice(0, 10_000);
}

function describeFilters(filters) {
  if (!filters || typeof filters !== "object") return "None";
  const parts = Object.entries(filters).filter(([, value]) => (Array.isArray(value) ? value.length : Boolean(value))).map(([key, value]) => `${key.replace(/_/g, " ")}: ${Array.isArray(value) ? value.join(", ") : value}`);
  return parts.length ? parts.join("; ") : "None";
}

/** §7.2 section 2 kerncijfertabel; also shown next to the own text before export (§12.3 Controle). */
function keyFigures(ctx) {
  const k = ctx.kpis;
  const l = ctx.language;
  if (ctx.type.record) return [];
  return [
    ["Workers average / peak", `${formatCount(k.workforce.average, l)} / ${formatCount(k.workforce.peak?.value, l)}`],
    ["Man-days", formatCount(k.workforce.manDays, l)],
    ["Inspections / pass rate", `${formatCount(k.inspections.total, l)} / ${k.inspections.passRate === null ? missing : `${formatPercent(k.inspections.passRate, l)} %`}`],
    ["Issues new / closed / open", `${k.issues.new} / ${k.issues.closed} / ${k.issues.open}`],
    ["NCR new / closed / open", `${k.ncr.new} / ${k.ncr.closed} / ${k.ncr.open}`],
    ["HSE observations new / closed / open", `${k.hse.new} / ${k.hse.closed} / ${k.hse.open}`],
    ["Incidents (LTI)", `${k.incidents.count} (${k.incidents.lti})`],
    ["Delay (working days) / critical path", `${formatDecimal(k.delays.days, l)} / ${formatDecimal(k.delays.criticalDays, l)}`],
    ["Change orders approved SRD", formatAmount(k.changeOrders.period.approved.SRD, l)],
    ["Change orders approved USD", formatAmount(k.changeOrders.period.approved.USD, l)],
  ];
}

/** report_data.json kpis: the §5 figures as plain numbers (null = no data). */
function kpiExport(k, language) {
  return {
    workforce: { workers_total: k.workforce.manDays, workers_avg: round(k.workforce.average, 0), workers_peak: k.workforce.peak?.value ?? null, peak_date: k.workforce.peak?.day ?? null, man_days: k.workforce.manDays, days_with_record: k.workforce.days, per_discipline: k.workforce.byDiscipline, per_contractor: k.workforce.byContractor, per_day: k.workforce.dayTotals },
    weather: { rain_mm: k.weather.rain, hours_lost: k.weather.hoursLost, days: k.weather.days.map((day) => ({ date: day.day, weather: day.weather, rain_mm: day.rain, hours_lost: day.hoursLost })) },
    progress: { activities: k.progress.activities, works_ongoing_records: k.progress.worksOngoing, activities_completed: k.progress.completed, quantities_per_unit: k.progress.quantities },
    deliveries: { count: k.deliveries.count, rejected: k.deliveries.rejected, customs_delays: k.deliveries.customs, groups: k.deliveries.groups },
    inspections: { total: k.inspections.total, pass: k.inspections.pass, pass_with_comments: k.inspections.passWithComments, fail: k.inspections.fail, pass_rate: round(k.inspections.passRate, 0), by_result: k.inspections.byResult },
    issues: pick(k.issues), ncr: { ...pick(k.ncr), major_open: k.ncr.major, critical_open: k.ncr.critical }, hse: { ...pick(k.hse), risk: k.hse.risk },
    incidents: { count: k.incidents.count, lti: k.incidents.lti, days_since_lti: k.incidents.daysSinceLti, by_type: k.incidents.byType, by_severity: k.incidents.bySeverity },
    delays: { count: k.delays.count, working_days: round(k.delays.days, 2), critical_path_days: round(k.delays.criticalDays, 2), by_cause: k.delays.byCause, by_party: k.delays.byParty, ebs_hours: k.delays.outageHours.EBS, swm_hours: k.delays.outageHours.SWM, customs: k.delays.customs },
    change_orders: { period: k.changeOrders.period, cumulative: k.changeOrders.cumulative },
    technical_instructions: { issued: k.ti.issued, acknowledged: k.ti.acknowledged, unacknowledged: k.ti.unacknowledged, overdue_without_acknowledgement: k.ti.overdue },
    agreements: k.agreements, actions: { open: k.actions.open, overdue: k.actions.overdue, due_7_days: k.actions.due7, due_14_days: k.actions.due14 },
    overdue_items: k.overdue.total, language,
  };
}
const pick = (item) => ({ new: item.new, closed: item.closed, open_at_end: item.open, overdue: item.overdue, avg_lead_time_days: round(item.leadTime, 1), ageing: item.ageing });
const round = (value, decimals) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value * 10 ** decimals) / 10 ** decimals : null);

/** The records of the report for report_data.json sections (§12.2): visible fields, status, dates, remarks. */
function recordsForExport(ctx) {
  const { start, end } = ctx.period;
  const pickForm = (form) => (ctx.records[form] ?? []).filter((record) => (ctx.type.record ? record.id === ctx.record.id : inRange(record.day, start, end)));
  const forms = ctx.type.record ? [ctx.record.form] : ["workforce", "works_ongoing", "works_completed", "delivery", "inspection", "issue", "ncr", "hse", "hse_incident", "delay_report", "technical_instruction", "change_order", "agreement", "photo"];
  return Object.fromEntries(forms.map((form) => [form, pickForm(form)]));
}

// ---------------------------------------------------------------- record report facts (§6.5)
function recordFacts(ctx) {
  const record = ctx.record;
  const spec = record.spec;
  const events = eventsFor(ctx, record);
  const l = ctx.language;
  const facts = {};
  const values = { project: ctx.project.name };
  if (record.form === "change_order") {
    const statusValue = String(spec.approval_status ?? "Submitted");
    facts.co_status = approvedStatuses.has(statusValue) ? "approved" : ["Rejected", "Withdrawn"].includes(statusValue) ? "rejected" : "pending";
    const cost = Number(spec.cost_impact);
    const time = Number(spec.time_impact);
    facts.co_no_cost = !spec.cost_impact || cost === 0;
    facts.co_no_time = !spec.time_impact || time === 0;
    const approval = [...events].reverse().find((event) => /approve|reject/i.test(String(event.action)));
    Object.assign(values, {
      change_title: record.title || missing, originator: specValue(spec, "originator", ctx), request_date: formatDate(spec.request_date), co_id: record.recordId,
      pm_name: actorName(approval, ctx) || (spec.approved_by ? ctx.anon.name(String(spec.approved_by), "Project Manager") : "") || missing, approval_date: formatDate(spec.approved_on || approval?.created_at), currency: spec.cost_currency || missing,
      approved_amount: formatAmount(approvedAmount(spec), l), approved_days: formatDecimal(approvedDays_(spec), l), decision_comment: approval?.comments || missing,
      status: facts.co_status,
    });
    // C05 has two variants with different meanings (no cost / no time); only a variant whose meaning holds may be used.
    values.__c05 = facts.co_no_cost ? "A" : "B";
  } else if (record.form === "ncr") {
    const verification = [...events].reverse().find((event) => /verif|close/i.test(String(event.action)));
    facts.ncr_severity = record.severity;
    facts.ncr_is_open = record.isOpen;
    facts.ncr_is_closed = record.isClosed;
    facts.days_overdue = record.dueDay && record.isOpen ? Math.max(0, dayDifference(record.dueDay, ctx.cutoff)) : 0;
    Object.assign(values, {
      severity: record.severity || missing, date_raised: formatDate(spec.raised_at || record.createdDay), location: record.location || missing, ncr_id: record.recordId,
      requirement_ref: val(spec.requirement_reference), detected_during: val(spec.detected_during), days_overdue: String(facts.days_overdue), target_date: formatDate(spec.target_date || record.dueDay),
      verified_by: actorName(verification, ctx) || val(record.raw.verified_by), verified_date: formatDate(verification?.created_at || record.raw.verified_at),
    });
  } else if (record.form === "hse_incident") {
    const notified = String(spec.authorities_notified ?? "") === "Notified";
    facts.no_injury = !spec.injury_classification || spec.injury_classification === "No Injury";
    facts.is_lti = spec.injury_classification === "Lost Time";
    facts.notified = notified;
    facts.investigation_open = String(spec.investigation_required) === "Yes" && !String(spec.investigation_findings ?? "").trim();
    Object.assign(values, {
      incident_date: formatDate(spec.incident_at || record.day), incident_time: String(spec.incident_at ?? "").slice(11, 16) || missing, incident_type: val(spec.incident_type),
      location: record.location || missing, injury_followup: val(spec.injury_followup ?? spec.injury_nature), notified_party: val(spec.authority), notified_date: formatDateTime(spec.notified_at),
    });
  } else if (record.form === "inspection") {
    const items = checklistItems(record);
    const ok = items.filter((item) => item.answer === "OK").length;
    const notOk = items.filter((item) => item.answer === "Not OK").length;
    facts.inspection_result = inspectionOutcome(spec.inspection_result);
    facts.ncr_id = spec.ncr_reference || "";
    Object.assign(values, { items: String(items.length), ok: String(ok), not_ok: String(notOk), reinspection_date: formatDate(spec.reinspection_date), ncr_id: spec.ncr_reference || missing, result: facts.inspection_result || val(spec.inspection_result) });
  }
  return { facts, values };
}

/** §7.7 Checklist: items with answer OK / Not OK / N.A. */
export function checklistItems(record) {
  const spec = record.spec;
  const rows = Array.isArray(spec.checklist_items) ? spec.checklist_items : Array.isArray(spec.checklist) ? spec.checklist : Array.isArray(record.raw.responses) ? record.raw.responses : [];
  return rows.map((row, index) => ({
    number: String(row.number ?? row.item_number ?? index + 1),
    question: String(row.question ?? row.item ?? row.label ?? row.text ?? ""),
    answer: normalizeAnswer(row.answer ?? row.result ?? row.value),
    comment: String(row.comment ?? row.remarks ?? ""),
    photo: String(row.photo_ref ?? row.photo ?? ""),
  }));
}
const normalizeAnswer = (value) => {
  const text = String(value ?? "").trim().toLowerCase();
  if (["ok", "yes", "pass", "conform", "compliant"].includes(text)) return "OK";
  if (["not ok", "no", "fail", "nok", "non-conform", "not_ok"].includes(text)) return "Not OK";
  if (["n.a.", "na", "n/a", "not applicable"].includes(text)) return "N.A.";
  return value ? String(value) : missing;
};

// ---------------------------------------------------------------- section builders
const summaryBlocks = (ctx, summary) => {
  const blocks = [{ kind: "executive_summary", sentences: summary.sentences }];
  if (ctx.type.id === "weekly" || ctx.type.id === "monthly" || ctx.type.id === "custom") blocks.push(heading(ctx.language === "nl" ? "Kerncijfers" : "Key figures"), kv(keyFigures(ctx)));
  return blocks;
};

function workforceMatrix(ctx) {
  const matrix = ctx.kpis.workforce.matrix;
  const contractors = Object.keys(matrix).sort();
  if (!contractors.length) return [];
  const disciplines = [...new Set(contractors.flatMap((contractor) => Object.keys(matrix[contractor])))].sort();
  const rows = contractors.map((contractor) => [contractor, ...disciplines.map((discipline) => formatCount(matrix[contractor][discipline] ?? 0)), formatCount(Object.values(matrix[contractor]).reduce((a, b) => a + b, 0))]);
  const totals = ["Total", ...disciplines.map((discipline) => formatCount(contractors.reduce((total, contractor) => total + (matrix[contractor][discipline] ?? 0), 0))), formatCount(ctx.kpis.workforce.manDays)];
  return [table(["Contractor", ...disciplines, "Total"], rows, { totals, wide: disciplines.length > 5 })];
}

function weatherTable(ctx, withOutage) {
  const days = ctx.kpis.weather.days;
  const outages = new Map();
  for (const row of ctx.kpis.lists.delays) {
    const utility = utilityOf(row.spec);
    if (!utility) continue;
    const entry = outages.get(row.day) ?? { EBS: 0, SWM: 0 };
    entry[utility] += Number(row.spec.duration_unit === "Hours" ? row.spec.delay_duration : Number(row.spec.delay_duration) * 8) || 0;
    outages.set(row.day, entry);
  }
  const allDays = [...new Set([...days.map((day) => day.day), ...outages.keys()])].sort();
  if (!allDays.length) return [];
  const byDay = new Map(days.map((day) => [day.day, day]));
  return [table(["Date", "Shift", "Weather", "Rainfall (mm)", "Hours lost (weather)", ...(withOutage ? ["EBS outage (h)", "SWM outage (h)"] : [])], allDays.map((day) => {
    const entry = byDay.get(day);
    const outage = outages.get(day) ?? { EBS: 0, SWM: 0 };
    return [formatDate(day), entry?.shift || missing, entry?.weather || missing, formatDecimal(entry?.rain ?? null), formatDecimal(entry?.hoursLost ?? null), ...(withOutage ? [formatDecimal(outage.EBS), formatDecimal(outage.SWM)] : [])];
  }), { totals: ["Total", "", "", formatDecimal(ctx.kpis.weather.rain), formatDecimal(ctx.kpis.weather.hoursLost), ...(withOutage ? [formatDecimal(ctx.kpis.delays.outageHours.EBS), formatDecimal(ctx.kpis.delays.outageHours.SWM)] : [])] })];
}

/** §9 zachte klei / zetting: settlement measurements recorded on Works Ongoing (activity-specific details). */
function settlementTable(ctx) {
  const rows = ctx.kpis.lists.ongoing.flatMap((record) => {
    const details = record.spec.activity_details && typeof record.spec.activity_details === "object" ? record.spec.activity_details : {};
    const entries = Object.entries(details).filter(([key]) => /settle|zetting/i.test(key));
    return entries.map(([key, value]) => [linkCell(record, ctx), formatDate(record.day), record.location || missing, key.replace(/_/g, " "), val(value)]);
  });
  return rows.length ? [heading("Settlement measurements"), table(["Record", "Date", "Location", "Measurement", "Value"], rows)] : [];
}

function worksOngoingTable(ctx) {
  const rows = ctx.kpis.lists.ongoing;
  if (!rows.length) return [];
  return [
    table(["Record", "Activity", "Building/area", "Location", "What is worked on", "Quantity", "Progress status", "%", "Crew"], rows.map((record) => [
      linkCell(record, ctx), val(record.spec.activity), record.building || missing, val(record.spec.exact_location), val(record.spec.work_items ?? record.spec.work_item),
      record.spec.quantity_na === "yes" ? "N/A" : `${formatQuantity(record.spec.quantity)} ${record.spec.unit ?? ""}`.trim(), status(val(record.spec.progress_status)),
      record.spec.progress_percent === undefined || record.spec.progress_percent === "" ? missing : formatPercent(Number(record.spec.progress_percent)), val(record.spec.crew),
    ]), { wide: true }),
    ...remarkQuotes(rows, ctx),
    ...settlementTable(ctx),
  ];
}

function issuesHseTable(ctx, daily) {
  const { start, end } = ctx.period;
  const pickRows = (form) => (ctx.records[form] ?? []).filter((record) => inRange(record.createdDay || record.day, start, end) || (record.isClosed && inRange(record.closedDay, start, end)));
  const rows = [...pickRows("issue"), ...pickRows("hse"), ...pickRows("hse_incident")];
  if (!rows.length) return [];
  return [
    table(["ID", "Title", "Priority / risk", "Responsible party", "Due date", "Status", daily ? "New / closed today" : "New / closed"], rows.map((record) => [
      linkCell(record, ctx), record.title || missing, record.priority || record.risk || record.incidentSeverity || missing, record.contractor || missing,
      formatDate(record.dueDay), status(record.isOpen && record.dueDay && record.dueDay < ctx.cutoff ? "Overdue" : record.status), inRange(record.createdDay, start, end) ? "New" : "Closed",
    ])),
    ...descriptionQuotes(rows, ctx, isSevere),
  ];
}

function oneLineRecords(ctx, forms) {
  const { start, end } = ctx.period;
  const rows = forms.flatMap((form) => (ctx.records[form] ?? []).filter((record) => inRange(record.day, start, end)));
  if (!rows.length) return [];
  const formName = { technical_instruction: "Technical instruction", ncr: "NCR", change_order: "Change order", agreement: "Agreement" };
  return [table(["ID", "Form", "Title", "Responsible", "Status"], rows.map((record) => [linkCell(record, ctx), formName[record.form] ?? record.form, record.title || missing, record.contractor || missing, status(record.status)])), ...descriptionQuotes(rows, ctx, isSevere)];
}

function delaysTable(ctx) {
  const rows = ctx.kpis.lists.delays;
  if (!rows.length) return [];
  return [table(["ID", "Cause", "Category", "Responsible party", "Duration", "Working days", "Critical path", "Recovery action"], rows.map((record) => [
    linkCell(record, ctx), val(record.spec.delay_cause_type), val(record.spec.delay_cause_category) + (isCustomsDelay(record.spec) ? " (customs/import)" : ""), val(record.spec.responsible_party),
    `${val(record.spec.delay_duration)} ${val(record.spec.duration_unit)}`, formatDecimal(delayDays(record.spec)), status(val(record.spec.critical_path)), val(record.spec.recovery_action),
  ]), { totals: ["Total", "", "", "", "", formatDecimal(ctx.kpis.delays.days), `${formatDecimal(ctx.kpis.delays.criticalDays)} on CP`, ""], wide: true })];
}

function delayAnalysis(ctx) {
  const k = ctx.kpis.delays;
  if (!k.count) return [];
  return [
    heading("Per cause"), table(["Delay cause type", "Working days"], Object.entries(k.byCause).map(([cause, days]) => [cause, formatDecimal(days)]), { totals: ["Total", formatDecimal(k.days)] }),
    heading("Per responsible party"), table(["Responsible party", "Working days"], Object.entries(k.byParty).map(([party, days]) => [party, formatDecimal(days)])),
    kv([["Critical path impact (working days)", formatDecimal(k.criticalDays)], ["EBS power outage (hours)", formatDecimal(k.outageHours.EBS)], ["SWM water outage (hours)", formatDecimal(k.outageHours.SWM)], ["Customs / import delays (records)", formatCount(k.customs)]]),
  ];
}

function materialsTables(ctx, detail = true) {
  const k = ctx.kpis.deliveries;
  if (!k.count) return [];
  const blocks = [table(["Material group", "Unit", "Deliveries", "Ordered", "Delivered", "Rejected"], k.groups.map((group) => [group.group, group.unit, formatCount(group.deliveries), formatDecimal(group.ordered), formatDecimal(group.delivered), formatCount(group.rejected)]), { totals: ["Total", "", formatCount(k.count), "", "", formatCount(k.rejected)] })];
  if (detail) {
    blocks.push(table(["ID", "Supplier", "Material", "Ordered / delivered", "Status", "Inspection result", "Discrepancy"], ctx.kpis.lists.deliveries.map((record) => [
      linkCell(record, ctx), val(record.spec.supplier), [record.spec.material_group, record.spec.material_category].filter(Boolean).join(" · ") || missing,
      `${formatQuantity(record.spec.ordered_quantity)} / ${formatQuantity(record.spec.delivered_quantity)} ${record.spec.unit ?? ""}`.trim(), status(val(record.spec.delivery_status)), status(val(record.spec.inspection_result)), val(record.spec.discrepancy_remarks ?? record.spec.discrepancy_type),
    ]), { wide: true }));
  }
  return blocks;
}

function inspectionsTable(ctx) {
  const rows = (ctx.records.inspection ?? []).filter((record) => inRange(record.day, ctx.period.start, ctx.period.end));
  if (!rows.length) return [];
  return [table(["ID", "Type", "Location", "Checklist", "Result", "NCR reference"], rows.map((record) => [linkCell(record, ctx), val(record.spec.inspection_type), record.location || missing, val(record.spec.checklist_version ?? record.spec.inspection_category), status(val(record.result)), val(record.spec.ncr_reference)]))];
}

function qualityBlocks(ctx) {
  const k = ctx.kpis;
  const blocks = [];
  if (k.inspections.total) {
    blocks.push(heading("Inspections per result"), table(["Result", "Count"], Object.entries(k.inspections.byResult).map(([result, count]) => [status(result), formatCount(count)]), { totals: [`Pass rate (incl. pass with comments)`, `${formatPercent(k.inspections.passRate)} %`] }));
  }
  if (k.ncr.new || k.ncr.closed || k.ncr.open) {
    blocks.push(heading("Non-conformance reports"), kv([["New", formatCount(k.ncr.new)], ["Closed", formatCount(k.ncr.closed)], ["Open at period end", formatCount(k.ncr.open)], ["Overdue", formatCount(k.ncr.overdue)], ["Average lead time (days)", formatDecimal(k.ncr.leadTime)]]));
    blocks.push(table(["Age of open NCRs", "0–7 days", "8–14 days", "15–30 days", "> 30 days"], [["Count", ...Object.values(k.ncr.ageing).map((value) => formatCount(value))]]));
    blocks.push(...descriptionQuotes(k.lists.ncrFresh, ctx, isSevere));
  }
  return blocks;
}

function hseBlocks(ctx) {
  const k = ctx.kpis;
  const blocks = [];
  if (k.hse.new) blocks.push(heading("Observations per risk rating"), table(["Risk rating", "Low", "Medium", "High", "Critical"], [["Observations", ...["Low", "Medium", "High", "Critical"].map((risk) => formatCount(k.hse.risk[risk]))]]));
  if (k.incidents.count) {
    blocks.push(heading("Incidents"), table(["ID", "Incident type", "Severity", "Injury", "Date"], k.lists.incidents.map((record) => [linkCell(record, ctx), record.incidentType || missing, status(record.incidentSeverity || missing), record.injury || missing, formatDate(record.day)])));
    blocks.push(...descriptionQuotes(k.lists.incidents, ctx, () => true));
  }
  blocks.push(kv([["Lost time injuries in period", formatCount(k.incidents.lti)], ["Days since last lost time injury", formatCount(k.incidents.daysSinceLti)]]));
  return k.hse.new || k.incidents.count ? blocks : [];
}

function issuesTiBlocks(ctx) {
  const k = ctx.kpis;
  if (!(k.issues.new || k.issues.closed || k.issues.open || k.ti.issued || k.ti.open)) return [];
  return [
    table(["", "New", "Closed", "Open", "Overdue"], [["Issues", ...[k.issues.new, k.issues.closed, k.issues.open, k.issues.overdue].map((v) => formatCount(v))], ["Technical instructions", formatCount(k.ti.issued), formatCount(k.ti.acknowledged), formatCount(k.ti.open), formatCount(k.ti.overdue)]]),
    p("For technical instructions the columns read issued / acknowledged by the contractor / open / open without acknowledgement after the response date.", { small: true }),
    heading("Open items"),
    ...(k.lists.issuesOpen.length ? [table(["ID", "Title", "Priority", "Responsible", "Due date", "Status"], k.lists.issuesOpen.map((record) => [linkCell(record, ctx), record.title || missing, record.priority || missing, record.contractor || missing, formatDate(record.dueDay), status(record.dueDay && record.dueDay < ctx.cutoff ? "Overdue" : record.status)]))] : [empty("No open issues recorded in this period.")]),
    ...descriptionQuotes(k.lists.issuesFresh, ctx, isSevere),
  ];
}

function changeOrderRegister(ctx, rows, cumulative) {
  if (!rows.length) return [];
  const money = (record, kind) => (String(record.spec.cost_currency) === kind ? formatAmount(Number(record.spec.cost_impact)) : "");
  const blocks = [table(["ID", "Title", "Approval status", "Cost SRD", "Cost USD", "Time (days)", "Approved (PM)"], rows.map((record) => [
    linkCell(record, ctx), record.title || missing, status(val(record.spec.approval_status)), money(record, "SRD"), money(record, "USD"), formatDecimal(Number(record.spec.time_impact) || 0), approvedStatuses.has(String(record.spec.approval_status)) ? `${record.spec.cost_currency ?? ""} ${formatAmount(approvedAmount(record.spec))} / ${formatDecimal(approvedDays_(record.spec))} d`.trim() : "No",
  ]), { totals: ["Approved total", "", "", formatAmount(ctx.kpis.changeOrders.period.approved.SRD), formatAmount(ctx.kpis.changeOrders.period.approved.USD), formatDecimal(ctx.kpis.changeOrders.period.approvedDays), ""], wide: true })];
  if (cumulative) {
    const c = ctx.kpis.changeOrders.cumulative;
    blocks.push(heading("Cumulative to date"), table(["", "SRD", "USD", "Days"], [["Proposed", formatAmount(c.proposed.SRD), formatAmount(c.proposed.USD), formatDecimal(c.proposedDays)], ["Approved", formatAmount(c.approved.SRD), formatAmount(c.approved.USD), formatDecimal(c.approvedDays)]]));
  }
  const fx = ctx.settings.fx;
  if (fx?.rate && fx?.date) blocks.push(p(`Equivalent: 1 ${fx.from ?? "USD"} = ${fx.rate} ${fx.to ?? "SRD"} (rate of ${formatDate(fx.date)}, entered by the Project Admin). Approved USD ${formatAmount(ctx.kpis.changeOrders.period.approved.USD)} ≈ ${formatMoney(ctx.kpis.changeOrders.period.approved.USD * Number(fx.rate), fx.to ?? "SRD")}.`, { small: true, footnote: true }));
  return blocks;
}

function agreementsTable(ctx) {
  const rows = ctx.kpis.lists.agreementsNew;
  if (!rows.length) return [];
  return [table(["ID", "Agreement", "Type", "Action holder", "Due date", "Status"], rows.map((record) => [linkCell(record, ctx), record.title || missing, val(record.spec.agreement_type), specValue(record.spec, "action_owner", ctx) !== missing ? specValue(record.spec, "action_owner", ctx) : specValue(record.spec, "agreed_by", ctx), formatDate(record.dueDay), status(record.status)]))];
}

function actionsTable(ctx, rows) {
  if (!rows.length) return [];
  return [table(["ID", "Action", "Source", "Owner", "Due date", "Status"], rows.map((record) => [linkCell(record, ctx), record.title || missing, record.source || missing, record.owner || record.contractor || missing, formatDate(record.dueDay), status(record.dueDay && record.dueDay < ctx.cutoff ? "Overdue" : "Open")]))];
}

function progressTable(ctx) {
  const rows = ctx.kpis.progress.rows;
  if (!rows.length) return [];
  const percent = (value) => (value === null ? missing : `${formatPercent(value)} %`);
  return [table(["Building / zone", "Activity", "% start", "% end", "Quantity this period", "Status"], rows.map((row) => [row.building, row.activity, percent(row.startPercent), percent(row.endPercent), row.quantity ? `${formatQuantity(row.quantity)} ${row.unit}`.trim() : missing, status(row.status || missing)]))];
}

function histogram(ctx) {
  const totals = ctx.kpis.workforce.dayTotals;
  const days = daysBetween(ctx.period.start, ctx.period.end);
  if (!Object.keys(totals).length) return null;
  return { kind: "chart", title: "Workers on site per day", bars: days.map((day) => ({ label: formatDate(day).slice(0, 5), value: totals[day] ?? 0 })) };
}

function workforceWeekBlocks(ctx) {
  const k = ctx.kpis.workforce;
  if (!k.days) return [];
  const days = Object.keys(k.dayDiscipline).sort();
  const disciplines = Object.keys(k.byDiscipline).sort();
  return [
    table(["Date", ...disciplines, "Total"], days.map((day) => [formatDate(day), ...disciplines.map((discipline) => formatCount(k.dayDiscipline[day][discipline] ?? 0)), formatCount(k.dayTotals[day])]), { totals: ["Total", ...disciplines.map((discipline) => formatCount(k.byDiscipline[discipline])), formatCount(k.manDays)], wide: true }),
    histogram(ctx),
    heading("Average per contractor"),
    table(["Contractor", "Man-days", "Average per day with a record"], Object.entries(k.byContractor).map(([contractor, total]) => [contractor, formatCount(total), formatCount(k.contractorAverage[contractor])])),
    kv([["Average workers per working day", formatCount(k.average)], ["Peak", k.peak ? `${formatCount(k.peak.value)} on ${formatDate(k.peak.day)}` : missing], ["Man-days", formatCount(k.manDays)]]),
    ...remarkQuotes(ctx.records.workforce.filter((record) => inRange(record.day, ctx.period.start, ctx.period.end)), ctx),
  ];
}

/** Monthly: a section's content per ISO week of the month, then month totals (§7.3 rows 5-12, WB-04). */
function perWeek(ctx, build) {
  const weeks = monthWeeks(ctx.period.start, ctx.period.end);
  const blocks = [];
  weeks.forEach((week, index) => {
    const sub = { ...ctx, period: { start: week.start, end: week.end }, kpis: computeKpis(ctx.records, { start: week.start, end: week.end, cutoff: [week.end, ctx.cutoff].sort()[0], holidays: ctx.settings.holidays ?? [], projectStart: ctx.project.startDate ?? "", weatherAggregation: ctx.settings.weatherAggregation }) };
    const inner = build(sub).filter(Boolean);
    blocks.push(heading(`W${index + 1} (${formatDate(week.start)} – ${formatDate(week.end)})`), ...(inner.length ? inner : [empty(ctx.language === "nl" ? "In deze week is niets vastgelegd." : "Nothing recorded in this week.")]));
  });
  const totals = build(ctx).filter(Boolean);
  if (totals.length) blocks.push(heading(`Month total (${monthName(ctx.period.start, ctx.language)})`), ...totals.filter((block) => block.kind !== "quote"));
  const hasAny = totals.length > 0;
  return hasAny ? blocks : [];
}

function kpiDashboard(ctx) {
  const blocks = monthWeeks(ctx.period.start, ctx.period.end);
  const weeks = blocks.map((week) => computeKpis(ctx.records, { start: week.start, end: week.end, cutoff: [week.end, ctx.cutoff].sort()[0], holidays: ctx.settings.holidays ?? [], projectStart: ctx.project.startDate ?? "", weatherAggregation: ctx.settings.weatherAggregation }));
  const columns = [...weeks, ctx.kpis];
  const row = (label, read) => [label, ...columns.map(read)];
  return [table(["Indicator", ...blocks.map((week, index) => `W${index + 1} ${week.start.slice(8)}–${week.end.slice(8)}`), "Month"], [
    row("Workers average", (k) => formatCount(k.workforce.average)),
    row("Man-days", (k) => formatCount(k.workforce.manDays)),
    row("Pass rate (%)", (k) => formatPercent(k.inspections.passRate)),
    row("NCR open / closed", (k) => `${k.ncr.open} / ${k.ncr.closed}`),
    row("HSE observations", (k) => formatCount(k.hse.new)),
    row("Incidents", (k) => formatCount(k.incidents.count)),
    row("Delay (working days)", (k) => formatDecimal(k.delays.days)),
    row("CO approved SRD", (k) => formatAmount(k.changeOrders.period.approved.SRD)),
    row("CO approved USD", (k) => formatAmount(k.changeOrders.period.approved.USD)),
  ], { wide: true }), table(["Indicator", "This month", "Previous month"], [
    ["Workers average", formatCount(ctx.kpis.workforce.average), formatCount(ctx.previous.workforce.average)],
    ["Pass rate (%)", formatPercent(ctx.kpis.inspections.passRate), formatPercent(ctx.previous.inspections.passRate)],
    ["Open issues at end", formatCount(ctx.kpis.issues.open), formatCount(ctx.previous.issues.open)],
    ["Delay (working days)", formatDecimal(ctx.kpis.delays.days), formatDecimal(ctx.previous.delays.days)],
  ])];
}

/** §7.3 row 13 and §7.8 Contractor Performance: per contractor response time, overdue, NCRs, pass rate, HSE. */
function contractorPerformance(ctx) {
  const { start, end } = ctx.period;
  const contractors = new Map();
  const get = (name) => { const key = name || "Not assigned"; if (!contractors.has(key)) contractors.set(key, { lead: [], overdue: 0, ncr: 0, pass: 0, inspections: 0, hse: 0 }); return contractors.get(key); };
  for (const record of [...ctx.records.issue, ...ctx.records.ncr, ...ctx.records.hse]) {
    if (!(inRange(record.createdDay, start, end) || (record.isOpen && record.createdDay <= end))) continue;
    const entry = get(record.contractor);
    if (record.isClosed && inRange(record.closedDay, start, end)) entry.lead.push(dayDifference(record.createdDay, record.closedDay));
    if (record.isOpen && record.dueDay && record.dueDay < ctx.cutoff) entry.overdue += 1;
    if (record.form === "ncr" && inRange(record.createdDay, start, end)) entry.ncr += 1;
    if (record.form === "hse" && inRange(record.createdDay, start, end)) entry.hse += 1;
  }
  for (const record of ctx.records.inspection.filter((item) => inRange(item.day, start, end) && item.outcome)) {
    const entry = get(record.contractor);
    entry.inspections += 1;
    if (record.outcome !== "Fail") entry.pass += 1;
  }
  if (!contractors.size) return [];
  return [table(["Contractor", "Avg. response time (days)", "Overdue items", "NCRs", "Pass rate (%)", "HSE observations"], [...contractors.entries()].sort().map(([name, entry]) => [
    name, formatDecimal(entry.lead.length ? entry.lead.reduce((a, b) => a + b, 0) / entry.lead.length : null), formatCount(entry.overdue), formatCount(entry.ncr), formatPercent(entry.inspections ? (entry.pass / entry.inspections) * 100 : null), formatCount(entry.hse),
  ]))];
}

function periodPhotos(ctx, mode) {
  const photos = (ctx.records.photo ?? []).filter((photo) => inRange(photo.day, ctx.period.start, ctx.period.end)).sort((left, right) => String(left.capturedAt).localeCompare(String(right.capturedAt)));
  const selection = selectPhotos(ctx, photos);
  ctx.photoSelection = selection;
  const block = photoBlock(selection, ctx.options.photoMode === "large" ? "large" : mode);
  return block ? [block, ...(selection.skipped ? [p(settlePlurals(`${selection.skipped} more photo(s) left out by the photo limit of this report; choose thumbnails or fewer photos per record to include them.`), { small: true })] : [])] : [];
}

function supervisorSignature(ctx) {
  const named = (who, role) => (who?.name ? { ...who, name: ctx.anon.name(who.name, anonRole(who.role || role)) } : who);
  const boxes = [signatureBox("Prepared by", "Supervisor", named(ctx.options.preparedBy, "Supervisor"))];
  if (ctx.type.id === "monthly" && ctx.settings.pmIssuedBy) boxes.push(signatureBox("Issued by", "Project Manager (Supervision)", named(ctx.options.issuedBy, "Project Manager")));
  return [{ kind: "signatures", boxes }];
}

function recordSignatures(ctx, roles) {
  const events = eventsFor(ctx, ctx.record);
  const allowed = contractorActionsAllowed(ctx.record.form);
  // A contractor box only where the form's Sign-off Workflow profile has a contractor stage with that action (O-16).
  const permitted = roles.filter((item) => !item.contractorActions || item.contractorActions.some((action) => allowed.has(action)));
  const boxes = permitted.map(({ label, role, match }) => signatureBox(label, role, signerFromEvent([...events].reverse().find((event) => match(event)), ctx)));
  return [{ kind: "signatures", boxes }];
}

function contractorResponseBlock(ctx) {
  const allowed = contractorActionsAllowed(ctx.record.form);
  const events = eventsFor(ctx, ctx.record).filter((event) => contractorActions.has(String(event.action)) && allowed.has(String(event.action)));
  if (!events.length) return [];
  return [table(["Date/time", "Name", "Company", "Action", "Response"], events.map((event) => [formatDateTime(event.created_at), actorName(event, ctx) || missing, event.actor_organization || missing, String(event.action).replace(/_/g, " "), ctx.anon.text(event.comments || "") || missing]))];
}

function recordPhotos(ctx) {
  // G08: a photo's own record report shows the photo itself (and the photos filed under it).
  const photos = (ctx.records.photo ?? []).filter((photo) => (ctx.record.form === "photo" && photo.id === ctx.record.id) || photo.sourceRecordId === ctx.record.recordId || photo.sourceRecordId === ctx.record.id);
  const selection = selectPhotos({ ...ctx, photoLimit: { ...ctx.photoLimit, perDayPerBuilding: 0 } }, photos);
  return photoBlock(selection, "large");
}

/** Fields of a record as label/value rows, in the order given (spec keys of the Excel v5.0 form). */
const fieldRows = (ctx, rows) => kv(rows.map(([label, key]) => [label, typeof key === "function" ? key(ctx.record) : specValue(ctx.record.spec, key, ctx)]));

const builders = {
  common: {
    summary: summaryBlocks,
    photos: (ctx) => periodPhotos(ctx, ctx.photoLimit.mode === "two" ? (ctx.options.photosPerPage === 4 ? "four" : "two") : "thumbnails"),
    signature: supervisorSignature,
    workforce: workforceWeekBlocks,
    weather: (ctx) => [...weatherTable(ctx, true)],
    materials: (ctx) => materialsTables(ctx),
    quality: qualityBlocks,
    hse: hseBlocks,
    issues_ti: issuesTiBlocks,
    delays: (ctx) => [...delaysTable(ctx), ...delayAnalysis(ctx)],
    change_orders: (ctx) => changeOrderRegister(ctx, ctx.kpis.lists.periodCo, true),
    agreements: agreementsTable,
    lookahead: (ctx) => actionsTable(ctx, [...ctx.kpis.lists.overdueActions, ...ctx.kpis.lists.dueWithin14]),
    progress: progressTable,
  },
  daily: {
    weather: (ctx) => weatherTable(ctx, true),
    workforce: (ctx) => [...workforceMatrix(ctx), ...remarkQuotes(ctx.records.workforce.filter((record) => inRange(record.day, ctx.period.start, ctx.period.end)), ctx)],
    works_ongoing: worksOngoingTable,
    works_completed: (ctx) => {
      const rows = ctx.kpis.lists.completed;
      if (!rows.length) return [];
      return [table(["ID", "Activity", "Location", "Quantity", "Date completed"], rows.map((record) => [linkCell(record, ctx), val(record.spec.activity), record.location || missing, val(record.spec.completed_items), formatDate(record.spec.completion_date)])), ...remarkQuotes(rows, ctx)];
    },
    materials: (ctx) => materialsTables(ctx, true).slice(1),
    inspections: inspectionsTable,
    issues_hse: (ctx) => issuesHseTable(ctx, true),
    instructions: (ctx) => oneLineRecords(ctx, ["technical_instruction", "ncr", "change_order", "agreement"]),
    delays: delaysTable,
    actions: (ctx) => actionsTable(ctx, ctx.kpis.lists.actions.filter((record) => record.dueDay && record.dueDay <= addDays(ctx.cutoff, 1))),
  },
  weekly: {
    progress: (ctx) => [...progressTable(ctx), ...remarkQuotes(ctx.kpis.lists.ongoing, ctx), ...remarkQuotes(ctx.kpis.lists.completed, ctx), ...settlementTable(ctx)],
    photos: (ctx) => periodPhotos(ctx, ctx.options.photoMode === "large" ? "large" : "thumbnails"),
  },
  custom: {
    progress: (ctx) => [...progressTable(ctx), ...remarkQuotes(ctx.kpis.lists.ongoing, ctx)],
  },
  monthly: {
    kpi_dashboard: kpiDashboard,
    progress: (ctx) => [...progressTable(ctx), ...milestoneBlocks(ctx), ...settlementTable(ctx)],
    weather: (ctx) => perWeek(ctx, (sub) => weatherTable(sub, true)),
    workforce: (ctx) => perWeek(ctx, (sub) => workforceWeekBlocks(sub).filter((block) => block?.kind !== "chart")).concat([histogram(ctx)].filter(Boolean)),
    materials: (ctx) => perWeek(ctx, (sub) => materialsTables(sub, false)),
    quality: (ctx) => perWeek(ctx, qualityBlocks),
    hse: (ctx) => perWeek(ctx, hseBlocks),
    issues_ti: (ctx) => perWeek(ctx, issuesTiBlocks),
    delays: (ctx) => perWeek(ctx, (sub) => [...delaysTable(sub)]).concat(ctx.kpis.delays.count ? delayAnalysis(ctx) : []),
    change_orders_agreements: (ctx) => {
      const co = perWeek(ctx, (sub) => changeOrderRegister(sub, sub.kpis.lists.periodCo, false));
      const cumulative = ctx.kpis.changeOrders.cumulative;
      const agreements = perWeek(ctx, agreementsTable);
      return [
        ...(co.length ? [heading("Change orders"), ...co] : []),
        ...(cumulative.count ? [heading("Change orders cumulative to date"), table(["", "SRD", "USD", "Days"], [["Proposed", formatAmount(cumulative.proposed.SRD), formatAmount(cumulative.proposed.USD), formatDecimal(cumulative.proposedDays)], ["Approved", formatAmount(cumulative.approved.SRD), formatAmount(cumulative.approved.USD), formatDecimal(cumulative.approvedDays)]])] : []),
        ...(agreements.length ? [heading("Agreements made"), ...agreements] : []),
      ];
    },
    contractor_performance: contractorPerformance,
    key_photos: (ctx) => periodPhotos(ctx, "large"),
  },
  change_order: {
    classification: (ctx) => [fieldRows(ctx, [["Change type", "change_type"], ["Change category", "change_category"], ["Reason for change", "change_reason"], ["Originator / requester", "originator"]])],
    description: (ctx) => [fieldRows(ctx, [["Change description", (record) => ctx.anon.text(record.description) || missing], ["Location / work package", (record) => record.location || missing], ["Drawing / specification reference", "drawing_reference"], ["Quantity added / omitted", (record) => `${val(record.spec.added_quantity)} / ${val(record.spec.omitted_quantity)} ${val(record.spec.quantity_unit)}`]]), ...locationPin(ctx)],
    cost_time: (ctx) => {
      const spec = ctx.record.spec;
      const approved = approvedStatuses.has(String(spec.approval_status));
      return [table(["", "Currency", "Cost impact", "Time impact"], [
        ["Requested", val(spec.cost_currency), formatAmount(Number(spec.cost_impact)), `${val(spec.time_impact)} ${val(spec.time_impact_unit)}`],
        ["Approved (Project Manager)", approved ? val(spec.cost_currency) : missing, approved ? formatAmount(approvedAmount(spec)) : missing, approved ? `${formatDecimal(approvedDays_(spec))} ${val(spec.time_impact_unit)}` : missing],
      ]), fieldRows(ctx, [["Cost / schedule assessment", "assessment"]])];
    },
    instruction_status: (ctx) => {
      const spec = ctx.record.spec;
      const events = eventsFor(ctx, ctx.record);
      const decision = [...events].reverse().find((event) => /approve|reject/i.test(String(event.action)));
      const statusWord = approvedStatuses.has(String(spec.approval_status)) ? "approved" : ["Rejected", "Withdrawn"].includes(String(spec.approval_status)) ? "rejected" : null;
      const blocks = [fieldRows(ctx, [["Approval status", (record) => status(val(record.spec.approval_status))], ["Instruction to proceed", "instruction_to_proceed"]])];
      if (statusWord && (decision || spec.approved_by)) blocks.push(p(renderSentence("This change order was {{status}} by {{pm_name}} on {{approval_date}}.", { status: statusWord, pm_name: actorName(decision, ctx) || (spec.approved_by ? ctx.anon.name(String(spec.approved_by), "Project Manager") : ""), approval_date: formatDate(spec.approved_on || decision?.created_at) })));
      else blocks.push(p("This change order is pending final approval by the Project Manager."));
      return blocks;
    },
    related: (ctx) => relatedBlocks(ctx),
    signoff_log: (ctx) => [signoffLogTable(eventsFor(ctx, ctx.record), ctx)],
    signature: (ctx) => recordSignatures(ctx, [
      { label: "Prepared by", role: "Supervisor", match: (event) => /submit|prepare|create|sign/i.test(String(event.action)) && !/project.?manager/i.test(String(event.actor_role)) },
      { label: "Approved by", role: "Project Manager (Supervision)", match: (event) => /approve|reject/i.test(String(event.action)) },
    ]),
  },
  ncr: {
    classification: (ctx) => [fieldRows(ctx, [["NCR type", "ncr_type"], ["Category", "ncr_category"], ["Discipline", "discipline"], ["Detected during", "detected_during"], ["Severity", (record) => `${record.severity || missing}${severityDefinition(record.severity) ? ` — ${severityDefinition(record.severity)}` : ""}`]])],
    nonconformance: (ctx) => [fieldRows(ctx, [["Description", (record) => ctx.anon.text(record.description) || missing], ["Location / element", (record) => record.location || missing], ["Requirement reference", "requirement_reference"], ["Related inspection", "related_inspection"]]), ...locationPin(ctx)],
    containment: (ctx) => [fieldRows(ctx, [["Immediate containment", "containment"], ["Containment details", "containment_details"], ["Disposition", "disposition"]])],
    root_cause: (ctx) => [fieldRows(ctx, [["Root cause category", "root_cause_category"], ["Root cause analysis", "root_cause_analysis"], ["Corrective action", "corrective_action"], ["Action owner", "action_owner"], ["Target completion date", (record) => formatDate(record.spec.target_date)]])],
    contractor_response: contractorResponseBlock,
    verification: (ctx) => {
      const events = eventsFor(ctx, ctx.record).filter((event) => /verif|close/i.test(String(event.action)));
      if (!events.length && !ctx.record.spec.verification_result) return [];
      const last = events.at(-1);
      return [kv([["Verification result", val(ctx.record.spec.verification_result ?? last?.details?.verification_result)], ["Verified by", actorName(last, ctx) || val(ctx.record.raw.verified_by)], ["Verification date", formatDate(last?.created_at || ctx.record.raw.verified_at)]])];
    },
    photos_log: (ctx) => [recordPhotos(ctx), signoffLogTable(eventsFor(ctx, ctx.record), ctx)],
    signature: (ctx) => recordSignatures(ctx, [
      { label: "Raised by", role: "Supervisor", match: (event) => /submit|raise|create|sign/i.test(String(event.action)) },
      { label: "Acknowledged by", role: "Contractor", contractorActions: ["acknowledge"], match: (event) => /acknowledge/i.test(String(event.action)) },
      { label: "Verified by", role: "Supervisor", match: (event) => /verif|close/i.test(String(event.action)) },
    ]),
  },
  hse_incident: {
    classification: (ctx) => [fieldRows(ctx, [["Incident type", "incident_type"], ["Incident category", "incident_category"], ["Potential / actual severity", (record) => `${val(record.spec.incident_severity)}${incidentLevel(record.spec.incident_severity) ? ` — ${incidentLevel(record.spec.incident_severity)}` : ""}`]])],
    event: (ctx) => [fieldRows(ctx, [["Detailed event description", (record) => ctx.anon.text(record.description) || missing], ["Exact location", (record) => record.location || missing]]), ...locationPin(ctx)],
    people: (ctx) => [fieldRows(ctx, [["People involved", "people_involved"], ["Injury classification", "injury_classification"], ["Nature of injury", "injury_nature"], ["Body part", "body_part"], ["Environmental impact", "environmental_impact"], ["Property damage", "property_damage"]])],
    response: (ctx) => [fieldRows(ctx, [["Immediate response", "immediate_response"], ["Authorities / client notified", "authorities_notified"], ["Authority / party", "authority"], ["Notified at", (record) => formatDateTime(record.spec.notified_at)], ["Witnesses", "witnesses"]])],
    investigation: (ctx) => [fieldRows(ctx, [["Investigation required", "investigation_required"], ["Findings / root cause", "investigation_findings"]])],
    actions: (ctx) => {
      const rows = Array.isArray(ctx.record.spec.corrective_actions) ? ctx.record.spec.corrective_actions : [];
      const actions = new Map((ctx.records.action ?? []).map((action) => [action.id, action]));
      return rows.length ? [table(["Action", "Owner", "Due date", "Status"], rows.map((row) => [val(row.action), ctx.anon.name(row.owner, "Person") || missing, formatDate(row.due), status(actions.get(row.action_id)?.status ?? "Open")]))] : [];
    },
    evidence_log: (ctx) => [recordPhotos(ctx), kv([["Related HSE observation", specValue(ctx.record.spec, "related_observation", ctx)]]), signoffLogTable(eventsFor(ctx, ctx.record), ctx)],
    signature: (ctx) => recordSignatures(ctx, [
      { label: "Reported by", role: "Supervisor / HSE Officer", match: (event) => /submit|report|create|sign/i.test(String(event.action)) },
      ...(eventsFor(ctx, ctx.record).some((event) => contractorActions.has(String(event.action))) ? [{ label: "Contractor response", role: "Contractor", contractorActions: ["respond", "acknowledge"], match: (event) => contractorActions.has(String(event.action)) }] : []),
    ]),
  },
  inspection: {
    scope: (ctx) => [fieldRows(ctx, [["Inspection type", "inspection_type"], ["Inspection category", "inspection_category"], ["Discipline", "discipline"], ["Work activity / material", "related_record"], ["Location", (record) => record.location || missing], ["Drawing / specification reference", "drawing_reference"]]), ...locationPin(ctx)],
    checklist: (ctx) => {
      const items = checklistItems(ctx.record);
      if (!items.length) return [];
      const count = (answer) => items.filter((item) => item.answer === answer).length;
      return [p(`Checklist: ${val(ctx.record.spec.inspection_category)} · version ${val(ctx.record.spec.checklist_version)}`),
        table(["No.", "Check item", "Answer", "Comment", "Photo ref."], items.map((item) => [item.number, item.answer === "Not OK" ? { text: item.question, bold: true } : item.question, item.answer === "Not OK" ? { text: item.answer, bold: true, status: "red" } : item.answer, item.comment || missing, item.photo || missing])),
        p(`${count("OK")} OK, ${count("Not OK")} Not OK, ${count("N.A.")} N.A.`)];
    },
    result: (ctx) => {
      const items = checklistItems(ctx.record);
      const result = inspectionOutcome(ctx.record.spec.inspection_result) || val(ctx.record.spec.inspection_result);
      const ok = items.filter((item) => item.answer === "OK").length;
      return [{ kind: "result", text: `${result} (${val(ctx.record.spec.inspection_result)})`, status: statusTone(result) }, fieldRows(ctx, [["Findings", "findings"], ["Finding type", "finding_types"]]),
        ...(items.length ? [p(renderSentence("The inspection result is {{result}}: {{ok}} of {{items}} items complied.", { result, ok: String(ok), items: String(items.length) }))] : [])];
    },
    follow_up: (ctx) => [fieldRows(ctx, [["Corrective action", "corrective_action"], ["Responsible contractor", "responsible_contractor"], ["Re-inspection date", (record) => formatDate(record.spec.reinspection_date)], ["NCR reference", "ncr_reference"]])],
    photos_log: (ctx) => [recordPhotos(ctx), signoffLogTable(eventsFor(ctx, ctx.record), ctx)],
    signature: (ctx) => recordSignatures(ctx, [
      { label: "Inspected by", role: "Supervisor", match: (event) => /submit|inspect|complete|sign/i.test(String(event.action)) && !/witness/i.test(String(event.action)) },
      ...(eventsFor(ctx, ctx.record).some((event) => /witness/i.test(String(event.action))) ? [{ label: "Witness", role: "Contractor", contractorActions: ["witness"], match: (event) => /witness/i.test(String(event.action)) }] : []),
    ]),
  },
  ncr_summary: { table: (ctx) => ncrSummary(ctx) },
  inspection_summary: {
    table: (ctx) => [...inspectionsTable(ctx), ...(ctx.kpis.inspections.total ? [kv([["Pass", formatCount(ctx.kpis.inspections.pass)], ["Fail", formatCount(ctx.kpis.inspections.fail)], ["Pass rate (%)", formatPercent(ctx.kpis.inspections.passRate)]])] : [])],
    details: (ctx) => (ctx.records.inspection ?? []).filter((record) => inRange(record.day, ctx.period.start, ctx.period.end)).flatMap((record) => [heading(`${record.recordId} · ${record.title || val(record.spec.inspection_type)}`), kv([["Result", status(val(record.result))], ["Findings", val(record.spec.findings)], ["Corrective action", val(record.spec.corrective_action)], ["NCR reference", val(record.spec.ncr_reference)]])]),
  },
  delay: { by_cause: delayAnalysis, register: delaysTable },
  workforce: { matrix: (ctx) => [...workforceMatrix(ctx), ...workforceWeekBlocks(ctx).slice(0, 1)], averages: (ctx) => workforceWeekBlocks(ctx).slice(1) },
  materials: { groups: (ctx) => materialsTables(ctx, false), register: (ctx) => materialsTables(ctx, true).slice(1) },
  quality: { inspections: (ctx) => [...inspectionsTable(ctx), ...qualityBlocks(ctx).slice(0, 2)], ncr: (ctx) => ncrSummary(ctx), issues: (ctx) => issuesTiBlocks(ctx).slice(3) },
  hse: { observations: (ctx) => hseBlocks(ctx).slice(0, 2), incidents: (ctx) => (ctx.kpis.incidents.count ? hseBlocks(ctx).slice(ctx.kpis.hse.new ? 2 : 0) : []), actions: (ctx) => actionsTable(ctx, ctx.kpis.lists.actions.filter((action) => /hse/i.test(action.source))) },
  change_orders: { register: (ctx) => changeOrderRegister(ctx, ctx.kpis.lists.periodCo, true) },
  contractor_performance: { performance: contractorPerformance },
  actions: { open: (ctx) => actionsTable(ctx, ctx.kpis.lists.actions), overdue: (ctx) => actionsTable(ctx, ctx.kpis.lists.overdueActions) },
  documents: { documents: (ctx) => documentRegister(ctx) },
  delay_record: genericRecord(), technical_instruction: genericRecord(), issue: genericRecord(), agreement: genericRecord(), single_record: genericRecord(),
};

function ncrSummary(ctx) {
  const rows = (ctx.records.ncr ?? []).filter((record) => inRange(record.createdDay, ctx.period.start, ctx.period.end) || (record.isOpen && record.createdDay <= ctx.period.end));
  if (!rows.length) return [];
  return [table(["ID", "Title", "Severity", "Status", "Raised", "Age (days)", "Target date"], rows.map((record) => [linkCell(record, ctx), record.title || missing, status(record.severity || missing), status(record.isOpen && record.dueDay && record.dueDay < ctx.cutoff ? "Overdue" : record.status), formatDate(record.createdDay), formatCount(dayDifference(record.createdDay, record.isClosed && record.closedDay ? record.closedDay : ctx.period.end)), formatDate(record.dueDay)])), ...qualityBlocks(ctx).filter((block) => block.kind !== "quote").slice(-2)];
}

/** Word v2.0 §11.2 Document Register / Outstanding Submittals (O-3): current revision of every project document. */
const finishedReview = /^(approved|accepted|approved_with_comments|for_information|for_construction|superseded|withdrawn|issued)$/i;
function documentRegister(ctx) {
  const documents = Array.isArray(ctx.documents) ? ctx.documents : [];
  if (!documents.length) return [];
  const row = (doc) => [doc.number || missing, doc.title || missing, doc.revision || missing, doc.discipline || missing, formatDate(doc.received), status(String(doc.reviewStatus || "–").replace(/_/g, " "))];
  const outstanding = documents.filter((doc) => !finishedReview.test(String(doc.reviewStatus ?? "")));
  return [
    table(["Document", "Title", "Revision", "Discipline", "Received", "Review status"], documents.map(row), { widths: [16, 30, 8, 14, 12, 14] }),
    heading(ctx.language === "nl" ? "Openstaande indieningen" : "Outstanding submittals"),
    ...(outstanding.length ? [table(["Document", "Title", "Revision", "Discipline", "Received", "Review status"], outstanding.map(row), { widths: [16, 30, 8, 14, 12, 14] })] : [empty(ctx.language === "nl" ? "Geen openstaande indieningen." : "No outstanding submittals.")]),
  ];
}

function relatedBlocks(ctx) {
  const spec = ctx.record.spec;
  const related = [spec.related_record, spec.related_inspection, spec.ncr_reference, spec.related_observation].filter(Boolean);
  const attachments = Array.isArray(spec.attachments) ? spec.attachments : [];
  const blocks = [];
  if (related.length) blocks.push(kv(related.map((id, index) => [`Related record ${index + 1}`, String(id)])));
  const photos = recordPhotos(ctx);
  if (photos) blocks.push(photos);
  if (attachments.length) blocks.push(table(["Attachment (file name)"], attachments.map((item) => [val(item.name ?? item)])));
  return blocks;
}

/** §7.4/7.5/7.6/7.7: location with drawing crop and pin where the record holds one (drawing pin of lib/drawings). */
function locationPin(ctx) {
  // O-2: the drawing excerpt with the pin of this record (drawing_pins, read with the reader's rights).
  const pins = ctx.pins?.get?.(ctx.record.id) ?? [];
  return pins.map((pin) => ({ kind: "drawing_pin", id: pin.id, fileId: pin.fileId, page: pin.page ?? 1, x: Number(pin.x), y: Number(pin.y),
    caption: `${pin.drawingName || "Drawing"}${pin.page > 1 ? `, page ${pin.page}` : ""} · ${ctx.record.recordId}${pin.note ? ` · ${pin.note}` : ""}` }));
}

const ncrDefinitions = { Minor: "Deviation with no effect on safety, function or durability; correctable within normal work.", Major: "Deviation that affects function, durability or compliance and needs a formal disposition.", Critical: "Deviation that affects structural safety or life safety; work stops until the disposition is agreed." };
const severityDefinition = (severity) => ncrDefinitions[severity] ?? "";
const incidentLevels = { "Level 1 - Minor": "minor, no lasting consequence", "Level 2 - Moderate": "medical treatment or limited damage", "Level 3 - Serious": "restricted work or significant damage", "Level 4 - Major": "lost time injury or major damage", "Level 5 - Critical": "fatality, permanent disability or major environmental damage" };
const incidentLevel = (level) => incidentLevels[level] ?? "";

/** §7.8 Single record: all visible fields of the form in Excel order (lib/forms/spec-forms.ts), photos, sign-off log. */
function genericRecord() {
  return {
    fields: (ctx) => {
      const fields = ctx.formFields?.[ctx.record.form] ?? [];
      const spec = ctx.record.spec;
      const rows = [["Record ID", ctx.record.recordId], ["Title", ctx.record.title || missing], ["Status", status(ctx.record.status)]];
      for (const field of fields) {
        if (field.hidden || field.autoBarOnly) continue;
        const value = spec[field.key];
        if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) continue;
        rows.push([field.label?.en ?? field.key, specValue(spec, field.key, ctx)]);
      }
      if (ctx.record.remarks) rows.push(["Remarks", ctx.record.remarks]);
      // G08: a workforce record is the headcount of one day report: every contractor and discipline row with the total.
      if (ctx.record.form === "workforce") {
        const group = (ctx.records.workforce ?? []).filter((row) => row.recordId === ctx.record.recordId);
        const total = group.reduce((sum, row) => sum + (Number(row.number) || 0), 0);
        return [kv(rows), table(["Contractor", "Discipline", "Workers"], [...group.map((row) => [row.contractor || missing, row.discipline || missing, String(row.number ?? 0)]), ["Total", "", String(total)]]), ...locationPin(ctx)];
      }
      return [kv(rows), ...locationPin(ctx)];
    },
    contractor_response: contractorResponseBlock,
    photos: (ctx) => [recordPhotos(ctx)],
    signoff_log: (ctx) => [signoffLogTable(eventsFor(ctx, ctx.record), ctx)],
    signature: (ctx) => recordSignatures(ctx, [
      { label: "Prepared by", role: "Supervisor", match: (event) => /submit|create|sign|raise|issue/i.test(String(event.action)) },
      ...(eventsFor(ctx, ctx.record).some((event) => /acknowledge/i.test(String(event.action))) ? [{ label: "Acknowledged by", role: "Contractor", contractorActions: ["acknowledge"], match: (event) => /acknowledge/i.test(String(event.action)) }] : []),
    ]),
  };
}

function milestoneBlocks(ctx) {
  const milestones = Array.isArray(ctx.settings.milestones) ? ctx.settings.milestones : [];
  const impacted = ctx.kpis.lists.delays.filter((row) => String(row.spec.milestone_impact ?? "").trim());
  if (!milestones.length && !impacted.length) return [];
  return [heading("Milestones"), table(["Milestone", "Planned", "Achieved", "Schedule / milestone impact"], [
    ...milestones.map((item) => [val(item.name), formatDate(item.planned_date), formatDate(item.achieved_date), missing]),
    ...impacted.map((row) => [row.recordId, missing, missing, `${val(row.spec.milestone_impact)}${String(row.spec.critical_path) === "Yes" ? " (critical path)" : ""}`]),
  ])];
}

/** Attaches the Excel v5.0 field definitions for the generic record template (loaded once by the caller). */
export function withFormFields(model, fields) { return { ...model, formFields: fields }; }
export { builders as _builders };
