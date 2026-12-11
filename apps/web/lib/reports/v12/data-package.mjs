/**
 * Rapportsjablonen v1.2 §12.2: the data package of a report ("Export data for summary" / record "Export data").
 * One ZIP with README.txt, report_data.json (fixed schema, schema_version), report_data.xlsx, photos/ (≤ 1024 px,
 * <photo no>_<record-ID>.jpg) with photo_index.csv, and report_rule_based.docx. Same period, forms, filters and rights as
 * the report: it is made from the same report model. Drafts and records outside the user's rights are never in it (the
 * model's records already exclude them). No signature images in the JSON.
 */
import JSZip from "jszip";
import { reportWorkbook } from "../register-xlsx.mjs";
import { preparePhoto } from "./assets.mjs";
import { makeAnonymiser, anonRole } from "./model.mjs";
import { specForms } from "../../forms/spec-forms.ts";
import { sectionForms as selectionSectionForms } from "./form-selection.mjs";

export const dataSchemaVersion = "codeco.report-data.v1";
export const packageTargetBytes = 25 * 1024 * 1024;

const formNames = {
  workforce: "Workforce", works_ongoing: "Works Ongoing", works_completed: "Works Completed", delivery: "Materials Delivery", inspection: "Inspections",
  issue: "Issue", ncr: "NCR", hse: "HSE", hse_incident: "HSE Incident", delay_report: "Project Delay Report", technical_instruction: "Technical Instructions",
  change_order: "Change Order", agreement: "Agreements Made", lessons_learned: "Lessons Learned", photo: "Photos", action: "Actions",
};
const specKeyOf = { workforce: "workforce", photo: "photo" };

/** Excel v5.0 field label of a spec key (lib/forms/spec-forms.ts), or the key itself. */
function fieldLabel(form, key) {
  const field = (specForms[specKeyOf[form] ?? form] ?? []).find((item) => item.key === key);
  return field?.label?.en ?? key;
}

const skip = (key) => /(_ref|_refs|^_rules|^_original|row_id|lists_version)$/.test(key) || key.startsWith("_");

/** One record as report_data.json writes it. */
function exportRecord(record, signoffs, anon) {
  const fields = {};
  for (const [key, value] of Object.entries(record.spec ?? {})) {
    if (skip(key) || value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length)) continue;
    const ref = String(record.spec[`${key}_ref`] ?? "");
    let out = value;
    if (anon.enabled && (ref.startsWith("user:") || ["people_involved", "witnesses", "person_involved", "responsible_person"].includes(key))) {
      out = Array.isArray(value) ? value.map((item) => anon.name(typeof item === "string" ? item : JSON.stringify(item))) : String(value).split(/[;\n]/).map((item) => anon.name(item.trim())).join("; ");
    } else if (Array.isArray(value) && value.length && typeof value[0] === "object") {
      out = value.map((row) => Object.fromEntries(Object.entries(row).filter(([name]) => !skip(name)).map(([name, inner]) => [name, anon.enabled && ["owner", "person", "name"].includes(name) ? anon.name(String(inner)) : inner])));
    }
    fields[fieldLabel(record.form, key)] = out;
  }
  // Free text of other fields: a primed person name inside it becomes the same role + number (company names stay).
  if (anon.enabled) for (const [label, value] of Object.entries(fields)) if (typeof value === "string") fields[label] = anon.text(value);
  if (record.form === "workforce") Object.assign(fields, { Contractor: record.contractor, "Worker discipline": record.discipline, Number: record.number, "Report date": record.day });
  const events = (signoffs.get?.(record.id) ?? []);
  const person = (event) => (event.actor_name ? anon.name(event.actor_name, anonRole(event.actor_role || event.stage_role)) : null);
  return {
    record_id: record.recordId,
    form: formNames[record.form] ?? record.form,
    title: anon.text(record.title),
    status: record.status,
    date: record.day,
    created: record.createdDay,
    closed: record.closedDay || null,
    due: record.dueDay || null,
    responsible: record.contractor || null,
    building: record.building || null,
    location: record.location || null,
    description: anon.text(record.description) || null,
    remarks: anon.text(record.remarks) || null,
    fields,
    contractor_responses: events.filter((event) => ["acknowledge", "respond", "resubmit", "witness", "contractor_response"].includes(String(event.action))).map((event) => ({ action: event.action, by: person(event), company: event.actor_organization, at: event.created_at, response: anon.text(event.comments || "") })),
    signoff_summary: events.map((event) => ({ action: event.action, name: person(event), role: event.actor_role || event.stage_role, company: event.actor_organization, at: event.created_at, comment: anon.text(event.comments || "") || null })),
  };
}

/** The rule-based text per section (the summary sentences and every text block of the sections). */
function ruleBasedText(model) {
  const sections = { summary: model.summary.ruleBasedText };
  for (const section of model.sections) {
    const texts = section.blocks.filter((block) => ["p", "empty", "result"].includes(block.kind)).map((block) => block.text);
    if (texts.length) sections[section.id] = texts.join("\n");
  }
  return sections;
}

/** report_data.json (§12.2). Pure: the same model gives the same document (except the photo file names chosen). */
export function reportDataJson(model, { signoffs = new Map(), anonymize = false, includePhotos = true, anon: given } = {}) {
  const anon = given ?? packageAnonymiser(model, anonymize, signoffs);
  // Each record once, in its first section; Weather only holds the Works Ongoing records no other section takes.
  const seen = new Set();
  const visibleIds = model.sections.map((section) => section.id);
  const once = (records) => records.filter((record) => !seen.has(record.id) && seen.add(record.id));
  const sectionRecords = (sectionId) => {
    if (sectionId === "weather" && visibleIds.some((id) => id !== "weather" && sectionForms(model.type.id, id).includes("works_ongoing"))) return [];
    // The records the section prints by ID (open items from before the period, the actions it lists) and its forms' records of the period.
    return once([...(model.sectionRecords?.[sectionId] ?? []), ...sectionForms(model.type.id, sectionId).flatMap((form) => model.records[form] ?? [])])
      .map((record) => exportRecord(record, signoffs, anon));
  };
  const sections = model.sections.map((section) => ({
    number: section.number,
    id: section.id,
    title: section.title,
    records: section.id === "documents" ? (model.documents ?? []).map(exportDocument) : sectionRecords(section.id),
    supervisor_remark: section.blocks.find((block) => block.kind === "remark")?.text ?? null,
    empty_sentence: section.blocks.find((block) => block.kind === "empty")?.text ?? null,
  }));
  // A per-record report (§12.2 "Export data" in a record): the record itself is in its first section.
  if (model.type.record && !sections.some((section) => section.records.length)) {
    const first = sections.find((section) => section.id !== "summary") ?? sections[0];
    if (first) first.records = Object.values(model.records ?? {}).flat().map((record) => exportRecord(record, signoffs, anon));
  }
  const photos = model.sections.flatMap((section) => section.blocks.filter((block) => block.kind === "photos").flatMap((block) => block.photos));
  return {
    schema_version: dataSchemaVersion,
    meta: {
      project: model.meta.project.name, project_code: model.meta.project.code, report_type: model.type.label, report_type_id: model.type.id,
      period: { start: model.meta.period.start, end: model.meta.period.end, label: model.meta.period.label }, record_id: model.meta.record?.recordId ?? null,
      filters: model.meta.filters, language: model.meta.language, version: model.meta.version, generated_at: model.meta.generatedAt, cutoff: model.meta.cutoff,
      anonymized: anonymize, sentence_library_version: model.summary.libraryVersion,
    },
    kpis: model.kpis,
    kpis_previous: model.kpisPrevious,
    sections,
    photos: includePhotos ? photos.map((photo) => ({ file: `photos/${photoFileName(photo)}`, number: photo.number, record_id: photo.recordId, taken_at: photo.takenAt, location: photo.location, caption: anon.text(photo.caption) })) : [],
    rule_based_text: ruleBasedText(model),
  };
}

/**
 * The data package's anonymiser: seeded with the report's own table, so a person keeps the role + number the Word and
 * PDF give them; signers of records outside the printed sections are added in the same way.
 */
export function packageAnonymiser(model, anonymize, signoffs = new Map()) {
  const anon = makeAnonymiser(Boolean(anonymize), model.anonymisation ?? []);
  if (anon.enabled) for (const event of [...(signoffs.values?.() ?? [])].flat()) if (event.actor_name) anon.name(event.actor_name, anonRole(event.actor_role || event.stage_role));
  return anon;
}

/**
 * G07: which forms' records a section of a period report exports: the same forms the builder's selection keys on
 * (form-selection.mjs), Weather from the Works Ongoing records it reads, and the tables of the §7.8 register reports.
 * Records a section prints by ID are exported with it as well (model.sectionRecords).
 */
const typeSectionForms = {
  ncr_summary: { table: ["ncr"] }, inspection_summary: { table: ["inspection"], details: ["inspection"] }, delay: { by_cause: ["delay_report"], register: ["delay_report"] },
  workforce: { matrix: ["workforce"], averages: ["workforce"] }, materials: { groups: ["delivery"], register: ["delivery"] },
  quality: { inspections: ["inspection"], ncr: ["ncr"], issues: ["issue"] }, hse: { observations: ["hse"], incidents: ["hse_incident"], actions: ["action"] },
  change_orders: { register: ["change_order"] }, actions: { open: ["action"], overdue: ["action"] },
};
function sectionForms(type, sectionId) {
  return typeSectionForms[type]?.[sectionId] ?? (sectionId === "weather" ? ["works_ongoing"] : selectionSectionForms[sectionId] ?? []);
}

/** A Project Document of the Document Register report as a data-package row. */
const exportDocument = (doc) => ({
  record_id: String(doc.number || doc.id || ""), form: "Project Documents", title: doc.title || "", status: String(doc.reviewStatus || "").replace(/_/g, " "), date: doc.received || null,
  fields: Object.fromEntries(Object.entries({ Revision: doc.revision, Discipline: doc.discipline, Received: doc.received }).filter(([, value]) => value)), contractor_responses: [], signoff_summary: [],
});

export const photoFileName = (photo) => `${photo.number}_${String(photo.recordId).replace(/[^A-Za-z0-9._-]+/g, "-")}.jpg`;

/** JSON Schema of report_data.json (draft 2020-12), shipped as docs and used by the tests (A15). */
export const reportDataSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://codeco.app/schemas/report-data.v1.json",
  title: "CODECO report data package (report_data.json)",
  type: "object",
  required: ["schema_version", "meta", "kpis", "kpis_previous", "sections", "photos", "rule_based_text"],
  additionalProperties: false,
  properties: {
    schema_version: { const: dataSchemaVersion },
    meta: {
      type: "object",
      required: ["project", "project_code", "report_type", "report_type_id", "period", "filters", "language", "version", "generated_at", "cutoff", "anonymized"],
      properties: {
        project: { type: "string" }, project_code: { type: "string" }, report_type: { type: "string" }, report_type_id: { type: "string" },
        period: { type: "object", required: ["start", "end"], properties: { start: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, end: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, label: { type: "string" } } },
        record_id: { type: ["string", "null"] }, filters: { type: "string" }, language: { enum: ["en", "nl"] }, version: { type: "integer", minimum: 1 },
        generated_at: { type: "string" }, cutoff: { type: "string" }, anonymized: { type: "boolean" }, sentence_library_version: { type: ["integer", "string"] },
      },
    },
    kpis: { type: "object" },
    kpis_previous: { type: "object" },
    sections: {
      type: "array",
      items: {
        type: "object", required: ["number", "id", "title", "records"],
        properties: {
          number: { type: "integer" }, id: { type: "string" }, title: { type: "string" }, supervisor_remark: { type: ["string", "null"] }, empty_sentence: { type: ["string", "null"] },
          records: { type: "array", items: { type: "object", required: ["record_id", "form", "status", "fields", "signoff_summary"], properties: { record_id: { type: "string" }, form: { type: "string" }, status: { type: "string" }, fields: { type: "object" }, signoff_summary: { type: "array", items: { type: "object", not: { anyOf: [{ required: ["signature_image"] }, { required: ["image"] }] } } } } } },
        },
      },
    },
    photos: { type: "array", items: { type: "object", required: ["file", "number", "record_id"], properties: { file: { type: "string", pattern: "^photos/\\d+_[A-Za-z0-9._-]+\\.jpg$" }, number: { type: "integer" }, record_id: { type: "string" }, taken_at: { type: ["string", "null"] }, location: { type: "string" }, caption: { type: "string" } } } },
    rule_based_text: { type: "object", additionalProperties: { type: "string" } },
  },
};

const csv = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

/**
 * The ZIP. `docx` is the rule-based Word file (report_rule_based.docx: the report without own text). `loadPhoto` reads a
 * photo's original bytes with the caller's rights.
 */
export async function buildDataPackage(model, { docx, signoffs = new Map(), anonymize = false, includePhotos = true, loadPhoto } = {}) {
  const anon = packageAnonymiser(model, anonymize, signoffs);
  const data = reportDataJson(model, { signoffs, anonymize, includePhotos, anon });
  const zip = new JSZip();
  const fixedDate = new Date(model.meta.generatedAt);
  const add = (name, content) => zip.file(name, content, { date: fixedDate });
  add("README.txt", [
    "CODECO Supervision · data package for an own executive summary (Rapportsjablonen v1.2 §12.2)",
    "",
    `Project: ${model.meta.project.name} (${model.meta.project.code})`,
    `Report type: ${model.type.label}`,
    `Period: ${model.meta.period.label}${model.meta.record ? ` · record ${model.meta.record.recordId}` : ""}`,
    `Filters: ${model.meta.filters}`,
    `Generated: ${model.meta.generatedLabel} (America/Paramaribo)`,
    `Data up to (cut-off): ${model.meta.cutoffLabel}`,
    `Version: v${model.meta.version}`,
    `Names anonymised: ${anonymize ? "yes (persons as role + number; company names kept)" : "no"}`,
    "",
    "Contents:",
    `- report_data.json  structured data (UTF-8), schema_version ${dataSchemaVersion}: meta, kpis, kpis_previous, sections, photos, rule_based_text`,
    "- report_data.xlsx  the same data for people: sheet KPI (this and the previous period) and one sheet per form",
    includePhotos ? "- photos/           the selected photos, at most 1024 px, named <photo no>_<record-ID>.jpg, with photo_index.csv" : "- photos/           not included (option 'without photos')",
    "- report_rule_based.docx  the report as the app makes it, for structure and house style",
    "",
    "Drafts and records outside your rights are never included. Signature images are not in this package.",
  ].join("\r\n"));
  add("report_data.json", JSON.stringify(data, null, 2));
  add("report_data.xlsx", new Uint8Array(await (await workbook(model, data)).arrayBuffer()));
  if (includePhotos) {
    const photos = model.sections.flatMap((section) => section.blocks.filter((block) => block.kind === "photos").flatMap((block) => block.photos));
    const index = ["file,number,record_id,taken_at,location,caption"];
    for (const photo of photos) {
      const bytes = loadPhoto ? await loadPhoto(photo).catch(() => null) : null;
      if (bytes) add(`photos/${photoFileName(photo)}`, (await preparePhoto(bytes, { longSide: 1024, quality: 80 })).bytes);
      index.push([photoFileName(photo), photo.number, photo.recordId, photo.takenAt, photo.location, anon.text(photo.caption)].map(csv).join(","));
    }
    add("photos/photo_index.csv", `﻿${index.join("\r\n")}\r\n`);
  }
  if (docx) add("report_rule_based.docx", docx);
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { bytes, data, tooLarge: bytes.byteLength > packageTargetBytes, fileName: `${model.meta.fileStem}_data.zip` };
}

/** report_data.xlsx: sheet KPI (this and the previous period) and one sheet per form; also the builder's Download Excel. */
export async function workbook(model, data) {
  const flat = (value) => (value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : value);
  const kpiRows = [];
  const walk = (prefix, current, previous) => {
    for (const [key, value] of Object.entries(current ?? {})) {
      const name = prefix ? `${prefix}.${key}` : key;
      if (value && typeof value === "object" && !Array.isArray(value)) walk(name, value, previous?.[key]);
      else kpiRows.push([name, flat(value), flat(previous?.[key])]);
    }
  };
  walk("", data.kpis, data.kpis_previous);
  const byForm = new Map();
  for (const section of data.sections) for (const record of section.records) byForm.set(record.form, [...(byForm.get(record.form) ?? []), record]);
  const sheets = [{ name: "KPI", headers: ["Indicator", "This period", "Previous period"], rows: kpiRows }];
  for (const [form, records] of byForm) {
    const keys = [...new Set(records.flatMap((record) => Object.keys(record.fields)))];
    sheets.push({ name: form.slice(0, 31), headers: ["Record ID", "Status", "Date", "Responsible", "Remarks", ...keys], rows: records.map((record) => [record.record_id, record.status, record.date, record.responsible ?? "", record.remarks ?? "", ...keys.map((key) => flat(record.fields[key]))]) });
  }
  return reportWorkbook({ title: `${model.type.label} · ${model.meta.period.label}`, metadata: [`Project: ${model.meta.project.name}`, `Generated: ${model.meta.generatedLabel}`, `Data up to: ${model.meta.cutoffLabel}`, `Filters: ${model.meta.filters}`], sheets });
}
