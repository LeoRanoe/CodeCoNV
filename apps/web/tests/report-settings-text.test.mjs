import assert from "node:assert/strict";
import test from "node:test";
import { parseReportSettingsText, reportSettingsText } from "../lib/reports/report-settings-text.mjs";

const typed = {
  detailsText: "KKF 12345\n\nParamaribo ",
  holidaysText: "2027-01-01, 2027-05-01\n2027-07-01",
  milestonesText: "Roof closed | 2027-03-01 | 2027-03-04\nHandover | 2027-09-30\nFoundation\n",
};

test("company details, holidays and milestones become lists when saved, and read back as the same settings", () => {
  const parsed = parseReportSettingsText(typed);
  assert.deepEqual(parsed, {
    badDate: null,
    companyDetails: ["KKF 12345", "Paramaribo"],
    holidays: ["2027-01-01", "2027-05-01", "2027-07-01"],
    milestones: [
      { name: "Roof closed", planned_date: "2027-03-01", achieved_date: "2027-03-04" },
      { name: "Handover", planned_date: "2027-09-30", achieved_date: undefined },
      { name: "Foundation", planned_date: undefined, achieved_date: undefined },
    ],
  });
  assert.deepEqual(parseReportSettingsText(reportSettingsText(parsed)), parsed);
  assert.deepEqual(reportSettingsText({}), { detailsText: "", holidaysText: "", milestonesText: "" });
});

test("a date that does not exist or is half typed is named instead of dropped", () => {
  assert.equal(parseReportSettingsText({ ...typed, holidaysText: "2027-01-01, 2027-1-2" }).badDate, "2027-1-2");
  assert.equal(parseReportSettingsText({ ...typed, holidaysText: "2027-02-30" }).badDate, "2027-02-30");
  assert.equal(parseReportSettingsText({ ...typed, milestonesText: "Handover | September" }).badDate, "September");
});
