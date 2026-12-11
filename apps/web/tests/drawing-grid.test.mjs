/**
 * Gecombineerde audit 28-11-2026 · G02/G03, Excel `Form Steps & Location` L3: a pin or an area on a drawing with grid
 * metadata fills the exact location ("Grid C/4"); without a grid the text stays empty for the supervisor to type.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { areaCentre, gridIndexAt, gridLocationText, normalGrid, parseGridLabels } from "../lib/forms/drawing-grid.mjs";
import { drawingChoices } from "../lib/forms/drawing-choices.mjs";

const grid = { columns: ["A", "B", "C", "D"], rows: ["1", "2", "3", "4"], left: 0.1, top: 0.1, right: 0.9, bottom: 0.9 };

test("G03 grid labels: ranges and lists as the register dialog takes them", () => {
  assert.deepEqual(parseGridLabels("A-D"), ["A", "B", "C", "D"]);
  assert.deepEqual(parseGridLabels("1-4"), ["1", "2", "3", "4"]);
  assert.deepEqual(parseGridLabels("A, B,C  D"), ["A", "B", "C", "D"]);
  assert.deepEqual(parseGridLabels("D-A"), []);
  assert.deepEqual(parseGridLabels(""), []);
});

test("G03 a grid that does not lie on the page is not used", () => {
  assert.equal(normalGrid({ columns: ["A"], rows: ["1"], left: 0.8, right: 0.2 }), null);
  assert.equal(normalGrid({ columns: [], rows: ["1"] }), null);
  assert.deepEqual(normalGrid({ columns: ["A"], rows: ["1"] }), { columns: ["A"], rows: ["1"], left: 0, top: 0, right: 1, bottom: 1 });
});

test("G03 a pin names its grid cell; outside the grid or without a grid the text is empty", () => {
  assert.equal(gridLocationText(grid, { xRatio: 0.55, yRatio: 0.75 }), "Grid C/4");
  assert.equal(gridLocationText(grid, { xRatio: 0.11, yRatio: 0.11 }), "Grid A/1");
  assert.equal(gridLocationText(grid, { xRatio: 0.9, yRatio: 0.9 }), "Grid D/4", "the far edge belongs to the last cell");
  assert.equal(gridLocationText(grid, { xRatio: 0.05, yRatio: 0.5 }), "", "outside the grid");
  assert.equal(gridLocationText(null, { xRatio: 0.5, yRatio: 0.5 }), "", "no grid: the supervisor types the location");
  assert.deepEqual(gridIndexAt(grid, 0.35, 0.35)?.column, 1);
});

test("G02/G03 an area names the cells it spans; an area past the grid names the cell of its centre", () => {
  const area = [[0.35, 0.35], [0.55, 0.35], [0.55, 0.55], [0.35, 0.55]];
  assert.equal(gridLocationText(grid, { ...areaCentre(area), area }), "Grids B-C / 2-3");
  const inOne = [[0.31, 0.31], [0.34, 0.31], [0.34, 0.34]];
  assert.equal(gridLocationText(grid, { ...areaCentre(inOne), area: inOne }), "Grid B/2");
  const past = [[0.0, 0.3], [0.4, 0.3], [0.4, 0.5]];
  assert.equal(gridLocationText(grid, { ...areaCentre(past), area: past }), "Grid A/2", "centre 0.27/0.37");
});

test("G02 the pin of an area is its centre, rounded like the database (6 decimals)", () => {
  assert.deepEqual(areaCentre([[0.1, 0.1], [0.3, 0.1], [0.3, 0.3], [0.1, 0.3]]), { xRatio: 0.2, yRatio: 0.2 });
  assert.deepEqual(areaCentre([[0, 0], [1, 0], [0, 1]]), { xRatio: 0.333333, yRatio: 0.333333 });
});

test("G03 a drawing choice carries the register grid of its document", () => {
  const choices = drawingChoices(
    [{ id: "f1", original_name: "A-101.pdf", mime_type: "application/pdf", category: "drawing", status: "available" }],
    [{ id: "d1", document_number: "A-101", title: "Level 1", current_revision_id: "r1", document_type: "drawing", building_ids: [], drawing_grid: grid }],
    [{ id: "r1", document_id: "d1", revision: "B", file_id: "f1", review_status: "for_construction" }],
  );
  assert.ok(choices.some((choice) => choice.grid && choice.grid.columns.length === 4), JSON.stringify(choices));
});
