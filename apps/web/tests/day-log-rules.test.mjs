import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildingsReplaced, dayCovers, dayReportFixed, dayReportFixedMessage, delayCovers } from "../lib/forms/day-log-rules.ts";
import { userFacingError } from "../lib/user-facing-error.ts";

test("a day report is fixed from its approval until a revision starts", () => {
  for (const status of ["approved", "signed", "sent"]) assert.equal(dayReportFixed(status), true, status);
  for (const status of ["draft", "in_progress", "ready_for_review", "in_review", "returned", undefined]) assert.equal(dayReportFixed(status), false, String(status));
});

test("the database raises the message the app translates", () => {
  const migration = readFileSync(new URL("../../../supabase/migrations/202612230001_fixed_day_report_guard.sql", import.meta.url), "utf8");
  assert.ok(migration.includes(dayReportFixedMessage));
  assert.match(userFacingError({ message: dayReportFixedMessage, code: "55000" }, (_, nl) => nl), /Start eerst een revisie/);
});

test("saving for several buildings names only the saved logs it would replace", () => {
  const saved = { a: { workOngoing: "Slab A", workPerformed: "" }, b: { workOngoing: "Slab B", workPerformed: "" } };
  const closeout = (id) => saved[id] ?? null;
  const answers = { workOngoing: "Slab A", workPerformed: "Formwork" };
  assert.deepEqual(buildingsReplaced(["a", "b", "c"], "a", closeout, answers), ["b"], "the loaded building and one without a log are not replaced");
  assert.deepEqual(buildingsReplaced(["b"], "a", closeout, answers, "works_ongoing"), ["b"]);
  assert.deepEqual(buildingsReplaced(["b"], "a", closeout, answers, "works_completed"), [], "an empty field is not replaced");
});

test("a signature no longer counts once the text, the delay or the buildings change", () => {
  const log = { delayCause: "rain", delayHours: 2, delayReason: "Rain", contractorCompany: "X" };
  assert.equal(dayCovers(log, ["a"]), dayCovers({ ...log }, ["a"]));
  assert.notEqual(dayCovers(log, ["a"]), dayCovers({ ...log, delayHours: 3 }, ["a"]));
  assert.notEqual(delayCovers(log, ["a"]), delayCovers(log, ["a", "b"]));
});
