/**
 * Rapportsjablonen v1.2 §2: the scheduled report as PDF and Word (V5-09 extended). The content is the recipient's
 * snapshot (public.scheduled_report_snapshot_v12, built with the recipient's own rights); the report is made by the same
 * model, filters, sentence library and Word → PDF pipeline as the report builder.
 */
import { createHash } from "node:crypto";
import { buildReportModel } from "./model.mjs";
import { reportTypeById } from "./report-types.mjs";
import { prepareReportAssets } from "./assets.mjs";
import { renderWordAndPdf } from "./convert.mjs";
import { applyReportFilters, defaultLogo } from "./server.mjs";
import { specForms } from "../../forms/spec-forms.ts";
import { addDays } from "./format.mjs";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** The v1.2 type of a schedule: the template's report choice when it is a v1.2 type, else by frequency. */
export function scheduledType(payload) {
  const choice = payload.template?.reportChoice;
  if (choice && reportTypeById(choice) && !reportTypeById(choice).record) return choice;
  return payload.schedule?.frequency === "monthly" ? "monthly" : payload.schedule?.frequency === "weekly" ? "weekly" : "daily";
}

/** The history start the snapshot needs for the builder's calculations (project start, at most a year back). */
export function scheduledHistoryStart(periodStart, projectStart) {
  const yearBack = addDays(periodStart, -365);
  return projectStart && projectStart > yearBack ? projectStart : yearBack;
}

/**
 * @param {Record<string, any>} payload  scheduled_report_snapshot_v12 result
 * @param {{ env?: Record<string, string | undefined>, now?: Date, previousChoices?: Record<string, string>, library?: any }} [options]
 */
export async function buildScheduledReportV12(payload, { env = process.env, now = new Date(), previousChoices = {}, library } = {}) {
  const type = scheduledType(payload);
  const template = payload.template ?? {};
  const project = payload.project ?? {};
  const settings = project.report_settings ?? {};
  const parties = project.parties ?? [];
  const snapshot = applyReportFilters({ ...payload.snapshot, project: { ...(payload.snapshot?.project ?? {}), id: project.id } }, template.filter?.scope ? { ...template.filter, ...template.filter.scope } : template.filter);
  const signoffs = new Map();
  for (const event of payload.signoffs ?? []) signoffs.set(event.record_id, [...(signoffs.get(event.record_id) ?? []), event]);
  const model = buildReportModel({
    type,
    project: { id: project.id, name: project.name, code: project.code, client: project.client_name ?? parties.find((party) => party.party_type === "client")?.name, contractors: parties.filter((party) => party.active && party.party_type === "contractor").map((party) => party.name), startDate: project.start_date },
    period: { start: payload.period.start, end: payload.period.end }, snapshot, signoffs, settings, formFields: specForms, appUrl: env.NEXT_PUBLIC_SITE_URL ?? "",
    options: { generatedAt: now.toISOString(), language: settings.language ?? "en", photoMode: template.photoMode, previousChoices, ...(library ? { library } : {}) },
  });
  const assets = await prepareReportAssets(model, { logo: settings.logo ?? (await defaultLogo()), font: env.REPORT_FONT_FAMILY || "Gadugi" });
  const { docx, pdf } = await renderWordAndPdf(model, assets, { env });
  const files = [
    { fileName: model.meta.fileName("pdf"), bytes: pdf, contentType: "application/pdf", sha256: sha256(pdf) },
    { fileName: model.meta.fileName("docx"), bytes: docx, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", sha256: sha256(docx) },
  ];
  return { title: `${model.meta.title} · ${model.meta.period.label}`, type, files, model, permissions: payload.permissions ?? [] };
}
