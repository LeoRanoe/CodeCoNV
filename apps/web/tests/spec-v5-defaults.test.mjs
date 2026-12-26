import assert from "node:assert/strict";
import test from "node:test";
import { setSpecValue } from "../lib/forms/spec-forms.ts";

test("Issue: the category fixes the discipline when the workbook gives it one (v5.0 field 9)", () => {
  let values = setSpecValue("issue", {}, "issue_type", "Quality");
  values = setSpecValue("issue", values, "issue_category", "Concrete Works");
  assert.equal(values.discipline, "Concrete & Reinforced Concrete");
  values = setSpecValue("issue", values, "issue_category", "Welding & Fabrication");
  assert.equal(values.discipline, "Structural Steel & Metal Works");
  // A category without a fixed discipline releases the discipline that came from the mapping.
  values = setSpecValue("issue", values, "issue_category", "Workmanship");
  assert.equal(values.discipline, "");
  // ... and keeps one the user picked.
  values = setSpecValue("issue", values, "discipline", "Electrical Works");
  values = setSpecValue("issue", values, "issue_category", "Dimensional Accuracy");
  assert.equal(values.discipline, "Electrical Works");
});

test("Issue: the target date follows the priority until the user sets their own (v5.0 field 15)", () => {
  let values = { identified_at: "2026-11-23T11:02" };
  values = setSpecValue("issue", values, "priority", "High");
  assert.equal(values.target_date, "2026-11-26");
  values = setSpecValue("issue", values, "priority", "Critical");
  assert.equal(values.target_date, "2026-11-24");
  values = setSpecValue("issue", values, "target_date", "2026-12-24");
  values = setSpecValue("issue", values, "priority", "Low");
  assert.equal(values.target_date, "2026-12-24");
});

test("Issue: the target date uses the project's own days per severity", () => {
  const days = { low: 20, medium: 10, high: 5, critical: 0 };
  let values = setSpecValue("issue", { identified_at: "2026-11-23T11:02" }, "priority", "High", days);
  assert.equal(values.target_date, "2026-11-28");
  values = setSpecValue("issue", values, "priority", "Critical", days);
  assert.equal(values.target_date, "2026-11-23");
  values = setSpecValue("issue", values, "target_date", "2026-12-24", days);
  values = setSpecValue("issue", values, "priority", "Low", days);
  assert.equal(values.target_date, "2026-12-24");
});

test("HSE: the due date follows the risk rating until the user sets their own", () => {
  let values = { observed_at: "2026-11-23T08:00" };
  values = setSpecValue("hse", values, "risk_rating", "High");
  assert.equal(values.due_date, "2026-11-26");
  values = setSpecValue("hse", values, "risk_rating", "Medium");
  assert.equal(values.due_date, "2026-11-30");
});

test("the Workforce form offers the 72 predefined worker disciplines, most used first", async () => {
  const { workerDisciplines } = await import("../lib/forms/disciplines.ts");
  assert.equal(workerDisciplines.length, 72);
  assert.equal(new Set(workerDisciplines).size, 72);
  assert.equal(workerDisciplines[0], "Foreman / supervisor");
  assert.ok(workerDisciplines.includes("Plasterer (pleisteraar)"));
});

test("V5-08 HSE Incident row 21: the Level 1-5 scale is suggested from injury and damage until the user corrects it", async () => {
  const { specForms: forms, incidentSeveritySuggestion } = await import("../lib/forms/spec-forms.ts");
  const field = forms.hse_incident.find((item) => item.key === "incident_severity");
  // Risk & Severity Scales rows 22-26, not the observation's Insignificant ... Catastrophic.
  assert.deepEqual(field.options, ["Level 1 - Minor", "Level 2 - Moderate", "Level 3 - Serious", "Level 4 - Major", "Level 5 - Critical"]);
  assert.equal(field.listKey, undefined);
  for (const [injury, level] of [["No Injury", 1], ["First Aid", 1], ["Medical Treatment", 2], ["Restricted Work", 2], ["Lost Time", 3], ["Fatality", 5]]) {
    assert.equal(incidentSeveritySuggestion({ injury_classification: injury }), field.options[level - 1], injury);
  }
  for (const damage of ["Major", "Total Loss"]) assert.equal(incidentSeveritySuggestion({ property_damage: damage }), "Level 4 - Major", damage);
  assert.equal(incidentSeveritySuggestion({ property_damage: "Minor" }), "");
  let values = { incident_type: "Injury / Illness" };
  values = setSpecValue("hse_incident", values, "injury_classification", "First Aid");
  assert.equal(values.incident_severity, "Level 1 - Minor");
  values = setSpecValue("hse_incident", values, "injury_classification", "Lost Time");
  assert.equal(values.incident_severity, "Level 3 - Serious");
  // Editable: a corrected level is kept when the classification changes again.
  values = setSpecValue("hse_incident", values, "incident_severity", "Level 4 - Major");
  values = setSpecValue("hse_incident", values, "injury_classification", "Medical Treatment");
  assert.equal(values.incident_severity, "Level 4 - Major");
});

test("V5-04 Works Ongoing row 16: the work items are Activity Detail Guide column H for the discipline and activity", async () => {
  const { specForms: forms, fieldOptions, specMissing } = await import("../lib/forms/spec-forms.ts");
  const { activities } = await import("../lib/forms/spec-catalogue.ts");
  const field = forms.works_ongoing.find((item) => item.key === "work_items");
  assert.equal(field.kind, "completion");
  let values = setSpecValue("works_ongoing", {}, "discipline", "Concrete & Reinforced Concrete");
  values = setSpecValue("works_ongoing", values, "activity", "Blinding / Lean Concrete");
  const options = fieldOptions(field, values).map((option) => option.value);
  assert.deepEqual(options, activities["Concrete & Reinforced Concrete"].find((item) => item.value === "Blinding / Lean Concrete").ongoingOptions);
  assert.deepEqual(options, ["Blinding area", "Foundation formation", "Lean concrete layer", "Working surface", "Other"]);
  // Works Completed keeps its own column D list for the same activity.
  const completed = forms.works_completed.find((item) => item.key === "completed_items");
  assert.notDeepEqual(fieldOptions(completed, values).map((option) => option.value), options);
  assert.ok(specMissing("works_ongoing", values).includes("What exactly is being worked on?"));
  values = setSpecValue("works_ongoing", values, "work_items", ["Lean concrete layer", "Other"]);
  // "Other": the own description goes in Remarks (row 20), which is then required; no separate free-text field.
  assert.ok(specMissing("works_ongoing", values).includes("Remarks"));
  assert.ok(!forms.works_ongoing.some((item) => item.key === "work_item_other" || /Additional work details/.test(item.label.en)));
  values = setSpecValue("works_ongoing", values, "remarks", "Edge formwork at the lift pit");
  assert.ok(!specMissing("works_ongoing", values).includes("Remarks"));
  // A new activity clears the items that belonged to the old one.
  values = setSpecValue("works_ongoing", values, "activity", activities["Concrete & Reinforced Concrete"][1].value);
  assert.deepEqual(values.work_items, ["Other"].filter((item) => fieldOptions(field, values).some((option) => option.value === item)));
  // A record from before v5.0 keeps its typed description visible.
  const legacy = forms.works_ongoing.find((item) => item.key === "work_item");
  assert.equal(legacy.required, undefined);
  assert.equal(legacy.visible({ work_item: "Column C4 shuttering" }), true);
  assert.equal(legacy.visible({}), false);
});
