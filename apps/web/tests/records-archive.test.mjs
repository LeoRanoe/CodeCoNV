import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { findingStages, isHseIncident, matchesWords, mayEditRecord, mayWithdrawRecord, registerState } from "../lib/records/record-rules.ts";
import { buildRecordDirectory, filterRecordDirectory, recordKindTabs, recordRowDay } from "../lib/records/record-directory.mjs";

test("a workforce or day report row shows its own calendar day, whichever way the date arrives", () => {
  for (const kind of ["workforce", "report"]) {
    assert.equal(recordRowDay({ kind, date: "2026-12-24" }), "2026-12-24");
    assert.equal(recordRowDay({ kind, date: "2026-12-24T00:00:00+00:00" }), "2026-12-24");
  }
  // A moment stays a moment: 01:00 UTC is still the evening before in Suriname.
  assert.equal(recordRowDay({ kind: "issue", date: "2026-12-24T01:00:00Z" }), "2026-12-23");
  assert.equal(recordRowDay({ kind: "issue", date: null }), "");
});

test("Status Open leaves out what cannot be open, and a day report opens on Reports", () => {
  const entries = ["issue", "photo", "drawing", "building", "file", "folder"].map((kind) => ({ kind, id: kind, code: kind, title: kind, status: "active", tab: kind, date: "2026-12-24", buildingIds: [] }));
  assert.deepEqual(filterRecordDirectory(entries, "", { status: "open" }).map((entry) => entry.kind), ["issue"]);
  assert.equal(recordKindTabs.report, "reports");
});

test("F04: Workforce is indexed per day report and building, visitors excluded", () => {
  const entries = buildRecordDirectory({
    dayReports: [{ id: "r1", report_number: "DR-0012", report_date: "2026-11-20", status: "submitted" }],
    attendance: [
      { id: "a1", day_report_id: "r1", building_id: "b1", party_id: "p1", headcount: 6, entry_type: "workforce", created_at: "2026-11-20T08:00:00Z" },
      { id: "a2", day_report_id: "r1", building_id: "b1", party_id: "p1", headcount: 4, entry_type: "workforce", signed_by: "Sam", created_at: "2026-11-20T09:00:00Z" },
      { id: "a3", day_report_id: "r1", building_id: "b2", party_id: "p2", headcount: 3, entry_type: "workforce", created_at: "2026-11-20T08:30:00Z" },
      { id: "a4", day_report_id: "r1", building_id: "b2", party_id: null, headcount: 2, entry_type: "visitor", created_at: "2026-11-20T10:00:00Z" },
    ],
  });
  const workforce = entries.filter((entry) => entry.kind === "workforce");
  assert.equal(workforce.length, 2);
  const first = workforce.find((entry) => entry.buildingIds[0] === "b1");
  assert.equal(first.code, "DR-0012");
  assert.equal(first.tab, "workforce");
  assert.equal(first.subtitle, "10 · 2");
  assert.equal(first.status, "signed");
  assert.equal(first.partyId, "p1");
  assert.equal(workforce.find((entry) => entry.buildingIds[0] === "b2").subtitle, "3 · 1");
});

test("F04: register subtypes, HSE observation/incident and responsible facets are on each entry", () => {
  const entries = buildRecordDirectory({
    registerEntries: [{ id: "e1", entry_number: "CO-0001", title: "Extra column", register_type: "change_order", status: "open", responsible_party_id: "p1", details: { spec: { discipline: "Structural" } } }],
    hseEvents: [
      { id: "h1", event_number: "HSE-0001", title: "Fall", event_type: "incident", status: "open", spec: { action_owner: "Lena Lead" } },
      { id: "h2", event_number: "HSE-0002", title: "Loose cable", event_type: "unsafe_condition", status: "open" },
    ],
  });
  const change = entries.find((entry) => entry.id === "e1");
  assert.equal(change.subtype, "change_order");
  assert.equal(change.partyId, "p1");
  assert.equal(change.facets.discipline, "Structural");
  assert.equal(entries.find((entry) => entry.id === "h1").subtype, "incident");
  assert.equal(entries.find((entry) => entry.id === "h1").responsible, "Lena Lead");
  assert.equal(entries.find((entry) => entry.id === "h2").subtype, "observation");
});

test("a record only offers what the database allows this person", () => {
  const supervisor = (right) => ["records.edit", "inspections.manage", "hse.manage"].includes(right);
  assert.equal(mayEditRecord(supervisor, "inspection", "in_progress"), true);
  assert.equal(mayEditRecord(supervisor, "finding", "open"), false);
  assert.equal(mayEditRecord(supervisor, "register_entry", "cancelled"), false);
  assert.equal(mayWithdrawRecord(supervisor, "finding", "open"), false);
  assert.equal(mayWithdrawRecord(supervisor, "finding", "open", true), true);
  assert.equal(mayWithdrawRecord(() => true, "finding", "closed"), false);
  assert.equal(mayWithdrawRecord(supervisor, "hse", "cancelled"), false);
});

test("withdrawing a record that no row answers for is an error, not a success", async () => {
  const source = await readFile(new URL("../lib/supabase/operations.ts", import.meta.url), "utf8");
  const start = source.indexOf("export async function withdrawWorkspaceRecord");
  const body = stripTypeScriptTypes(source.slice(start, source.indexOf("\n}", start) + 2).replace("export ", "").replaceAll("\r", ""));
  const withdraw = new Function("fail", `${body}\nreturn withdrawWorkspaceRecord;`)((error) => { if (error) throw error; });
  /** Like the API: an update that matches no row only fails when the row is asked back as one. */
  const client = (rows) => ({ from: () => ({ update: () => ({ eq: () => {
    const plain = Promise.resolve({ data: null, error: null });
    return Object.assign(plain, { select: () => ({ single: async () => (rows ? { data: { id: "h1" }, error: null } : { data: null, error: Object.assign(new Error("no rows"), { code: "PGRST116" }) }) }) });
  } }) }) });
  await withdraw(client(1), "hse", "h1", "Entered twice");
  await assert.rejects(withdraw(client(0), "hse", "h1", "Entered twice"), { code: "PGRST116" });
});

test("the state of an agreement or lesson follows its form, and an ended record stays ended", () => {
  const agreement = (status, details) => registerState({ register_type: "agreement", status, details });
  assert.equal(agreement("open", { completion_status: "completed" }), "completed");
  assert.equal(agreement("open", { agreement_status: "in_progress" }), "in_progress");
  assert.equal(agreement("closed", { agreement_status: "in_progress" }), "closed");
  assert.equal(agreement("cancelled", { completion_status: "completed" }), "cancelled");
  assert.equal(registerState({ register_type: "lessons_learned", status: "open", details: { lesson_status: "closed" } }), "closed");
  assert.equal(registerState({ register_type: "delivery", status: "open", details: { completion_status: "completed" } }), "open");
});

test("lists: every word is searched, incidents have their own list, and no open status falls outside the numbers", () => {
  assert.equal(matchesWords("beam WEST", "ISS-1", "West facade", null, "Cracked beam"), true);
  assert.equal(matchesWords("beam east", "West facade", "Cracked beam"), false);
  assert.equal(matchesWords("", "West facade"), true);
  assert.deepEqual(["incident", "near_miss", "stop_work", "unsafe_act"].map((event_type) => isHseIncident({ event_type })), [true, true, false, false]);
  assert.deepEqual(Object.values(findingStages).flat().sort(), ["assigned", "closed", "draft", "in_progress", "open", "ready_for_verification", "reopened"]);
});
