/** What a screen may offer on a saved record. The database decides; these are its own rules, so a button never ends in a refusal. */

/** The right each kind needs to be changed (row rules, migration 202607180006). */
export const manageRight = { finding: "findings.manage", hse: "hse.manage", inspection: "inspections.manage", register_entry: "records.edit" } as const;
export type ManagedRecordKind = keyof typeof manageRight;
type Can = (right: string) => boolean;

export const mayEditRecord = (can: Can, kind: ManagedRecordKind, status: string) => status !== "cancelled" && can(manageRight[kind]);

/** An issue or NCR can only be withdrawn while it is open; the person it is assigned to may do that too. */
const withdrawableFindings = ["draft", "open", "assigned", "in_progress", "reopened"];
export const mayWithdrawRecord = (can: Can, kind: ManagedRecordKind, status: string, assignedToMe = false) => (kind === "finding"
  ? withdrawableFindings.includes(status) && (assignedToMe || can(manageRight.finding))
  : status !== "cancelled" && can(manageRight[kind]));

/** HSE and HSE incident are two forms in one table. */
export const isHseIncident = (event: { event_type: string }) => event.event_type === "incident" || event.event_type === "near_miss";

/** The four numbers above Issues and NCR: what they count is what they filter. */
export const findingStages: Record<string, string[]> = {
  open: ["draft", "open", "assigned"],
  in_progress: ["in_progress", "reopened"],
  ready_for_verification: ["ready_for_verification"],
  closed: ["closed"],
};

/** An agreement and a lesson have a state of their own on the form; the record's own end state wins. */
export function registerState(entry: { register_type: string; status: string; details?: Record<string, unknown> | null }) {
  if (entry.status === "cancelled") return entry.status;
  const details = entry.details ?? {};
  const own = entry.register_type === "agreement" ? (details.completion_status === "completed" ? "completed" : details.agreement_status)
    : entry.register_type === "lessons_learned" ? details.lesson_status : "";
  if (own === "completed" || own === "closed") return own;
  return own === "in_progress" && entry.status !== "closed" ? own : entry.status;
}

/** Every word typed has to stand somewhere in the record's text. */
export const matchesWords = (query: string, ...parts: Array<string | null | undefined>) => {
  const text = parts.join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
};
