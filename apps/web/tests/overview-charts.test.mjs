import assert from "node:assert/strict";
import test from "node:test";
import { openByPriority, workersPerDay } from "../lib/reports/overview-charts.mjs";

test("workers are added up per site day, visitors left out, and a day without a record stays empty", () => {
  const reports = [{ id: "a", report_date: "2026-12-22" }, { id: "b", report_date: "2026-12-23" }, { id: "old", report_date: "2026-11-01" }];
  const attendance = [
    { day_report_id: "a", headcount: 8, entry_type: "workforce" }, { day_report_id: "a", headcount: "4" },
    { day_report_id: "b", headcount: 3, entry_type: "visitor" }, { day_report_id: "old", headcount: 90 }, { day_report_id: "gone", headcount: 5 },
  ];
  assert.deepEqual(workersPerDay(attendance, reports, "2026-12-23", 3), [
    { date: "2026-12-21", workers: null }, { date: "2026-12-22", workers: 12 }, { date: "2026-12-23", workers: null },
  ]);
  assert.equal(workersPerDay(undefined, undefined, "2027-01-01").at(0).date, "2026-12-19");
});

test("open work is counted by priority, heaviest first, and an unknown level is not lost", () => {
  assert.deepEqual(openByPriority([{ priority: "critical" }, { priority: "high" }, { priority: "high" }, { priority: "medium" }, {}]),
    [{ level: "critical", count: 1 }, { level: "high", count: 2 }, { level: "normal", count: 2 }, { level: "low", count: 0 }]);
});
