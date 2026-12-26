import assert from "node:assert/strict";
import test from "node:test";
import { autoActionCounts, autoActionForms, autoActionRows, clientAnswers, filterAutoActions, inView, waitingOn } from "../lib/actions/auto-list.mjs";
import { siteDeadline } from "../lib/actions/action-center.mjs";

const NOW = "2026-11-25T10:00:00Z";
const snapshot = {
  buildings: [{ id: "b1", name: "Building A" }, { id: "b2", name: "Building B" }],
  parties: [{ id: "p1", name: "BouwCo N.V." }],
  findings: [
    { id: "f1", finding_type: "issue", finding_number: "ISS-1", title: "Late steel", status: "open", created_at: "2026-11-20T08:00:00Z", building_id: "b1", responsible_party_id: "p1", issue_management: { spec: { priority: "High", target_date: "2026-11-23", discipline: "Structural Steel & Metal Works" } } },
    { id: "f2", finding_type: "issue", finding_number: "ISS-2", title: "Closed one", status: "closed", created_at: "2026-11-10T08:00:00Z", issue_management: { spec: { target_date: "2026-11-12" } } },
    { id: "f3", finding_type: "ncr", finding_number: "NCR-1", title: "Cover too thin", status: "ready_for_verification", created_at: "2026-11-22T08:00:00Z", building_id: "b2", issue_management: { spec: { target_date: "2026-11-28" } } },
  ],
  registerEntries: [
    { id: "r1", register_type: "change_order", entry_number: "CO-1", title: "Extra", status: "pending", created_at: "2026-11-23T10:00:00Z", details: { spec: { approval_status: "Pending PM Approval" } } },
    { id: "r2", register_type: "change_order", entry_number: "CO-2", title: "Done", status: "approved", created_at: "2026-11-23T10:00:00Z", details: { spec: { approval_status: "Approved", instruction_to_proceed: "Issued" } } },
    { id: "r3", register_type: "change_order", entry_number: "CO-3", title: "Approved, not instructed", status: "approved", created_at: "2026-11-23T10:00:00Z", details: { spec: { approval_status: "Approved", instruction_to_proceed: "Not Issued" } } },
    { id: "r4", register_type: "agreement", entry_number: "AGR-1", title: "Agree", status: "submitted", created_at: "2026-11-23T10:00:00Z", details: { spec: { action_required: "Yes", action_owner: "Foreman", due_date: "2026-12-01" } } },
    { id: "r5", register_type: "agreement", entry_number: "AGR-2", title: "No action", status: "submitted", created_at: "2026-11-23T10:00:00Z", details: { spec: { action_required: "No" } } },
    { id: "r6", register_type: "works_ongoing", entry_number: "WO-1", title: "Held", status: "submitted", created_at: "2026-11-23T10:00:00Z", details: { spec: { progress_status: "On Hold", blocker: "Weather" } } },
    { id: "r7", register_type: "works_ongoing", entry_number: "WO-2", title: "Fine", status: "submitted", created_at: "2026-11-23T10:00:00Z", details: { spec: { progress_status: "In Progress", blocker: "None" } } },
    { id: "r8", register_type: "delivery", entry_number: "MAT-1", title: "Short", status: "submitted", created_at: "2026-11-23T10:00:00Z", details: { spec: { delivery_status: "Partial Delivery", supplier: "SteelCo" } } },
    { id: "r9", register_type: "lessons_learned", entry_number: "LL-1", title: "Lesson", status: "submitted", created_at: "2026-11-23T10:00:00Z", details: { spec: { action_owner: "QA" } } },
    { id: "r10", register_type: "lessons_learned", entry_number: "LL-2", title: "No owner", status: "submitted", created_at: "2026-11-23T10:00:00Z", details: { spec: {} } },
    { id: "r11", register_type: "works_ongoing", entry_number: "WO-3", title: "Draft", status: "draft", created_at: "2026-11-23T10:00:00Z", details: { spec: { progress_status: "On Hold" } } },
  ],
  inspections: [
    { id: "i1", inspection_number: "INS-1", title: "Rebar", status: "failed", completed_at: "2026-11-24T10:00:00Z", spec: { inspection_result: "Re-inspection Required", reinspection_date: "2026-11-30", responsible_contractor: "BouwCo N.V." } },
    { id: "i2", inspection_number: "INS-2", title: "Slab", status: "passed", completed_at: "2026-11-24T10:00:00Z", spec: { inspection_result: "Accepted" } },
  ],
};

const rows = autoActionRows(snapshot, { now: NOW });
const codes = rows.map((row) => row.code);

test("only submitted forms that still need follow-up are listed", () => {
  assert.ok(codes.includes("ISS-1"));
  assert.ok(!codes.includes("ISS-2"), "a closed issue leaves the list");
  assert.ok(codes.includes("NCR-1"));
  assert.ok(codes.includes("CO-1"));
  assert.ok(!codes.includes("CO-2"), "approved with the instruction issued is done");
  assert.ok(codes.includes("CO-3"), "approved but instruction to proceed not issued stays");
  assert.ok(codes.includes("AGR-1"));
  assert.ok(!codes.includes("AGR-2"), "no action required");
  assert.ok(codes.includes("WO-1"));
  assert.ok(!codes.includes("WO-2") && !codes.includes("WO-3"), "no blocker, and drafts are never listed");
  assert.ok(codes.includes("MAT-1"));
  assert.ok(codes.includes("LL-1") && !codes.includes("LL-2"));
  assert.ok(codes.includes("INS-1") && !codes.includes("INS-2"));
});

test("every form of the table has a rule", () => {
  assert.equal(autoActionForms.length, 14, "13 forms plus the spec compliance check");
});

test("owner and due date come from the source record, most urgent first", () => {
  const issue = rows.find((row) => row.code === "ISS-1");
  assert.equal(issue.owner, "BouwCo N.V.");
  assert.equal(issue.due, "2026-11-23");
  assert.equal(rows[0].code, "ISS-1");
  assert.equal(rows.find((row) => row.code === "AGR-1").due, "2026-12-01");
  assert.equal(rows.find((row) => row.code === "INS-1").due, "2026-11-30");
});

test("views: overdue, due this week, and who the item waits for", () => {
  const overdue = rows.filter((row) => inView(row, "overdue", NOW)).map((row) => row.code);
  assert.deepEqual(overdue, ["ISS-1"]);
  const week = rows.filter((row) => inView(row, "week", NOW)).map((row) => row.code);
  assert.ok(week.includes("NCR-1") && !week.includes("ISS-1"));
  assert.equal(waitingOn(rows.find((row) => row.code === "NCR-1")), "supervision");
  assert.equal(waitingOn(rows.find((row) => row.code === "ISS-1")), "contractor");
  assert.deepEqual(rows.filter((row) => inView(row, "pm", NOW)).map((row) => row.form), ["change_order", "change_order"]);
});

test("filters and the badge counts per form", () => {
  assert.equal(filterAutoActions(rows, { form: "issue" }).length, 1);
  assert.equal(filterAutoActions(rows, { buildingId: "b2" }).length, 1);
  assert.equal(filterAutoActions(rows, { contractor: "bouwco" }).length, 2);
  assert.equal(filterAutoActions(rows, { search: "rebar" }).length, 1);
  const counts = autoActionCounts(rows);
  assert.equal(counts.change_order, 2);
  assert.equal(counts.issue, 1);
});

test("an unresolved spec compliance check is listed in Actions until a follow-up exists or a later check complies", async () => {
  const { autoActionRows, complianceActionRows, autoActionFormLabel } = await import("../lib/actions/auto-list.mjs");
  const checks = [
    { id: "c1", check_number: "P-SPC-2026-0001", subject_file_id: "f1", subject_label: "Rebar R-12", requirement_label: "Bestek 05.1", clause: "5.1.2", overall_result: "does_not_comply", signed_at: "2026-11-20T10:00:00Z", follow_up_finding_id: null },
    { id: "c2", check_number: "P-SPC-2026-0002", subject_file_id: "f2", subject_label: "Cement", requirement_label: "Bestek 03", clause: "", overall_result: "complies_with_comments", signed_at: "2026-11-21T10:00:00Z", follow_up_finding_id: null },
    { id: "c3", check_number: "P-SPC-2026-0003", subject_file_id: "f3", subject_label: "Pipes", requirement_label: "Bestek 07", clause: "", overall_result: "does_not_comply", signed_at: "2026-11-21T10:00:00Z", follow_up_finding_id: "ncr-1" },
    { id: "c4", check_number: "P-SPC-2026-0004", subject_file_id: "f4", subject_label: "Paint", requirement_label: "Bestek 09", clause: "", overall_result: "complies", signed_at: "2026-11-21T10:00:00Z", follow_up_finding_id: null },
    { id: "c5", check_number: "P-SPC-2026-0005", subject_file_id: "f1", subject_label: "Rebar R-12", requirement_label: "Bestek 05.1", clause: "5.1.2", overall_result: "complies", signed_at: "2026-11-22T10:00:00Z", follow_up_finding_id: null },
  ];
  const rows = complianceActionRows(checks);
  assert.deepEqual(rows.map((row) => row.id), ["c2"], "resolved, followed-up and passing checks leave the list");
  assert.equal(rows[0].owner, "Submitting contractor");
  assert.equal(rows[0].tab, "verify");
  assert.equal(autoActionFormLabel("compliance_check", "nl"), "Bestekcontrole");
  assert.ok(autoActionRows({ specComplianceChecks: checks }).some((row) => row.form === "compliance_check"));
});

test("V5-10: a check that complies with comments leaves Actions once it is resolved", async () => {
  const { complianceActionRows } = await import("../lib/actions/auto-list.mjs");
  const open = { id: "c1", check_number: "CHK-1", overall_result: "complies_with_comments", subject_file_id: "f1", requirement_label: "Bestek", signed_at: "2026-11-27T10:00:00Z" };
  assert.equal(complianceActionRows([open]).length, 1);
  assert.equal(complianceActionRows([{ ...open, resolved_at: "2026-11-27T12:00:00Z" }]).length, 0);
  // A returned submittal waits for the contractor: it stays until a later check complies.
  const failed = { ...open, id: "c2", overall_result: "does_not_comply", follow_up_kind: "returned" };
  assert.equal(complianceActionRows([failed]).length, 1);
});

test("an action due today is not overdue in the evening on site, when it is already tomorrow in UTC", () => {
  const row = { due: "2026-12-23", waitingOn: "contractor" };
  assert.equal(inView(row, "overdue", "2026-12-24T01:00:00Z"), false);
  assert.equal(inView(row, "week", "2026-12-24T01:00:00Z"), true);
  assert.equal(inView(row, "overdue", "2026-12-24T03:00:00Z"), true);
});

test("a record waits for the party that owns it: supervision, the client or the contractor", () => {
  const types = new Map([["CODECO", "supervisor"], ["Bank N.V.", "client"], ["Bouwco", "contractor"]]);
  const waits = (owner) => waitingOn({ form: "issue", status: "open", owner }, types);
  assert.equal(waits("CODECO"), "supervision");
  assert.equal(waits("Bank N.V."), "client");
  assert.equal(waits("Client Owner Representative"), "client");
  assert.equal(waits("Bouwco"), "contractor");
  assert.equal(waits(""), "contractor");
});

test("a finding is due at the end of the chosen day on site, not at midnight UTC", () => {
  assert.equal(siteDeadline("2026-12-24T00:00:00+00:00", "2026-12-24"), "2026-12-24T23:59:59-03:00");
  assert.equal(siteDeadline("2026-12-25T02:59:59+00:00", "2026-12-24"), "2026-12-25T02:59:59+00:00");
  assert.equal(siteDeadline("2026-12-24T00:00:00+00:00", undefined), "2026-12-24T00:00:00+00:00");
  assert.equal(siteDeadline(null, "2026-12-24"), null);
});

const changeShare = (overrides) => ({
  id: "s1", audience: "contractor", party_id: "p1", record_type: "register_entry", record_id: "r1", requested_action: "propose",
  status: "assigned", assigned_at: "2026-11-24T10:00:00Z", updated_at: "2026-11-24T10:00:00Z", ...overrides,
});
const changeOrderWith = (...portalShares) => {
  const row = autoActionRows({ ...snapshot, parties: [...snapshot.parties, { id: "p2", name: "Bank N.V.", type: "client" }], portalShares }, { now: NOW }).find((item) => item.code === "CO-1");
  return [row.waitingOn, row.owner];
};
const toClient = { id: "s2", audience: "client", party_id: "p2", requested_action: "approve" };

test("a change order waits for whoever holds its open portal item", () => {
  assert.deepEqual(changeOrderWith(), ["pm", "Project Manager"], "not shared");
  assert.deepEqual(changeOrderWith(changeShare({})), ["contractor", "BouwCo N.V."]);
  assert.deepEqual(changeOrderWith(changeShare(toClient)), ["client", "Bank N.V."]);
  assert.deepEqual(changeOrderWith(changeShare({}), changeShare(toClient)), ["client", "Bank N.V."], "the client decides before the contractor");
});

test("a change order is back with the project manager once it is answered, closed or only shared to read", () => {
  for (const share of [
    changeShare({ status: "responded" }),
    changeShare({ ...toClient, status: "approved" }),
    changeShare({ ...toClient, status: "clarification_requested" }),
    changeShare({ status: "closed" }),
    changeShare({ status: "withdrawn" }),
    changeShare({ ...toClient, requested_action: "information" }),
    changeShare({ record_id: "another" }),
  ]) assert.deepEqual(changeOrderWith(share), ["pm", "Project Manager"], `${share.audience} ${share.status}`);
});

test("the overview counts what the client answered, the oldest first", () => {
  const answers = clientAnswers([
    changeShare({ ...toClient, id: "new", status: "approved", updated_at: "2026-11-25T10:00:00Z" }),
    changeShare({ ...toClient, id: "old", status: "clarification_requested", updated_at: "2026-11-22T10:00:00Z" }),
    changeShare({ ...toClient, id: "comment", requested_action: "comment", status: "responded", updated_at: "2026-11-23T10:00:00Z" }),
    changeShare({ ...toClient, id: "waiting", status: "assigned" }),
    changeShare({ ...toClient, id: "done", status: "closed" }),
    changeShare({ ...toClient, id: "read", requested_action: "information", status: "acknowledged" }),
    changeShare({ id: "contractor", status: "responded" }),
  ]);
  assert.deepEqual(answers.map((share) => share.id), ["old", "comment", "new"]);
  assert.deepEqual(clientAnswers(), []);
});

test("a decision of the client no longer waits once CODECO has settled the record; a comment still does", () => {
  const shares = [
    changeShare({ ...toClient, id: "decided", record_id: "done", status: "approved" }), changeShare({ ...toClient, id: "inspected", record_type: "inspection", record_id: "passed", status: "approved" }),
    changeShare({ ...toClient, id: "undecided", record_id: "busy", status: "approved" }),
    changeShare({ ...toClient, id: "comment", record_id: "done", requested_action: "comment", status: "responded" }),
  ];
  const records = [{ id: "done", status: "approved" }, { id: "busy", status: "submitted" }, { id: "passed", status: "passed" }];
  assert.deepEqual(clientAnswers(shares, records).map((share) => share.id).sort(), ["comment", "undecided"]);
});
