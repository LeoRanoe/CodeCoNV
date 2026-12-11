import assert from "node:assert/strict";
import test from "node:test";
import { reportPreviewCounts, reportScopeActive, scopeReportSnapshot } from "../lib/reports/report-scope.mjs";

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

test("V5-11: the preview counts per form come from the scoped snapshot", () => {
  const counts = reportPreviewCounts(scopeReportSnapshot(snapshot, { building: "A" }));
  assert.equal(counts.issues, 2);
  assert.equal(counts.ncr, 0);
  assert.equal(counts.workforce, 5);
  assert.deepEqual(counts.registers, { works_ongoing: 1 });
});
