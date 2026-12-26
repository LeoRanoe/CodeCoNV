import assert from "node:assert/strict";
import test from "node:test";
import {
  awaitsReview,
  defaultDocumentFolders,
  documentFoldersFor,
  fileStandings,
  filterRegister,
  registerCsv,
  registerTable,
  registerRows,
  sortRegister,
  suggestNextRevision,
} from "../lib/documents/document-register.mjs";
import {
  awaitsCodeco,
  awaitsParty,
  clientSections,
  contractorSections,
  eventsByRound,
  expectedStepFor,
  isOverdueShare,
  label,
  partyStatus,
  payloadLabels,
  portalModeFor,
  portalStepsFor,
  reviewStepsFor,
  shareForLink,
  snapshotForParty,
  stepNeedsContent,
  turnReason,
  visiblePayload,
} from "../lib/portal/portal-model.mjs";

const now = new Date("2026-11-20T15:00:00Z");
const share = (overrides) => ({
  id: "s1", audience: "contractor", record_type: "finding", requested_action: "propose", status: "assigned",
  due_at: null, round: 1, assigned_at: "2026-11-18T10:00:00Z", publication_type: null, ...overrides,
});
const permissions = (codes) => ({ known: true, can: (code) => codes.includes(code), canAny: (...wanted) => wanted.some((code) => codes.includes(code)) });

test("the register has the fourteen recommended folders, and a project list replaces them", () => {
  assert.deepEqual(defaultDocumentFolders.map((folder) => folder.code), ["00", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13"]);
  assert.equal(documentFoldersFor([{ code: "A1", en: "Site", nl: "Terrein" }]).length, 1);
  assert.equal(documentFoldersFor([{ code: "bad code" }]).length, 14, "an invalid project list falls back to the defaults");
});

test("a register row shows the current revision and keeps the history", () => {
  const rows = registerRows(
    [{ id: "d1", document_number: "A-101", title: "Ground floor", folder_code: "01", current_revision_id: "r2", building_ids: [] }],
    [
      { id: "r1", document_id: "d1", revision: "A", review_status: "superseded", uploaded_at: "2026-11-01T10:00:00Z" },
      { id: "r2", document_id: "d1", revision: "B", review_status: "submitted", uploaded_at: "2026-11-10T10:00:00Z" },
    ],
  );
  assert.equal(rows[0].current.revision, "B");
  assert.equal(rows[0].history.length, 2);
});

test("the register searches by number, title or file name and filters by status and date", () => {
  const rows = [
    { document: { id: "1", document_number: "S-201", title: "Column schedule", folder_code: "01", discipline: "Structural", building_ids: ["b1"] }, current: { revision: "0", review_status: "approved", uploaded_at: "2026-11-05T00:00:00Z" }, history: [], fileName: "S201.pdf" },
    { document: { id: "2", document_number: "A-101", title: "Ground floor", folder_code: "01", discipline: "Architectural", building_ids: [] }, current: { revision: "B", review_status: "submitted", uploaded_at: "2026-11-15T00:00:00Z" }, history: [] },
  ];
  assert.deepEqual(filterRegister(rows, { search: "s201" }).map((row) => row.document.id), ["1"]);
  assert.deepEqual(filterRegister(rows, { search: "ground" }).map((row) => row.document.id), ["2"]);
  assert.deepEqual(filterRegister(rows, { status: "approved" }).map((row) => row.document.id), ["1"]);
  assert.deepEqual(filterRegister(rows, { building: "b1" }).map((row) => row.document.id), ["1"]);
  assert.deepEqual(filterRegister(rows, { revision: "B" }).map((row) => row.document.id), ["2"], "the Revision filter keeps only documents whose current revision matches");
  assert.deepEqual(filterRegister(rows, { revision: "0" }).map((row) => row.document.id), ["1"]);
  assert.deepEqual(filterRegister(rows, { discipline: "Structural" }).map((row) => row.document.id), ["1"], "the discipline filter keeps the saved discipline");
  assert.deepEqual(filterRegister(rows, { discipline: "Marine Works" }).map((row) => row.document.id), [], "a discipline nobody carries returns nothing");
  assert.deepEqual(filterRegister(rows, { from: "2026-11-10" }).map((row) => row.document.id), ["2"]);
  assert.deepEqual(sortRegister(rows, "number").map((row) => row.document.document_number), ["A-101", "S-201"]);
  assert.deepEqual(sortRegister(rows, "received", "desc").map((row) => row.document.id), ["2", "1"]);
});

test("a newer revision that waits for review is found by status, revision and search", () => {
  const rows = registerRows(
    [
      { id: "d1", document_number: "A-101", title: "Ground floor", folder_code: "01", current_revision_id: "r1", latest_revision_id: "r2", building_ids: [] },
      { id: "d2", document_number: "A-102", title: "First floor", folder_code: "01", current_revision_id: "r3", latest_revision_id: "r3", building_ids: [] },
    ],
    [
      { id: "r1", document_id: "d1", revision: "A", review_status: "approved", uploaded_at: "2026-11-01T10:00:00Z" },
      { id: "r2", document_id: "d1", revision: "B", review_status: "submitted", transmittal_ref: "TR-9", uploaded_at: "2026-11-10T10:00:00Z" },
      { id: "r3", document_id: "d2", revision: "A", review_status: "approved", uploaded_at: "2026-11-01T10:00:00Z" },
    ],
  );
  const found = (filters) => filterRegister(rows, filters).map((row) => row.document.id);
  assert.deepEqual(found({ status: "submitted" }), ["d1"]);
  assert.deepEqual(found({ status: "approved" }), ["d1", "d2"], "its current revision is still approved");
  assert.deepEqual(found({ revision: "b" }), ["d1"]);
  assert.deepEqual(found({ search: "tr-9" }), ["d1"]);
  assert.deepEqual(found({ toReview: true }), ["d1"]);
  assert.deepEqual(rows.filter(awaitsReview).map((row) => row.document.id), ["d1"]);
});

test("a document received in the evening keeps its day on site in the filter and the export", () => {
  const rows = [{ document: { id: "1", title: "Late plan", folder_code: "01", document_type: "method_statement", building_ids: [] }, current: { revision: "A", review_status: "submitted", uploaded_at: "2026-12-25T00:30:00Z" }, history: [{}] }];
  assert.equal(filterRegister(rows, { to: "2026-12-24" }).length, 1);
  assert.equal(filterRegister(rows, { from: "2026-12-25" }).length, 0);
  const table = registerTable(rows, { language: "nl" });
  assert.equal(table.rows[0][table.headers.indexOf("Ontvangen")], "2026-12-24");
  assert.equal(table.rows[0][table.headers.indexOf("Type")], "Werkmethode", "the export says the type in words");
});

test("a drawing file knows whether it was replaced or is no longer valid", () => {
  const standings = fileStandings([
    { file_id: "old", revision: "A", review_status: "superseded", superseded_at: "2026-11-10T10:00:00Z" },
    { file_id: "new", revision: "B", review_status: "approved", superseded_at: null },
    { file_id: "bad", revision: "C", review_status: "rejected", superseded_at: null },
    { file_id: null, revision: "D", review_status: "approved" },
  ]);
  assert.equal(standings.get("old").outdated, "replaced");
  assert.deepEqual(standings.get("new"), { revision: "B", status: "approved", outdated: "" });
  assert.equal(standings.get("bad").outdated, "invalid");
  assert.equal(standings.size, 3);
});

test("the CSV export opens in Excel and cannot run a formula", () => {
  const csv = registerCsv([{ document: { document_number: "=HYPERLINK(1)", title: "Plan, rev", folder_code: "01", building_ids: [] }, current: { revision: "A", review_status: "approved" }, history: [{}] }]);
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.includes("'=HYPERLINK(1)"));
  assert.ok(csv.includes('"Plan, rev"'));
});

test("the next revision mark follows the convention on the document", () => {
  assert.equal(suggestNextRevision("A"), "B");
  assert.equal(suggestNextRevision("0"), "1");
  assert.equal(suggestNextRevision("Rev.02"), "Rev.03");
  assert.equal(suggestNextRevision(""), "A");
});

test("a contractor or client account gets its portal; CODECO staff never do", () => {
  assert.equal(portalModeFor(permissions(["portal.contractor", "portal.contractor.respond"])), "contractor");
  assert.equal(portalModeFor(permissions(["portal.client"])), "client");
  assert.equal(portalModeFor(permissions(["records.read", "portal.share", "portal.client"])), null, "an organisation admin holds every right but works in the workspace");
  assert.equal(portalModeFor({ known: false, can: () => false }), null);
});

test("a read-only contractor has no step; a returned item can be answered again", () => {
  assert.deepEqual(portalStepsFor(share({}), { respond: false }), []);
  assert.deepEqual(portalStepsFor(share({}), { respond: true }), ["acknowledge", "respond", "submit_evidence", "comment"]);
  assert.ok(portalStepsFor(share({ status: "returned" }), { respond: true }).includes("respond"));
  assert.deepEqual(portalStepsFor(share({ status: "closed" }), { respond: true }), []);
  assert.ok(portalStepsFor(share({ record_type: "action", requested_action: "implement" }), { respond: true }).includes("mark_complete"));
  // "Send to app" (Word v2.0 §7.3): a share that asks for a signature is answered by signing, in either portal.
  assert.deepEqual(portalStepsFor(share({ requested_action: "sign" }), { respond: true }), ["sign", "comment"]);
  assert.deepEqual(portalStepsFor(share({ audience: "client", requested_action: "sign" }), { review: true }), ["sign", "request_clarification", "comment"]);
});

test("a client viewer cannot act and only an approver sees approve and reject", () => {
  const routed = share({ audience: "client", record_type: "document", requested_action: "approve" });
  assert.deepEqual(portalStepsFor(routed, { review: false }), []);
  assert.ok(!portalStepsFor(routed, { review: true, approve: false }).includes("approve"));
  assert.ok(portalStepsFor(routed, { review: true, approve: true }).includes("approve"));
  assert.deepEqual(portalStepsFor({ ...routed, status: "approved" }, { review: true, approve: true }), ["comment"]);
});

test("CODECO closes a proposal only after accepting or verifying it", () => {
  assert.ok(!reviewStepsFor(share({ status: "responded" })).includes("close"));
  assert.ok(reviewStepsFor(share({ status: "accepted" })).includes("close"));
  assert.ok(reviewStepsFor(share({ requested_action: "acknowledge", status: "acknowledged" })).includes("close"));
  assert.deepEqual(reviewStepsFor(share({ status: "withdrawn" })), ["reopen"]);
});

test("overdue counts only items still waiting on the organisation", () => {
  assert.equal(isOverdueShare(share({ due_at: "2026-11-19T00:00:00Z" }), now), true);
  assert.equal(isOverdueShare(share({ due_at: "2026-11-19T00:00:00Z", status: "responded" }), now), false);
  assert.equal(isOverdueShare(share({ due_at: "2026-11-19T00:00:00Z", status: "closed" }), now), false);
});

test("an item is late once its day on site is over, not from the hour it was due", () => {
  const due = share({ due_at: "2026-11-19T19:00:00Z" });
  assert.equal(isOverdueShare(due, new Date("2026-11-20T02:59:00Z")), false, "23:59 on site, the same day");
  assert.equal(isOverdueShare(due, new Date("2026-11-20T03:00:00Z")), true, "midnight on site");
});

test("a signature or a receipt is the whole answer when that is all that was asked", () => {
  for (const requested_action of ["sign", "acknowledge", "information"]) {
    const answered = share({ requested_action, status: "acknowledged", due_at: "2026-11-19T00:00:00Z" });
    assert.equal(isOverdueShare(answered, now), false);
    assert.equal(awaitsParty(answered), false);
    assert.equal(awaitsCodeco(answered), true);
  }
  // A proposal still has to come after the receipt.
  const proposal = share({ status: "acknowledged", due_at: "2026-11-19T00:00:00Z" });
  assert.equal(isOverdueShare(proposal, now), true);
  assert.equal(awaitsParty(proposal), true);
  assert.equal(awaitsCodeco(proposal), false);
});

test("an item sent to the client for approval waits for the decision, also after the receipt", () => {
  const routed = share({ audience: "client", record_type: "document", requested_action: "approve", status: "acknowledged", due_at: "2026-11-19T00:00:00Z" });
  assert.equal(awaitsParty(routed), true);
  assert.equal(isOverdueShare(routed, now), true);
  assert.equal(awaitsParty({ ...routed, status: "approved" }), false);
  assert.equal(awaitsParty({ ...routed, requested_action: "acknowledge" }), false);
});

test("a question from the client waits on CODECO and is not late at the client", () => {
  const asked = share({ audience: "client", record_type: "document", requested_action: "approve", status: "clarification_requested", due_at: "2026-11-19T00:00:00Z" });
  assert.equal(isOverdueShare(asked, now), false);
  assert.equal(isOverdueShare({ ...asked, status: "assigned" }, now), true);
  for (const status of ["clarification_requested", "responded"]) {
    assert.equal(awaitsParty({ ...asked, status }), false, status);
    assert.equal(awaitsCodeco({ ...asked, status }), true, status);
  }
});

test("a contractor's item is with one side at a time", () => {
  for (const status of ["assigned", "acknowledged", "returned"]) assert.equal(awaitsParty(share({ status })), true, status);
  for (const status of ["responded", "submitted_for_verification", "clarification_requested", "accepted", "verified", "closed", "withdrawn", "superseded"]) {
    assert.equal(awaitsParty(share({ status })), false, status);
  }
});

test("a notification or link opens the share, or the newest open share of the record it names", () => {
  const shares = [
    share({ id: "old", record_id: "act", assigned_at: "2026-11-01T10:00:00Z" }),
    share({ id: "open", record_id: "act", assigned_at: "2026-11-10T10:00:00Z" }),
    share({ id: "closed", record_id: "act", status: "closed", assigned_at: "2026-11-19T10:00:00Z" }),
    share({ id: "done", record_id: "act2", status: "closed" }),
  ];
  assert.equal(shareForLink(shares, "old").id, "old");
  assert.equal(shareForLink(shares, "act").id, "open");
  assert.equal(shareForLink(shares, "act2").id, "done", "a closed item still opens");
  assert.equal(shareForLink(shares, "unknown"), null);
  assert.equal(shareForLink([share({})], null), null);
});

test("an item that came back shows CODECO's reason until it is answered", () => {
  const events = [
    { sequence: 1, share_id: "s1", action: "assign", actor_side: "codeco", comment: "Please propose", previous_status: null, resulting_status: "assigned" },
    { sequence: 2, share_id: "s1", action: "respond", actor_side: "contractor", comment: "Done", previous_status: "assigned", resulting_status: "responded" },
    { sequence: 3, share_id: "s1", action: "return", actor_side: "codeco", comment: "Photo is missing", previous_status: "responded", resulting_status: "returned" },
    { sequence: 4, share_id: "s1", action: "comment", actor_side: "contractor", comment: "Which one?", previous_status: "returned", resulting_status: "returned" },
  ];
  assert.equal(turnReason(share({ status: "returned" }), events).comment, "Photo is missing");
  assert.equal(turnReason(share({ status: "responded" }), events), null);
  assert.equal(turnReason(share({}), events.slice(0, 1)), null, "the first request is not a reason");
});

test("every item says whose turn it is, in one line", () => {
  const line = (overrides) => { const state = partyStatus(share(overrides)); return [state.en, state.nl, state.detail?.en ?? ""]; };
  assert.deepEqual(line({}), ["Waiting for you", "Wacht op jou", ""]);
  assert.deepEqual(line({ status: "returned" }), ["Waiting for you", "Wacht op jou", "Returned for correction"]);
  assert.deepEqual(line({ status: "responded" }), ["Waiting for CODECO", "Wacht op CODECO", "Response submitted"]);
  assert.deepEqual(line({ status: "submitted_for_verification" }), ["Waiting for CODECO", "Wacht op CODECO", "Submitted for verification"]);
  assert.deepEqual(line({ requested_action: "sign", status: "acknowledged" }), ["Waiting for CODECO", "Wacht op CODECO", "Acknowledged"]);
  assert.deepEqual(line({ status: "verified" }), ["Finished", "Klaar", "Verified"]);
  assert.deepEqual(line({ status: "closed" }), ["Finished", "Klaar", ""]);
  assert.deepEqual(line({ audience: "client", requested_action: "comment" }), ["Waiting for you", "Wacht op jou", ""]);
  assert.deepEqual(line({ audience: "client", requested_action: "review", status: "responded" }), ["Waiting for CODECO", "Wacht op CODECO", "Response submitted"]);
  assert.deepEqual(line({ audience: "client", requested_action: "approve", status: "clarification_requested" }), ["Waiting for CODECO", "Wacht op CODECO", "Clarification requested"]);
  assert.deepEqual(line({ audience: "client", requested_action: "approve", status: "approved" }), ["Finished", "Klaar", "Approved"]);
  assert.deepEqual(line({ audience: "client", requested_action: "information" }), ["Finished", "Klaar", "Shared with you"]);
  assert.deepEqual(line({ audience: "client", requested_action: "information", status: "clarification_requested" }), ["Waiting for CODECO", "Wacht op CODECO", "Clarification requested"], "a question about an item for information waits for CODECO");
  assert.deepEqual(line({ audience: "client", record_type: "publication", requested_action: "information", status: "published" }), ["Finished", "Klaar", "Shared with you"]);
});

test("View as shows only what the database lets that organisation read", () => {
  const snapshot = {
    shares: [
      share({ id: "own", party_id: "p1", record_type: "document" }),
      share({ id: "gone", party_id: "p1", status: "withdrawn" }),
      share({ id: "other", party_id: "p2" }),
      share({ id: "client", party_id: "p1", audience: "client" }),
    ],
    events: [{ id: "e1", share_id: "own" }, { id: "e2", share_id: "gone" }, { id: "e3", share_id: "other" }],
    shareFiles: [
      { share_id: "own", file_id: "released", source: "shared" },
      { share_id: "own", file_id: "unreleased", source: "shared" },
      { share_id: "own", file_id: "answer", source: "response" },
      { share_id: "other", file_id: "released", source: "shared" },
    ],
    revisions: [{ share_id: "own", file_id: "released" }, { share_id: "other", file_id: "unreleased" }],
    files: new Map(),
  };
  const seen = snapshotForParty(snapshot, "contractor", "p1");
  assert.deepEqual(seen.shares.map((item) => item.id), ["own"]);
  assert.deepEqual(seen.events.map((item) => item.id), ["e1"]);
  assert.deepEqual(seen.shareFiles.map((item) => item.file_id), ["released", "answer"]);
  assert.deepEqual(seen.revisions.map((item) => item.share_id), ["own"]);
});

test("an answer, evidence or a completion needs a text or a file; a receipt or remark is judged elsewhere", () => {
  assert.deepEqual(["acknowledge", "respond", "submit_evidence", "mark_complete", "comment", "sign"].filter((step) => stepNeedsContent(step)), ["respond", "submit_evidence", "mark_complete"]);
});

test("a returned signature or receipt can be given again", () => {
  assert.deepEqual(portalStepsFor(share({ requested_action: "sign", status: "returned" }), { respond: true }), ["sign", "comment"]);
  assert.deepEqual(portalStepsFor(share({ requested_action: "acknowledge", status: "returned" }), { respond: true }), ["acknowledge", "comment"]);
});

test("the step CODECO asked for is marked only while it can be taken", () => {
  const evidence = share({ requested_action: "submit_evidence" });
  assert.equal(expectedStepFor(evidence, portalStepsFor(evidence, { respond: true })), "submit_evidence");
  const proposal = share({ requested_action: "propose" });
  assert.equal(expectedStepFor(proposal, portalStepsFor(proposal, { respond: true })), "respond");
  assert.equal(expectedStepFor(share({ requested_action: "implement" }), ["comment"]), "");
  const review = share({ audience: "client", requested_action: "review" });
  assert.equal(expectedStepFor(review, portalStepsFor(review, { review: true })), "comment", "the client reviews in writing");
});

test("the portal history shows what was filled in, not the system's own keys", () => {
  assert.deepEqual(visiblePayload({ signed: true, signoff_event_id: "x", due_at: null, position: "Foreman", cause: "" }), [["position", "Foreman"]]);
  assert.deepEqual(visiblePayload({ revision_id: "7f0c", revision: "B", review_status: "for_construction", release_id: "91aa", a_later_key: "x" }), [["revision", "B"]], "no id or code of the system reaches a portal");
  assert.deepEqual(visiblePayload(null), []);
  assert.equal(label(payloadLabels, "corrective_action", "nl"), "Corrigerende maatregel");
});

test("the contractor dashboard and the client sections read the same shares", () => {
  const shares = [
    share({ id: "a", status: "returned", due_at: "2026-11-19T00:00:00Z" }),
    share({ id: "b", record_type: "action", requested_action: "implement" }),
    share({ id: "c", status: "closed" }),
    share({ id: "d", status: "accepted" }),
    share({ id: "e", record_type: "action", requested_action: "implement", status: "verified" }),
  ];
  const sections = contractorSections(shares, now);
  assert.deepEqual(sections.assigned.map((item) => item.id), ["a"]);
  assert.deepEqual(sections.pendingActions.map((item) => item.id), ["b"]);
  assert.deepEqual(sections.history.map((item) => item.id), ["c", "d", "e"], "finished work leaves the open lists and stays findable");
  assert.deepEqual(sections.returned.map((item) => item.id), ["a"]);
  assert.deepEqual(sections.overdue.map((item) => item.id), ["a"]);

  const waiting = contractorSections([
    share({ id: "none" }), share({ id: "late", due_at: "2026-12-01T00:00:00Z" }), share({ id: "soon", due_at: "2026-11-21T00:00:00Z" }),
  ], now).awaiting;
  assert.deepEqual(waiting.map((item) => item.id), ["soon", "late", "none"], "the nearest date first, without a date last");

  const client = clientSections([
    share({ id: "p1", audience: "client", record_type: "publication", status: "superseded", publication_type: "weekly", assigned_at: "2026-11-10T00:00:00Z" }),
    share({ id: "p2", audience: "client", record_type: "publication", status: "published", publication_type: "weekly", assigned_at: "2026-11-17T00:00:00Z" }),
    share({ id: "r", audience: "client", record_type: "document", requested_action: "approve", status: "assigned" }),
    share({ id: "c", audience: "client", record_type: "document", requested_action: "comment", status: "assigned" }),
    share({ id: "k", audience: "client", record_type: "file", requested_action: "acknowledge", status: "assigned" }),
    share({ id: "i", audience: "client", record_type: "file", requested_action: "information", status: "assigned" }),
    share({ id: "v", audience: "client", record_type: "document", requested_action: "review", status: "responded" }),
    share({ id: "w", audience: "client", record_type: "finding", status: "withdrawn" }),
  ], now);
  assert.deepEqual(client.publications.map((item) => item.id), ["p2", "p1"]);
  assert.deepEqual(client.currentPublications.map((item) => item.id), ["p2"]);
  assert.deepEqual(client.openReview.map((item) => item.id), ["r", "c", "k"]);
  assert.deepEqual(client.review.map((item) => item.id), ["r", "c", "k", "v"], "what is only to be read keeps its own list");
  assert.equal(client.issues.length, 0, "a withdrawn item is gone from the client portal");
});

test("the history is grouped by workflow round and leaves views out", () => {
  const rounds = eventsByRound([
    { sequence: 3, round: 2, action: "resubmit" },
    { sequence: 1, round: 1, action: "assign" },
    { sequence: 2, round: 1, action: "return" },
    { sequence: 4, round: 2, action: "view" },
  ]);
  assert.deepEqual(rounds.map((round) => [round.round, round.events.map((event) => event.action)]), [[1, ["assign", "return"]], [2, ["resubmit"]]]);
});

test("F15: only a current, reviewer-approved revision is offered for portal release", async () => {
  const { revisionReleasable, releasableRevisionStatuses } = await import("../lib/portal/portal-model.mjs");
  assert.deepEqual([...releasableRevisionStatuses], ["approved", "approved_with_comments", "for_construction"]);
  for (const status of ["draft", "submitted", "under_review", "rejected", "revise_resubmit", "for_information", "withdrawn", "superseded"]) {
    assert.equal(revisionReleasable({ review_status: status, superseded_at: null }), false, status);
  }
  assert.equal(revisionReleasable({ review_status: "approved", superseded_at: null }), true);
  assert.equal(revisionReleasable({ review_status: "approved", superseded_at: "2026-11-21T10:00:00Z" }), false);
});

test("an export carries the saved discipline, project-specific or older free text, as stored", () => {
  const rows = [
    { document: { id: "1", document_number: "M-1", title: "Quay wall", folder_code: "01", discipline: "Marine Works", building_ids: [] }, current: { revision: "A", review_status: "submitted", uploaded_at: "2026-11-05T00:00:00Z" }, history: [] },
    { document: { id: "2", document_number: "M-2", title: "Old note", folder_code: "01", discipline: "grondwerk (oud)", building_ids: [] }, current: { revision: "A", review_status: "submitted", uploaded_at: "2026-11-06T00:00:00Z" }, history: [] },
  ];
  const table = registerTable(rows);
  const at = table.headers.indexOf("Discipline");
  assert.deepEqual(table.rows.map((row) => row[at]), ["Marine Works", "grondwerk (oud)"]);
  assert.match(registerCsv(rows), /Marine Works/);
});

test("every standard discipline of the document register has a Dutch name", async () => {
  const { documentDisciplineDefaults } = await import("../lib/forms/spec-forms.ts");
  const { hasSpecLabelNl } = await import("../lib/forms/spec-labels-nl.ts");
  assert.deepEqual(documentDisciplineDefaults.filter((name) => name !== "HVAC" && !hasSpecLabelNl(name)), []);
});
