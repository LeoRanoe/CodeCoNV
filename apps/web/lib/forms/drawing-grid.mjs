/**
 * Excel `Form Steps & Location` L3: "Pin fills / suggests the Exact location text (grid / room) when the drawing has grid
 * metadata; otherwise user completes text." A drawing's grid (project_documents.drawing_grid) names its columns and rows
 * and the part of the page they span; a pin or an area on the drawing then reads as "Grid C/4" or "Grids B-C / 2-3".
 *
 * @typedef {{ columns: string[], rows: string[], left?: number, top?: number, right?: number, bottom?: number }} DrawingGrid
 */

/**
 * Labels as the register dialog takes them: "A-H", "1-12", "A, B, C, D" or "A B C". A range runs over letters or numbers.
 * @param {string} input
 * @returns {string[]}
 */
export function parseGridLabels(input) {
  const text = String(input ?? "").trim();
  if (!text) return [];
  const range = /^([A-Za-z]{1,2}|\d{1,3})\s*[-–]\s*([A-Za-z]{1,2}|\d{1,3})$/.exec(text);
  if (range) {
    const [, from, to] = range;
    if (/^\d+$/.test(from) && /^\d+$/.test(to)) {
      const start = Number(from);
      const end = Number(to);
      if (end < start || end - start > 59) return [];
      return Array.from({ length: end - start + 1 }, (_, index) => String(start + index));
    }
    if (/^[A-Za-z]$/.test(from) && /^[A-Za-z]$/.test(to)) {
      const start = from.toUpperCase().charCodeAt(0);
      const end = to.toUpperCase().charCodeAt(0);
      if (end < start) return [];
      return Array.from({ length: end - start + 1 }, (_, index) => String.fromCharCode(start + index));
    }
    return [];
  }
  return text.split(/[,;\s]+/).map((label) => label.trim()).filter(Boolean).slice(0, 60);
}

/** A grid as stored, or null when it is not usable. */
export function normalGrid(grid) {
  if (!grid || !Array.isArray(grid.columns) || !Array.isArray(grid.rows) || !grid.columns.length || !grid.rows.length) return null;
  const left = Number(grid.left ?? 0);
  const top = Number(grid.top ?? 0);
  const right = Number(grid.right ?? 1);
  const bottom = Number(grid.bottom ?? 1);
  if (!(left >= 0 && right <= 1 && left < right && top >= 0 && bottom <= 1 && top < bottom)) return null;
  return { columns: grid.columns.map(String), rows: grid.rows.map(String), left, top, right, bottom };
}

/** The column and row index of a point on the page, or null outside the grid. */
export function gridIndexAt(grid, x, y) {
  const g = normalGrid(grid);
  if (!g || !(x >= g.left && x <= g.right && y >= g.top && y <= g.bottom)) return null;
  const column = Math.min(g.columns.length - 1, Math.floor(((x - g.left) / (g.right - g.left)) * g.columns.length));
  const row = Math.min(g.rows.length - 1, Math.floor(((y - g.top) / (g.bottom - g.top)) * g.rows.length));
  return { column, row, grid: g };
}

/**
 * The exact-location text of a pin or an area: "Grid C/4" for a pin or an area inside one cell; "Grids B-C / 2-3" for an
 * area over more cells. Empty when the drawing has no grid or the spot lies outside it (the supervisor types the text).
 * @param {DrawingGrid | null | undefined} grid
 * @param {{ xRatio: number, yRatio: number, area?: Array<[number, number]> }} location
 */
export function gridLocationText(grid, location) {
  if (!location) return "";
  const points = Array.isArray(location.area) && location.area.length >= 3 ? location.area : [[location.xRatio, location.yRatio]];
  const cells = points.map(([x, y]) => gridIndexAt(grid, x, y));
  if (!cells.length || cells.some((cell) => !cell)) {
    // An area that reaches past the grid: name the cell of its centre when that lies inside.
    const centre = gridIndexAt(grid, location.xRatio, location.yRatio);
    return centre ? `Grid ${centre.grid.columns[centre.column]}/${centre.grid.rows[centre.row]}` : "";
  }
  const g = cells[0].grid;
  const columns = cells.map((cell) => cell.column);
  const rows = cells.map((cell) => cell.row);
  const [c0, c1, r0, r1] = [Math.min(...columns), Math.max(...columns), Math.min(...rows), Math.max(...rows)];
  if (c0 === c1 && r0 === r1) return `Grid ${g.columns[c0]}/${g.rows[r0]}`;
  const span = (labels, from, to) => (from === to ? labels[from] : `${labels[from]}-${labels[to]}`);
  return `Grids ${span(g.columns, c0, c1)} / ${span(g.rows, r0, r1)}`;
}

/** The centre of an area (the pin of a drawn area). */
export function areaCentre(points) {
  const n = points.length || 1;
  return { xRatio: Math.round((points.reduce((sum, [x]) => sum + x, 0) / n) * 1e6) / 1e6, yRatio: Math.round((points.reduce((sum, [, y]) => sum + y, 0) / n) * 1e6) / 1e6 };
}
