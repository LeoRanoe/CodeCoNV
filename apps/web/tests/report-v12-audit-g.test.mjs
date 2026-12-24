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

// G04 regression (1-12-2026): a known person in a photo's location label or a record's exact location stayed in the ZIP.
/** The synthetic set with known persons inside location fields: a photo location label and a Works Ongoing exact location. */
function locationSnapshot() {
  const snapshot = namedSnapshot();
  for (const capture of snapshot.visual_captures ?? []) capture.location_label = "Level 1, mixer bay of J. Pinas";
  const wo = snapshot.register_entries.find((row) => row.register_type === "works_ongoing");
  wo.details.spec.exact_location = "Grid A-C next to R. Sabajo";
  return snapshot;
}
async function locationPackage(anonymize) {
  const options = { anonymize, preparedBy: { name: "S. Supervisor", role: "Supervisor" }, people: [{ name: "M. Kromo", role: "Contractor" }, { name: "S. Supervisor", role: "Supervisor" }] };
  const signoffs = namedSignoffs();
  const model = build("weekly", { snapshot: locationSnapshot(), signoffs, options: { ...options, forms: allOptions } });
  const docx = await renderReportDocx(model, await prepareReportAssets(model, {}));
  const pack = await buildDataPackage(model, { docx, signoffs, anonymize, includePhotos: true, loadPhoto: async () => null });
  return { model, parts: await zipText(pack.bytes) };
}

test("G04 a known person in a photo location or an exact location is role + number in JSON, photo index, Excel and Word; the place stays", async () => {
  const { parts } = await locationPackage(true);
  const data = JSON.parse(parts["report_data.json"]);
  const csv = parts["photos/photo_index.csv"];
  assert.ok(data.photos.length && csv.split("\r\n").length > 2, "the photos are in the package");
  for (const [part, text] of Object.entries(parts)) for (const name of ["J. Pinas", "R. Sabajo"]) assert.ok(!text.includes(name), `${name} still in ${part}`);
  const pinas = /mixer bay of (Person|Worker|Witness) \d+/.exec(data.photos[0].location)?.[0];
  assert.ok(pinas, `photo location keeps the place and names a role + number: ${data.photos[0].location}`);
  for (const part of ["photos/photo_index.csv", "report_rule_based.docx"]) assert.ok(parts[part].includes(pinas), `${part} has the same "${pinas}"`);
  const wo = data.sections.flatMap((section) => section.records).find((record) => record.record_id === "CDC-2026-014-WO-2026-0001");
  const sabajo = /Grid A-C next to (Person|Worker|Witness) \d+/.exec(JSON.stringify(wo))?.[0];
  assert.ok(sabajo, "exact location keeps the grid and names a role + number");
  // Excel carries the record fields (not the photo locations); the Word file prints both.
  for (const part of ["report_data.xlsx"]) assert.ok(parts[part].includes(sabajo), `${part} has the same "${sabajo}"`);
  assert.ok(parts["report_data.xlsx"].includes("Alpha Bouw N.V."), "company names stay");
});

test("G04 without the option a location keeps the person's name in every part", async () => {
  const { parts } = await locationPackage(false);
  for (const part of ["report_data.json", "photos/photo_index.csv", "report_rule_based.docx"]) assert.ok(parts[part].includes("mixer bay of J. Pinas"), `J. Pinas printed in ${part}`);
  for (const part of ["report_data.json", "report_data.xlsx"]) assert.ok(parts[part].includes("Grid A-C next to R. Sabajo"), `R. Sabajo printed in ${part}`);
});

test("G04 the PDF of the same report (real converter) names the role + number in the photo location, and the person without the option", { skip: process.env.REPORT_CONVERTER_URL ? false : "REPORT_CONVERTER_URL not set" }, async () => {
  const { convertDocxToPdf } = await import("../lib/reports/v12/convert.mjs");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdfText = async (bytes) => {
    const document = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
    let text = "";
    for (let page = 1; page <= document.numPages; page++) text += ` ${(await (await document.getPage(page)).getTextContent()).items.map((item) => item.str).join(" ")}`;
    return text.replace(/\s+/g, " ");
  };
  for (const anonymize of [true, false]) {
    const { model, parts } = await locationPackage(anonymize);
    const docx = await renderReportDocx(model, await prepareReportAssets(model, {}));
    const text = await pdfText(await convertDocxToPdf(docx));
    const label = /mixer bay of ((Person|Worker|Witness) \d+|J\. Pinas)/.exec(parts["photos/photo_index.csv"])?.[0];
    assert.ok(label && text.includes(label), `the PDF prints "${label}" like the photo index`);
    assert.equal(text.includes("J. Pinas"), !anonymize, anonymize ? "no J. Pinas in the anonymised PDF" : "J. Pinas printed without the option");
  }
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

// ---------------------------------------------------------------- G07
const allOptions = ["photos", "works_ongoing", "works_completed", "workforce", "delays", "issues", "hse", "materials_delivery", "inspections", "technical_instructions", "change_order", "ncr", "deadlines", "hse_incident", "agreements_made", "lessons_learned", "document_register"];
const ncrId = "CDC-2026-014-NCR-2026-0001";
const ncrNumbers = /CDC-2026-014-NCR-2026-\d{4}/;

test("G07 one form switched off inside a shared section: the section stays, the form's records are gone from Word, Excel and the ZIP", async () => {
  const all = build("weekly", { options: { forms: allOptions } });
  assert.match(JSON.stringify(all.sections), ncrNumbers, "with every form the open NCRs are in the weekly report");
  const model = build("weekly", { options: { forms: allOptions.filter((id) => id !== "ncr") } });
  assert.ok(model.sections.some((section) => section.id === "quality"), "Quality (inspections & NCRs) stays for the inspections");
  assert.doesNotMatch(JSON.stringify(model.sections), ncrNumbers, "no NCR in any section");
  const assets = await prepareReportAssets(model, {});
  const docx = await renderReportDocx(model, assets);
  const pack = await buildDataPackage(model, { docx, signoffs: fixture.signoffs(), includePhotos: false });
  const parts = await zipText(pack.bytes);
  // The NCR records themselves are gone (an inspection may still name its NCR reference in its own fields).
  for (const [part, text] of Object.entries(parts)) for (const title of ["Rebar cover too small", "Old formwork tolerance"]) assert.ok(!text.includes(title), `NCR "${title}" not in ${part}`);
  assert.ok(Object.values(parts).join("").includes("NCR reference"), "the inspection keeps its own NCR reference field");
  const data = reportDataJson(model, { signoffs: fixture.signoffs() });
  assert.ok(data.sections.every((section) => section.records.every((record) => record.form !== "ncr")));
});

test("G07 an explicitly empty selection keeps only the parts without form records, numbered 1..n", () => {
  const model = build("weekly", { options: { forms: [] } });
  assert.deepEqual(model.sections.map((section) => `${section.number} ${section.id}`), ["1 summary", "2 weather", "3 signature"]);
  const none = build("weekly", { options: { sections: [] } });
  assert.deepEqual(none.sections.map((section) => section.id), ["signature"], "an explicitly empty section list is no sections (only the sign-off)");
  const absent = build("weekly", {});
  assert.equal(absent.sections.length, 14, "no selection at all: every section");
});

test("G07 sections without a selected form are left out and the rest is numbered without gaps", () => {
  const model = build("weekly", { options: { forms: allOptions.filter((id) => !["delays", "change_order", "photos"].includes(id)) } });
  const ids = model.sections.map((section) => section.id);
  for (const gone of ["delays", "change_orders", "photos"]) assert.ok(!ids.includes(gone), `${gone} left out`);
  assert.deepEqual(model.sections.map((section) => section.number), model.sections.map((_, index) => index + 1));
  // The same selection through a saved template gives the same report (scheduled output).
  return import("../lib/reports/v12/scheduled.mjs").then(({ scheduledOptions }) => {
    const scheduled = build("weekly", { options: scheduledOptions({ v12: { forms: allOptions.filter((id) => !["delays", "change_order", "photos"].includes(id)) } }) });
    assert.deepEqual(scheduled.sections.map((section) => `${section.number} ${section.id}`), model.sections.map((section) => `${section.number} ${section.id}`));
  });
});

test("G07 a template saved in the period builder keeps its form selection when it is scheduled", async () => {
  const { scheduledOptions } = await import("../lib/reports/v12/scheduled.mjs");
  assert.deepEqual(scheduledOptions({ forms: ["issues"] }).forms, ["issues"]);
  assert.deepEqual(scheduledOptions({ forms: ["issues"], v12: { forms: ["ncr"] } }).forms, ["ncr"]);
  assert.equal(scheduledOptions({ forms: [], v12: { sections: ["summary"] } }).forms, undefined, "saved without a form selection: every form");
});

test("G07 a per-record report is its own record whatever the form selection", () => {
  const model = build("ncr", { recordId: ncrId, options: { forms: [] } });
  assert.equal(model.meta.record.recordId, ncrId);
});

// G07 regression (1-12-2026): Works Ongoing only, or a register report, gave records in the report but none in the ZIP.
/** The record IDs of a model, its report_data.json and its report_data.xlsx (sheet rows), per format. */
async function idsPerFormat(model) {
  const pack = await buildDataPackage(model, { signoffs: fixture.signoffs(), includePhotos: false });
  const data = JSON.parse(await (await JSZip.loadAsync(pack.bytes)).file("report_data.json").async("string"));
  const json = data.sections.flatMap((section) => section.records.map((record) => record.record_id));
  const xlsxText = (await zipText(pack.bytes))["report_data.xlsx"];
  return { data, json, xlsxText, model: JSON.stringify(model.sections) };
}
const woIds = ["CDC-2026-014-WO-2026-0001", "CDC-2026-014-WO-2026-0002", "CDC-2026-014-WO-2026-0003", "CDC-2026-014-WO-2026-0004"];

test("G07 weekly with only Progress and Works Ongoing: the four Works Ongoing records are in the model, JSON and Excel", async () => {
  const model = build("weekly", { options: { sections: ["progress"], forms: ["works_ongoing"] } });
  assert.deepEqual(model.sections.map((section) => section.id), ["progress", "signature"]);
  assert.equal(model.kpis.progress.works_ongoing_records, 4, "the model counts four Works Ongoing records");
  const { data, json, xlsxText } = await idsPerFormat(model);
  assert.deepEqual(json.sort(), woIds, "the JSON has exactly the four Works Ongoing records, each once");
  assert.equal(data.sections.find((section) => section.id === "progress").records.length, 4);
  for (const id of woIds) assert.ok(xlsxText.includes(id), `${id} in the Excel Works Ongoing sheet`);
  assert.ok(data.sections.flatMap((section) => section.records).every((record) => record.form === "Works Ongoing"), "one form, so one Works Ongoing sheet next to KPI");
});

test("G07 daily with only Works ongoing: its records are in the JSON under that section and in Excel", async () => {
  const model = build("daily", { period: { start: "2026-11-16", end: "2026-11-16" }, options: { sections: ["works_ongoing"], forms: ["works_ongoing"] } });
  const { data, json, xlsxText, model: text } = await idsPerFormat(model);
  assert.deepEqual(json.sort(), woIds.slice(0, 2));
  assert.deepEqual(data.sections.find((section) => section.id === "works_ongoing").records.map((record) => record.record_id).sort(), woIds.slice(0, 2));
  for (const id of woIds.slice(0, 2)) assert.ok(text.includes(id) && xlsxText.includes(id), `${id} in the report and the Excel`);
});

test("G07 overlap and mixed sections: Weather + Progress + Works Ongoing gives every record once; the selection decides the forms", async () => {
  const full = await idsPerFormat(build("weekly", { options: { forms: allOptions } }));
  // Workforce rows of one day share the day's WF number; every other Record ID is exported once.
  const single = full.json.filter((id) => !/-WF-/.test(id));
  assert.equal(new Set(single).size, single.length, "no record twice across sections");
  assert.deepEqual(full.data.sections.find((section) => section.id === "weather").records, [], "Works Ongoing are under Progress, not Weather");
  for (const id of woIds) assert.ok(full.json.includes(id));
  const mixed = await idsPerFormat(build("weekly", { options: { sections: ["weather", "progress", "quality"], forms: ["works_completed", "inspections"] } }));
  assert.ok(mixed.json.every((id) => /-(WC|INS)-/.test(id)), `only Works Completed and Inspections: ${mixed.json.join(", ")}`);
  assert.ok(mixed.json.some((id) => /-WC-/.test(id)) && mixed.json.some((id) => /-INS-/.test(id)));
  const weatherOnly = await idsPerFormat(build("weekly", { options: { sections: ["weather"], forms: ["works_ongoing"] } }));
  assert.deepEqual(weatherOnly.json.sort(), woIds, "Weather alone exports the Works Ongoing records it reads");
  const empty = await idsPerFormat(build("weekly", { options: { forms: [] } }));
  assert.deepEqual(empty.json, [], "an explicitly empty form selection exports no records");
  assert.ok(!/Works Ongoing|Works Completed/.test(empty.xlsxText.replace(/Works Ongoing records|works_ongoing/gi, "")), "Excel then has the KPI sheet only");
});

test("G07 actions: the ZIP holds exactly the actions the section prints, and none when Actions is switched off", async () => {
  const model = build("weekly", { options: { forms: allOptions } });
  const printed = [...JSON.stringify(model.sections.find((section) => section.id === "lookahead")?.blocks ?? []).matchAll(/"text":"((?:[A-Z0-9-]+-)?ACT-[0-9-]+)"/g)].map((match) => match[1]);
  const { data } = await idsPerFormat(model);
  const exported = data.sections.find((section) => section.id === "lookahead")?.records.map((record) => record.record_id) ?? [];
  assert.deepEqual(exported.sort(), [...new Set(printed)].sort());
  const off = await idsPerFormat(build("weekly", { options: { forms: allOptions.filter((id) => id !== "deadlines") } }));
  assert.ok(!off.data.sections.some((section) => section.id === "lookahead"), "Look-ahead left out without Actions");
});

for (const [type, pattern] of [["change_orders", /-CO-/], ["materials", /-DEL-/], ["delay", /-PDR-/], ["ncr_summary", /-NCR-/], ["inspection_summary", /-INS-/], ["quality", /-(INS|NCR|ISS)-/], ["hse", /-(HSE|INC)-/]]) {
  test(`G07 the ${type} report exports the records of its own tables`, async () => {
    const model = build(type, { period: { start: "2026-11-01", end: "2026-11-30" } });
    const { json, xlsxText, model: text } = await idsPerFormat(model);
    const shown = [...new Set([...text.matchAll(/CDC-2026-014-[A-Z]+-2026-\d{4}/g)].map((match) => match[0]))].filter((id) => pattern.test(id));
    assert.ok(shown.length, `the ${type} report shows records`);
    for (const id of shown) assert.ok(json.includes(id) && xlsxText.includes(id), `${id} in JSON and Excel`);
    const single = json.filter((id) => !/-WF-/.test(id));
    assert.equal(new Set(single).size, single.length);
  });
}

// ---------------------------------------------------------------- G08
test("G08 a photo is a Single record: its Record ID, its fields and the photo itself", () => {
  const model = build("single_record", { recordId: "CDC-2026-014-PH-2026-0001" });
  assert.equal(model.meta.record.recordId, "CDC-2026-014-PH-2026-0001");
  assert.equal(model.meta.record.form, "photo");
  const photos = model.sections.flatMap((section) => section.blocks).filter((block) => block.kind === "photos").flatMap((block) => block.photos);
  assert.equal(photos.length, 1, "the photo itself is in the report");
});

test("G08 a workforce record is a Single record: every row of its day report and the total", () => {
  const snapshot = fixture.snapshot();
  const report = snapshot.day_reports.find((row) => snapshot.attendance.filter((entry) => entry.day_report_id === row.id).length > 1) ?? snapshot.day_reports[0];
  const rows = snapshot.attendance.filter((entry) => entry.day_report_id === report.id);
  const model = build("single_record", { recordId: report.workforce_number, snapshot });
  assert.equal(model.meta.record.form, "workforce");
  const tableBlock = model.sections.flatMap((section) => section.blocks).find((block) => block.kind === "table" && block.columns.join() === "Contractor,Discipline,Workers");
  assert.ok(tableBlock, "the headcount table");
  assert.equal(tableBlock.rows.length, rows.length + 1);
  assert.equal(tableBlock.rows.at(-1)[2], String(rows.reduce((sum, row) => sum + Number(row.headcount ?? 0), 0)));
});

// ---------------------------------------------------------------- G09
test("G09 every record link in the report opens the record in its own module", async () => {
  const { screenFromSearch } = await import("../lib/navigation/screen-url.mjs");
  const model = build("weekly", { options: { forms: allOptions } });
  const links = [...new Set(JSON.stringify(model).match(/https:\/\/app\.example\.test\/supervisie\?[^"\\]+/g) ?? [])];
  assert.ok(links.length > 5, `links found: ${links.length}`);
  const snapshot = fixture.snapshot();
  const formOf = new Map([
    ...snapshot.findings.map((row) => [row.id, row.finding_type === "ncr" ? "ncr" : "findings"]),
    ...snapshot.inspections.map((row) => [row.id, "inspections"]),
    ...snapshot.hse_events.map((row) => [row.id, "hse"]),
    ...snapshot.register_entries.map((row) => [row.id, "registers"]),
    ...(snapshot.visual_captures ?? []).map((row) => [row.id, "files"]),
    ...(snapshot.attendance ?? []).map((row) => [row.id, "workforce"]),
  ]);
  for (const link of links) {
    const screen = screenFromSearch(new URL(link).search);
    assert.equal(screen.project, fixture.project.id);
    assert.ok(screen.record, link);
    if (formOf.has(screen.record)) {
      assert.equal(screen.nav, "project", link);
      assert.equal(screen.tab, formOf.get(screen.record), link);
    } else assert.equal(screen.nav, "acties", `an action opens in the action centre: ${link}`);
  }
});

test("G09 the Word file (and the PDF made from it) carries the same record links", async () => {
  const model = build("weekly", { options: { forms: allOptions } });
  const assets = await prepareReportAssets(model, {});
  const docx = await renderReportDocx(model, assets);
  const zip = await JSZip.loadAsync(docx);
  const rels = await zip.file("word/_rels/document.xml.rels").async("string");
  const targets = [...rels.matchAll(/Target="([^"]+)"[^>]*TargetMode="External"/g)].map((match) => match[1].replace(/&amp;/g, "&"));
  assert.ok(targets.length > 5, `hyperlinks: ${targets.length}`);
  for (const target of targets) assert.match(target, /\/supervisie\?project=[^&]+&nav=(project&tab=[a-z]+|acties)&record=[^&]+$/);
  assert.ok(targets.some((target) => target.includes("&tab=ncr&")) && targets.some((target) => target.includes("&tab=findings&")), targets.join("\n"));
});
