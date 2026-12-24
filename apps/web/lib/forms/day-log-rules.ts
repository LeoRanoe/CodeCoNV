import type { DailyCloseoutAnswers } from "../forms/daily-report.ts";

/** A day report from its approval on: the fixed version is what counts, so the day behind it no longer changes. */
export function dayReportFixed(status: unknown) {
  return ["approved", "signed", "sent"].includes(String(status ?? ""));
}

/** Also raised by the database (202612230001), and translated in lib/user-facing-error.ts. */
export const dayReportFixedMessage = "This day report is approved. Start a revision before changing the day";

/** The content a signature was written under. A signature counts only while this is still the same. */
export function dayCovers(log: object, buildingIds: string[]) {
  return JSON.stringify([log, buildingIds]);
}

export function delayCovers(log: { delayCause: string; delayHours: number; delayReason: string; contractorCompany: string }, buildingIds: string[]) {
  return JSON.stringify([log.delayCause, log.delayHours, log.delayReason, log.contractorCompany, buildingIds]);
}

/**
 * The chosen buildings whose own saved day log would be replaced by this save. The building whose log is on the form
 * is not one of them; a one-field entry (Works ongoing, Works completed) replaces only that field.
 */
export function buildingsReplaced(
  buildingIds: string[],
  loadedBuildingId: string,
  savedCloseout: (buildingId: string) => DailyCloseoutAnswers | null,
  answers: DailyCloseoutAnswers,
  focus?: "delay" | "works_ongoing" | "works_completed",
) {
  const field = focus === "works_ongoing" ? "workOngoing" : focus === "works_completed" ? "workPerformed" : null;
  return buildingIds.filter((id) => {
    if (id === loadedBuildingId) return false;
    const saved = savedCloseout(id);
    if (!saved) return false;
    return field ? Boolean(saved[field]) && saved[field] !== answers[field] : true;
  });
}
