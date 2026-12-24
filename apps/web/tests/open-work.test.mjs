import assert from "node:assert/strict";
import test from "node:test";
import { projectStartTargets } from "../lib/forms/project-start-targets.mjs";
import { dayEntries } from "../lib/records/today-entries.mjs";
import {
  isWorklistRegister,
  summarizeOpenWork,
  workItemFromAction,
  workItemFromFinding,
  workItemFromRegister,
} from "../lib/actions/open-work.mjs";

const now = new Date("2026-10-10T15:00:00Z");

test("a project whose only open work is overdue findings is not 'under control'", () => {
  // The live case: no rows in the actions table, seven findings far past their deadline.
  const findings = Array.from({ length: 7 }, (_, index) => workItemFromFinding({
    id: `f${index}`,
    finding_number: `Q-2026-000${index + 1}`,
    title: `Finding ${index + 1}`,
    status: "open",
    priority: "normal",
    due_at: "2026-07-20T00:00:00Z",
  }));
  const summary = summarizeOpenWork(findings, now);
  assert.equal(summary.open, 7);
  assert.equal(summary.overdue, 7);
  assert.equal(summary.escalated, 7);
  assert.equal(summary.top.length, 4);
});

test("settled records are not open work, whatever their deadline", () => {
  const items = [
    workItemFromFinding({ id: "a", title: "Closed", status: "closed", due_at: "2026-07-01T00:00:00Z" }),
    workItemFromFinding({ id: "b", title: "Verified", status: "verified", due_at: "2026-07-01T00:00:00Z" }),
    workItemFromFinding({ id: "c", title: "Rejected", status: "rejected" }),
    workItemFromAction({ id: "d", title: "Cancelled", status: "cancelled", priority: "critical" }),
  ];
  const summary = summarizeOpenWork(items, now);
  assert.equal(summary.open, 0);
  assert.equal(summary.escalated, 0);
  assert.deepEqual(summary.top, []);
});

test("urgent actions, flagged findings and registers are counted once each", () => {
  const items = [
    workItemFromAction({ id: "a", title: "Urgent action", status: "open", priority: "critical" }),
    workItemFromFinding({ id: "f", title: "Flagged", status: "assigned", issue_management: { escalation_required: true } }),
    workItemFromRegister({ id: "r", title: "RFI", status: "submitted", due_at: "2026-10-30T00:00:00Z" }),
  ];
  const summary = summarizeOpenWork(items, now);
  assert.equal(summary.open, 3);
  assert.equal(summary.urgent, 1);
  assert.equal(summary.escalated, 2);
  assert.equal(summary.overdue, 0);
});

test("only registers somebody has to act on belong on the worklist", () => {
  assert.equal(isWorklistRegister({ register_type: "rfi", due_at: null }), true);
  assert.equal(isWorklistRegister({ register_type: "agreement", due_at: "2026-11-01T00:00:00Z" }), true);
  assert.equal(isWorklistRegister({ register_type: "agreement", due_at: null }), false);
  assert.equal(isWorklistRegister({ register_type: "agreement", due_at: "2026-11-01T00:00:00Z", details: { spec: { follow_up_action_id: "a1" } } }), false);
});

test("the overview reads project-wide counts, never the day's timeline", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../app/client-dashboard.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /entries\.filter\(\(entry\) => entry\.kind === "inspection"\)/);
  assert.doesNotMatch(source, /entries\.filter\(\(entry\) => entry\.kind === "photo"\)\.length/);
  assert.match(source, /summarizeOpenWork/);
});

test("a workday start for all buildings leaves recorded start checks alone, unless every building has one", () => {
  const buildings = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const ids = (checks) => projectStartTargets(buildings, checks).map((building) => building.id);
  assert.deepEqual(ids([]), ["a", "b", "c"]);
  assert.deepEqual(ids([{ building_id: "b" }]), ["a", "c"]);
  assert.deepEqual(ids([{ building_id: "a" }, { building_id: "b" }, { building_id: "c" }]), ["a", "b", "c"]);
});

test("the overview lists what was recorded on the site day, newest first", () => {
  const day = "2026-10-10";
  const snapshot = {
    dayReports: [{ id: "r1", report_date: day }],
    dailyWork: [{ id: "w1", day_report_id: "r1", building_id: "a", created_at: "2026-10-10T19:00:00Z", work_ongoing: "Formwork", work_performed: "Rebar" }],
    attendance: [
      { id: "t1", day_report_id: "r1", building_id: "a", created_at: "2026-10-10T11:00:00Z", headcount: 4 },
      { id: "t2", day_report_id: "r1", building_id: "a", created_at: "2026-10-10T11:05:00Z", headcount: 3 },
      { id: "t3", day_report_id: "r1", building_id: "b", created_at: "2026-10-10T11:05:00Z", headcount: 0 },
    ],
    findings: [
      { id: "n1", finding_type: "ncr", finding_number: "NCR-1", title: "Cover", status: "open", severity: "critical", created_at: "2026-10-11T01:00:00Z" },
      { id: "i1", finding_type: "issue", finding_number: "ISS-1", title: "Yesterday", status: "open", created_at: "2026-10-10T01:00:00Z" },
    ],
    inspections: [
      { id: "p1", inspection_number: "INS-1", title: "Planned", status: "planned", planned_at: "2026-10-10T12:00:00Z" },
      { id: "p2", inspection_number: "INS-2", title: "Held", status: "passed", completed_at: "2026-10-10T15:00:00Z" },
    ],
    registerEntries: [{ id: "g1", register_type: "delivery", entry_number: "DEL-1", title: "Cement", status: "draft", occurred_at: "2026-10-10T13:00:00Z" }],
    visualCaptures: [{ id: "v1", file_id: "file-1", title: "Slab", captured_at: "2026-10-10T16:00:00Z" }],
  };
  const lines = dayEntries(snapshot, day, [{ id: "a", name: "Building A" }]);
  assert.deepEqual(lines.map((line) => [line.tab, line.recordId]), [
    ["ncr", "n1"], ["daily", "w1"], ["files", "file-1"], ["inspections", "p2"], ["workforce", lines[4].recordId],
  ]);
  assert.equal(lines[0].critical, true);
  assert.equal(lines[4].headcount, 7);
  assert.deepEqual(dayEntries(null, day), []);
});
