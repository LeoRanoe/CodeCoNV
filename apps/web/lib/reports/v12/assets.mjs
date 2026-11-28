/**
 * Rapportsjablonen v1.2 §3 Foto's and §10 Grafieken: the images a report needs, prepared on the server.
 * - Photos: at most 1600 px on the long side, JPEG quality ≈ 80 % (data package: 1024 px).
 * - Charts: drawn server-side as PNG (an SVG rasterised by sharp) and placed in Word and PDF as an image.
 * - Signatures: the PNG of the sign-off log entry, unchanged.
 */
import sharp from "sharp";

/** A photo's bytes resized to the report rule. */
export async function preparePhoto(bytes, { longSide = 1600, quality = 80 } = {}) {
  const image = sharp(Buffer.from(bytes), { failOn: "none" }).rotate();
  const resized = image.resize({ width: longSide, height: longSide, fit: "inside", withoutEnlargement: true }).jpeg({ quality, mozjpeg: true });
  const { data, info } = await resized.toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
}

/** A data: URL or bytes as PNG with its size (signatures, logo). */
export async function preparePng(source) {
  if (!source) return null;
  const bytes = typeof source === "string" ? Buffer.from(source.replace(/^data:[^;]+;base64,/, ""), "base64") : Buffer.from(source);
  const { data, info } = await sharp(bytes, { failOn: "none" }).png().toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
}

const escape = (value) => String(value).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);

/** §7.2 Workforce histogram (bars per day), as PNG. */
export async function renderBarChart(chart, { font = "Gadugi", color = "#FFC000", width = 1600, height = 640 } = {}) {
  const bars = chart.bars;
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  const left = 90;
  const bottom = 90;
  const top = 50;
  const plotWidth = width - left - 30;
  const plotHeight = height - top - bottom;
  const slot = plotWidth / Math.max(1, bars.length);
  const ticks = 4;
  const lines = Array.from({ length: ticks + 1 }, (_, index) => {
    const value = Math.round((max / ticks) * index);
    const y = top + plotHeight - (value / max) * plotHeight;
    return `<line x1="${left}" x2="${width - 30}" y1="${y}" y2="${y}" stroke="#D9D9D9" stroke-width="2"/><text x="${left - 14}" y="${y + 10}" font-size="28" text-anchor="end" fill="#595959" font-family="${font}">${value}</text>`;
  }).join("");
  const rects = bars.map((bar, index) => {
    const h = (bar.value / max) * plotHeight;
    const x = left + index * slot + slot * 0.15;
    const y = top + plotHeight - h;
    return `<rect x="${x}" y="${y}" width="${slot * 0.7}" height="${h}" fill="${color}"/>${bar.value ? `<text x="${x + slot * 0.35}" y="${y - 10}" font-size="28" text-anchor="middle" fill="#000" font-family="${font}">${bar.value}</text>` : ""}<text x="${x + slot * 0.35}" y="${height - bottom + 40}" font-size="${bars.length > 14 ? 20 : 28}" text-anchor="middle" fill="#000" font-family="${font}">${escape(bar.label)}</text>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#FFFFFF"/>${lines}${rects}<line x1="${left}" x2="${width - 30}" y1="${top + plotHeight}" y2="${top + plotHeight}" stroke="#595959" stroke-width="3"/></svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).png().toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
}

/** One page of a PDF drawing as PNG (pdf.js with @napi-rs/canvas on the server). */
export async function renderPdfPage(bytes, pageNumber = 1, targetWidth = 2400) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createRequire } = await import("node:module");
  const { dirname, join } = await import("node:path");
  const fonts = `${join(dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "standard_fonts")}/`;
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, standardFontDataUrl: fonts });
  const document = await task.promise;
  try {
    const page = await document.getPage(Math.min(Math.max(1, pageNumber), document.numPages));
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: targetWidth / base.width });
    const target = document.canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    target.context.fillStyle = "#ffffff";
    target.context.fillRect(0, 0, target.canvas.width, target.canvas.height);
    await page.render({ canvasContext: target.context, viewport, canvas: target.canvas }).promise;
    return Buffer.from(target.canvas.toBuffer("image/png"));
  } finally {
    await task.destroy();
  }
}

/**
 * §7.4–7.7 "Location / element (tekening + pin)" (O-2): an excerpt of the drawing around the record's pin with a red
 * marker. The excerpt is 45 % × 32 % of the sheet, moved inside the sheet near its edges.
 */
export async function drawingExcerpt({ bytes, mime, page = 1, x, y }) {
  const sheet = /pdf/i.test(mime ?? "") ? await renderPdfPage(bytes, page) : Buffer.from(bytes);
  const image = sharp(sheet, { failOn: "none" }).rotate();
  const { width, height } = await image.metadata();
  const cropWidth = Math.round(width * 0.45);
  const cropHeight = Math.round(height * 0.32);
  const pinX = Math.round(Math.min(Math.max(x, 0), 1) * width);
  const pinY = Math.round(Math.min(Math.max(y, 0), 1) * height);
  const left = Math.min(Math.max(0, pinX - Math.round(cropWidth / 2)), width - cropWidth);
  const top = Math.min(Math.max(0, pinY - Math.round(cropHeight / 2)), height - cropHeight);
  const outWidth = 1400;
  const scale = outWidth / cropWidth;
  const outHeight = Math.round(cropHeight * scale);
  const markerX = Math.round((pinX - left) * scale);
  const markerY = Math.round((pinY - top) * scale);
  const marker = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}"><circle cx="${markerX}" cy="${markerY}" r="34" fill="none" stroke="#C62828" stroke-width="8"/><circle cx="${markerX}" cy="${markerY}" r="9" fill="#C62828"/></svg>`);
  const { data, info } = await image.extract({ left, top, width: cropWidth, height: cropHeight }).resize(outWidth, outHeight).composite([{ input: marker }]).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
}

/**
 * All images of a model. `loadPhoto(photo)` returns the stored original's bytes (null when the file is unavailable);
 * it is the caller's storage access, made with the same rights as the report.
 */
export async function prepareReportAssets(model, { logo, loadPhoto, loadDrawing, font } = {}) {
  const photos = new Map();
  const drawings = new Map();
  const signatures = new Map();
  const charts = new Map();
  let chartIndex = 0;
  for (const section of model.sections) {
    for (const block of section.blocks) {
      if (block.kind === "photos" && loadPhoto) {
        for (const photo of block.photos) {
          if (photos.has(photo.id)) continue;
          const bytes = await loadPhoto(photo).catch(() => null);
          if (bytes) photos.set(photo.id, await preparePhoto(bytes));
        }
      }
      if (block.kind === "signatures") {
        for (const box of block.boxes) if (box.image && !signatures.has(box.image)) signatures.set(box.image, await preparePng(box.image).catch(() => null));
      }
      if (block.kind === "chart") charts.set(chartIndex++, await renderBarChart(block, { font }));
      if (block.kind === "drawing_pin" && loadDrawing && !drawings.has(block.id)) {
        const file = await loadDrawing(block).catch(() => null);
        if (file?.bytes) drawings.set(block.id, await drawingExcerpt({ ...file, page: block.page, x: block.x, y: block.y }).catch(() => null));
      }
    }
  }
  return { logo: logo ? await preparePng(logo) : null, photos, signatures, charts, drawings, font };
}
