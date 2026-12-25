import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { z } from "zod";
import { authenticateStorageRequest, storageErrorResponse, storageJson } from "@/lib/storage/server";
import { storedFileReader } from "@/lib/reports/v12/files.mjs";
import { buildServerReport, renderServerDataPackage, renderServerReport, renderServerWord, reportKey } from "@/lib/reports/v12/server.mjs";
import { ConverterUnavailableError, converterUrl } from "@/lib/reports/v12/convert.mjs";
import { reportDataJson, workbook } from "@/lib/reports/v12/data-package.mjs";
import { reportTypeById } from "@/lib/reports/v12/report-types.mjs";
import { logEvent, requestIdFrom } from "@/lib/observability/log";
import { isNotificationEmailConfigured } from "@/lib/notifications/email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Rapportsjablonen v1.2 report endpoint (§2, §3, §10, §12). One authorised selection for every output:
 * - output "summary": the rule-based text, key figures and section list (shown next to own text before export, §12.3);
 * - output "preview" / "pdf": the PDF converted on the server from the generated Word file (print-faithful preview);
 * - output "docx": the Word file; "xlsx": the data as a workbook; "zip": the §12.2 data package; "issue": Word + PDF
 *   frozen as a version (optionally published to the Client Portal through share_to_portal).
 * - background: the same work as a job (§10 Wachtrij): the answer comes at once, report_generation_jobs shows the status
 *   and holds the result files; a failed job is retried with the same idempotency key, a doubled request never runs twice.
 * The request runs with the caller's own token, so RLS, the snapshot function and the portal rules apply (R7).
 */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const requestSchema = z.object({
  projectId: z.uuid(),
  type: z.string().min(2).max(40),
  period: z.object({ start: day, end: day }).optional(),
  recordId: z.string().min(2).max(120).optional(),
  output: z.enum(["summary", "preview", "pdf", "docx", "xlsx", "zip", "issue"]),
  idempotencyKey: z.string().min(8).max(200).optional(),
  background: z.boolean().optional(),
  publishToPartyId: z.uuid().optional(),
  options: z.object({
    sections: z.array(z.string().max(40)).max(40).optional(),
    // G07: the builder's form checkboxes (Word §11.1), the same selection for every output.
    forms: z.array(z.string().max(40)).max(40).optional(),
    photoMode: z.enum(["none", "thumbnails", "large"]).optional(),
    maxPhotosPerRecord: z.number().int().min(0).max(50).optional(),
    photosPerPage: z.union([z.literal(2), z.literal(4)]).optional(),
    remarks: z.record(z.string().max(40), z.string().max(1000)).optional(),
    ownText: z.object({ executiveSummary: z.string().max(10_000).optional(), narrative: z.string().max(10_000).optional() }).optional(),
    filters: z.record(z.string().max(40), z.union([z.string().max(200), z.array(z.string().max(200)).max(50)])).optional(),
    language: z.enum(["en", "nl"]).optional(),
    anonymize: z.boolean().optional(),
    includePhotos: z.boolean().optional(),
  }).default({}),
}).refine((value) => value.period || value.recordId, { message: "A period or a record is required" })
  .refine((value) => !value.background || value.idempotencyKey, { message: "A background job needs an idempotency key" });
type Body = z.infer<typeof requestSchema>;

const wordMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const fileResponse = (bytes: Uint8Array, name: string, type: string, inline = false) => new Response(Buffer.from(bytes), {
  headers: {
    "content-type": type,
    "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name.replace(/[^A-Za-z0-9._-]+/g, "-")}"`,
    "cache-control": "no-store",
    "x-report-sha256": sha256(bytes),
  },
});

type Produced = { kind: "file"; bytes: Uint8Array; name: string; mime: string; inline?: boolean; warning?: string; ms?: number } | { kind: "json"; data: Record<string, unknown> };
const publicationTypes = ["daily", "weekly", "monthly", "quality", "hse", "inspection", "delay", "contractor_performance"];

/** One report output made with the caller's own rights; the same work for a direct answer and a background job. */
async function produce(userClient: SupabaseClient, body: Body, origin: string, user: { id: string; email?: string | null }): Promise<Produced> {
  const type = reportTypeById(body.type)!;
  const built = await buildServerReport(userClient, { projectId: body.projectId, type: body.type, period: body.period, recordId: body.recordId, options: body.options, appUrl: origin, publishing: body.output === "issue" && Boolean(body.publishToPartyId) });
  const model = built.model;
  const anonymized = Boolean(built.anonymized);
  const readFileBytes = storedFileReader(userClient);
  const log = (kind: string, name: string, bytes: Uint8Array | null) => userClient.rpc("log_report_export", {
    p_project_id: body.projectId, p_report_type: type.id, p_kind: kind, p_period_start: model.meta.period.start, p_period_end: model.meta.period.end,
    p_record_code: model.meta.record?.recordId ?? null, p_anonymized: anonymized, p_include_photos: body.options.includePhotos !== false,
    p_file_name: name, p_sha256: bytes ? sha256(bytes) : null, p_size_bytes: bytes?.byteLength ?? null,
  });
  if (body.output === "summary") {
    await log("preview", "summary", null);
    return { kind: "json", data: {
      title: model.meta.title, period: model.meta.period, fileName: model.meta.fileName("pdf"), sections: model.sections.map((section) => ({ id: section.id, number: section.number, title: section.title })),
      ruleBasedText: model.summary.sentences, keyFigures: model.summary.keyFigures, ownText: model.ownText, choices: model.summary.choices, libraryVersion: model.summary.libraryVersion,
    } };
  }
  if (body.output === "xlsx") {
    const data = reportDataJson(model, { signoffs: built.signoffs, anonymize: anonymized, includePhotos: false });
    const bytes = new Uint8Array(await (await workbook(model, data)).arrayBuffer());
    const name = model.meta.fileName("xlsx");
    await log("xlsx", name, bytes);
    return { kind: "file", bytes, name, mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  }
  if (body.output === "zip") {
    const pack = await renderServerDataPackage(built, { readFileBytes, anonymize: anonymized, includePhotos: body.options.includePhotos !== false });
    await log("zip", pack.fileName, pack.bytes);
    return { kind: "file", bytes: pack.bytes, name: pack.fileName, mime: "application/zip", warning: pack.tooLarge ? "The data package is larger than 25 MB; choose fewer photos or the option without photos." : "" };
  }
  let rendered;
  try {
    rendered = await renderServerReport(built, { readFileBytes });
  } catch (error) {
    // The converter only makes the PDF; the Word file does not wait for it.
    if (body.output !== "docx" || !(error instanceof ConverterUnavailableError)) throw error;
    const bytes = await renderServerWord(built, { readFileBytes });
    const name = model.meta.fileName("docx");
    await log("docx", name, bytes);
    return { kind: "file", bytes, name, mime: wordMime };
  }
  const limit = (model.type.targetMb ?? 25) * 1024 * 1024;
  const warning = rendered.pdf.byteLength > limit || rendered.docx.byteLength > limit ? `The report is larger than ${model.type.targetMb} MB; choose thumbnails or fewer photos.` : "";
  if (body.output === "issue") {
    const issue = await userClient.rpc("issue_report_version", {
      p_project_id: body.projectId, p_report_type: type.id, p_report_key: reportKey(model), p_period_start: model.meta.period.start, p_period_end: model.meta.period.end,
      p_record_id: model.meta.record?.id ?? null, p_record_code: model.meta.record?.recordId ?? null, p_title: `${model.meta.title} · ${model.meta.period.label}`,
      p_settings: { sections: model.sections.map((section) => section.id), options: { ...body.options, ownText: undefined }, filters: model.meta.filters, language: model.meta.language, generatedAt: model.meta.generatedAt, cutoff: model.meta.cutoff, anonymized },
      p_sentence_choices: model.summary.choices, p_library_version: Number(built.library.version) || 0,
      // §12.3 Vastleggen: own text with author and time (internal audit; B7: never printed in the report).
      p_own_text: Object.fromEntries(Object.entries(body.options.ownText ?? {}).filter(([, text]) => text?.trim()).map(([key, text]) => [key, { text, author: user?.id ?? null, author_email: user?.email ?? null, at: new Date().toISOString() }])),
      p_scope: { permissions: built.permissions, anonymized, filters: body.options.filters ?? {}, audience: body.publishToPartyId ? "client" : "internal" },
      p_docx_name: model.meta.fileName("docx"), p_docx_base64: Buffer.from(rendered.docx).toString("base64"), p_pdf_name: model.meta.fileName("pdf"), p_pdf_base64: Buffer.from(rendered.pdf).toString("base64"),
      p_client_party_id: body.publishToPartyId ?? null, p_publication_type: publicationTypes.includes(type.id) ? type.id : "other",
    });
    if (issue.error) throw issue.error;
    await log("issue", model.meta.fileName("pdf"), rendered.pdf);
    return { kind: "json", data: { issue: issue.data, warning } };
  }
  const asWord = body.output === "docx";
  const bytes = asWord ? rendered.docx : rendered.pdf;
  const name = model.meta.fileName(asWord ? "docx" : "pdf");
  await log(body.output === "preview" ? "preview" : asWord ? "docx" : "pdf", name, bytes);
  return { kind: "file", bytes, name, mime: asWord ? wordMime : "application/pdf", inline: body.output === "preview", warning, ms: rendered.ms };
}

/** Without a configured converter trying again never helps, so the sentence names what does work. */
const converterText = () => (converterUrl()
  ? "The PDF service is not available right now; the report was not made. Try again in a moment."
  : "The PDF service is not connected yet, so a preview, a PDF and publishing do not work here. Download Word does work.");

const failureText = (error: unknown) => (error instanceof ConverterUnavailableError ? converterText() : error instanceof Error ? error.message : String((error as { message?: unknown } | null)?.message ?? error));

function answer(produced: Produced) {
  if (produced.kind === "json") return storageJson(produced.data);
  const response = fileResponse(produced.bytes, produced.name, produced.mime, produced.inline);
  if (produced.ms) response.headers.set("x-report-generation-ms", String(produced.ms));
  if (produced.warning) response.headers.set("x-report-warning", produced.warning);
  return response;
}

/** Whether a scheduled report can really go out here: it needs the PDF service and e-mail. */
export async function GET() {
  return storageJson({ schedules: Boolean(converterUrl()) && isNotificationEmailConfigured() });
}

export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const { userClient, user } = await authenticateStorageRequest(request);
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return storageJson({ error: "The report request is incomplete.", issues: parsed.error.issues.map((issue) => issue.message) }, 400);
    const body = parsed.data;
    const type = reportTypeById(body.type);
    if (!type) return storageJson({ error: "Unknown report type." }, 400);
    if (type.record && !body.recordId) return storageJson({ error: "Choose the record for this report." }, 400);
    const origin = new URL(request.url).origin;

    if (body.idempotencyKey && (body.background || body.output === "issue" || body.output === "zip")) {
      const claim = await userClient.rpc("claim_report_generation_job", { p_project_id: body.projectId, p_idempotency_key: body.idempotencyKey, p_request: { ...body, options: { ...body.options, ownText: undefined } } });
      if (claim.error) throw claim.error;
      const job = claim.data as { id: string; status: string; run: boolean; result: unknown };
      if (!job.run) return storageJson({ job }, job.status === "done" ? 200 : 202);
      const finish = async (ok: boolean, result: unknown, failure: string | null) => { await userClient.rpc("finish_report_generation_job", { p_job_id: job.id, p_ok: ok, p_result: result, p_failure: failure }); };
      const run = async () => {
        try {
          const produced = await produce(userClient, body, origin, user);
          if (produced.kind === "json") await finish(true, produced.data, null);
          else if (body.background) {
            const stored = await userClient.rpc("store_report_job_file", { p_job_id: job.id, p_file_name: produced.name, p_mime: produced.mime, p_base64: Buffer.from(produced.bytes).toString("base64") });
            if (stored.error) throw stored.error;
            await finish(true, { files: [{ id: stored.data, name: produced.name, sha256: sha256(produced.bytes), bytes: produced.bytes.byteLength }], warning: produced.warning ?? "" }, null);
          } else await finish(true, { fileName: produced.name, sha256: sha256(produced.bytes), bytes: produced.bytes.byteLength }, null);
          return produced;
        } catch (error) {
          logEvent("error", "api", "report_job_failed", { requestId, error });
          await finish(false, null, failureText(error));
          if (!body.background) throw error;
          return null;
        }
      };
      if (body.background) {
        after(async () => { await run(); });
        return storageJson({ job: { id: job.id, status: "running" } }, 202);
      }
      return answer((await run())!);
    }
    return answer(await produce(userClient, body, origin, user));
  } catch (error) {
    if (error instanceof ConverterUnavailableError) {
      logEvent("error", "api", "report_converter_unavailable", { requestId, error });
      return storageJson({ error: converterText(), retry: Boolean(converterUrl()) }, 503);
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "REPORT_RECORD_NOT_AVAILABLE") return storageJson({ error: "The record is not available to you for a report." }, 404);
    if (message === "REPORT_PROJECT_NOT_AVAILABLE") return storageJson({ error: "The project is not available to you." }, 404);
    return storageErrorResponse(error, request);
  }
}
