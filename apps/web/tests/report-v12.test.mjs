/**
 * Rapportsjablonen v1.2 acceptance tests on the pure report core (model, §5 KPIs, §6 sentences, §8 signatures).
 * Criteria: A4 (hand counts), A5 (drafts / other project), A6 (conditions, 0/1/more, empty sections), A7 (signatures),
 * A12 (variant counts, rotation, reproducibility), A13 (situation thresholds), A14 (literal text).
 */
import test from "node:test";
import assert from "node:assert/strict";
import * as fixture from "./fixtures/report-v12/fixture.mjs";
import { buildReportModel } from "../lib/reports/v12/model.mjs";
import { normalizeSnapshot, inspectionOutcome } from "../lib/reports/v12/normalize.mjs";
import { computeKpis } from "../lib/reports/v12/kpis.mjs";
import { ruleBasedSummary, defaultLibrary, activeVariants, renderSentence, defaultThresholds, chooseVariant } from "../lib/reports/v12/sentences.mjs";
import { formatCount, formatPercent, formatAmount, formatQuantity, isoWeekLabel, reportFileName } from "../lib/reports/v12/format.mjs";
import { reportTypes, defaultPeriodFor } from "../lib/reports/v12/report-types.mjs";

const week = { start: "2026-11-16", end: "2026-11-22" };
const build = (type, extra = {}) => buildReportModel({ type, project: fixture.project, period: extra.period ?? week, recordId: extra.recordId, snapshot: extra.snapshot ?? fixture.snapshot(), signoffs: fixture.signoffs(), settings: extra.settings, options: { generatedAt: "2026-11-23T12:00:00Z", ...extra.options } });
const kpisFor = (start, end, cutoff = end, extra = {}) => computeKpis(normalizeSnapshot(fixture.snapshot()).records, { start, end, cutoff, projectStart: "2026-06-01", ...extra });

// ---------------------------------------------------------------- A4
test("A4 weekly totals equal the hand count (3 days, 2 contractors, 4 disciplines, SRD and USD)", () => {
  const k = kpisFor(week.start, week.end);
  assert.deepEqual(k.workforce.dayTotals, { "2026-11-16": 13, "2026-11-17": 14, "2026-11-18": 18 });
  assert.equal(k.workforce.manDays, 45);
  assert.equal(k.workforce.average, 15, "average over days with a Workforce record, not ÷ 7");
  assert.deepEqual(k.workforce.peak, { value: 18, day: "2026-11-18" });
  assert.deepEqual(k.workforce.byDiscipline, { Mason: 18, "Carpenter / formwork": 13, Electrician: 10, Plumber: 4 });
  assert.deepEqual(k.workforce.byContractor, { "Alpha Bouw N.V.": 31, "Beta Installatie N.V.": 14 });
  assert.equal(k.weather.days[0].weather, "Light rain", "weather from the first Works Ongoing of the day");
  assert.equal(k.weather.rain, 17);
  assert.equal(k.weather.hoursLost, 3);
  assert.equal(k.progress.activities, 2);
  assert.equal(k.progress.rows.find((row) => row.activity === "Masonry Walls").endPercent, 55, "latest progress per activity + location");
  assert.deepEqual(k.progress.quantities, { m2: 60, m: 40 });
  assert.equal(k.progress.completed, 1);
  assert.equal(k.deliveries.count, 2);
  assert.equal(k.deliveries.rejected, 1);
  assert.deepEqual([k.inspections.total, k.inspections.pass, k.inspections.fail, Math.round(k.inspections.passRate)], [3, 2, 1, 67]);
  assert.deepEqual([k.issues.new, k.issues.closed, k.issues.open, k.issues.overdue, k.issues.leadTime], [2, 1, 2, 1, 7]);
  assert.deepEqual([k.ncr.new, k.ncr.open, k.ncr.major, k.ncr.critical, k.ncr.overdue], [1, 2, 1, 0, 1]);
  assert.deepEqual(k.ncr.ageing, { "0–7": 1, "8–14": 0, "15–30": 0, "> 30": 1 });
  assert.deepEqual([k.hse.new, k.hse.high, k.hse.closed], [2, 1, 1]);
  assert.deepEqual([k.incidents.count, k.incidents.lti, k.incidents.daysSinceLti], [1, 1, 5]);
  assert.deepEqual([k.delays.days, k.delays.criticalDays, k.delays.mainCause, k.delays.outageHours.EBS, k.delays.customs], [2.5, 2, "Materials & Procurement", 4, 1]);
  const co = k.changeOrders.period;
  assert.deepEqual([co.count, co.approvedCount, co.pendingCount], [3, 2, 1], "the Draft CO never counts");
  assert.deepEqual(co.approved, { SRD: 10000.5, USD: 1200 }, "SRD and USD apart, never added");
  assert.deepEqual(co.proposed, { SRD: 10000.5, USD: 3700 });
  assert.equal(co.approvedDays, 3);
  assert.deepEqual([k.ti.issued, k.ti.unacknowledged, k.ti.overdue], [2, 1, 1]);
  assert.deepEqual([k.agreements.new, k.agreements.overdue], [1, 1]);
  assert.equal(k.overdue.total, 4);
  assert.deepEqual(k.overdue.oldest, { recordId: "CDC-2026-014-NCR-2026-0002", days: 43 });
});

test("A4 previous period, day without registration, holidays and empty data", () => {
  const previous = kpisFor("2026-11-09", "2026-11-15");
  assert.equal(previous.workforce.average, 10);
  assert.equal(previous.issues.open, 1);
  const quiet = kpisFor("2026-11-19", "2026-11-19");
  assert.equal(quiet.workforce.manDays, null, "no Workforce record → no figure");
  assert.equal(formatCount(quiet.workforce.manDays), "–");
  assert.equal(quiet.inspections.passRate, null);
  assert.equal(formatPercent(quiet.inspections.passRate), "–", "never 0 % for missing data");
  assert.equal(quiet.deliveries.count, 0, "a real zero stays zero");
  assert.equal(formatCount(0), "0");
  const withHoliday = computeKpis(normalizeSnapshot({ ...fixture.snapshot(), attendance: [...fixture.attendance, { ...fixture.attendance[2], id: "h1", day_report_id: "00000000-0000-4000-8000-000000009006", headcount: 2 }] }).records, { start: "2026-11-16", end: "2026-11-25", cutoff: "2026-11-25", holidays: ["2026-11-25"] });
  assert.equal(withHoliday.workforce.manDays, 47);
  assert.equal(withHoliday.workforce.average, 15, "the holiday (25-11, Independence Day) stays out of the average");
});

test("A4 number formats per report language", () => {
  assert.equal(formatAmount(10000.5, "en"), "10,000.50");
  assert.equal(formatAmount(10000.5, "nl"), "10.000,50");
  assert.equal(formatQuantity("12.250", "en"), "12.250");
  assert.equal(formatPercent(66.666), "67");
  assert.equal(isoWeekLabel("2026-11-16"), "2026-W47");
  assert.equal(reportFileName({ projectCode: "CDC-2026-014", typeSlug: "Weekly-Progress", periodOrRecord: "2026-W48", version: 1, extension: "pdf" }), "CDC-2026-014_Weekly-Progress_2026-W48_v1.pdf");
  assert.equal(reportFileName({ projectCode: "CDC-2026-014", periodOrRecord: "CO-0012", recordReport: true, version: 2, extension: "docx" }), "CDC-2026-014_CO-0012_v2.docx");
});

test("A4 inspection result mapping follows the Excel v5.0 values", () => {
  assert.equal(inspectionOutcome("Accepted"), "Pass");
  assert.equal(inspectionOutcome("Accepted with Comments"), "Pass with comments");
  assert.equal(inspectionOutcome("Rejected"), "Fail");
  assert.equal(inspectionOutcome("Re-inspection Required"), "Fail");
  assert.equal(inspectionOutcome("Not Ready for Inspection"), "");
  assert.equal(inspectionOutcome("Cancelled"), "");
});

// ---------------------------------------------------------------- A5
test("A5 drafts and rows of another project are not in totals, tables or exported records", () => {
  const model = build("weekly");
  const all = JSON.stringify(model.records);
  assert.ok(!all.includes("DRAFT must not count"));
  assert.ok(!all.includes("Other project must not count"));
  assert.ok(!all.includes("CDC-2026-014-CO-2026-0004"), "CO with approval status Draft");
  assert.ok(!all.includes("CDC-2026-014-ISS-2026-0099"));
  assert.equal(model.kpis.weather.rain_mm, 17, "the draft's 100 mm and the other project's 77 mm are left out");
  const text = JSON.stringify(model.sections);
  assert.ok(!text.includes("CO draft") && !text.includes("DRAFT"));
});

// ---------------------------------------------------------------- A6 / A12 / A13
const sourceVariantCounts = { D01: 3, D02: 3, D03: 3, D04: 3, D05: 2, D06: 3, D07: 3, D08: 3, D09: 3, D10: 3, D11: 2, D12: 2, D13: 2, D14: 3, W01: 3, W02: 3, W03: 3, W04: 3, W05: 2, W06: 2, W07: 2, W08: 3, W09: 3, W10: 2, W11: 2, W12: 2, W13: 3, M01: 3, M02: 2, M03: 2, M04: 2, M05: 2, M06: 2, M07: 2, C01: 3, C02: 2, C03: 2, C04: 2, C05: 2, N01: 3, N02: 2, N03: 2, N04: 2, H01: 2, H02: 2, H03: 2, H04: 2, H05: 2, I01: 2, I02: 2, I03: 2, I04: 2 };

test("A12 the library holds all 71 codes and every variant of §6.4/6.5", () => {
  assert.equal(defaultLibrary.codes.length, 71);
  const prefixes = Object.fromEntries(["S", "D", "W", "M", "C", "N", "H", "I"].map((prefix) => [prefix, defaultLibrary.codes.filter((code) => code.code.startsWith(prefix)).length]));
  assert.deepEqual(prefixes, { S: 19, D: 14, W: 13, M: 7, C: 5, N: 4, H: 5, I: 4 });
  for (const [code, count] of Object.entries(sourceVariantCounts)) assert.equal(activeVariants(defaultLibrary, code).length, count, code);
  assert.equal(activeVariants(defaultLibrary, "S08")[0].text, "{{issues_new}} new issues were raised and {{issues_closed}} were closed. {{issues_open}} issues remain open, of which {{issues_overdue}} are overdue.");
});

test("A12 regenerating gives exactly the same text; the next week uses other variants", () => {
  const one = build("weekly");
  const again = build("weekly");
  assert.equal(one.summary.ruleBasedText, again.summary.ruleBasedText);
  assert.deepEqual(one.summary.choices, again.summary.choices);
  const next = build("weekly", { period: { start: "2026-11-23", end: "2026-11-29" }, options: { previousChoices: one.summary.choices } });
  const shared = Object.keys(one.summary.choices).filter((code) => code in next.summary.choices && activeVariants(defaultLibrary, code).length > 1);
  assert.ok(shared.length >= 3);
  for (const code of shared) assert.notEqual(next.summary.choices[code], one.summary.choices[code], code);
});

test("A12 a variant equal to the previous issued report's choice moves to the next variant", () => {
  const key = { projectId: fixture.PROJECT, reportType: "weekly", periodStart: "2026-11-16" };
  const first = chooseVariant({ library: defaultLibrary, code: "W01", key, values: { project: "P", week: "47", period: "x" } });
  const moved = chooseVariant({ library: defaultLibrary, code: "W01", key, values: { project: "P", week: "47", period: "x" }, previous: first.letter });
  assert.notEqual(moved.letter, first.letter);
});

const facts = (extra) => ({ hours_lost: 0, weather_recorded: true, workers_total: 20, workforce_days: 5, works_ongoing: 1, deliveries: 0, inspections: 20, pass_rate: 90, issues_new: 1, issues_closed: 1, issues_open: 3, issues_open_prev: 3, ncr_new: 0, ncr_open: 0, ncr_closed: 0, ncr_new_major_critical: 0, hse_obs: 0, incidents: 0, days_since_lti: 12, delay_days: 0, delay_cp_days: 0, delay_reports: 0, utility_outage: 0, co_count: 0, ti_count: 0, actions_due: 0, overdue_total: 0, workers_trend_pct: 0, ...extra });
const values = { project: "P", week: "47", workers_peak: "25", peak_date: "18-11-2026", man_days: "100", period: "16-11-2026 – 22-11-2026", workers_avg: "20", workers_avg_prev: "20", trend_pct: "15", pass_rate: "95", inspections: "20", pass: "19", fail: "1", ncr_new: "0", delay_days: "1", delay_cp_days: "2", main_cause: "Labour", recovery_actions: "Extra crew", issues_closed: "1", issues_new: "1", issues_open: "3", issues_open_prev: "3", activities_count: "1", activities_completed: "0", lookahead_activities: "Masonry", actions_due: "2", cutoff: "22-11-2026 23:59", days_since_lti: "12", top_fail_activity: "Masonry", incident_title: "Cut", incident_severity: "Level 2", incidents: "1", section_ref: "7" };
const codes = (extra) => ruleBasedSummary({ type: "weekly", facts: facts(extra), values, key: { projectId: "p", reportType: "weekly", periodStart: "2026-11-16" } }).sentences.map((sentence) => sentence.code);
const one = (list, group) => list.filter((code) => group.includes(code));

test("A13 planning: on schedule / small delay / critical delay — at most one per group", () => {
  assert.deepEqual(one(codes({}), ["W02", "W03", "W04"]), ["W02"]);
  assert.deepEqual(one(codes({ delay_days: 1 }), ["W02", "W03", "W04"]), ["W03"]);
  assert.deepEqual(one(codes({ delay_days: 3, delay_cp_days: 2 }), ["W02", "W03", "W04"]), ["W04"]);
});

test("A13 quality at pass rate 95 / 80 / 60 and the exact source limits 90 and 75", () => {
  const group = ["W08", "W09", "S07"];
  assert.deepEqual(one(codes({ pass_rate: 95 }), group), ["W08"]);
  assert.deepEqual(one(codes({ pass_rate: 80 }), group), ["S07"], "between the limits: the neutral source sentence S07");
  assert.deepEqual(one(codes({ pass_rate: 60 }), group), ["W09"]);
  assert.deepEqual(one(codes({ pass_rate: 90 }), group), ["W08"], "≥ 90 % is good");
  assert.deepEqual(one(codes({ pass_rate: 89.9 }), group), ["S07"]);
  assert.deepEqual(one(codes({ pass_rate: 75 }), group), ["S07"], "75 % is not < 75 %");
  assert.deepEqual(one(codes({ pass_rate: 74.9 }), group), ["W09"]);
  assert.deepEqual(one(codes({ pass_rate: 95, ncr_new_major_critical: 1 }), group), ["W09"], "a new Major/Critical NCR makes quality weak");
});

test("A13 workforce +15 % / 0 % / −15 % and the ±10 % limits", () => {
  const group = ["W05", "W06", "W07", "S04"];
  assert.deepEqual(one(codes({ workers_trend_pct: 15 }), group), ["W05"]);
  assert.deepEqual(one(codes({ workers_trend_pct: 0 }), group), ["W07"]);
  assert.deepEqual(one(codes({ workers_trend_pct: -15 }), group), ["W06"]);
  assert.deepEqual(one(codes({ workers_trend_pct: 10 }), group), ["W07"], "exactly +10 % is stable");
  assert.deepEqual(one(codes({ workers_trend_pct: -10 }), group), ["W07"]);
  assert.deepEqual(one(codes({ workers_trend_pct: null }), group), ["S04"], "without a previous period: the neutral S04");
});

test("A13 HSE with and without incident, LTI milestone 30 days", () => {
  const group = ["D11", "W12", "S12"];
  assert.deepEqual(one(codes({ incidents: 1 }), group), ["D11"]);
  assert.deepEqual(one(codes({ days_since_lti: 29 }), group), ["S12"]);
  assert.deepEqual(one(codes({ days_since_lti: 30 }), group), ["W12"], "≥ 30 days");
});

test("A13 daily low workforce below 75 % of the 7-day average", () => {
  const daily = (total, avg7) => ruleBasedSummary({ type: "daily", facts: facts({ workers_total: total, workers_avg7: avg7 }), values: { ...values, workers_total: String(total), workers_avg7: String(avg7), top_discipline: "Mason", top_discipline_count: "4", discipline_count: "2", weather: "Dry", date: "18-11-2026", weekday: "Wednesday" }, key: { projectId: "p", reportType: "daily", periodStart: "2026-11-18" } }).sentences.map((sentence) => sentence.code);
  assert.ok(daily(14, 20).includes("D05"));
  assert.ok(!daily(15, 20).includes("D05"), "exactly 75 % is not lower");
});

test("A6 a sentence appears only when its condition holds; 0 / 1 / more agree", () => {
  assert.ok(!codes({}).includes("S16"), "no change orders → no CO sentence");
  assert.ok(!codes({}).includes("D09"));
  const s08 = activeVariants(defaultLibrary, "S08")[0].text;
  assert.equal(renderSentence(s08, { issues_new: "1", issues_closed: "0", issues_open: "1", issues_overdue: "0" }), "1 new issue was raised and none were closed. 1 issue remains open, of which none are overdue.");
  assert.equal(renderSentence(s08, { issues_new: "3", issues_closed: "2", issues_open: "5", issues_overdue: "2" }), "3 new issues were raised and 2 were closed. 5 issues remain open, of which 2 are overdue.");
  assert.equal(renderSentence(activeVariants(defaultLibrary, "S13")[0].text, { incidents: "1", section_ref: "7" }), "1 HSE incident was registered; see section 7 for details and corrective actions.");
  assert.equal(renderSentence(activeVariants(defaultLibrary, "S06")[0].text, { deliveries: "4", rejected: "0" }), "4 material deliveries were received; none were rejected.");
});

test("A6 an enabled empty section keeps its fixed 'No … recorded' sentence; numbering follows enabled sections", () => {
  const model = build("daily", { period: { start: "2026-11-19", end: "2026-11-19" } });
  const delays = model.sections.find((section) => section.id === "delays");
  assert.deepEqual(delays.blocks, [{ kind: "empty", text: "No delays recorded in this period." }]);
  const fewer = build("weekly", { options: { sections: ["summary", "hse", "photos"] } });
  assert.deepEqual(fewer.sections.map((section) => `${section.number} ${section.id}`), ["1 summary", "2 hse", "3 photos", "4 signature"]);
  assert.match(fewer.summary.ruleBasedText, /See section 2\./, "section_ref points to the printed number");
});

test("A6 S13/D11 section reference and placeholders are real values, never empty", () => {
  const model = build("weekly");
  for (const sentence of model.summary.sentences) assert.ok(!/\{\{|undefined|null|NaN/.test(sentence.text), sentence.text);
});

// ---------------------------------------------------------------- A14
test("A14 Remarks and supervisor remark are literal with the record ID; descriptions quoted to 300 characters", () => {
  const model = build("weekly", { options: { remarks: { summary: "Contractor reminded about harness use.", hse: "Toolbox talk held on 19-11." } } });
  const quotes = model.sections.flatMap((section) => section.blocks.filter((block) => block.kind === "quote"));
  assert.ok(quotes.some((block) => block.text === "Rain stopped work at 10:00; walls covered with plastic." && block.recordId === "CDC-2026-014-WO-2026-0001"));
  assert.ok(quotes.some((block) => block.text === "Two masons left at noon for a funeral." && block.recordId === "CDC-2026-014-WF-2026-0003"));
  assert.ok(quotes.some((block) => block.recordId === "CDC-2026-014-ISS-2026-0003"), "Critical issue description");
  assert.ok(quotes.some((block) => block.recordId === "CDC-2026-014-INC-2026-0001"), "incident description");
  assert.ok(quotes.every((block) => block.text.length <= 300));
  assert.equal(model.summary.sentences.at(-2).text, "Contractor reminded about harness use.", "summary remark is the last paragraph before the closing sentence");
  assert.deepEqual(model.sections.find((section) => section.id === "hse").blocks.at(-1), { kind: "remark", text: "Toolbox talk held on 19-11." });
});

// ---------------------------------------------------------------- A7
test("A7 Change Order: Prepared by supervisor, Approved by Project Manager, no client or reviewer box", () => {
  const model = build("change_order", { recordId: "CDC-2026-014-CO-2026-0001" });
  const boxes = model.sections.find((section) => section.id === "signature").blocks[0].boxes;
  assert.deepEqual(boxes.map((box) => box.label), ["Prepared by", "Approved by"]);
  assert.equal(boxes[1].name, "P. Manager");
  assert.equal(boxes[1].position, "Project Manager (Supervision)");
  assert.ok(boxes.every((box) => !box.pending && box.image));
  assert.ok(!JSON.stringify(model.sections).match(/Reviewed by|Client signature/));
  const pending = build("change_order", { recordId: "CDC-2026-014-CO-2026-0002" }).sections.find((section) => section.id === "signature").blocks[0].boxes;
  assert.equal(pending[1].pendingText, "Pending – Project Manager (Supervision)");
});

test("A7 NCR shows the signatures of the version in the report; a later revision's verification stays out", () => {
  const model = build("ncr", { recordId: "CDC-2026-014-NCR-2026-0001" });
  const boxes = model.sections.find((section) => section.id === "signature").blocks[0].boxes;
  assert.deepEqual(boxes.map((box) => [box.label, box.pending ? box.pendingText : box.name]), [["Raised by", "S. Supervisor"], ["Acknowledged by", "K. Contractor"], ["Verified by", "Pending – Supervisor"]]);
  const log = model.sections.find((section) => section.id === "photos_log").blocks.find((block) => block.kind === "table");
  assert.equal(log.rows.length, 2, "the v2 verify event is not in the v1 log");
});

test("A7 Inspection: Inspected by supervisor and contractor witness; daily report has only the supervisor", () => {
  const inspection = build("inspection", { recordId: "CDC-2026-014-INS-2026-0003" }).sections.find((section) => section.id === "signature").blocks[0].boxes;
  assert.deepEqual(inspection.map((box) => box.label), ["Inspected by", "Witness"]);
  const daily = build("daily", { period: { start: "2026-11-18", end: "2026-11-18" } }).sections.find((section) => section.id === "signature").blocks[0].boxes;
  assert.deepEqual(daily.map((box) => box.label), ["Prepared by"]);
  assert.equal(daily[0].pendingText, "Pending – Supervisor");
  const monthly = build("monthly", { period: { start: "2026-11-01", end: "2026-11-30" }, settings: { pmIssuedBy: true } }).sections.find((section) => section.id === "signature").blocks[0].boxes;
  assert.deepEqual(monthly.map((box) => box.label), ["Prepared by", "Issued by"], "B2: PM as Issued by only when set");
  const monthlyDefault = build("monthly", { period: { start: "2026-11-01", end: "2026-11-30" } }).sections.find((section) => section.id === "signature").blocks[0].boxes;
  assert.deepEqual(monthlyDefault.map((box) => box.label), ["Prepared by"], "B2 default off");
});

test("record report sentences §6.5 follow the record", () => {
  const co = build("change_order", { recordId: "CDC-2026-014-CO-2026-0001" }).summary.sentences.map((sentence) => sentence.code);
  assert.deepEqual(co.filter((code) => /^C0[234]$/.test(code)), ["C02"]);
  const ins = build("inspection", { recordId: "CDC-2026-014-INS-2026-0003" }).summary.sentences;
  assert.equal(ins[0].code, "I03");
  assert.ok(ins.some((sentence) => sentence.code === "I04"));
  const ncr = build("ncr", { recordId: "CDC-2026-014-NCR-2026-0001" }).summary.sentences.map((sentence) => sentence.code);
  assert.ok(ncr.includes("N01") && !ncr.includes("N02") && !ncr.includes("N04"));
  const inc = build("hse_incident", { recordId: "CDC-2026-014-INC-2026-0001" }).summary.sentences.map((sentence) => sentence.code);
  assert.deepEqual(inc, ["H01", "H03", "H04", "H05"]);
});

test("every §7 type builds a model with numbered sections and a signature section", () => {
  const records = { change_order: "CDC-2026-014-CO-2026-0001", ncr: "CDC-2026-014-NCR-2026-0001", hse_incident: "CDC-2026-014-INC-2026-0001", inspection: "CDC-2026-014-INS-2026-0003", delay_record: "CDC-2026-014-PDR-2026-0002", technical_instruction: "CDC-2026-014-TI-2026-0001", issue: "CDC-2026-014-ISS-2026-0001", agreement: "CDC-2026-014-AGR-2026-0001", single_record: "CDC-2026-014-DEL-2026-0002" };
  for (const type of reportTypes) {
    const model = build(type.id, { recordId: records[type.id], period: type.id === "monthly" ? { start: "2026-11-01", end: "2026-11-30" } : week });
    assert.deepEqual(model.sections.map((section) => section.number), model.sections.map((_, index) => index + 1), type.id);
    assert.equal(model.sections.at(-1).id, "signature", type.id);
  }
});

test("§2 default periods: day = today, week = previous complete ISO week, month = previous calendar month", () => {
  const type = (id) => reportTypes.find((item) => item.id === id);
  assert.deepEqual(defaultPeriodFor(type("daily"), "2026-11-28"), { start: "2026-11-28", end: "2026-11-28" });
  assert.deepEqual(defaultPeriodFor(type("weekly"), "2026-11-28"), { start: "2026-11-16", end: "2026-11-22" });
  assert.deepEqual(defaultPeriodFor(type("weekly"), "2026-11-23"), { start: "2026-11-16", end: "2026-11-22" });
  assert.deepEqual(defaultPeriodFor(type("monthly"), "2026-11-28"), { start: "2026-10-01", end: "2026-10-31" });
  assert.deepEqual(defaultPeriodFor(type("monthly"), "2026-01-05"), { start: "2025-12-01", end: "2025-12-31" });
});

test("thresholds B6 defaults", () => assert.deepEqual(defaultThresholds, { pass_good_pct: 90, pass_weak_pct: 75, trend_pct: 10, workforce_low_pct: 75, lti_milestone_days: 30 }));
