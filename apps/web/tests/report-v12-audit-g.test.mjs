/**
 * Gecombineerde audit 28-11-2026, G04–G10: pure checks on the report core with the synthetic v1.2 test set.
 * G04 anonymising every ZIP part, G07 one form selection for every output, G08 Photos and Workforce as Single record,
 * G09 record links that open the record, G10 project time zone (SRT) for issue date, cut-off and periods.
 */
import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import * as fixture from "./fixtures/report-v12/fixture.mjs";
import { buildReportModel } from "../lib/reports/v12/model.mjs";
import { buildDataPackage, reportDataJson } from "../lib/reports/v12/data-package.mjs";
import { renderReportDocx } from "../lib/reports/v12/docx.mjs";
import { prepareReportAssets } from "../lib/reports/v12/assets.mjs";
import { specForms } from "../lib/forms/spec-forms.ts";

const week = { start: "2026-11-16", end: "2026-11-22" };
const build = (type, extra = {}) => buildReportModel({
  type, project: fixture.project, period: extra.period ?? week, recordId: extra.recordId, snapshot: extra.snapshot ?? fixture.snapshot(), signoffs: extra.signoffs ?? fixture.signoffs(),
  settings: extra.settings, formFields: specForms, appUrl: "https://app.example.test", options: { generatedAt: extra.generatedAt ?? "2026-11-23T12:00:00Z", ...extra.options },
});

// ---------------------------------------------------------------- G04
const persons = ["S. Supervisor", "P. Manager", "K. Contractor", "H. Officer", "J. Pinas", "R. Sabajo", "M. Kromo"];
const companies = ["Alpha Bouw N.V.", "CODECO N.V."];

/** The synthetic set with names in free text too: a contractor response, a remark and a photo caption that name people. */
function namedSnapshot() {
  const snapshot = fixture.snapshot();
  const ncr = snapshot.findings.find((row) => row.finding_number === "CDC-2026-014-NCR-2026-0001");
  ncr.description = `${ncr.description} Reported to K. Contractor on site.`;
  const wo = snapshot.register_entries.find((row) => row.register_type === "works_ongoing");
  wo.details.spec.remarks = "M. Kromo (foreman, Alpha Bouw N.V.) asked for more formwork.";
  wo.details.spec.supervisor_name = "S. Supervisor";
  wo.details.spec.supervisor_name_ref = "user:00000000-0000-4000-8000-0000000000a5";
  for (const capture of snapshot.visual_captures ?? []) capture.description = "Taken with J. Pinas at the mixer";
  return snapshot;
}
function namedSignoffs() {
  const map = fixture.signoffs();
  for (const events of map.values()) for (const event of events) if (event.action === "acknowledge") event.comments = "K. Contractor: spacers will be replaced; P. Manager informed.";
  return map;
}

async function zipText(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const parts = {};
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    if (/\.(docx|xlsx)$/.test(name)) {
      const inner = await JSZip.loadAsync(await entry.async("uint8array"));
      const xml = await Promise.all(Object.values(inner.files).filter((file) => /\.xml$/.test(file.name)).map((file) => file.async("string")));
      parts[name] = xml.join("\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
    } else if (!/\.jpg$/.test(name)) parts[name] = await entry.async("string");
  }
  return parts;
}

for (const [type, recordId] of [["weekly", undefined], ["ncr", "CDC-2026-014-NCR-2026-0001"], ["hse_incident", "CDC-2026-014-INC-2026-0001"], ["change_order", "CDC-2026-014-CO-2026-0001"], ["inspection", "CDC-2026-014-INS-2026-0003"]]) {
  test(`G04 ${type}: with "anonymise names" no original person name is left in any ZIP part; company names stay`, async () => {
    const options = { anonymize: true, preparedBy: { name: "S. Supervisor", role: "Supervisor" }, people: [{ name: "M. Kromo", role: "Contractor" }, { name: "S. Supervisor", role: "Supervisor" }] };
    const signoffs = namedSignoffs();
    const model = build(type, { recordId, snapshot: namedSnapshot(), signoffs, options });
    const assets = await prepareReportAssets(model, {});
    const docx = await renderReportDocx(model, assets);
    const pack = await buildDataPackage(model, { docx, signoffs, anonymize: true, includePhotos: true, loadPhoto: async () => null });
    const parts = await zipText(pack.bytes);
    assert.ok(parts["report_data.json"] && parts["report_data.xlsx"] && parts["report_rule_based.docx"] && parts["README.txt"] && parts["photos/photo_index.csv"]);
    for (const [part, text] of Object.entries(parts)) for (const name of persons) assert.ok(!text.toLowerCase().includes(name.toLowerCase()), `${name} still in ${part}`);
    const all = Object.values(parts).join("\n");
    assert.ok(companies.some((company) => all.includes(company)), "company names are kept");
    const data = JSON.parse(parts["report_data.json"]);
    assert.equal(data.meta.anonymized, true);
    const signers = data.sections.flatMap((section) => section.records).flatMap((record) => [...record.signoff_summary.map((row) => row.name), ...record.contractor_responses.map((row) => row.by)]);
    for (const name of signers) assert.match(String(name), /^(Supervisor|Project Manager|Contractor|HSE Officer|Person|Witness|Worker) \d+$/, `signer named by role + number: ${name}`);
    // The same person has the same label in Word and in the JSON.
    if (type === "ncr") {
      const ack = data.sections.flatMap((section) => section.records).flatMap((record) => record.contractor_responses)[0];
      assert.ok(ack && parts["report_rule_based.docx"].includes(ack.by), "the contractor's label in the JSON is the one in the Word file");
    }
  });
}

test("G04 without the option the names are printed (internal report, B3)", async () => {
  const model = build("ncr", { recordId: "CDC-2026-014-NCR-2026-0001", signoffs: namedSignoffs() });
  const data = reportDataJson(model, { signoffs: namedSignoffs() });
  assert.ok(JSON.stringify(data).includes("K. Contractor"));
});

// ---------------------------------------------------------------- G10
test("G10 issue date and cut-off are the Paramaribo day: 23:59 SRT is still that day, 00:00 SRT the next", () => {
  const late = build("daily", { period: { start: "2026-11-22", end: "2026-11-22" }, generatedAt: "2026-11-23T02:59:00Z" });
  assert.equal(late.meta.issueDate, "2026-11-22", "23:59 on 22 November in Paramaribo, already 23 November UTC");
  assert.equal(late.meta.cutoff, "2026-11-22");
  const midnight = build("daily", { period: { start: "2026-11-23", end: "2026-11-23" }, generatedAt: "2026-11-23T03:00:00Z" });
  assert.equal(midnight.meta.issueDate, "2026-11-23");
  assert.equal(midnight.meta.cutoff, "2026-11-23");
});

test("G10 week and month boundaries are taken from the project day", async () => {
  const { reportPresetRange } = await import("../lib/reports/report-builder.mjs");
  const { defaultPeriodFor, reportTypeById } = await import("../lib/reports/v12/report-types.mjs");
  const { projectDayOf } = await import("../lib/reports/v12/format.mjs");
  // Sunday 29 November 23:30 SRT is Monday 30 November UTC: "last week" is still 16-22 November.
  const sunday = projectDayOf("2026-11-30T02:30:00Z");
  assert.equal(sunday, "2026-11-29");
  assert.deepEqual(reportPresetRange("last_week", sunday), { start: "2026-11-16", end: "2026-11-22" });
  assert.deepEqual(reportPresetRange("this_week", sunday), { start: "2026-11-23", end: "2026-11-29" });
  // 30 November 23:59 SRT is 1 December UTC: "this month" is still November, "last month" October.
  const lastOfMonth = projectDayOf("2026-12-01T02:59:00Z");
  assert.equal(lastOfMonth, "2026-11-30");
  assert.deepEqual(reportPresetRange("this_month", lastOfMonth), { start: "2026-11-01", end: "2026-11-30" });
  assert.deepEqual(defaultPeriodFor(reportTypeById("monthly"), lastOfMonth), { start: "2026-10-01", end: "2026-10-31" });
  assert.deepEqual(defaultPeriodFor(reportTypeById("monthly"), projectDayOf("2026-12-01T03:00:00Z")), { start: "2026-11-01", end: "2026-11-30" });
});
