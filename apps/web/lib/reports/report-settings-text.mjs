/**
 * The report settings that are typed as plain text: company details, holidays and milestones. The text stays as typed
 * until it is saved; only then it becomes the lists the reports read.
 */

const isDay = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/**
 * @param {{ detailsText: string, holidaysText: string, milestonesText: string }} typed
 * @returns {{ badDate: string } | { badDate: null, companyDetails: string[], holidays: string[], milestones: Array<{ name: string, planned_date?: string, achieved_date?: string }> }}
 */
export function parseReportSettingsText({ detailsText, holidaysText, milestonesText }) {
  const companyDetails = detailsText.split("\n").map((line) => line.trim()).filter(Boolean);
  const holidays = holidaysText.split(/[,;\s]+/).filter(Boolean);
  const milestones = milestonesText.split("\n").map((line) => line.split("|").map((part) => part.trim())).filter(([name]) => name)
    .map(([name, planned, achieved]) => ({ name, planned_date: planned || undefined, achieved_date: achieved || undefined }));
  const badDate = [...holidays, ...milestones.flatMap((item) => [item.planned_date, item.achieved_date])].find((day) => day && !isDay(day));
  return badDate ? { badDate } : { badDate: null, companyDetails, holidays, milestones };
}

/** The saved lists as the text the fields start with. */
export function reportSettingsText(settings) {
  return {
    detailsText: (settings.companyDetails ?? []).join("\n"),
    holidaysText: (settings.holidays ?? []).join(", "),
    milestonesText: (settings.milestones ?? []).map((item) => [item.name, item.planned_date ?? "", item.achieved_date ?? ""].join(" | ").replace(/[ |]+$/, "")).join("\n"),
  };
}
