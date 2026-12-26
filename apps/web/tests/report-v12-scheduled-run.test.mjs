/**
 * Gecombineerde audit 28-11-2026 · G05: a scheduled report is the saved template made exactly as by hand, mailed as PDF
 * and Word; without the conversion service the deliveries wait instead of being sent as something else.
 */
import test from "node:test";
import assert from "node:assert/strict";
import * as fixture from "./fixtures/report-v12/fixture.mjs";
import { buildReportModel } from "../lib/reports/v12/model.mjs";
import { scheduledHistoryStart, scheduledOptions } from "../lib/reports/v12/scheduled.mjs";
import { deliverScheduledReport, processReportDeliveries, scheduledMail, waitingForConverter } from "../lib/reports/v12/scheduled-run.mjs";
import { specForms } from "../lib/forms/spec-forms.ts";

function fakeAdmin(overrides = {}) {
  const calls = [];
  const admin = {
    calls,
    rpc: async (name, args) => {
      calls.push([name, args]);
      if (overrides[name]) return overrides[name](args);
      return { data: null, error: null };
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { report_schedule_runs: { period_start: "2026-11-23", projects: { start_date: "2026-01-05" } } }, error: null }) }) }) }),
  };
  return admin;
}

test("G05 without the conversion service the open deliveries wait; nothing is claimed or mailed", async () => {
  const admin = fakeAdmin({ hold_report_deliveries: () => ({ data: 2, error: null }) });
  let mailed = 0;
  const result = await processReportDeliveries(admin, { env: {}, send: async () => { mailed += 1; } });
  assert.deepEqual(result, { reportsSent: 0, reportsFailed: 0, reportsWaiting: 2 });
  assert.deepEqual(admin.calls.map(([name]) => name), ["hold_report_deliveries"]);
  assert.equal(admin.calls[0][1].p_reason, waitingForConverter);
  assert.equal(mailed, 0);
});

test("G05 a delivery that cannot be built is recorded as failed with its reason (retried, then sent again by hand)", async () => {
  const admin = fakeAdmin({
    claim_report_deliveries: () => ({ data: [{ id: "d1", recipient_email: "pm@example.test" }], error: null }),
    scheduled_report_snapshot_v12: () => ({ data: null, error: { message: "The recipient has no active access" } }),
  });
  const result = await processReportDeliveries(admin, { env: { REPORT_CONVERTER_URL: "http://127.0.0.1:1" }, retryAfter: 0, send: async () => assert.fail("not mailed") });
  assert.deepEqual(result, { reportsSent: 0, reportsFailed: 1, reportsWaiting: 0 });
  const finish = admin.calls.find(([name]) => name === "finish_report_delivery");
  assert.deepEqual(finish[1], { p_delivery_id: "d1", p_sent: false, p_failure: "The recipient has no active access" });
});

test("A5 a failed delivery is tried once more in the same run, and is counted once", async () => {
  let claims = 0;
  const failing = fakeAdmin({
    claim_report_deliveries: () => { claims += 1; return { data: [{ id: "d1", recipient_email: "pm@example.test" }], error: null }; },
    scheduled_report_snapshot_v12: () => ({ data: null, error: { message: "Connection reset" } }),
  });
  const options = { env: { REPORT_CONVERTER_URL: "http://127.0.0.1:1" }, retryAfter: 0, send: async () => assert.fail("not mailed") };
  assert.equal((await processReportDeliveries(failing, options)).reportsFailed, 1);
  assert.equal(claims, 2);
  claims = 0;
  const empty = fakeAdmin({ claim_report_deliveries: () => { claims += 1; return { data: [], error: null }; } });
  await processReportDeliveries(empty, options);
  assert.equal(claims, 1, "nothing failed, no second round");
});

test("G05 the template's sections, photo limit, language, anonymising and forms are the scheduled report's options", () => {
  const template = { reportChoice: "weekly", photoMode: "thumbnails", filter: { building: "b1" }, v12: { sections: ["summary", "issues"], maxPhotosPerRecord: 0, photosPerPage: 4, language: "nl", anonymize: true, forms: ["ncr"] } };
  assert.deepEqual(scheduledOptions(template, { language: "en" }), { language: "nl", photoMode: "thumbnails", sections: ["summary", "issues"], maxPhotosPerRecord: 0, photosPerPage: 4, anonymize: true, forms: ["ncr"] });
  assert.deepEqual(scheduledOptions({}, { language: "en" }), { language: "en" }, "an older template keeps the defaults");
});

test("G05 a scheduled report and the same report by hand have the same sections, numbering and photos", () => {
  const week = { start: "2026-11-16", end: "2026-11-22" };
  const sections = ["summary", "photos"];
  const template = { photoMode: "thumbnails", v12: { sections, maxPhotosPerRecord: 1 } };
  const make = (options) => buildReportModel({ type: "weekly", project: fixture.project, period: week, snapshot: fixture.snapshot(), signoffs: fixture.signoffs(), formFields: specForms, appUrl: "https://app.example.test", options: { generatedAt: "2026-11-23T12:00:00Z", ...options } });
  const scheduled = make(scheduledOptions(template, {}));
  const manual = make({ sections, photoMode: "thumbnails", maxPhotosPerRecord: 1, language: "en" });
  const shape = (model) => model.sections.map((section) => `${section.number} ${section.id} ${section.blocks.filter((block) => block.kind === "photos").flatMap((block) => block.photos.map((photo) => photo.fileId)).join(",")}`);
  assert.deepEqual(shape(scheduled), shape(manual));
  assert.ok(scheduled.sections.some((section) => section.id === "photos"));
  const none = make(scheduledOptions({ v12: { sections, maxPhotosPerRecord: 0 } }, {}));
  assert.equal(none.sections.flatMap((section) => section.blocks).filter((block) => block.kind === "photos").flatMap((block) => block.photos).length, 0, "a limit of 0 means no photos");
});

test("G05 the snapshot of a scheduled run stays inside the database's 367-day window", () => {
  const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  // A project without a start date: a year back from the period end, never more.
  for (const [start, end] of [["2026-11-16", "2026-11-22"], ["2026-10-01", "2026-10-31"], ["2026-11-18", "2026-11-18"]]) {
    const history = scheduledHistoryStart(start, "", end);
    assert.ok(days(history, end) <= 366, `${start}..${end} from ${history}`);
    assert.ok(history <= start);
  }
  // A recent project start is used as it is; an old one is cut to the window.
  assert.equal(scheduledHistoryStart("2026-11-16", "2026-06-01", "2026-11-22"), "2026-06-01");
  assert.equal(days(scheduledHistoryStart("2026-11-16", "2020-01-01", "2026-11-22"), "2026-11-22"), 366);
});

test("the manual report route reads at most the database's 367 days, also without or with an old project start", async () => {
  const { reportHistoryStart } = await import("../lib/reports/v12/server.mjs");
  const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  // No project start (a Single record report runs through today) and a project older than a year: 366 days back.
  assert.equal(days(reportHistoryStart(null, "2026-11-28", "2026-11-28"), "2026-11-28"), 366);
  assert.equal(days(reportHistoryStart("2024-01-01", "2026-11-16", "2026-11-22"), "2026-11-22"), 366);
  // A recent project start and the two months before the period are kept.
  assert.equal(reportHistoryStart("2026-06-01", "2026-11-16", "2026-11-22"), "2026-06-01");
  assert.equal(reportHistoryStart("2026-11-01", "2026-11-16", "2026-11-22"), "2026-09-15");
});

test("the header and footer of the project rules reach the report; a company line set for the reports goes first", async () => {
  const { projectReportSettings } = await import("../lib/reports/v12/server.mjs");
  assert.deepEqual(projectReportSettings({ report_template_settings: { language: "nl" }, report_header: "Lot 2", report_footer: "CODECO N.V." }),
    { language: "nl", headerText: "Lot 2", companyLine: "CODECO N.V." });
  assert.equal(projectReportSettings({ report_template_settings: { companyLine: "Own line" }, report_footer: "CODECO N.V." }).companyLine, "Own line");
  assert.deepEqual(projectReportSettings(null), { headerText: "", companyLine: "" });
});

test("the mail around a scheduled report is in the language of the report", () => {
  const files = ["r.pdf", "r.docx"];
  assert.match(scheduledMail("nl", "Dagrapport supervisie", files).text, /^Dagrapport supervisie\n\nHet geplande rapport zit als PDF en Word in de bijlage \(r\.pdf, r\.docx\)\./);
  assert.match(scheduledMail("en", "Daily Supervision Report", files).text, /The scheduled report is attached as PDF and Word \(r\.pdf, r\.docx\)\./);
  assert.equal(scheduledMail("nl", "Dagrapport supervisie", files).subject, "CODECO | Dagrapport supervisie");
});

test("a report that was mailed is recorded as sent, also when the first record of it fails: it is never sent twice", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(new TextEncoder().encode("%PDF-1.7")));
  let finishes = 0;
  const admin = fakeAdmin({
    scheduled_report_snapshot_v12: () => ({ data: {
      snapshot: fixture.snapshot(), project: { id: fixture.PROJECT, code: "CDC-2026-014", name: "Paramaribo Health Centre" }, signoffs: [],
      template: { reportChoice: "daily", photoMode: "none", v12: { language: "nl", sections: ["summary"], maxPhotosPerRecord: 0 } }, schedule: { name: "Daily", frequency: "workdays" }, period: { start: "2026-11-23", end: "2026-11-23" },
    }, error: null }),
    finish_report_delivery: () => { finishes += 1; return finishes === 1 ? { data: null, error: { message: "Connection reset" } } : { data: null, error: null }; },
  });
  const mails = [];
  const sent = await deliverScheduledReport(admin, { id: "d1", recipient_email: "pm@example.test" }, { env: { REPORT_CONVERTER_URL: "http://127.0.0.1:1" }, send: async (mail) => { mails.push(mail); } });
  const finish = admin.calls.filter(([name]) => name === "finish_report_delivery").map(([, args]) => args);
  assert.deepEqual(finish.map((args) => [args.p_sent, args.p_failure]), [[true, undefined], [true, undefined]]);
  assert.equal(sent, true);
  assert.equal(mails.length, 1);
  assert.match(mails[0].subject, /^CODECO \| Dagrapport supervisie/);
  assert.match(mails[0].text, /Het geplande rapport/);
});
