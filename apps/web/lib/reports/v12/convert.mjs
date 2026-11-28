/**
 * Rapportsjablonen v1.2 §3 Bron / §10: server-side conversion of the generated .docx to PDF with LibreOffice through a
 * self-hosted Gotenberg service (open source, no external API). The PDF is PDF/A-2b (§3 voorkeur), A4, with embedded
 * fonts, selectable text and a bookmark per heading.
 *
 * Configuration (per environment, never a public endpoint): REPORT_CONVERTER_URL (e.g. http://127.0.0.1:3410) and
 * optionally REPORT_CONVERTER_TOKEN (sent as Authorization: Bearer, for a converter behind an authenticating proxy).
 * The request carries only the generated .docx; nothing else leaves the server.
 */
import { renderReportDocx } from "./docx.mjs";

export class ConverterUnavailableError extends Error {
  constructor(message) { super(message); this.name = "ConverterUnavailableError"; }
}

export function converterUrl(env = process.env) {
  const url = env.REPORT_CONVERTER_URL?.trim() ?? "";
  return url.replace(/\/+$/, "");
}

/** docx bytes → PDF/A-2b bytes. */
export async function convertDocxToPdf(docx, { fileName = "report.docx", env = process.env, fetchImpl = fetch, timeoutMs = 90_000 } = {}) {
  const base = converterUrl(env);
  if (!base) throw new ConverterUnavailableError("REPORT_CONVERTER_URL is not configured.");
  const form = new FormData();
  form.append("files", new Blob([docx], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), fileName.endsWith(".docx") ? fileName : `${fileName}.docx`);
  form.append("pdfa", "PDF/A-2b");
  form.append("updateIndexes", "true");
  form.append("exportBookmarks", "true");
  form.append("exportFormFields", "false");
  form.append("losslessImageCompression", "false");
  form.append("quality", "85");
  form.append("maxImageResolution", "300");
  const headers = { "Gotenberg-Output-Filename": "report" };
  if (env.REPORT_CONVERTER_TOKEN?.trim()) headers.authorization = `Bearer ${env.REPORT_CONVERTER_TOKEN.trim()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${base}/forms/libreoffice/convert`, { method: "POST", body: form, headers, signal: controller.signal });
    if (!response.ok) throw new ConverterUnavailableError(`The document converter answered ${response.status}.`);
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof ConverterUnavailableError) throw error;
    throw new ConverterUnavailableError(`The document converter could not be reached (${error instanceof Error ? error.message : String(error)}).`);
  } finally {
    clearTimeout(timer);
  }
}

/** The PDF's outline (bookmarks) with the 1-based page of each entry. */
export async function pdfOutline(pdf) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(pdf), disableFontFace: true, useSystemFonts: false, isEvalSupported: false });
  const document = await task.promise;
  const outline = (await document.getOutline()) ?? [];
  const out = [];
  const walk = async (items, level) => {
    for (const item of items) {
      let page = null;
      try {
        const destination = typeof item.dest === "string" ? await document.getDestination(item.dest) : item.dest;
        if (destination?.[0]) page = (await document.getPageIndex(destination[0])) + 1;
      } catch { page = null; }
      out.push({ level, text: String(item.title ?? "").trim(), page });
      if (item.items?.length) await walk(item.items, level + 1);
    }
  };
  await walk(outline, 1);
  const pages = document.numPages;
  await task.destroy();
  return { outline: out, pages };
}

/**
 * Word first, then the PDF from exactly that Word file. For reports with a table of contents the page numbers are read
 * from the converted PDF's bookmarks and written into the Word TOC (so Word shows a filled contents page without
 * updating fields); the final PDF is converted from that final Word file.
 */
export async function renderWordAndPdf(model, assets, options = {}) {
  let docx = await renderReportDocx(model, assets);
  let pdf = await convertDocxToPdf(docx, { fileName: model.meta.fileName("docx"), ...options });
  if (model.type.toc) {
    const { outline } = await pdfOutline(pdf);
    const toc = outline.filter((entry) => entry.level === 1 && /^\d+\s/.test(entry.text) && entry.page).map((entry) => {
      const section = model.sections.find((item) => entry.text.startsWith(`${item.number} `));
      return { level: 1, text: entry.text.replace(/\s+/g, " "), page: entry.page, href: section ? `section_${section.id}` : undefined };
    });
    docx = await renderReportDocx(model, { ...assets, toc });
    pdf = await convertDocxToPdf(docx, { fileName: model.meta.fileName("docx"), ...options });
  }
  return { docx, pdf };
}
