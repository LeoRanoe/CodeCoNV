#!/usr/bin/env node
/**
 * Rapportsjablonen v1.2 A16: own Executive Summary and Narrative replace only their own default block, in Word and in
 * the PDF converted from it; empty gives the default text (summary) or nothing (narrative). Paragraphs, bullets and
 * bold survive. Writes the two generations and own-text-check.json.
 *
 *   REPORT_CONVERTER_URL=http://127.0.0.1:3410 node scripts/report-v12-owntext.mjs <outdir>
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import JSZip from "jszip";
import * as fixture from "../tests/fixtures/report-v12/fixture.mjs";
import { buildReportModel } from "../lib/reports/v12/model.mjs";
import { prepareReportAssets } from "../lib/reports/v12/assets.mjs";
import { renderWordAndPdf, pdfOutline } from "../lib/reports/v12/convert.mjs";

const outDir = process.argv[2] ?? "output/report-v12-owntext";
await mkdir(outDir, { recursive: true });
const env = { REPORT_CONVERTER_URL: process.env.REPORT_CONVERTER_URL ?? "http://127.0.0.1:3410" };
const logo = await readFile(new URL("../public/codeco-logo-pdf.png", import.meta.url));
const ownSummary = "Week 47 went **largely to plan** despite two rain days.\n\n- Masonry Block A reached 55 %.\n- The rebar NCR is open and followed up.";
const ownNarrative = "The contractor proposed a Saturday shift to recover the customs delay.";

async function generate(label, ownText) {
  const model = buildReportModel({ type: "weekly", project: fixture.project, period: { start: "2026-11-16", end: "2026-11-22" }, snapshot: fixture.snapshot(), signoffs: fixture.signoffs(), options: { generatedAt: "2026-11-23T12:00:00Z", ownText } });
  const { docx, pdf } = await renderWordAndPdf(model, await prepareReportAssets(model, { logo }), { env });
  await writeFile(join(outDir, `${label}.docx`), docx);
  await writeFile(join(outDir, `${label}.pdf`), pdf);
  const xml = await (await JSZip.loadAsync(docx)).file("word/document.xml").async("string");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(pdf) }).promise;
  let text = "";
  for (let page = 1; page <= document.numPages; page++) text += ` ${(await (await document.getPage(page)).getTextContent()).items.map((item) => item.str).join(" ")}`;
  text = text.replace(/\s+/g, " ");
  const sdt = (name) => xml.match(new RegExp(`<w:sdt><w:sdtPr><w:alias w:val="${name}"/>.*?</w:sdt>`, "s"))?.[0] ?? "";
  return { model, xml, text, sdtSummary: sdt("ExecutiveSummary"), sdtNarrative: sdt("Narrative"), outline: (await pdfOutline(pdf)).outline.map((entry) => entry.text) };
}

const own = await generate("weekly-own-text", { executiveSummary: ownSummary, narrative: ownNarrative });
const empty = await generate("weekly-default-text", {});
const defaultOpening = empty.model.summary.sentences[0].text;
const checks = {
  word_own_summary_in_control: own.sdtSummary.includes("largely to plan") && !own.sdtSummary.includes(defaultOpening.slice(0, 40)),
  word_own_bold: /<w:b\/>(?:(?!<\/w:r>).)*largely to plan/s.test(own.sdtSummary),
  word_own_bullets: (own.sdtSummary.match(/<w:numPr>/g) ?? []).length === 2,
  word_own_narrative_in_control: own.sdtNarrative.includes("Saturday shift"),
  pdf_own_summary: own.text.includes("largely to plan") && own.text.includes("Masonry Block A reached 55 %"),
  pdf_default_replaced: !own.text.includes(defaultOpening.slice(0, 40)),
  pdf_own_narrative: own.text.includes("Saturday shift"),
  tables_and_figures_kept: own.text.includes("Man-days") && own.text.includes("10,000.50"),
  word_default_summary: empty.sdtSummary.includes(defaultOpening.slice(0, 40).replace(/&/g, "&amp;")),
  pdf_default_summary: empty.text.includes(defaultOpening.slice(0, 40)),
  narrative_empty_not_shown: empty.sdtNarrative !== "" && !empty.text.includes("Narrative") && !empty.outline.some((entry) => /Narrative/.test(entry)),
  no_author_shown_B7: !own.text.includes("written by") && !own.text.includes("Author"),
};
await writeFile(join(outDir, "own-text-check.json"), JSON.stringify({ defaultOpening, checks }, null, 2));
console.log(JSON.stringify(checks, null, 1));
if (Object.values(checks).some((value) => !value)) process.exitCode = 1;
