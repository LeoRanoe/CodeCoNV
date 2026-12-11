#!/usr/bin/env node
/**
 * Rapportsjablonen v1.2 A9: a Daily Supervision Report with 24 photos is ready within 30 seconds and smaller than 10 MB;
 * the weekly (< 25 MB), monthly (< 40 MB) report and the data package (< 25 MB) are measured against their targets too.
 * Photos are synthetic 4032 × 3024 camera-size images (textured, not flat colour, so they compress like site photos).
 * The time covers the whole server path: photo resize (1600 px, JPEG 80 %), Word, LibreOffice conversion to PDF/A-2b.
 *
 *   REPORT_CONVERTER_URL=http://127.0.0.1:3410 node scripts/report-v12-performance.mjs <outdir>
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import * as fixture from "../tests/fixtures/report-v12/fixture.mjs";
import { buildReportModel } from "../lib/reports/v12/model.mjs";
import { prepareReportAssets } from "../lib/reports/v12/assets.mjs";
import { renderWordAndPdf } from "../lib/reports/v12/convert.mjs";
import { buildDataPackage } from "../lib/reports/v12/data-package.mjs";
import { renderReportDocx } from "../lib/reports/v12/docx.mjs";

const outDir = process.argv[2] ?? "output/report-v12-performance";
await mkdir(outDir, { recursive: true });
const env = { REPORT_CONVERTER_URL: process.env.REPORT_CONVERTER_URL ?? "http://127.0.0.1:3410" };
const logo = await readFile(new URL("../public/codeco-logo-pdf.png", import.meta.url));

/** A textured synthetic photo the size of a phone camera picture. */
async function cameraPhoto(seed) {
  const noise = await sharp({ create: { width: 1008, height: 756, channels: 3, noise: { type: "gaussian", mean: 120 + (seed % 5) * 10, sigma: 45 } } }).blur(1.2).png().toBuffer();
  return sharp(noise).resize(4032, 3024, { kernel: "cubic" }).modulate({ hue: (seed * 37) % 360, saturation: 0.6 }).jpeg({ quality: 92 }).toBuffer();
}
const photos = new Map();
const photoBytes = async (photo) => { if (!photos.has(photo.number)) photos.set(photo.number, await cameraPhoto(photo.number)); return photos.get(photo.number); };

/** The fixture with n photos on the given days, spread over 4 records (6 per record = the daily maximum). */
function snapshotWithPhotos(days, perDay) {
  const base = fixture.snapshot();
  const owners = ["CDC-2026-014-WO-2026-0004", "CDC-2026-014-WC-2026-0001", "CDC-2026-014-INS-2026-0003", "CDC-2026-014-DEL-2026-0002"];
  const captures = [];
  for (const day of days) for (let index = 0; index < perDay; index++) {
    const number = captures.length + 1;
    captures.push({ id: `00000000-0000-4000-9000-${String(number).padStart(12, "0")}`, project_id: fixture.PROJECT, capture_number: `CDC-2026-014-PH-2026-${String(100 + number).padStart(4, "0")}`, capture_type: "photo", status: "active", title: `Site photo ${number}`, description: `Progress photo ${number}`, captured_at: `${day}T${String(10 + (index % 8)).padStart(2, "0")}:${String(index).padStart(2, "0")}:00Z`, building_id: index % 2 ? fixture.ids.BLOCK_B : fixture.ids.BLOCK_A, location_label: `Level ${1 + (index % 3)}`, file_id: `00000000-0000-4000-9100-${String(number).padStart(12, "0")}`, spec: { photo_category: "Progress", source_record_id: owners[index % 4] }, version: 1 });
  }
  return { ...base, visual_captures: captures, files: captures.map((capture) => ({ id: capture.file_id, original_name: `${capture.capture_number}.jpg` })) };
}

async function measure(label, type, period, snapshot, targetMb, options = {}) {
  const started = Date.now();
  photos.clear();
  const model = buildReportModel({ type, project: fixture.project, period, snapshot, signoffs: fixture.signoffs(), options: { generatedAt: "2026-11-23T12:00:00Z", preparedBy: { name: "S. Supervisor", role: "Supervisor" }, ...options } });
  const sourceStarted = Date.now();
  const assets = await prepareReportAssets(model, { logo, loadPhoto: photoBytes, font: "Gadugi" });
  const generationStarted = Date.now();
  const { docx, pdf } = await renderWordAndPdf(model, assets, { env });
  const ms = Date.now() - started;
  await writeFile(join(outDir, `${label}.docx`), docx);
  await writeFile(join(outDir, `${label}.pdf`), pdf);
  const photoCount = model.sections.flatMap((section) => section.blocks.filter((block) => block.kind === "photos").flatMap((block) => block.photos)).length;
  const row = { label, type, photos: photoCount, ms, photoSourceMs: generationStarted - sourceStarted, pdfMb: +(pdf.byteLength / 1048576).toFixed(2), docxMb: +(docx.byteLength / 1048576).toFixed(2), targetMb, withinSize: pdf.byteLength < targetMb * 1048576 && docx.byteLength < targetMb * 1048576 };
  console.log(JSON.stringify(row));
  return { row, model, assets };
}

const results = [];
const daily = await measure("A9-daily-24-photos", "daily", { start: "2026-11-18", end: "2026-11-18" }, snapshotWithPhotos(["2026-11-18"], 24), 10);
results.push({ ...daily.row, withinTime: daily.row.ms <= 30_000 });
const weekDays = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"];
const weekly = await measure("weekly-photo-appendix", "weekly", { start: "2026-11-16", end: "2026-11-22" }, snapshotWithPhotos(weekDays, 8), 25);
results.push(weekly.row);
results.push((await measure("monthly-12-large", "monthly", { start: "2026-11-01", end: "2026-11-30" }, snapshotWithPhotos(weekDays, 8), 40)).row);
// The data package of the weekly report with its photos (1024 px).
const ruleBased = { ...weekly.model, ownText: { executiveSummary: null, narrative: null } };
const pack = await buildDataPackage(weekly.model, { docx: await renderReportDocx(ruleBased, weekly.assets), signoffs: fixture.signoffs(), loadPhoto: photoBytes });
await writeFile(join(outDir, pack.fileName), pack.bytes);
results.push({ label: "weekly-data-package", type: "zip", photos: pack.data.photos.length, mb: +(pack.bytes.byteLength / 1048576).toFixed(2), targetMb: 25, withinSize: !pack.tooLarge });
console.log(JSON.stringify(results.at(-1)));
await writeFile(join(outDir, "performance.json"), JSON.stringify({ measuredAt: new Date().toISOString(), node: process.version, converter: env.REPORT_CONVERTER_URL, results }, null, 2));
