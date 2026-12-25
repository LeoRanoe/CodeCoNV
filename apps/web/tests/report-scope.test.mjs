import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { periodRecords, reportPreviewCounts, reportScopeActive, scopeReportSnapshot } from "../lib/reports/report-scope.mjs";

const snapshot = {
  location_nodes: [{ id: "L1", parent_id: null, building_id: "A" }, { id: "R101", parent_id: "L1", building_id: "A" }, { id: "L2", parent_id: null, building_id: "A" }],
  findings: [
    { id: "f1", finding_type: "deficiency", building_id: "A", location_node_id: "R101", responsible_party_id: "p1", status: "open" },
    { id: "f2", finding_type: "ncr", building_id: "B", location_node_id: null, responsible_party_id: "p2", status: "closed" },
    { id: "f3", finding_type: "deficiency", building_ids: ["A", "B"], location_node_id: "L2", status: "open", issue_management: { spec: { responsible_party_ref: "party:p2" } } },
  ],
  register_entries: [{ id: "r1", register_type: "works_ongoing", building_id: "A", location_node_id: "L1", details: { spec: { crew_refs: ["party:p1"] } }, status: "open" }],
  hse_events: [], inspections: [], visual_captures: [],
  attendance: [{ building_id: "A", party_id: "p1", headcount: 5 }, { building_id: "B", party_id: "p2", headcount: 3 }],
  open_actions: [], day_reports: [{ id: "d1" }],
};

test("V5-11: building, level (with the rooms under it), company and open / closed narrow the same records everywhere", () => {
  assert.equal(reportScopeActive({}), false);
  assert.equal(reportScopeActive({ state: "all" }), false);
  const ids = (scope) => scopeReportSnapshot(snapshot, scope).findings.map((row) => row.id);
  assert.deepEqual(ids({ building: "A" }), ["f1", "f3"]);
  assert.deepEqual(ids({ level: "L1" }), ["f1"]);
  assert.deepEqual(ids({ contractor: "p2" }), ["f2", "f3"]);
  assert.deepEqual(ids({ state: "open" }), ["f1", "f3"]);
  assert.deepEqual(ids({ state: "closed" }), ["f2"]);
  assert.deepEqual(ids({ building: "A", contractor: "p2" }), ["f3"]);
  const scoped = scopeReportSnapshot(snapshot, { building: "A", contractor: "p1" });
  assert.deepEqual(scoped.register_entries.map((row) => row.id), ["r1"]);
  assert.deepEqual(scoped.attendance.map((row) => row.headcount), [5]);
  assert.deepEqual(scoped.day_reports, snapshot.day_reports, "sections that are not form records stay");
});

test("a failed inspection and one that waits for re-inspection are open", () => {
  const inspections = ["planned", "failed", "ready_for_reinspection", "passed", "cancelled"].map((status) => ({ id: status, status }));
  const ids = (state) => scopeReportSnapshot({ ...snapshot, inspections }, { state }).inspections.map((row) => row.id);
  assert.deepEqual(ids("open"), ["planned", "failed", "ready_for_reinspection"]);
  assert.deepEqual(ids("closed"), ["passed", "cancelled"]);
});

test("V5-11: the preview counts per form come from the scoped snapshot", () => {
  const counts = reportPreviewCounts(scopeReportSnapshot(snapshot, { building: "A" }));
  assert.equal(counts.issues, 2);
  assert.equal(counts.ncr, 0);
  assert.equal(counts.workforce, 5);
  assert.deepEqual(counts.registers, { works_ongoing: 1 });
});

test("a period holds the inspections done in it, on site days, and no withdrawn records", () => {
  const made = { ...snapshot,
    findings: [{ id: "f1", status: "open" }, { id: "f2", status: "cancelled" }],
    register_entries: [{ id: "r1", status: "cancelled" }], hse_events: [{ id: "h1", status: "cancelled" }],
    inspections: [{ id: "made-in-period", status: "planned" }, { id: "both", status: "passed", items: 3 }] };
  const all = [
    { id: "made-in-period", status: "planned", created_at: "2026-12-10T12:00:00Z", planned_at: "2027-01-05T12:00:00Z" },
    { id: "both", status: "passed", created_at: "2026-12-01T12:00:00Z", completed_at: "2026-12-14T12:00:00Z" },
    { id: "made-before", status: "failed", created_at: "2026-11-02T12:00:00Z", completed_at: "2026-12-08T12:00:00Z" },
    // 22:30 on 14 December on site is already the 15th in UTC.
    { id: "late", status: "passed", created_at: "2026-11-02T12:00:00Z", completed_at: "2026-12-15T01:30:00Z" },
    { id: "withdrawn", status: "cancelled", created_at: "2026-12-09T12:00:00Z", completed_at: "2026-12-09T12:00:00Z" },
  ];
  const period = periodRecords(made, all, "2026-12-08", "2026-12-14");
  assert.deepEqual(period.inspections.map((row) => row.id), ["both", "made-before", "late"]);
  assert.equal(period.inspections[0].items, 3, "the fuller row of the snapshot is kept");
  assert.deepEqual([period.findings.map((row) => row.id), period.register_entries, period.hse_events], [["f1"], [], []]);
});

test("the simple report prints delay reports, work records and lessons learned in PDF and Word", async () => {
  for (const file of ["period-report-pdf.tsx", "period-report-docx.ts"]) {
    const source = await readFile(new URL(`../lib/reports/${file}`, import.meta.url), "utf8");
    for (const type of ["delay_report", "works_ongoing", "works_completed", "lessons_learned"]) assert.ok(source.includes(`register("${type}")`), `${file} prints ${type}`);
  }
});
