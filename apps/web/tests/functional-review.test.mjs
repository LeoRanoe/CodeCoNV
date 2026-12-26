import assert from "node:assert/strict";
import test from "node:test";
import { changeOrderSummary } from "../lib/forms/change-order.ts";
import { durationText } from "../lib/forms/duration-text.mjs";
import { specFacts } from "../lib/forms/spec-forms.ts";
import { notificationBody, notificationTitle } from "../lib/notification-text.mjs";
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

test("a notification reads in the language of the screen", () => {
  assert.equal(notificationTitle("Client portal: new item E2E-001-AGR-2026-0004", nl), "Portaal opdrachtgever: nieuw item E2E-001-AGR-2026-0004");
  assert.equal(notificationTitle("Actie verlopen: ACT-2026-0005", en), "Action overdue: ACT-2026-0005");
  assert.equal(notificationBody("Sign in to the portal to open it.", nl), "Log in op het portaal om het te openen.");
  assert.equal(notificationBody("Aannemer Een answered in the contractor portal.", nl), "Aannemer Een heeft geantwoord in het portaal van de aannemer.");
  assert.equal(notificationBody("Extra drainage wacht op goedkeuring van de Project Manager.", en), "Extra drainage is waiting for approval by the Project Manager.");
  assert.equal(notificationBody("Finish and clean work area", nl), "Finish and clean work area");
  assert.equal(notificationTitle("Portal sign: SI-1", nl), "Portaal, ondertekend: SI-1");
  assert.equal(notificationTitle("Portal sign: SI-1", en), "Portal, signed: SI-1");
  assert.equal(notificationTitle("Document released: DOC-1", nl), "Document vrijgegeven: DOC-1");
  assert.equal(notificationTitle("Overdue at Aannemer Een", nl), "Te laat bij Aannemer Een");
  assert.equal(notificationTitle("Sign-off escalated: INS-1", en), "Sign-off overdue: INS-1");
  assert.equal(notificationTitle("Voorgestelde correctieve actie ontvangen", en), "Proposed repair received");
  assert.equal(notificationTitle("Portal item closed: NCR-1", nl), "Portaalitem afgerond: NCR-1");
  assert.equal(notificationTitle("Portal item withdrawn: NCR-1", nl), "Portaalitem ingetrokken: NCR-1");
  assert.equal(notificationTitle("Portal item due soon", nl), "Portaalitem moet bijna klaar zijn");
  assert.equal(notificationBody("Revision B is available in the portal.", nl), "Revisie B staat in het portaal.");
  assert.equal(notificationBody("Revision B is waiting for review.", nl), "Revisie B wacht op beoordeling.");
  assert.equal(notificationBody("A new revision is available in the portal.", nl), "Er staat een nieuwe revisie in het portaal.");
  assert.equal(notificationBody("Overdue since 2026-12-20 17:00 · waiting for Aannemer Een", nl), "Te laat sinds 2026-12-20 17:00 · wacht op Aannemer Een");
  assert.equal(notificationBody("Overdue since 2026-12-20 17:00", nl), "Te laat sinds 2026-12-20 17:00");
});
