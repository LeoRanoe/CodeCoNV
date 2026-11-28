import { createHash } from "node:crypto";
import { get } from "@vercel/blob";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { authenticateStorageRequest, isBlobServerConfigured, storageErrorResponse, storageJson } from "@/lib/storage/server";
import { buildServerReport, renderServerDataPackage, renderServerReport, reportKey } from "@/lib/reports/v12/server.mjs";
import { ConverterUnavailableError } from "@/lib/reports/v12/convert.mjs";
import { reportDataJson, workbook } from "@/lib/reports/v12/data-package.mjs";
import { reportTypeById } from "@/lib/reports/v12/report-types.mjs";
import { logEvent, requestIdFrom } from "@/lib/observability/log";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Rapportsjablonen v1.2 report endpoint (§2, §3, §12). One authorised selection for every output:
 * - output "summary": the rule-based text, key figures and section list (shown next to own text before export, §12.3);
 * - output "preview" / "pdf": the PDF converted on the server from the generated Word file (print-faithful preview);
 * - output "docx": the Word file; "zip": the §12.2 data package; "issue": Word + PDF frozen as a version (optionally
 *   published to the Client Portal through share_to_portal).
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
  publishToPartyId: z.uuid().optional(),
  options: z.object({
    sections: z.array(z.string().max(40)).max(40).optional(),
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
}).refine((value) => value.period || value.recordId, { message: "A period or a record is required" });

type FileRow = { id: string; storage_provider?: string; storage_object_key?: string };

/** Reads a stored file with the caller's rights (Blob for uploads, report_file_contents for frozen issues). */
function fileReader(client: SupabaseClient) {
  return async (file: FileRow) => {
    if (file.storage_provider === "database") {
      const row = await client.from("report_file_contents").select("content").eq("file_id", file.id).maybeSingle();
      const content = row.data?.content as string | undefined;
      return content ? Buffer.from(content.replace(/^\\x/, ""), "hex") : null;
    }
    if (!isBlobServerConfigured() || !file.storage_object_key) return null;
    const result = await get(file.storage_object_key, { access: "private" });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  };
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const fileResponse = (bytes: Uint8Array, name: string, type: string, inline = false) => new Response(Buffer.from(bytes), {
  headers: {
    "content-type": type,
    "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name.replace(/[^A-Za-z0-9._-]+/g, "-")}"`,
    "cache-control": "no-store",
    "x-report-sha256": sha256(bytes),
  },
});

export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const { userClient } = await authenticateStorageRequest(request);
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return storageJson({ error: "The report request is incomplete.", issues: parsed.error.issues.map((issue) => issue.message) }, 400);
    const body = parsed.data;
    const type = reportTypeById(body.type);
    if (!type) return storageJson({ error: "Unknown report type." }, 400);
    if (type.record && !body.recordId) return storageJson({ error: "Choose the record for this report." }, 400);

    // Doubled or retried requests for the same generation run once (§2 "voorkom dubbele jobs").
    let jobId: string | null = null;
    if (body.idempotencyKey && (body.output === "issue" || body.output === "zip")) {
      const claim = await userClient.rpc("claim_report_generation_job", { p_project_id: body.projectId, p_idempotency_key: body.idempotencyKey, p_request: body });
      if (claim.error) throw claim.error;
      const job = claim.data as { id: string; status: string; run: boolean; result: unknown };
      if (!job.run) return storageJson({ job }, job.status === "done" ? 200 : 202);
      jobId = job.id;
    }

    const built = await buildServerReport(userClient, { projectId: body.projectId, type: body.type, period: body.period, recordId: body.recordId, options: body.options, appUrl: new URL(request.url).origin, publishing: body.output === "issue" && Boolean(body.publishToPartyId) });
    const model = built.model;
    const readFileBytes = fileReader(userClient);
    const log = (kind: string, name: string, bytes: Uint8Array | null) => userClient.rpc("log_report_export", {
      p_project_id: body.projectId, p_report_type: type.id, p_kind: kind, p_period_start: model.meta.period.start, p_period_end: model.meta.period.end,
      p_record_code: model.meta.record?.recordId ?? null, p_anonymized: Boolean(body.options.anonymize), p_include_photos: body.options.includePhotos !== false,
      p_file_name: name, p_sha256: bytes ? sha256(bytes) : null, p_size_bytes: bytes?.byteLength ?? null,
    });

    if (body.output === "summary") {
      await log("preview", "summary", null);
      return storageJson({
        title: model.meta.title, period: model.meta.period, fileName: model.meta.fileName("pdf"), sections: model.sections.map((section) => ({ id: section.id, number: section.number, title: section.title })),
        ruleBasedText: model.summary.sentences, keyFigures: model.summary.keyFigures, ownText: model.ownText, choices: model.summary.choices, libraryVersion: model.summary.libraryVersion,
      });
    }
    if (body.output === "xlsx") {
      const data = reportDataJson(model, { signoffs: built.signoffs, anonymize: Boolean(body.options.anonymize), includePhotos: false });
      const bytes = new Uint8Array(await (await workbook(model, data)).arrayBuffer());
      const name = model.meta.fileName("xlsx");
      await log("xlsx", name, bytes);
      return fileResponse(bytes, name, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    }
    if (body.output === "zip") {
      const pack = await renderServerDataPackage(built, { readFileBytes, anonymize: Boolean(body.options.anonymize), includePhotos: body.options.includePhotos !== false });
      await log("zip", pack.fileName, pack.bytes);
      if (jobId) await userClient.rpc("finish_report_generation_job", { p_job_id: jobId, p_ok: true, p_result: { fileName: pack.fileName, sha256: sha256(pack.bytes), bytes: pack.bytes.byteLength }, p_failure: null });
      const response = fileResponse(pack.bytes, pack.fileName, "application/zip");
      if (pack.tooLarge) response.headers.set("x-report-warning", "The data package is larger than 25 MB; choose fewer photos or the option without photos.");
      return response;
    }

    const rendered = await renderServerReport(built, { readFileBytes });
    const limit = (model.type.targetMb ?? 25) * 1024 * 1024;
    const warning = rendered.pdf.byteLength > limit || rendered.docx.byteLength > limit ? `The report is larger than ${model.type.targetMb} MB; choose thumbnails or fewer photos.` : "";
    if (body.output === "issue") {
      const issue = await userClient.rpc("issue_report_version", {
        p_project_id: body.projectId, p_report_type: type.id, p_report_key: reportKey(model), p_period_start: model.meta.period.start, p_period_end: model.meta.period.end,
        p_record_id: model.meta.record?.id ?? null, p_record_code: model.meta.record?.recordId ?? null, p_title: `${model.meta.title} · ${model.meta.period.label}`,
        p_settings: { sections: model.sections.map((section) => section.id), options: { ...body.options, ownText: undefined }, filters: model.meta.filters, language: model.meta.language, generatedAt: model.meta.generatedAt, cutoff: model.meta.cutoff },
        p_sentence_choices: model.summary.choices, p_library_version: Number(built.library.version) || 0,
        p_own_text: Object.fromEntries(Object.entries(body.options.ownText ?? {}).filter(([, text]) => text?.trim()).map(([key, text]) => [key, { text, author: built.project.id ? "issuer" : "", at: new Date().toISOString() }])),
        p_scope: { permissions: built.permissions, anonymized: Boolean(body.options.anonymize), filters: body.options.filters ?? {} },
        p_docx_name: model.meta.fileName("docx"), p_docx_base64: Buffer.from(rendered.docx).toString("base64"), p_pdf_name: model.meta.fileName("pdf"), p_pdf_base64: Buffer.from(rendered.pdf).toString("base64"),
        p_client_party_id: body.publishToPartyId ?? null, p_publication_type: ["daily", "weekly", "monthly", "quality", "hse", "inspection", "delay", "contractor_performance"].includes(type.id) ? type.id : "other",
      });
      if (issue.error) throw issue.error;
      await log("issue", model.meta.fileName("pdf"), rendered.pdf);
      if (jobId) await userClient.rpc("finish_report_generation_job", { p_job_id: jobId, p_ok: true, p_result: issue.data, p_failure: null });
      return storageJson({ issue: issue.data, warning });
    }
    const asWord = body.output === "docx";
    const bytes = asWord ? rendered.docx : rendered.pdf;
    const name = model.meta.fileName(asWord ? "docx" : "pdf");
    await log(body.output === "preview" ? "preview" : asWord ? "docx" : "pdf", name, bytes);
    const response = fileResponse(bytes, name, asWord ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf", body.output === "preview");
    response.headers.set("x-report-generation-ms", String(rendered.ms));
    if (warning) response.headers.set("x-report-warning", warning);
    return response;
  } catch (error) {
    if (error instanceof ConverterUnavailableError) {
      logEvent("error", "api", "report_converter_unavailable", { requestId, error });
      return storageJson({ error: "The PDF service is not available right now; the report was not made. Try again in a moment.", retry: true }, 503);
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "REPORT_RECORD_NOT_AVAILABLE") return storageJson({ error: "The record is not available to you for a report." }, 404);
    if (message === "REPORT_PROJECT_NOT_AVAILABLE") return storageJson({ error: "The project is not available to you." }, 404);
    return storageErrorResponse(error, request);
  }
}
