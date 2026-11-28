/**
 * Rapportsjablonen v1.2 §3 and §4: the Word file (.docx) of a report, made from the report model. It is the leading
 * file: the PDF is converted from exactly these bytes on the server (convert.mjs), so Word and PDF share content,
 * numbering and pagination (R3).
 *
 * - Real Word text with the built-in styles Heading 1 / Heading 2 / Normal (shown as Kop 1 / Kop 2 / Standaard in a
 *   Dutch Word), real tables, an automatic table of contents (TOC field) for week and month reports.
 * - A4 portrait, 2 cm margins; sections marked `landscape` (wide tables) get a landscape page.
 * - House style v1.2 (§3 Lettertype, §4.3): Gadugi 10 pt text, 9 pt tables, headings 14/12 pt; Heading 1 and table
 *   headers amber #FFC000 with black bold text; Heading 2 yellow bar #FFFF00; label column #E7E6E6; borders #A6A6A6;
 *   header/footer #595959; amber lines.
 * - Header on every page: logo (≈1.2 cm) left, "project · title · period/record" right. Footer: company line left,
 *   "Generated … · data up to … · v…" centre, "Page X of Y" right.
 * - Executive Summary and Narrative are Word content controls (w:sdt) named ExecutiveSummary and Narrative (§12.3).
 */
import {
  AlignmentType, BorderStyle, Bookmark, LineRuleType, Document, ExternalHyperlink, Footer, Header, HeadingLevel, ImageRun, LevelFormat, Packer, PageBreak,
  PageNumber, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableOfContents, TableRow, TabStopType, TextRun, VerticalAlign, WidthType,
} from "docx";
import JSZip from "jszip";

export const defaultFont = "Gadugi";
const cm = (value) => Math.round(value * 566.93); // twips
const pageWidth = 11906;
const pageHeight = 16838;
const margin = cm(2);
const portraitContent = pageWidth - 2 * margin;
const landscapeContent = pageHeight - 2 * margin;

const words = {
  en: { generated: "Generated", dataUpTo: "data up to", page: "Page", of: "of", contents: "Contents", preparedBy: "Prepared by", project: "Project", projectCode: "Project code", client: "Client", contractors: "Contractor(s)", period: "Period", record: "Record", version: "Version", issueDate: "Issue date", filters: "Filters", weekday: "Day", reportNumber: "Report number", supervisor: "Supervisor", date: "Date", narrative: "Narrative" },
  nl: { generated: "Aangemaakt", dataUpTo: "gegevens t/m", page: "Pagina", of: "van", contents: "Inhoud", preparedBy: "Opgesteld door", project: "Project", projectCode: "Projectcode", client: "Opdrachtgever", contractors: "Aannemer(s)", period: "Periode", record: "Record", version: "Versie", issueDate: "Uitgiftedatum", filters: "Filters", weekday: "Dag", reportNumber: "Rapportnummer", supervisor: "Supervisor", date: "Datum", narrative: "Toelichting" },
};

/**
 * @param {any} model  report model (model.mjs)
 * @param {{ logo?: Uint8Array | null, photos?: Map<string, { bytes: Uint8Array, width: number, height: number }>, charts?: Map<number, { bytes: Uint8Array, width: number, height: number }>, signatures?: Map<string, { bytes: Uint8Array, width: number, height: number }>, font?: string, toc?: Array<{ level: number, text: string, page: number }> }} assets
 */
export async function renderReportDocx(model, assets = {}) {
  const font = assets.font || defaultFont;
  const c = model.branding.colors;
  const w = words[model.meta.language] ?? words.en;
  const run = (text, extra = {}) => new TextRun({ text: String(text ?? ""), font, ...extra });

  const headerFor = () => new Header({
    children: [new Paragraph({
      spacing: { line: 240, lineRule: LineRuleType.AUTO },
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: c.accent, space: 4 } },
      tabStops: [{ type: TabStopType.RIGHT, position: 20000 }],
      children: [
        ...(assets.logo ? [new ImageRun({ type: "png", data: assets.logo.bytes ?? assets.logo, transformation: logoSize(assets.logo) })] : [run("CODECO", { bold: true, size: 20 })]),
        run("\t"),
        run(model.meta.headerRight, { size: 16, color: c.headerFooter }),
      ],
    })],
  });
  const footerFor = () => new Footer({
    children: [
      new Paragraph({
        style: "ReportFooter",
        border: { top: { style: BorderStyle.SINGLE, size: 8, color: c.accent, space: 4 } },
        children: [run(model.meta.companyLine, { size: 14, color: c.headerFooter })],
      }),
      new Paragraph({
        style: "ReportFooter",
        tabStops: [{ type: TabStopType.RIGHT, position: 20000 }],
        children: [
          run(`${w.generated} ${model.meta.generatedLabel} · ${w.dataUpTo} ${model.meta.cutoffLabel} · v${model.meta.version}`, { size: 14, color: c.headerFooter }),
          run("\t"),
          new TextRun({ font, size: 14, color: c.headerFooter, children: [`${w.page} `, PageNumber.CURRENT, ` ${w.of} `, PageNumber.TOTAL_PAGES] }),
        ],
      }),
    ],
  });

  const cellBorders = { top: border(c.border), bottom: border(c.border), left: border(c.border), right: border(c.border) };
  const noBorders = { top: none(), bottom: none(), left: none(), right: none() };
  const para = (children, extra = {}) => new Paragraph({ children, spacing: { after: 100 }, ...extra });

  const statusRun = (text, tone, size = 16) => {
    const fill = tone === "green" ? c.green : tone === "red" ? c.red : tone === "orange" ? c.orange : null;
    return fill ? run(` ${text} `, { size, bold: true, color: "FFFFFF", shading: { type: ShadingType.CLEAR, fill, color: "auto" } }) : run(text, { size });
  };
  const cellRuns = (cell, size) => {
    if (cell && typeof cell === "object") {
      if (cell.link) return [new ExternalHyperlink({ link: cell.link, children: [run(cell.text, { size, color: "0563C1", underline: {} })] })];
      if (cell.status) return [statusRun(cell.text, cell.status, size)];
      return [run(cell.text, { size, bold: Boolean(cell.bold) })];
    }
    return [run(cell ?? "", { size })];
  };
  const tableCell = (cell, { header = false, label = false, width, total = false } = {}) => new TableCell({
    borders: cellBorders,
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    shading: header ? { type: ShadingType.CLEAR, fill: c.heading1, color: "auto" } : label ? { type: ShadingType.CLEAR, fill: c.label, color: "auto" } : total ? { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" } : undefined,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    verticalAlign: VerticalAlign.TOP,
    children: [new Paragraph({ children: header || total ? [run(typeof cell === "object" && cell ? cell.text : cell, { size: 18, bold: true })] : cellRuns(cell, 18) })],
  });

  const renderTable = (block, contentWidth) => {
    const columns = block.columns.length;
    const widths = block.widths ? block.widths.map((part) => Math.round((part / block.widths.reduce((a, b) => a + b, 0)) * contentWidth)) : Array(columns).fill(Math.floor(contentWidth / columns));
    const rows = [new TableRow({ tableHeader: true, children: block.columns.map((label, index) => tableCell(label, { header: true, width: widths[index] })) })];
    for (const row of block.rows) rows.push(new TableRow({ cantSplit: true, children: row.map((cell, index) => tableCell(cell, { width: widths[index] })) }));
    if (block.totals) rows.push(new TableRow({ children: block.totals.map((cell, index) => tableCell(cell, { total: true, width: widths[index] })) }));
    return [new Table({ rows, width: { size: contentWidth, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED }), para([])];
  };
  const renderKv = (block, contentWidth) => {
    const labelWidth = Math.round(contentWidth * 0.34);
    return [new Table({
      width: { size: contentWidth, type: WidthType.DXA }, columnWidths: [labelWidth, contentWidth - labelWidth], layout: TableLayoutType.FIXED,
      rows: block.rows.map(([label, value]) => new TableRow({ cantSplit: true, children: [
        new TableCell({ borders: cellBorders, width: { size: labelWidth, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: c.label, color: "auto" }, margins: { top: 40, bottom: 40, left: 80, right: 80 }, children: [new Paragraph({ children: [run(label, { size: 18, bold: true })] })] }),
        new TableCell({ borders: cellBorders, width: { size: contentWidth - labelWidth, type: WidthType.DXA }, margins: { top: 40, bottom: 40, left: 80, right: 80 }, children: String(typeof value === "object" && value ? value.text : value).split("\n").map((line, index) => new Paragraph({ children: index === 0 && typeof value === "object" ? cellRuns(value, 18) : [run(line, { size: 18 })] })) }),
      ] })),
    }), para([])];
  };

  const photoCaption = (photo) => `${photo.number}. ${photo.takenAtLabel} · ${photo.location} · ${photo.recordId}${photo.caption ? ` · ${photo.caption}` : ""}`;
  const renderPhotos = (block, contentWidth) => {
    const perRow = block.layout === "thumbnails" ? 3 : block.layout === "four" ? 2 : 1;
    const maxHeightCm = block.layout === "thumbnails" ? 4.2 : block.layout === "four" ? 8.5 : block.layout === "two" ? 10.5 : 10.5;
    const cellWidth = Math.floor(contentWidth / perRow);
    const rows = [];
    for (let index = 0; index < block.photos.length; index += perRow) {
      const slice = block.photos.slice(index, index + perRow);
      rows.push(new TableRow({ cantSplit: true, children: [...slice, ...Array(perRow - slice.length).fill(null)].map((photo) => new TableCell({
        borders: noBorders, width: { size: cellWidth, type: WidthType.DXA }, margins: { top: 60, bottom: 120, left: 60, right: 60 },
        children: photo ? [
          new Paragraph({ spacing: { line: 240, lineRule: LineRuleType.AUTO }, alignment: AlignmentType.CENTER, children: assets.photos?.get(photo.id) ? [new ImageRun({ type: "jpg", data: assets.photos.get(photo.id).bytes, transformation: fit(assets.photos.get(photo.id), (cellWidth - 160) / 566.93, maxHeightCm), altText: { name: `Photo ${photo.number}`, description: photoCaption(photo), title: photo.recordId } })] : [run(`[photo ${photo.number} not available]`, { size: 16, italics: true })] }),
          new Paragraph({ children: [photo.link ? new ExternalHyperlink({ link: photo.link, children: [run(photoCaption(photo), { size: 14, color: "404040" })] }) : run(photoCaption(photo), { size: 14, color: "404040" })] }),
        ] : [new Paragraph({ children: [] })],
      })) }));
    }
    return [new Table({ rows, width: { size: contentWidth, type: WidthType.DXA }, columnWidths: Array(perRow).fill(cellWidth), layout: TableLayoutType.FIXED }), para([])];
  };
  const renderSignatures = (block, contentWidth) => {
    const perRow = Math.min(block.boxes.length, 2) || 1;
    const width = Math.floor(contentWidth / 2);
    return [new Table({
      width: { size: width * perRow, type: WidthType.DXA }, columnWidths: Array(perRow).fill(width), layout: TableLayoutType.FIXED,
      rows: chunk(block.boxes, perRow).map((row) => new TableRow({ cantSplit: true, children: row.map((box) => new TableCell({
        borders: cellBorders, width: { size: width, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 100, right: 100 },
        children: [
          new Paragraph({ shading: { type: ShadingType.CLEAR, fill: c.label, color: "auto" }, children: [run(box.label, { bold: true, size: 18 })] }),
          new Paragraph({ spacing: { before: 80, after: 80, line: 240, lineRule: LineRuleType.AUTO }, children: box.pending ? [run(box.pendingText, { italics: true, size: 18, color: c.orange })] : assets.signatures?.get(box.image) ? [new ImageRun({ type: "png", data: assets.signatures.get(box.image).bytes, transformation: fit(assets.signatures.get(box.image), 6, 1.6) })] : [run("(signed in the app; image not stored)", { size: 16, italics: true })] }),
          new Paragraph({ children: [run(box.name || "", { bold: true, size: 18 })] }),
          new Paragraph({ children: [run([box.position, box.company].filter(Boolean).join(" · "), { size: 16 })] }),
          new Paragraph({ children: [run(box.at ? `${w.date}: ${box.at}` : "", { size: 16 })] }),
        ],
      })) })),
    }), para([])];
  };
  const renderChart = (block, contentWidth, index) => {
    const image = assets.charts?.get(index);
    if (!image) return [];
    return [new Paragraph({ spacing: { line: 240, lineRule: LineRuleType.AUTO }, alignment: AlignmentType.CENTER, children: [new ImageRun({ type: "png", data: image.bytes, transformation: fit(image, contentWidth / 566.93, 7), altText: { name: block.title, description: block.bars.map((bar) => `${bar.label}: ${bar.value}`).join(", "), title: block.title } })] }), para([run(block.title, { size: 16, italics: true })], { alignment: AlignmentType.CENTER })];
  };
  const ownTextParagraphs = (text) => text.split(/\n{2,}|\n(?=[-•*] )/).flatMap((chunkText) => chunkText.split("\n")).filter((line) => line.trim()).map((line) => {
    const bullet = /^\s*[-•*]\s+/.test(line);
    const content = line.replace(/^\s*[-•*]\s+/, "");
    const parts = content.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => (part.startsWith("**") && part.endsWith("**") ? run(part.slice(2, -2), { bold: true }) : run(part)));
    return new Paragraph({ children: parts, spacing: { after: 100 }, ...(bullet ? { numbering: { reference: "own-bullets", level: 0 } } : {}) });
  });
  const marker = (name, edge) => new Paragraph({ children: [run(`[[SDT:${name}:${edge}]]`)] });

  let chartIndex = 0;
  const renderBlocks = (blocks, contentWidth) => blocks.flatMap((block) => {
    switch (block.kind) {
      case "p": return [para([run(block.text, block.small ? { size: 16, italics: Boolean(block.footnote) } : {})])];
      case "empty": return [para([run(block.text, { italics: true })])];
      case "subheading": return [new Paragraph({ spacing: { before: 160, after: 80 }, children: [run(block.text, { bold: true, size: 20 })] })];
      case "kv": return renderKv(block, contentWidth);
      case "table": return renderTable(block, contentWidth);
      case "quote": return [new Paragraph({ indent: { left: cm(0.6) }, border: { left: { style: BorderStyle.SINGLE, size: 12, color: c.accent, space: 6 } }, spacing: { after: 100 }, children: [run(`“${block.text}”`, { italics: true }), run(" — "), block.link ? new ExternalHyperlink({ link: block.link, children: [run(block.recordId, { color: "0563C1", underline: {} })] }) : run(block.recordId)] })];
      case "remark": return [new Paragraph({ spacing: { before: 80, after: 120 }, children: [run("Supervisor remark: ", { bold: true }), run(block.text)] })];
      case "photos": return renderPhotos(block, contentWidth);
      case "signatures": return renderSignatures(block, contentWidth);
      case "chart": return renderChart(block, contentWidth, chartIndex++);
      case "result": return [new Paragraph({ spacing: { before: 120, after: 160 }, children: [statusRun(block.text, block.status, 28)] })];
      case "drawing_pin": {
        const excerpt = assets.drawings?.get(block.id);
        return [
          ...(excerpt ? [new Paragraph({ spacing: { line: 240, lineRule: LineRuleType.AUTO }, keepNext: true, children: [new ImageRun({ type: "jpg", data: excerpt.bytes, transformation: fit(excerpt, contentWidth / 566.93, 8), altText: { name: "Drawing excerpt", description: block.caption, title: block.caption } })] })] : []),
          para([run(`${model.meta.language === "nl" ? "Locatie op tekening" : "Location on drawing"}: ${block.caption}`, { size: 16, italics: !excerpt })]),
        ];
      }
      case "executive_summary": {
        const own = model.ownText.executiveSummary;
        return [marker("ExecutiveSummary", "BEGIN"), ...(own ? ownTextParagraphs(own) : [para(block.sentences.map((sentence, index) => run(`${index ? " " : ""}${sentence.text}`)))]), marker("ExecutiveSummary", "END")];
      }
      default: return [];
    }
  });

  const heading1 = (section) => new Paragraph({
    heading: HeadingLevel.HEADING_1,
    keepNext: true,
    children: [new Bookmark({ id: `section_${section.id}`, children: [run(`${section.number}  ${section.title}`)] })],
  });

  // ------------------------------------------------------------ document body
  const meta = model.meta;
  const firstChildren = [];
  if (model.type.cover) {
    firstChildren.push(
      ...(assets.logo ? [new Paragraph({ spacing: { after: 400, line: 240, lineRule: LineRuleType.AUTO }, children: [new ImageRun({ type: "png", data: assets.logo.bytes ?? assets.logo, transformation: fit(assets.logo, 7, 3) })] })] : []),
      new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: c.accent, space: 4 } }, spacing: { after: 200 }, children: [run(meta.project.name, { size: 24, color: c.headerFooter })] }),
      new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 300 }, children: [run(meta.title, { size: 40, bold: true })] }),
      ...renderKv({ rows: [
        [w.project, meta.project.name], [w.projectCode, meta.project.code || "–"], [w.client, meta.project.client], [w.contractors, meta.project.contractors.join(", ")],
        [model.type.record ? w.record : w.period, model.type.record ? `${meta.record.recordId} · ${meta.record.title || ""}`.trim() : meta.period.label],
        [w.version, `v${meta.version}`], [w.issueDate, formatDay(meta.issueDate)], [w.preparedBy, meta.preparedBy ? `${meta.preparedBy.name}, ${meta.preparedBy.role ?? w.supervisor}` : `Pending – ${w.supervisor}`],
        ...(meta.issuedBy ? [["Issued by", `${meta.issuedBy.name}, ${meta.issuedBy.role ?? "Project Manager (Supervision)"}`]] : []),
        [w.filters, meta.filters],
      ] }, portraitContent),
      new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: c.accent, space: 4 } }, children: [] }),
    );
    if (model.type.toc) {
      firstChildren.push(new Paragraph({ children: [new PageBreak()] }), new Paragraph({ spacing: { after: 160 }, children: [run(w.contents, { bold: true, size: 28 })] }));
      firstChildren.push(new TableOfContents(w.contents, { hyperlink: true, headingStyleRange: "1-2", cachedEntries: assets.toc?.map((entry) => ({ title: entry.text, level: entry.level, page: entry.page, href: entry.href })), beginDirty: !assets.toc }));
    }
    firstChildren.push(new Paragraph({ children: [new PageBreak()] }));
  } else {
    // §4.1 Daily: no cover; a header block on page 1.
    firstChildren.push(
      new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 120 }, children: [run(meta.title, { size: 32, bold: true })] }),
      ...renderKv({ rows: [
        [w.project, `${meta.project.name}${meta.project.code ? ` (${meta.project.code})` : ""}`], [w.date, `${meta.weekday} ${formatDay(meta.period.start)}`],
        [w.reportNumber, meta.reportNumber || "–"], [w.supervisor, meta.preparedBy ? `${meta.preparedBy.name}, ${meta.preparedBy.role ?? w.supervisor}` : `Pending – ${w.supervisor}`],
        [w.client, meta.project.client], [w.contractors, meta.project.contractors.join(", ")], [w.version, `v${meta.version}`], [w.filters, meta.filters],
      ] }, portraitContent),
    );
  }

  // Sections: consecutive portrait content in one docx section; a landscape report section gets its own docx section.
  const docSections = [];
  let current = { landscape: false, children: firstChildren };
  const flush = () => { if (current.children.length) docSections.push(current); };
  const sectionsBeforeAppendix = model.sections;
  for (const section of sectionsBeforeAppendix) {
    if (section.landscape !== current.landscape) { flush(); current = { landscape: section.landscape, children: [] }; }
    const width = section.landscape ? landscapeContent : portraitContent;
    current.children.push(heading1(section), ...renderBlocks(section.blocks, width));
    // §12.3 Narrative: one block before the appendices (photos / signatures) — directly before the photo or signature section.
    const next = model.sections[model.sections.indexOf(section) + 1];
    if (next && ["photos", "key_photos", "signature", "photos_log", "evidence_log"].includes(next.id) && !current.narrativeDone && !docSections.some((item) => item.narrativeDone)) {
      current.narrativeDone = true;
      current.children.push(marker("Narrative", "BEGIN"), ...(model.ownText.narrative ? [new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(w.narrative)] }), ...ownTextParagraphs(model.ownText.narrative)] : []), marker("Narrative", "END"));
    }
  }
  flush();

  const document = new Document({
    creator: "CODECO Supervision",
    title: `${meta.title} · ${meta.project.name}`,
    description: `${model.type.source} · v${meta.version}`,
    features: { updateFields: false },
    numbering: { config: [{ reference: "own-bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: cm(0.75), hanging: cm(0.45) } } } }] }] },
    styles: {
      default: {
        // R3: exact line heights (12.5 pt for 10 pt text, which also holds the 9 pt table text) so Word and LibreOffice
        // measure every line alike; paragraphs that hold an image keep an automatic height.
        document: { run: { font, size: 20, color: c.text }, paragraph: { spacing: { after: 80, line: 250, lineRule: LineRuleType.EXACT } } },
        heading1: { run: { font, size: 28, bold: true, color: c.text }, paragraph: { spacing: { before: 280, after: 140, line: 340, lineRule: LineRuleType.EXACT }, shading: { type: ShadingType.CLEAR, fill: c.heading1, color: "auto" }, keepNext: true, outlineLevel: 0 } },
        heading2: { run: { font, size: 24, bold: true, color: c.text }, paragraph: { spacing: { before: 200, after: 100, line: 300, lineRule: LineRuleType.EXACT }, shading: { type: ShadingType.CLEAR, fill: c.heading2, color: "auto" }, keepNext: true, outlineLevel: 1 } },
        title: { run: { font, size: 40, bold: true, color: c.text }, paragraph: { spacing: { line: 480, lineRule: LineRuleType.EXACT } } },
      },
      paragraphStyles: [{ id: "ReportFooter", name: "Report Footer", basedOn: "Normal", run: { font, size: 14, color: c.headerFooter }, paragraph: { spacing: { after: 0 } } }],
    },
    sections: docSections.map((section) => ({
      properties: {
        page: {
          // docx swaps width and height itself for a landscape page.
          size: { width: pageWidth, height: pageHeight, orientation: section.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
          margin: { top: margin, bottom: margin, left: margin, right: margin, header: cm(0.8), footer: cm(0.8) },
        },
      },
      headers: { default: headerFor() },
      footers: { default: footerFor() },
      children: section.children,
    })),
  });
  const bytes = await Packer.toBuffer(document);
  return await finishDocx(new Uint8Array(bytes));
}

const border = (color) => ({ style: BorderStyle.SINGLE, size: 4, color });
const none = () => ({ style: BorderStyle.NONE, size: 0, color: "FFFFFF" });
const chunk = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));
const formatDay = (day) => (day ? `${day.slice(8, 10)}-${day.slice(5, 7)}-${day.slice(0, 4)}` : "–");

/** Image size within a box (cm), keeping the aspect ratio; docx takes pixels at 96 dpi. */
function fit(image, maxWidthCm, maxHeightCm) {
  const width = image.width || 1600;
  const height = image.height || 1200;
  const scale = Math.min(maxWidthCm / (width / 37.795), maxHeightCm / (height / 37.795), 10);
  return { width: Math.round((width / 37.795) * scale * 37.795), height: Math.round((height / 37.795) * scale * 37.795) };
}
/** §4.2 logo height about 1.2 cm. */
function logoSize(logo) {
  const height = 1.2 * 37.795;
  return { width: Math.round(((logo.width || 300) / (logo.height || 100)) * height), height: Math.round(height) };
}

/**
 * Post-processing of the package: wraps the marker pairs in real content controls (w:sdt with alias and tag
 * ExecutiveSummary / Narrative), and right-aligns header/footer tabs to the page width of each section.
 */
export async function finishDocx(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  let xml = await zip.file("word/document.xml").async("string");
  for (const name of ["ExecutiveSummary", "Narrative"]) {
    const begin = new RegExp(`<w:p>(?:(?!<w:p>).)*?\\[\\[SDT:${name}:BEGIN\\]\\](?:(?!<w:p>).)*?</w:p>`, "s");
    const end = new RegExp(`<w:p>(?:(?!<w:p>).)*?\\[\\[SDT:${name}:END\\]\\](?:(?!<w:p>).)*?</w:p>`, "s");
    const startMatch = xml.match(begin);
    const endMatch = xml.match(end);
    if (!startMatch || !endMatch) continue;
    const startIndex = xml.indexOf(startMatch[0]);
    const endIndex = xml.indexOf(endMatch[0]);
    let inner = xml.slice(startIndex + startMatch[0].length, endIndex);
    const id = name === "ExecutiveSummary" ? 7101 : 7102;
    if (!inner.trim()) inner = "<w:p/>";
    const sdt = `<w:sdt><w:sdtPr><w:alias w:val="${name}"/><w:tag w:val="${name}"/><w:id w:val="${id}"/><w:lock w:val="sdtLocked"/></w:sdtPr><w:sdtContent>${inner}</w:sdtContent></w:sdt>`;
    xml = xml.slice(0, startIndex) + sdt + xml.slice(endIndex + endMatch[0].length);
  }
  zip.file("word/document.xml", xml);
  // Right tab stops at the text width of the page the header/footer belongs to (portrait 17 cm, landscape 25.7 cm).
  for (const file of Object.keys(zip.files).filter((name) => /^word\/(header|footer)\d+\.xml$/.test(name))) {
    const content = await zip.file(file).async("string");
    zip.file(file, content.replace(/w:pos="20000"/g, `w:pos="${portraitContent}"`));
  }
  const landscapeSections = (xml.match(/<w:sectPr[^>]*>(?:(?!<\/w:sectPr>).)*w:orient="landscape"(?:(?!<\/w:sectPr>).)*<\/w:sectPr>/gs) ?? []);
  if (landscapeSections.length) {
    const rels = await zip.file("word/_rels/document.xml.rels").async("string");
    for (const section of landscapeSections) {
      for (const match of section.matchAll(/<w:(header|footer)Reference [^>]*r:id="(rId\d+)"/g)) {
        const target = rels.match(new RegExp(`Id="${match[2]}"[^>]*Target="([^"]+)"`))?.[1];
        if (!target) continue;
        const path = `word/${target}`;
        const content = await zip.file(path)?.async("string");
        if (content) zip.file(path, content.replace(new RegExp(`w:pos="${portraitContent}"`, "g"), `w:pos="${landscapeContent}"`));
      }
    }
  }
  return new Uint8Array(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
}
