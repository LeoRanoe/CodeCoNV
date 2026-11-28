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

/**
 * All images of a model. `loadPhoto(photo)` returns the stored original's bytes (null when the file is unavailable);
 * it is the caller's storage access, made with the same rights as the report.
 */
export async function prepareReportAssets(model, { logo, loadPhoto, font } = {}) {
  const photos = new Map();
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
    }
  }
  return { logo: logo ? await preparePng(logo) : null, photos, signatures, charts, font };
}
