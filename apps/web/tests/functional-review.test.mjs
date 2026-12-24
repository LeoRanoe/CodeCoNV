import assert from "node:assert/strict";
import test from "node:test";
import { changeOrderSummary } from "../lib/forms/change-order.ts";
import { durationText } from "../lib/forms/duration-text.mjs";
import { specFacts } from "../lib/forms/spec-forms.ts";
import { buildFormLog } from "../lib/records/form-logs.mjs";

const en = (english) => english;
const nl = (_english, dutch) => dutch;

test("a delay reads in the unit it was entered in", () => {
  assert.equal(durationText("1", "Hours", en), "1 hour");
  assert.equal(durationText(5, "Hours", nl), "5 uur");
  assert.equal(durationText("1", "Working Days", nl), "1 werkdag");
  assert.equal(durationText("2", "Calendar Days", en), "2 calendar days");
  assert.equal(durationText("", "Hours", en), "");
});

test("a change order shows the amount that was entered, not the older choice", () => {
  const row = (details, label) => changeOrderSummary(details, en).find((item) => item.label === label)?.value;
  const current = { cost_impact: "none", affects_schedule: true, extension_days: 1, spec: { cost_impact: "1", cost_currency: "SRD", time_impact: "1", time_impact_unit: "Calendar Days" } };
  assert.equal(row(current, "Cost impact"), "1 SRD");
  assert.equal(row(current, "Schedule impact"), "Yes · +1 calendar day");
  assert.equal(row({ cost_impact: "possible" }, "Cost impact"), "Possible");
  assert.equal(row({ affects_schedule: true, extension_days: 3 }, "Schedule impact"), "Yes · +3 days");
});

test("the photo log names who took the photo", () => {
  const log = buildFormLog({ visualCaptures: [{ id: "a", capture_type: "photo", spec: { taken_by: "Ina Inspector" } }] }, "photo");
  assert.equal(log.rows[0]?.cells.by, "Ina Inspector");
});

test("a date and time on a record reads as a date", () => {
  const facts = specFacts("issue", { identified_at: "2026-12-24T17:29" }, "en");
  assert.equal(facts[0]?.[1], "24 Dec 2026, 17:29");
});
