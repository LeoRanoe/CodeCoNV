import assert from "node:assert/strict";
import test from "node:test";
import { cleanSpecLists, keepTyped, mergeSpecConfiguration, settingsKey } from "../lib/forms/spec-configuration.ts";

test("saving one settings block keeps what the other block stored in the meantime", () => {
  // Workflows & lists opened on version 4; Document settings were saved after that.
  const stored = { lists_version: 5, lists: { shifts: { added: ["Old"] } }, document_folders: [{ code: "00", en: "New", nl: "Nieuw" }], document_review_days: 14, document_number_pattern: "^A" };
  const lists = mergeSpecConfiguration(stored, cleanSpecLists({ lists_version: 4, lists: { shifts: { added: ["Weekend"] } }, document_folders: [], document_review_days: 7 }));
  assert.deepEqual(lists.document_folders, stored.document_folders);
  assert.equal(lists.document_review_days, 14);
  assert.deepEqual(lists.lists, { shifts: { added: ["Weekend"] } });
  assert.equal(lists.lists_version, 6);

  // The other way round, with the numbering pattern taken out.
  const documents = JSON.parse(JSON.stringify(mergeSpecConfiguration(lists, { document_folders: [], document_review_days: 30, document_number_pattern: undefined })));
  assert.deepEqual(documents.lists, { shifts: { added: ["Weekend"] } });
  assert.equal(documents.document_review_days, 30);
  assert.equal("document_number_pattern" in documents, false);
  assert.equal(documents.lists_version, 7);
  assert.equal(mergeSpecConfiguration(null, {}).lists_version, 1);
});

test("two windows that change other values of the same section both keep their change", () => {
  const seen = cleanSpecLists({ lists: { shifts: { added: ["Night"] } }, workflows: { X: { stages: { 1: { role_en: "Boss", due_days: 3 } } } } });
  // The other window switched a unit off and named an approver after this one opened.
  const stored = { lists_version: 8, document_review_days: 14, lists: { shifts: { added: ["Night"] }, units: { retired: ["m"] } }, workflows: { X: { stages: { 1: { role_en: "Boss", due_days: 3 }, 2: { approver_user_ids: ["u1"] } } } } };
  const mine = cleanSpecLists({ lists: { shifts: { added: ["Night", "Weekend"] } }, workflows: { X: { stages: { 1: { role_en: "Boss", due_days: undefined } } } } });
  const merged = JSON.parse(JSON.stringify(mergeSpecConfiguration(stored, mine, seen)));
  assert.deepEqual(merged.lists, { shifts: { added: ["Night", "Weekend"] }, units: { retired: ["m"] } });
  assert.deepEqual(merged.workflows.X.stages, { 1: { role_en: "Boss" }, 2: { approver_user_ids: ["u1"] } });
  assert.equal(merged.document_review_days, 14);
  assert.equal(merged.lists_version, 9);
});

test("a project rule nobody touched here follows what somebody else saved", () => {
  const seen = { lowDays: "14", reportHeader: "", modules: { hse: true } };
  assert.deepEqual(keepTyped({ ...seen, lowDays: "10" }, seen, { lowDays: "14", reportHeader: "CODECO", modules: { hse: false } }), { lowDays: "10", reportHeader: "CODECO", modules: { hse: false } });
  assert.equal(keepTyped({ ...seen, lowDays: "" }, seen, { ...seen, lowDays: "7" }).lowDays, "");
});

test("ratings are tidied on saving, not while someone types them", () => {
  assert.deepEqual(cleanSpecLists({ risk_matrix: { enabled: true, ratings: ["Low", " Very high ", "", "Low"] } }).risk_matrix, { enabled: true, ratings: ["Low", "Very high"] });
  assert.equal(cleanSpecLists({ risk_matrix: { ratings: ["", " "] } }).risk_matrix.ratings, undefined);
});

test("settings that come back from the database in another order count as saved", () => {
  const typed = cleanSpecLists({ workflows: { X: { stages: { 1: { role_nl: "Baas", role_en: "Boss", due_days: undefined } } } }, lists: { units: { retired: ["m"], added: ["kg"] } } });
  const stored = cleanSpecLists({ lists: { units: { added: ["kg"], retired: ["m"] } }, workflows: { X: { stages: { 1: { role_en: "Boss", role_nl: "Baas" } }, delegations: [] } } });
  assert.equal(settingsKey(typed), settingsKey(stored));
  assert.notEqual(settingsKey({ list: ["a", "b"] }), settingsKey({ list: ["b", "a"] }));
});
