import assert from "node:assert/strict";
import test from "node:test";
import { drawingChoices, hasOtherRevisions } from "../lib/forms/drawing-choices.mjs";

const file = (id, extra = {}) => ({ id, building_id: "b1", original_name: `${id}.pdf`, mime_type: "application/pdf", category: "drawing", status: "available", ...extra });
const files = [file("f-a"), file("f-b"), file("f-c", { building_id: "b2" }), file("f-legacy", { building_id: "b2" }), file("f-doc", { category: "document" })];
const documents = [
  { id: "d1", document_number: "A-101", title: "Level 1 plan", current_revision_id: "r1b", document_type: "drawing", building_ids: ["b1"], level_node_id: "lvl1" },
  { id: "d2", document_number: "A-201", title: "Level 2 plan", current_revision_id: "r2a", document_type: "drawing", building_ids: ["b2"], level_node_id: "lvl2" },
];
const revisions = [
  { id: "r1a", document_id: "d1", revision: "A", review_status: "superseded", superseded_at: "2026-11-01", file_id: "f-a" },
  { id: "r1b", document_id: "d1", revision: "B", review_status: "for_construction", superseded_at: null, file_id: "f-b" },
  { id: "r2a", document_id: "d2", revision: "A", review_status: "for_information", superseded_at: null, file_id: "f-c" },
];

test("V5-03 L2: by default only the current For Construction revision, plus drawings outside the register", () => {
  const choices = drawingChoices(files, documents, revisions, { buildingId: "b1" });
  assert.deepEqual(choices.map((choice) => choice.file.id), ["f-b", "f-legacy"]);
  const plan = choices[0];
  // L3: building and level come from the drawing.
  assert.equal(plan.buildingId, "b1");
  assert.equal(plan.levelNodeId, "lvl1");
  assert.equal(plan.revision, "B");
  assert.equal(plan.label, "A-101 · Level 1 plan · Rev B");
  // A drawing outside the register gives its file's building and no level.
  assert.equal(choices[1].buildingId, "b2");
  assert.equal(choices[1].levelNodeId, "");
  assert.equal(hasOtherRevisions(files, documents, revisions), true);
});

test("V5-03 L2: other revisions on request; a record keeps its superseded drawing", () => {
  const all = drawingChoices(files, documents, revisions, { includeAll: true });
  assert.deepEqual(all.map((choice) => choice.file.id).sort(), ["f-a", "f-b", "f-c", "f-legacy"]);
  const kept = drawingChoices(files, documents, revisions, { keepFileId: "f-a" });
  const old = kept.find((choice) => choice.file.id === "f-a");
  assert.equal(old.current, false);
  assert.equal(old.standard, false);
  // Documents that are not drawings are never offered.
  assert.ok(!all.some((choice) => choice.file.id === "f-doc"));
});

test("V5-03: the building the user stands in comes first", () => {
  const choices = drawingChoices(files, documents, revisions, { buildingId: "b2", includeAll: true });
  assert.equal(choices[0].buildingId, "b2");
});
