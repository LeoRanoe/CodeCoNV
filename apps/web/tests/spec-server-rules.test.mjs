import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { specServerRules } from "../scripts/generate-spec-server-rules.mjs";
import { specConditionHolds, specForms, specMissing } from "../lib/forms/spec-forms.ts";

test("F03: the database's form rules are the rules of lib/forms/spec-forms.ts", async () => {
  const sql = await readFile(new URL("../../../supabase/migrations/202611270011_v5_literal_labels.sql", import.meta.url), "utf8");
  const stored = JSON.parse(sql.slice(sql.indexOf("function app_private.spec_form_rules()")).match(/select '(\{.*?\})'::jsonb;\r?\n\$rules\$/s)[1].replace(/''/g, "'"));
  assert.deepEqual(stored, specServerRules());
});

test("F03: the six workbook decisions are server rules", () => {
  const rules = specServerRules();
  assert.ok(rules.change_order.required.includes("change_reason"), "Change Order reason is required");
  // v5.0 Issue row 13: the company comes from the project's register, so the server holds no fixed list for it.
  assert.equal(rules.issue.options.responsible_party, undefined, "Issue's responsible party is a register company");
  assert.ok(rules.issue.required.includes("responsible_party"));
  assert.ok(rules.hse.required.includes("action_owner"), "HSE observation has a register Action owner");
  assert.ok(!rules.delay_report.required.includes("evidence") && !rules.delay_report.required.includes("photos"), "PDR evidence stays optional");
  assert.ok(rules.lessons_learned.required.includes("what_happened") && !rules.lessons_learned.required.includes("issue"), "Lessons Learned follows the sheet");
  assert.ok(rules.ncr.required.indexOf("ncr_type") < rules.ncr.required.indexOf("requirement_reference"));
});

test("F03: every conditional requirement is a server rule, except the listed sensitive incident fields", () => {
  const rules = specServerRules();
  const clientOnly = Object.entries(rules).flatMap(([form, rule]) => rule.clientOnly.map((key) => `${form}.${key}`));
  assert.deepEqual(clientOnly, ["hse_incident.injury_classification", "hse_incident.injury_nature", "hse_incident.body_part"]);
  for (const [form, rule] of Object.entries(rules)) {
    for (const key of rule.clientOnly) assert.ok(specForms[form].find((field) => field.key === key).sensitive, `${form}.${key} is sensitive`);
  }
  // v5.0: the closure note, the NCR verification result and the approved amount / days are entered in the
  // Close / Verify / Approve dialog (record_signoff_action), not in the form, so the form rules ask for none.
  for (const [form, key] of [["issue", "closure_note"], ["ncr", "verification_result"], ["agreement", "closure_note"], ["change_order", "approved_amount"], ["change_order", "approved_days"]]) {
    assert.ok(!specForms[form].some((field) => field.key === key), `${form}.${key} is not a form field`);
    assert.ok(!rules[form].conditional.some((item) => item.key === key) && !rules[form].required.includes(key), `${form}.${key} is not a form rule`);
  }
  assert.ok(rules.works_ongoing.conditional.some((item) => item.key === "crosses_midnight"));
  assert.deepEqual(rules.ncr.columns.containment_details, ["person", "implemented_at"]);
});

test("F03: the server condition and the form agree on each conditional field", () => {
  const rules = specServerRules();
  const samples = {
    issue: [{ workflow_status: "Closed" }, { workflow_status: "Open" }],
    ncr: [{ containment: ["Not applicable (justification required)"] }, { containment: ["Stop work"] }, { workflow_status: "Closed" }],
    delivery: [{ delivery_status: "Delayed" }, { ordered_quantity: "5", delivered_quantity: "4" }, { ordered_quantity: "5", delivered_quantity: "5", arrival_condition: "Good" }],
    change_order: [{ approval_status: "Approved" }, { approval_status: "Draft", added_quantity: "3" }],
    agreement: [{ action_required: "Yes" }, { action_required: "No" }],
    works_ongoing: [{ activity: "Concrete Pouring" }, { quantity_na: "yes" }, {}],
    works_completed: [{ inspection_status: "Inspected - Rejected" }, { inspection_status: "Inspected - Accepted" }],
  };
  for (const [form, list] of Object.entries(samples)) {
    for (const values of list) {
      const missing = specMissing(form, values, "en");
      for (const item of rules[form].conditional.filter((entry) => entry.key !== "crosses_midnight" && !entry.rows)) {
        const label = rules[form].labels[item.key];
        assert.equal(specConditionHolds(item.when, values), missing.includes(label), `${form}.${item.key} with ${JSON.stringify(values)}`);
      }
    }
  }
});

test("V5-07: Change Order rows 14 and 16 — two time units, approval status set by the workflow", async () => {
  const rules = specServerRules();
  // Excel `Change Order` row 14 column E: Calendar Days | Working Days.
  assert.deepEqual(rules.change_order.options.time_impact_unit, ["Calendar Days", "Working Days"]);
  assert.deepEqual(specForms.change_order.find((field) => field.key === "time_impact_unit").options, ["Calendar Days", "Working Days"]);
  // Row 16 column I: AUTO BAR, read-only; "Not chosen in the form".
  const approval = specForms.change_order.find((field) => field.key === "approval_status");
  assert.equal(approval.derived, true);
  assert.ok(!("approval_status" in rules.change_order.options) && !rules.change_order.required.includes("approval_status"));
  assert.ok(!specMissing("change_order", {}).includes("Approval status"));
  // Submitting sets Pending PM Approval; the Project Manager's return sets Returned.
  const sql = await readFile(new URL("../../../supabase/migrations/202611270001_change_order_v5_status_and_units.sql", import.meta.url), "utf8");
  assert.match(sql, /'CHANGE-APPROVAL' and p_action in \('submit', 'resubmit'\) then\s+v_decision := jsonb_build_object\('approval_status', 'Pending PM Approval'\)/);
  assert.match(sql, /'CHANGE-APPROVAL' and p_action = 'return' then\s+v_decision := jsonb_build_object\('approval_status', 'Returned'\)/);
});
