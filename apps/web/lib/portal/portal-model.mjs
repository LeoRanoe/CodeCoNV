/**
 * The Contractor Portal and Client Portal (requirements sections 6, 7 and 21): which section
 * an item stands in, which step the portal user may take next, and the words for every state.
 * The database decides; these rules only keep the screen from offering a step it will refuse.
 */
import { daysUntilOnSite } from "../actions/action-center.mjs";

export const shareStatusLabels = Object.freeze({
  assigned: { en: "Awaiting response", nl: "Wacht op reactie", tone: "amber" },
  acknowledged: { en: "Acknowledged", nl: "Ontvangst bevestigd", tone: "blue" },
  responded: { en: "Response submitted", nl: "Reactie ingediend", tone: "blue" },
  returned: { en: "Returned for correction", nl: "Teruggestuurd voor correctie", tone: "red" },
  submitted_for_verification: { en: "Submitted for verification", nl: "Ingediend voor verificatie", tone: "blue" },
  accepted: { en: "Accepted", nl: "Geaccepteerd", tone: "green" },
  verified: { en: "Verified", nl: "Geverifieerd", tone: "green" },
  approved: { en: "Approved", nl: "Goedgekeurd", tone: "green" },
  rejected: { en: "Rejected", nl: "Afgewezen", tone: "red" },
  clarification_requested: { en: "Clarification requested", nl: "Verduidelijking gevraagd", tone: "amber" },
  published: { en: "Published to client", nl: "Gepubliceerd voor opdrachtgever", tone: "green" },
  closed: { en: "Closed", nl: "Gesloten", tone: "neutral" },
  withdrawn: { en: "Withdrawn", nl: "Ingetrokken", tone: "neutral" },
  superseded: { en: "Superseded", nl: "Vervangen", tone: "neutral" },
});

export const requestedActionLabels = Object.freeze({
  acknowledge: { en: "Acknowledge receipt", nl: "Ontvangst bevestigen" },
  comment: { en: "Comment", nl: "Opmerking geven" },
  propose: { en: "Submit a proposal", nl: "Voorstel indienen" },
  submit_evidence: { en: "Submit evidence", nl: "Bewijs indienen" },
  implement: { en: "Implement and report", nl: "Uitvoeren en melden" },
  sign: { en: "Sign", nl: "Ondertekenen" },
  attend: { en: "Attend", nl: "Aanwezig zijn" },
  review: { en: "Review", nl: "Beoordelen" },
  approve: { en: "Approve or reject", nl: "Goedkeuren of afwijzen" },
  information: { en: "For information", nl: "Ter informatie" },
});

export const eventLabels = Object.freeze({
  assign: { en: "Assigned", nl: "Toegewezen" },
  publish: { en: "Published", nl: "Gepubliceerd" },
  acknowledge: { en: "Receipt acknowledged", nl: "Ontvangst bevestigd" },
  comment: { en: "Comment", nl: "Opmerking" },
  respond: { en: "Response", nl: "Reactie" },
  resubmit: { en: "Resubmitted", nl: "Opnieuw ingediend" },
  submit_evidence: { en: "Evidence submitted", nl: "Bewijs ingediend" },
  mark_complete: { en: "Reported complete", nl: "Gereed gemeld" },
  approve: { en: "Approved", nl: "Goedgekeurd" },
  reject: { en: "Rejected", nl: "Afgewezen" },
  request_clarification: { en: "Clarification requested", nl: "Verduidelijking gevraagd" },
  accept: { en: "Accepted", nl: "Geaccepteerd" },
  return: { en: "Returned for correction", nl: "Teruggestuurd" },
  verify: { en: "Verified", nl: "Geverifieerd" },
  close: { en: "Closed", nl: "Gesloten" },
  withdraw: { en: "Withdrawn", nl: "Ingetrokken" },
  reopen: { en: "Reopened", nl: "Heropend" },
  supersede: { en: "Superseded", nl: "Vervangen" },
  add_files: { en: "Files added", nl: "Bestanden toegevoegd" },
  release: { en: "Revision released", nl: "Revisie vrijgegeven" },
  withdraw_release: { en: "Revision release withdrawn", nl: "Vrijgave revisie ingetrokken" },
  view: { en: "Viewed", nl: "Bekeken" },
  download: { en: "Downloaded", nl: "Gedownload" },
});

export const recordTypeLabels = Object.freeze({
  finding: { en: "Issue / NCR", nl: "Issue / NCR" },
  action: { en: "Action", nl: "Actie" },
  hse: { en: "HSE", nl: "HSE" },
  inspection: { en: "Inspection", nl: "Inspectie" },
  register_entry: { en: "Form record", nl: "Formulierregistratie" },
  document: { en: "Project document", nl: "Projectdocument" },
  publication: { en: "Report", nl: "Rapport" },
  file: { en: "Photo / file", nl: "Foto / bestand" },
});

export const publicationTypes = Object.freeze([
  { id: "daily", en: "Daily supervision report", nl: "Dagelijks supervisierapport" },
  { id: "weekly", en: "Weekly progress report", nl: "Wekelijks voortgangsrapport" },
  { id: "monthly", en: "Monthly progress report", nl: "Maandelijks voortgangsrapport" },
  { id: "quality", en: "Quality report / NCR summary", nl: "Kwaliteitsrapport / NCR-overzicht" },
  { id: "hse", en: "HSE report", nl: "HSE-rapport" },
  { id: "inspection", en: "Inspection report", nl: "Inspectierapport" },
  { id: "delay", en: "Delay analysis / schedule status", nl: "Vertragingsanalyse / planningsstatus" },
  { id: "contractor_performance", en: "Contractor performance summary", nl: "Prestaties aannemer" },
  { id: "progress", en: "Progress update", nl: "Voortgangsupdate" },
  { id: "schedule", en: "Milestones & schedule", nl: "Mijlpalen & planning" },
  { id: "other", en: "Other", nl: "Overig" },
]);

const closedStatuses = new Set(["closed", "withdrawn", "superseded"]);
const decidedStatuses = new Set(["approved", "rejected"]);
/** States in which the portal party is the one who has to act. A question it asked waits on CODECO. */
const waitingOnParty = new Set(["assigned", "returned", "published"]);

/**
 * Review statuses an authorised reviewer sets that may be released to a portal (F15). For information
 * is excluded: an uploader without review rights can set it. Mirrors
 * app_private.document_revision_releasable in the database, which is what enforces it.
 */
export const releasableRevisionStatuses = Object.freeze(["approved", "approved_with_comments", "for_construction"]);

export function revisionReleasable(revision) {
  return Boolean(revision) && !revision.superseded_at && releasableRevisionStatuses.includes(revision.review_status);
}

export function label(table, key, language) {
  const entry = table[key];
  if (!entry) return String(key ?? "").replaceAll("_", " ");
  return language === "nl" ? entry.nl : entry.en;
}

export function isClosedShare(share) {
  return closedStatuses.has(share.status);
}

/** Nothing is left to do for the portal party: closed, decided, or accepted by CODECO. */
export function isFinishedShare(share) {
  return isClosedShare(share) || decidedStatuses.has(share.status) || ["accepted", "verified"].includes(share.status);
}

/** Acknowledging or signing is the whole answer; every other request still needs one after the receipt. */
function answeredByReceipt(share) {
  return ["acknowledge", "sign", "information"].includes(share.requested_action);
}

/** Late only while the portal party has to act: what waits on CODECO is not late at the party. */
export function isOverdueShare(share, now = new Date()) {
  return Boolean(share.due_at) && awaitsParty(share) && daysUntilOnSite(share.due_at, now) < 0;
}

/** Published, or shared with the client for information: nobody waits for an answer. */
function onlyToRead(share) {
  return share.record_type === "publication" || (share.audience === "client" && share.requested_action === "information");
}

/** Whether the portal party still has to act on the item. */
export function awaitsParty(share) {
  if (isFinishedShare(share) || onlyToRead(share)) return false;
  // A receipt is not an answer: an item sent for approval, review or comment still waits after it.
  return waitingOnParty.has(share.status) || (share.status === "acknowledged" && !answeredByReceipt(share));
}

/**
 * Whose turn an item is, in the words of the organisation that reads it: the one line on every item in both portals.
 * `detail` is the state behind it, when it says more. CODECO's own screens use shareStatusLabels.
 */
export function partyStatus(share) {
  const fresh = share.status === "assigned" || share.status === "published";
  const detail = fresh
    ? onlyToRead(share) || share.requested_action === "information" ? { en: "Shared with you", nl: "Met jou gedeeld" } : null
    : share.status === "closed" ? null : shareStatusLabels[share.status] ?? null;
  if (awaitsParty(share)) return { turn: "party", en: "Waiting for you", nl: "Wacht op jou", tone: "amber", detail };
  // A decision of the party is finished for the party, also while CODECO still processes it.
  if (!isFinishedShare(share) && (!onlyToRead(share) || ["responded", "clarification_requested"].includes(share.status))) return { turn: "codeco", en: "Waiting for CODECO", nl: "Wacht op CODECO", tone: "blue", detail };
  return { turn: "finished", en: "Finished", nl: "Klaar", tone: ["closed", "accepted", "verified", "approved"].includes(share.status) ? "green" : "neutral", detail };
}

/** The item a notification or link opens: the share itself, or the newest open share of the record it names. */
export function shareForLink(shares, id) {
  if (!id) return null;
  const ofRecord = shares.filter((share) => share.record_id === id)
    .sort((a, b) => String(b.assigned_at).localeCompare(String(a.assigned_at)));
  return shares.find((share) => share.id === id) ?? ofRecord.find((share) => !isClosedShare(share)) ?? ofRecord[0] ?? null;
}

/** CODECO's words that put the item back with the party: why it was returned or reopened, or the answer to a question. */
export function turnReason(share, events) {
  if (!["assigned", "returned"].includes(share.status)) return null;
  const last = events
    .filter((event) => event.share_id === share.id && event.resulting_status === share.status && event.previous_status !== event.resulting_status)
    .sort((a, b) => Number(a.sequence) - Number(b.sequence)).at(-1);
  return last?.actor_side === "codeco" && last.comment && last.action !== "assign" ? last : null;
}

/**
 * CODECO's snapshot cut down to what the database lets one organisation read ("View as"). Mirrors the row rules of
 * portal_shares, portal_events and portal_share_files: its own items, none withdrawn, and of a document only released files.
 */
export function snapshotForParty(snapshot, audience, partyId) {
  const own = new Map(snapshot.shares.filter((share) => share.audience === audience && share.party_id === partyId && share.status !== "withdrawn").map((share) => [share.id, share]));
  const revisions = snapshot.revisions.filter((revision) => own.has(revision.share_id));
  const released = (item) => revisions.some((revision) => revision.share_id === item.share_id && revision.file_id === item.file_id);
  return {
    ...snapshot,
    shares: [...own.values()],
    events: snapshot.events.filter((event) => own.has(event.share_id)),
    shareFiles: snapshot.shareFiles.filter((item) => own.has(item.share_id) && (own.get(item.share_id).record_type !== "document" || item.source === "response" || released(item))),
    revisions,
  };
}

/** Whether CODECO is next: an answer, a decision or a question of the portal party is waiting. */
export function awaitsCodeco(share) {
  return ["responded", "submitted_for_verification", "approved", "rejected", "clarification_requested"].includes(share.status)
    || (share.status === "acknowledged" && answeredByReceipt(share));
}

/**
 * The steps the portal user may take now. `rights` = { respond, review, approve }.
 * Mirrors respond_in_portal(); the database still refuses anything else.
 */
export function portalStepsFor(share, rights) {
  if (!share || isClosedShare(share)) return [];
  if (share.audience === "contractor") {
    if (!rights.respond) return [];
    if (share.status === "accepted" || share.status === "verified") return ["comment"];
    const steps = [];
    // "Send to app" (Word v2.0 §7.3): a signature request is answered by signing, which is the acknowledgement.
    // Returned, the same signature or receipt is asked again.
    if (share.status === "assigned" || (share.status === "returned" && answeredByReceipt(share))) steps.push(share.requested_action === "sign" ? "sign" : "acknowledge");
    if (share.requested_action !== "acknowledge" && share.requested_action !== "information" && share.requested_action !== "sign") {
      steps.push("respond", "submit_evidence");
      // Once reported complete it waits on CODECO; reporting it complete again adds nothing.
      if ((["implement", "submit_evidence"].includes(share.requested_action) || share.record_type === "action") && share.status !== "submitted_for_verification") steps.push("mark_complete");
    }
    steps.push("comment");
    return steps;
  }
  if (!rights.review) return [];
  if (decidedStatuses.has(share.status)) return ["comment"];
  const steps = [];
  if (["assigned", "published"].includes(share.status)) steps.push(share.requested_action === "sign" ? "sign" : "acknowledge");
  if (share.requested_action === "approve" && rights.approve && share.record_type !== "publication") steps.push("approve", "reject");
  if (share.record_type !== "publication") steps.push("request_clarification");
  steps.push("comment");
  return steps;
}

const stepForRequest = Object.freeze({
  acknowledge: "acknowledge", information: "acknowledge", sign: "sign", submit_evidence: "submit_evidence",
  implement: "mark_complete", propose: "respond", review: "respond", comment: "comment", approve: "approve",
});

/** The step CODECO asked for, when the portal user may take it now. */
export function expectedStepFor(share, steps) {
  // The client reviews in writing: its portal has no separate response form.
  const step = share.audience === "client" && share.requested_action === "review" ? "comment" : stepForRequest[share.requested_action];
  return steps.includes(step) ? step : "";
}

/** The fields of a contractor response and of a signature, stored in the event payload. */
export const payloadLabels = Object.freeze({
  cause: { en: "Cause analysis", nl: "Oorzaakanalyse" },
  corrective_action: { en: "Corrective action", nl: "Corrigerende maatregel" },
  target_date: { en: "Target date", nl: "Streefdatum" },
  justification: { en: "Proposal / justification", nl: "Voorstel / onderbouwing" },
  cost_impact: { en: "Cost impact", nl: "Kostenimpact" },
  time_impact_days: { en: "Time impact (days)", nl: "Tijdsimpact (dagen)" },
  explanation: { en: "Explanation / dates", nl: "Toelichting / data" },
  mitigation: { en: "Mitigation or recovery", nl: "Mitigatie of herstel" },
  position: { en: "Position", nl: "Functie" },
  revision: { en: "Revision", nl: "Revisie" },
});

/** What was filled in with a step. Only fields with a label show, so an id or code the system stores never reaches a portal. */
export function visiblePayload(payload) {
  return Object.entries(payload ?? {}).filter(([key, value]) => Object.hasOwn(payloadLabels, key) && value !== null && value !== "");
}

/** Contractor steps that need something: a text, a filled field or a file (the database refuses them empty). */
export function stepNeedsContent(step) {
  return ["respond", "submit_evidence", "mark_complete"].includes(step);
}

/** Steps that need a written comment (the database refuses them without one). */
export function stepNeedsComment(step, audience) {
  if (audience === "client") return ["reject", "request_clarification", "comment"].includes(step);
  return ["comment"].includes(step);
}

/** CODECO's review steps on a share, mirroring review_portal_share(). */
export function reviewStepsFor(share) {
  if (!share) return [];
  if (share.status === "withdrawn" || share.status === "superseded") return ["reopen"];
  if (share.status === "closed") return ["reopen", "comment"];
  const steps = [];
  if (share.audience === "contractor") {
    if (["responded", "submitted_for_verification", "acknowledged"].includes(share.status)) steps.push("accept", "return");
    if (["responded", "submitted_for_verification", "accepted"].includes(share.status)) steps.push("verify");
    const needsAcceptance = ["propose", "submit_evidence", "implement"].includes(share.requested_action);
    if (!needsAcceptance || ["accepted", "verified"].includes(share.status)) steps.push("close");
  } else {
    steps.push("close");
  }
  steps.push("comment", "add_files", "withdraw");
  return steps;
}

/** Contractor portal sections (6.1). */
export function contractorSections(shares, now = new Date()) {
  // Accepted and verified items are done: they stand under History, not between the open work.
  const open = shares.filter((share) => !isFinishedShare(share));
  return {
    assigned: open.filter((share) => share.record_type !== "action" && share.record_type !== "document"),
    pendingActions: open.filter((share) => share.record_type === "action"),
    sharedDocuments: shares.filter((share) => share.record_type === "document" && share.status !== "withdrawn"),
    history: shares.filter(isFinishedShare),
    // The nearest date first; without a date last.
    awaiting: open.filter((share) => awaitsParty(share))
      .sort((a, b) => String(a.due_at ?? "9999").localeCompare(String(b.due_at ?? "9999"))),
    overdue: open.filter((share) => isOverdueShare(share, now)),
    returned: open.filter((share) => share.status === "returned"),
    upcoming: open
      // A date that has passed is not upcoming, also when the item waits on CODECO rather than the party.
      .filter((share) => share.due_at && !isOverdueShare(share, now) && new Date(share.due_at).getTime() >= now.getTime()
        && new Date(share.due_at).getTime() - now.getTime() < 7 * 86_400_000)
      .sort((a, b) => String(a.due_at).localeCompare(String(b.due_at))),
  };
}

/** Client portal sections (21.1). */
export function clientSections(shares, now = new Date()) {
  const live = shares.filter((share) => share.status !== "withdrawn");
  const publications = live.filter((share) => share.record_type === "publication")
    .sort((a, b) => String(b.assigned_at).localeCompare(String(a.assigned_at)));
  // Everything the client is asked to answer; what is only to be read keeps its own list.
  const forReview = (share) => !onlyToRead(share);
  const isSchedule = (share) => share.publication_type === "schedule" || share.publication_type === "progress";
  return {
    publications,
    currentPublications: publications.filter((share) => share.status !== "superseded"),
    progress: publications.filter(isSchedule),
    photos: live.filter((share) => share.record_type === "file"),
    documents: live.filter((share) => share.record_type === "document"),
    review: live.filter(forReview),
    openReview: live.filter((share) => forReview(share) && awaitsParty(share)),
    overdueReview: live.filter((share) => forReview(share) && isOverdueShare(share, now)),
    issues: live.filter((share) => ["finding", "hse", "inspection", "action"].includes(share.record_type)),
    correspondence: live.filter((share) => share.record_type === "register_entry"),
  };
}

/** Rows of the decision log: every approval, rejection, clarification and comment by the client. */
export function decisionLog(events) {
  return events
    .filter((event) => event.actor_side === "client" && ["approve", "reject", "request_clarification", "acknowledge", "comment"].includes(event.action))
    .sort((a, b) => Number(b.sequence) - Number(a.sequence));
}

/** Portal events of one share in order, grouped by workflow round (7.2). */
export function eventsByRound(events) {
  const rounds = new Map();
  for (const event of events.slice().sort((a, b) => Number(a.sequence) - Number(b.sequence))) {
    if (event.action === "view") continue;
    const list = rounds.get(event.round) ?? [];
    list.push(event);
    rounds.set(event.round, list);
  }
  return [...rounds.entries()].sort((a, b) => a[0] - b[0]).map(([round, list]) => ({ round, events: list }));
}

/** The portal a signed-in user gets, or null for CODECO's own workspace. */
export function portalModeFor(permissions) {
  if (!permissions?.known) return null;
  if (permissions.can("records.read") || permissions.can("records.edit")) return null;
  if (permissions.can("portal.client")) return "client";
  if (permissions.can("portal.contractor")) return "contractor";
  return null;
}
