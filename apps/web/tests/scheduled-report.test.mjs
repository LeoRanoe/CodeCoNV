import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import { buildScheduledReport, scheduledReportForms } from "../lib/reports/scheduled-report.mjs";
import { sendReportMail } from "../lib/notifications/report-transport.mjs";

const snapshot = {
  period: { start_date: "2026-11-27", end_date: "2026-11-27" },
  findings: [{ id: "f1", finding_type: "deficiency", finding_number: "P-ISS-2026-0001", title: "Late steel", status: "open", created_at: "2026-11-27T12:00:00Z" }, { id: "f2", finding_type: "ncr", finding_number: "P-NCR-2026-0001", title: "Cover too thin", status: "open", created_at: "2026-11-27T12:00:00Z" }],
  hse_events: [{ id: "h1", event_type: "near_miss", event_number: "P-INC-2026-0001", title: "Dropped brick", status: "open" }, { id: "h2", event_type: "observation", event_number: "P-HSE-2026-0001", title: "No helmet", status: "open" }],
  register_entries: [{ id: "r1", register_type: "works_ongoing", entry_number: "P-WO-2026-0001", title: "Slab pour", status: "open" }, { id: "r2", register_type: "change_order", entry_number: "P-CO-2026-0001", title: "Bigger footing", status: "open" }],
  inspections: [], visual_captures: [{ id: "v1" }], attendance: [{ id: "a1" }], open_actions: [],
  day_reports: [], day_starts: [], day_closeouts: [], registrations: [], buildings: [], parties: [],
};

test("V5-09: a scheduled report holds the forms of its template only", () => {
  const only = scheduledReportForms(snapshot, ["issues", "hse_incident", "change_order"]);
  assert.deepEqual(only.findings.map((row) => row.id), ["f1"]);
  assert.deepEqual(only.hse_events.map((row) => row.id), ["h1"]);
  assert.deepEqual(only.register_entries.map((row) => row.id), ["r2"]);
  assert.deepEqual(only.visual_captures, []);
  assert.deepEqual(only.attendance, []);
  assert.equal(scheduledReportForms(snapshot, []), snapshot);
});

test("V5-09: the scheduled report is the builder's period workbook, named after the schedule and period", async () => {
  const report = await buildScheduledReport({ snapshot, template: { forms: ["issues", "ncr", "change_order"] }, schedule: { name: "Daily report" }, project: { code: "E2E-001" }, period: { start: "2026-11-27", end: "2026-11-27", due_at: "2026-11-27T21:00:00Z" } }, { now: new Date("2026-11-27T21:05:00Z") });
  assert.equal(report.fileName, "E2E-001 Daily report 2026-11-27.xlsx");
  assert.match(report.sha256, /^[0-9a-f]{64}$/);
  const zip = await JSZip.loadAsync(report.bytes);
  const sheets = await Promise.all(Object.keys(zip.files).filter((name) => /^xl\/(worksheets\/sheet\d+|sharedStrings)\.xml$/.test(name)).map((name) => zip.file(name).async("string")));
  const all = sheets.join("\n");
  assert.ok(all.includes("P-ISS-2026-0001") && all.includes("P-NCR-2026-0001") && all.includes("P-CO-2026-0001"), "the selected records are in the workbook");
  assert.ok(!all.includes("P-WO-2026-0001"), "a form outside the template is left out");
});

test("V5-09: the local outbox keeps the message and its attachment; a deployment refuses it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "codeco-outbox-"));
  const sent = await sendReportMail({ to: "pm@example.test", subject: "CODECO | Daily report", text: "attached", attachment: { fileName: "r.xlsx", bytes: new Uint8Array([1, 2, 3]), contentType: "application/octet-stream" }, idempotencyKey: "delivery-1" }, { REPORT_OUTBOX_DIR: dir });
  assert.deepEqual(sent, { id: "delivery-1", transport: "outbox" });
  const [file] = await readdir(dir);
  const stored = JSON.parse(await readFile(join(dir, file), "utf8"));
  assert.equal(stored.to, "pm@example.test");
  assert.equal(stored.attachment.bytes, 3);
  await assert.rejects(sendReportMail({ to: "x@example.test", subject: "s", text: "t", attachment: { fileName: "r", bytes: new Uint8Array([1]), contentType: "x" }, idempotencyKey: "d2" }, { REPORT_OUTBOX_DIR: dir, VERCEL: "1" }), /refused on a deployment/);
  await assert.rejects(sendReportMail({ to: "x@example.test", subject: "s", text: "t", attachment: { fileName: "r", bytes: new Uint8Array([1]), contentType: "x" }, idempotencyKey: "d3" }, {}), /No e-mail transport/);
});
