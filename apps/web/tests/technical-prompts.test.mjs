import assert from "node:assert/strict";
import test from "node:test";
import { activityPrompts, activityTechnicalPrompts, specMissing } from "../lib/forms/spec-forms.ts";
import { technicalPrompts } from "../lib/forms/technical-prompts.ts";
import { calculatedAnswer, markerReadings, withCalculatedAnswers } from "../lib/forms/technical-calc.mjs";

/**
 * Excel v5.0 `Technical Prompts`: the activity-specific technical fields of Works Ongoing field 16 and Works Completed
 * field 8.1, per Work discipline + Activity. Activities the sheet does not list have none: the Activity Detail Guide's
 * column E is the same five lines of guidance for the developer for every activity, never questions for the supervisor.
 */
test("the sheet's 225 technical fields for 56 activities are the prompts; guidance lines are not asked", () => {
  const all = Object.values(technicalPrompts).flatMap((activities) => Object.values(activities));
  assert.equal(all.length, 56);
  assert.equal(all.flat().length, 225);
  const bulk = activityTechnicalPrompts({ discipline: "Earthworks & Ground Improvement", activity: "Bulk Excavation" });
  assert.deepEqual(bulk.map((prompt) => prompt.label), ["Excavation depth", "Formation level reached", "Soil type encountered", "Groundwater encountered", "Side support / shoring used", "Formation inspection"]);
  assert.deepEqual(bulk[0], { label: "Excavation depth", control: "number", source: "Number", unit: "m", required: "yes", notes: "0–30 m" });
  assert.equal(bulk[2].control, "select");
  assert.equal(bulk[5].control, "record");
  // An activity the sheet does not list: nothing to answer (the general guidance is not a question).
  assert.deepEqual(activityPrompts({ discipline: "Preliminaries & Site Establishment", activity: "Site Clearing & Preparation" }), []);
  assert.ok(!activityPrompts({ discipline: "Earthworks & Ground Improvement", activity: "Bulk Excavation" }).some((prompt) => /do not force/i.test(prompt)));
});

test("Concrete Pouring keeps the mockup's own fields and asks the sheet's other rows", () => {
  const labels = activityPrompts({ discipline: "Concrete & Reinforced Concrete", activity: "Concrete Pouring" });
  assert.deepEqual(labels, ["Supplier / batching", "Placement method", "Concrete temperature", "Pre-pour release"]);
});

test("a technical field the sheet marks Yes is required; a calculated one is not typed", () => {
  const base = { discipline: "Earthworks & Ground Improvement", activity: "Compaction & Testing" };
  const missing = specMissing("works_ongoing", base);
  assert.ok(missing.includes("Test type") && missing.includes("Required compaction") && missing.includes("Achieved compaction"));
  assert.ok(!missing.includes("Moisture content"), "not required");
  assert.ok(!missing.includes("Result"), "calculated");
  const answered = specMissing("works_ongoing", { ...base, activity_answers: [
    { step: "Test type", answer: "Sand cone" }, { step: "Required compaction", answer: "95" }, { step: "Achieved compaction", answer: "97" },
  ] });
  assert.ok(!answered.includes("Test type") && !answered.includes("Achieved compaction"));
});

test("Result: Pass if achieved ≥ required (compaction and concrete strength)", () => {
  const rows = (achieved, required) => [{ step: "Required compaction", answer: required }, { step: "Achieved compaction", answer: achieved }, { step: "Result", answer: "" }];
  assert.equal(calculatedAnswer("Result", rows("97", "95")), "Pass");
  assert.equal(calculatedAnswer("Result", rows("95", "95")), "Pass");
  assert.equal(calculatedAnswer("Result", rows("93.5", "95")), "Fail");
  assert.equal(calculatedAnswer("Result", rows("", "95")), "");
  const strength = [{ step: "Required strength", answer: "30" }, { step: "Measured strength", answer: "28" }, { step: "Result" }];
  assert.equal(calculatedAnswer("Result", strength), "Fail");
  assert.deepEqual(withCalculatedAnswers(rows("97", "95"), ["Result"]).at(-1), { step: "Result", answer: "Pass" });
});

test("settlement since the previous reading and cumulative, from the earlier readings of the same marker", () => {
  const entry = (id, at, marker, level) => ({ id, occurred_at: at, details: { spec: { activity_answers: [{ step: "Settlement plate / marker ID", answer: marker }, { step: "Measured level", answer: level }] } } });
  const readings = markerReadings([entry("b", "2026-11-20", "SP-1", "1.480"), entry("a", "2026-11-10", "SP-1", "1.500"), entry("c", "2026-11-15", "SP-2", "2.000"), { id: "d", details: {} }]);
  assert.deepEqual(readings.map((reading) => reading.id), ["a", "c", "b"]);
  const today = [{ step: "Settlement plate / marker ID", answer: "SP-1" }, { step: "Measured level", answer: "1.472" }];
  assert.equal(calculatedAnswer("Settlement since previous reading", today, { readings }), "8");
  assert.equal(calculatedAnswer("Cumulative settlement", today, { readings }), "28");
  assert.equal(calculatedAnswer("Cumulative settlement", [{ step: "Settlement plate / marker ID", answer: "SP-9" }, { step: "Measured level", answer: "3" }], { readings }), "0", "a first reading is the zero");
});

test("the server checks the same required technical fields as the form", async () => {
  const { readFile } = await import("node:fs/promises");
  const { technicalRequiredMap } = await import("../lib/forms/spec-forms.ts");
  const sql = await readFile(new URL("../../../supabase/migrations/202611270013_technical_prompts_required.sql", import.meta.url), "utf8");
  const stored = JSON.parse(sql.match(/select '(\{.*?\})'::jsonb;/s)[1]);
  assert.deepEqual(stored, technicalRequiredMap());
  assert.deepEqual(stored["Earthworks & Ground Improvement"]["Compaction & Testing"], ["Test type", "Required compaction", "Achieved compaction"]);
});

test("VELD-01: every Technical Prompts label, option, note and hint has a Dutch label; the stored value stays English", async () => {
  const { technicalPrompts } = await import("../lib/forms/technical-prompts.ts");
  const { hasSpecLabelNl, specLabel } = await import("../lib/forms/spec-labels-nl.ts");
  const values = new Set();
  for (const activities of Object.values(technicalPrompts)) for (const prompts of Object.values(activities)) for (const prompt of prompts) {
    values.add(prompt.label);
    for (const option of prompt.options ?? []) values.add(option);
    if (prompt.notes) values.add(prompt.notes);
    if (prompt.hint) values.add(prompt.hint);
  }
  assert.deepEqual([...values].filter((value) => !hasSpecLabelNl(value)), []);
  assert.equal(specLabel("Excavation depth", "nl"), "Ontgravingsdiepte");
  assert.equal(specLabel("Excavation depth", "en"), "Excavation depth");
});

test("options written with a slash inside one option are read as the workbook means them", async () => {
  const { technicalPrompts } = await import("../lib/forms/technical-prompts.ts");
  const find = (discipline, activity, label) => technicalPrompts[discipline][activity].find((prompt) => prompt.label === label);
  assert.deepEqual(find("Concrete & Reinforced Concrete", "Formwork & Falsework", "Formwork type").options, ["Timber / plywood", "Steel", "Aluminium system", "Other"]);
  assert.deepEqual(find("Concrete & Reinforced Concrete", "Concrete Testing", "Age at test").options, ["7 days", "14 days", "28 days", "56 days"]);
});
