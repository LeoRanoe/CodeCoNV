#!/usr/bin/env node
/**
 * Rapportsjablonen v1.2 evidence: generates every report type from the synthetic fixture set as Word and PDF through the
 * real pipeline (model → .docx → LibreOffice/Gotenberg → PDF/A-2b) and writes them with a manifest (sizes, hashes,
 * timings) to the output folder.
 *
 *   REPORT_CONVERTER_URL=http://127.0.0.1:3410 node scripts/report-v12-samples.mjs <outdir> [type ...]
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import * as fixture from "../tests/fixtures/report-v12/fixture.mjs";
import { buildReportModel } from "../lib/reports/v12/model.mjs";
import { prepareReportAssets } from "../lib/reports/v12/assets.mjs";
import { renderWordAndPdf } from "../lib/reports/v12/convert.mjs";
import { reportTypes } from "../lib/reports/v12/report-types.mjs";
import { specForms } from "../lib/forms/spec-forms.ts";

const outDir = process.argv[2] ?? "output/report-v12-samples";
const only = process.argv.slice(3);
await mkdir(outDir, { recursive: true });

const records = { change_order: "CDC-2026-014-CO-2026-0001", ncr: "CDC-2026-014-NCR-2026-0001", hse_incident: "CDC-2026-014-INC-2026-0001", inspection: "CDC-2026-014-INS-2026-0003", delay_record: "CDC-2026-014-PDR-2026-0002", technical_instruction: "CDC-2026-014-TI-2026-0001", issue: "CDC-2026-014-ISS-2026-0001", agreement: "CDC-2026-014-AGR-2026-0001", single_record: "CDC-2026-014-DEL-2026-0002" };
const periods = { daily: { start: "2026-11-18", end: "2026-11-18" }, monthly: { start: "2026-11-01", end: "2026-11-30" } };

/** A synthetic site photo (no real person or place): a coloured field with the photo number. */
export async function syntheticPhoto(number, size = [2400, 1800]) {
  const [width, height] = size;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#${(0x557799 + number * 0x0a1f13).toString(16).slice(-6)}"/><stop offset="1" stop-color="#d8c9a3"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" font-size="220" text-anchor="middle" fill="#ffffff" font-family="Arial">TEST PHOTO ${number}</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer();
}

const manifest = [];
const logo = await readFile(new URL("../public/codeco-logo-pdf.png", import.meta.url));
const env = { REPORT_CONVERTER_URL: process.env.REPORT_CONVERTER_URL ?? "http://127.0.0.1:3410" };
for (const type of reportTypes.filter((item) => !only.length || only.includes(item.id))) {
  const started = Date.now();
  const model = buildReportModel({
    type: type.id, project: fixture.project, period: periods[type.id] ?? { start: "2026-11-16", end: "2026-11-22" }, recordId: records[type.id],
    snapshot: fixture.snapshot(), signoffs: fixture.signoffs?.() ?? new Map(), appUrl: "https://app.example.test", formFields: specForms, pins: fixture.pins(),
    documents: [
      { number: "S-201", title: "Ground floor slab reinforcement", revision: "B", discipline: "Structural", received: "2026-11-10", reviewStatus: "approved" },
      { number: "A-101", title: "Ground floor plan", revision: "C", discipline: "Architectural", received: "2026-11-17", reviewStatus: "under_review" },
      { number: "E-301", title: "Lighting layout", revision: "A", discipline: "Electrical", received: "2026-11-18", reviewStatus: "revise_and_resubmit" },
    ],
    settings: { pmIssuedBy: type.id === "monthly", milestones: [{ name: "Ground floor slab Block A", planned_date: "2026-11-10", achieved_date: "2026-11-12" }] },
    options: { generatedAt: "2026-11-23T12:00:00Z", version: 1, language: process.env.REPORT_LANGUAGE ?? "en", preparedBy: { name: "S. Supervisor", role: "Supervisor", company: "CODECO N.V." }, issuedBy: { name: "P. Manager", role: "Project Manager (Supervision)" }, remarks: { summary: "Contractor was reminded verbally about harness use on 18-11." } },
  });
  const assets = await prepareReportAssets(model, { logo, loadPhoto: async (photo) => syntheticPhoto(photo.number), loadDrawing: async () => ({ bytes: fixture.drawingBytes(), mime: "application/pdf" }), font: "Gadugi" });
  const { docx, pdf } = await renderWordAndPdf(model, assets, { env });
  const docxName = model.meta.fileName("docx");
  const pdfName = model.meta.fileName("pdf");
  await writeFile(join(outDir, docxName), docx);
  await writeFile(join(outDir, pdfName), pdf);
  const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
  manifest.push({ type: type.id, label: type.label, source: type.source, docx: docxName, pdf: pdfName, docxBytes: docx.byteLength, pdfBytes: pdf.byteLength, docxSha256: sha(docx), pdfSha256: sha(pdf), ms: Date.now() - started, sections: model.sections.map((section) => `${section.number} ${section.title}`), summary: model.summary.sentences.map((sentence) => `${sentence.code}${sentence.letter}`) });
  console.log(`${type.id.padEnd(24)} ${pdfName.padEnd(60)} ${String(pdf.byteLength).padStart(8)} B  ${Date.now() - started} ms`);
}
await writeFile(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
