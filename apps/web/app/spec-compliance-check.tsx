"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, CheckCircle2, CircleAlert, Loader2, Plus, Trash2, Undo2, ArrowDown, ListChecks, Save, BookOpen, FileText, History, PenLine } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DraftNotice } from "@/app/forms/draft-notice";
import { LoadError } from "@/app/load-error";
import { SignatureField, type HandwrittenSignature } from "@/app/signature-pad";
import { ComplianceDocumentPane } from "@/app/compliance-document-pane";
import { indexFile, loadFileRevisions } from "@/app/rapid-verify-workspace";
import { useLanguage } from "@/lib/i18n";
import { useReturnToRow } from "@/lib/navigation/record-focus";
import { useFormAutosave } from "@/lib/offline/use-form-autosave";
import { loadProjectFileBlob } from "@/lib/storage/gateway";
import { proposeComplianceRows } from "@/lib/verification/compliance-assistant.mjs";
import { complianceRowResults, complianceVerdict, flagSupersededChecks } from "@/lib/verification/spec-compliance.mjs";
import { createFinding, type FileRecord } from "@/lib/supabase/operations";
import { userFacingError } from "@/lib/user-facing-error";

type ComplianceRow = { parameter: string; required: string; submitted: string; result: "complies" | "does_not_comply" | "not_stated" | "not_applicable"; comment: string; page: string; /** Stored with each row: the source, its status at signing and the clause. */ source?: string; source_status?: string; reference?: string };

type StoredCheck = {
  id: string;
  check_number: string;
  subject_file_id: string | null;
  subject_label: string;
  requirement_file_id: string | null;
  requirement_label: string;
  clause: string;
  material_group: string | null;
  rows: ComplianceRow[];
  overall_result: "complies" | "complies_with_comments" | "does_not_comply";
  comments: string | null;
  signed_by: string;
  signed_at: string;
  follow_up_finding_id: string | null;
  subject_kind?: "document" | "delivery" | "inspection";
  follow_up_kind?: "ncr" | "issue" | "returned" | null;
  resolved_at?: string | null;
  resolution_note?: string | null;
};

/** V5-10 · Word §10.1: "a Materials Delivery / Inspection record with its attachments" can be the subject of a check. */
export type ComplianceRecord = { kind: "delivery" | "inspection" | "boq"; id: string; label: string; materialGroup?: string; fileIds: string[]; /** BOQ item: the line text the submittal is compared with. */ text?: string };
type RequirementList = { id: string; material_group: string; version: number; rows: Array<{ parameter: string; required: string }> };

const resultLabels = {
  complies: { en: "Complies", nl: "Voldoet" },
  does_not_comply: { en: "Does not comply", nl: "Voldoet niet" },
  not_stated: { en: "Not stated", nl: "Niet vermeld" },
  not_applicable: { en: "N/A", nl: "N.v.t." },
} as const;

const overallTone = { complies: "green", complies_with_comments: "amber", does_not_comply: "red" } as const;

const overallLabels = {
  complies: { en: "Complies", nl: "Voldoet" },
  complies_with_comments: { en: "Complies with comments", nl: "Voldoet met opmerkingen" },
  does_not_comply: { en: "Does not comply", nl: "Voldoet niet" },
} as const;

// A new row is "Not stated" until the supervisor judges it: an empty row must never read as "Complies".
const emptyRow = (): ComplianceRow => ({ parameter: "", required: "", submitted: "", result: "not_stated", comment: "", page: "" });

/**
 * Word 10.1 "Spec compliance check": a submittal (revision) is compared with a bestek clause, one row per
 * requirement, and the supervisor signs the overall result. The check is stored with both document
 * revisions; a failed check starts an NCR; a check whose documents have since been superseded is flagged.
 */
export function SpecComplianceCheck({ client, projectId, projectFiles, records = [], buildingId, currentUserName, canVerify, openedCheckId = "" }: {
  client: SupabaseClient;
  projectId: string;
  projectFiles: FileRecord[];
  records?: ComplianceRecord[];
  buildingId: string;
  currentUserName: string;
  canVerify: boolean;
  openedCheckId?: string;
}) {
  const { language, locale, text } = useLanguage();
  const documents = useMemo(() => projectFiles.filter((file) => file.category !== "photo" && file.category !== "export" && file.mime_type !== "image/jpeg"), [projectFiles]);
  const [subjectId, setSubjectId] = useState("");
  // V5-10: what is checked: a submittal document, or a Materials Delivery / Inspection record with one of its attachments.
  const [subjectKind, setSubjectKind] = useState<"document" | "delivery" | "inspection">("document");
  const [recordId, setRecordId] = useState("");
  const [requirementList, setRequirementList] = useState<RequirementList | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [requirementId, setRequirementId] = useState("");
  // §10.1: the source is a bestek or drawing document, or a BOQ item of the project.
  const [sourceKind, setSourceKind] = useState<"document" | "boq">("document");
  const [boqId, setBoqId] = useState("");
  const [clause, setClause] = useState("");
  const [materialGroup, setMaterialGroup] = useState("");
  const [rows, setRows] = useState<ComplianceRow[]>([emptyRow()]);
  const [comments, setComments] = useState("");
  const [signature, setSignature] = useState<HandwrittenSignature | null>(null);
  const [checks, setChecks] = useState<StoredCheck[]>([]);
  const [checksFailed, setChecksFailed] = useState(false);
  /** One key per filled-in form: a second tap or a retry after a lost answer stores the check once. */
  const [saveKey, setSaveKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** A refused follow-up is said at the check it belongs to; the form above can be screens away. */
  const [rowError, setRowError] = useState<{ checkId: string; message: string } | null>(null);
  const [saved, setSaved] = useState<StoredCheck | null>(null);
  /** The page of the submittal the viewer shows (the page reference of the row being checked). */
  const [viewPage, setViewPage] = useState(1);
  /** The assistant proposed rows: the stored check says so, and says that a person confirmed them. */
  const [assisted, setAssisted] = useState(false);
  const [assistantMessage, setAssistantMessage] = useState("");
  /** Phone: one document at a time; both panes stay mounted so the comparison keeps its place. */
  const [shownPane, setShownPane] = useState<"submittal" | "bestek">("submittal");
  const storedRef = useRef<HTMLHeadingElement>(null);
  useReturnToRow(openedCheckId, checks.length > 0);

  // Everything but the signature: that is given once the check is complete.
  const autosave = useFormAutosave({
    id: `form:compliance:${projectId}`,
    value: { subjectId, subjectKind, recordId, requirementId, sourceKind, boqId, clause, materialGroup, rows, comments, assisted },
    enabled: canVerify,
    restore: (draft) => {
      setSubjectKind(draft.subjectKind); setRecordId(draft.recordId); setSubjectId(draft.subjectId);
      setSourceKind(draft.sourceKind); setRequirementId(draft.requirementId); setBoqId(draft.boqId);
      setClause(draft.clause); setMaterialGroup(draft.materialGroup);
      setRows(draft.rows); setComments(draft.comments); setAssisted(draft.assisted);
    },
  });
  const startOver = () => {
    autosave.discard();
    setSubjectKind("document"); setRecordId(""); setSubjectId("");
    setSourceKind("document"); setRequirementId(""); setBoqId("");
    setClause(""); setMaterialGroup("");
    setRows([emptyRow()]); setComments(""); setAssisted(false); setAssistantMessage(""); setSignature(null);
  };

  const fetchChecks = useCallback(async () => {
    return client.from("spec_compliance_checks")
      .select("id,check_number,subject_kind,subject_file_id,subject_label,requirement_file_id,requirement_label,clause,material_group,rows,overall_result,comments,signed_by,signed_at,follow_up_finding_id,follow_up_kind,resolved_at,resolution_note")
      .eq("project_id", projectId).order("created_at", { ascending: false }).limit(50);
  }, [client, projectId]);
  const load = useCallback(async () => {
    const result = await fetchChecks();
    setChecksFailed(Boolean(result.error));
    if (!result.error) setChecks((result.data ?? []) as StoredCheck[]);
  }, [fetchChecks]);
  useEffect(() => {
    let alive = true;
    void fetchChecks().then((result) => {
      if (!alive) return;
      setChecksFailed(Boolean(result.error));
      if (!result.error) setChecks((result.data ?? []) as StoredCheck[]);
    });
    return () => { alive = false; };
  }, [fetchChecks]);

  /** The revision letter of every registered file, so a stored check names the revision that was really used. Read afresh on open and on focus: a revision may be approved meanwhile. */
  const revisionQuery = useQuery({
    queryKey: ["compliance-revisions", projectId, projectFiles.length],
    queryFn: () => loadFileRevisions(client, projectId),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const revisions = revisionQuery.data ?? new Map<string, { revision: string; superseded: boolean }>();
  const fileLabel = (file: FileRecord) => `${file.original_name}${file.document_code ? ` · ${file.document_code}` : ""}${revisions.get(file.id) ? ` · rev ${revisions.get(file.id)!.revision}` : ""}`;
  // A replaced revision keeps its file; only the revision row says it was superseded.
  const isSuperseded = (file: FileRecord | null | undefined) => Boolean(file && (file.status === "superseded" || revisions.get(file.id)?.superseded));

  // "The last used clause for the same material group is suggested."
  const suggestedClause = useMemo(() => {
    if (!materialGroup.trim()) return "";
    return checks.find((check) => (check.material_group ?? "").toLowerCase() === materialGroup.trim().toLowerCase())?.clause ?? "";
  }, [checks, materialGroup]);

  const record = records.find((item) => item.kind === subjectKind && item.id === recordId);
  const recordFiles = useMemo(() => (record ? projectFiles.filter((file) => record.fileIds.includes(file.id)) : []), [projectFiles, record]);
  const subject = subjectKind === "document" ? documents.find((file) => file.id === subjectId) : recordFiles.find((file) => file.id === subjectId);

  // "Rows can be saved as a reusable requirement list per material group (like the Checklist Library)": the newest
  // version of the group's list is offered as soon as the group is known.
  useEffect(() => {
    const group = materialGroup.trim();
    let alive = true;
    const request = group.length < 2
      ? Promise.resolve(null)
      : client.from("spec_requirement_lists").select("id,material_group,version,rows").eq("project_id", projectId).ilike("material_group", group)
        .order("version", { ascending: false }).limit(1).then((result) => ((result.data ?? [])[0] as RequirementList | undefined) ?? null);
    void request.then((list) => { if (alive) setRequirementList(list); });
    return () => { alive = false; };
  }, [client, materialGroup, projectId]);
  const loadRequirementList = () => {
    if (!requirementList) return;
    setRows(requirementList.rows.map((row) => ({ ...emptyRow(), parameter: row.parameter, required: row.required })));
  };
  const saveRequirementList = async () => {
    setBusy(true);
    setError("");
    const result = await client.rpc("save_spec_requirement_list", { p_project_id: projectId, p_material_group: materialGroup.trim(), p_rows: rows.map((row) => ({ parameter: row.parameter, required: row.required })) });
    setBusy(false);
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    setRequirementList(result.data as RequirementList);
  };
  const boqItem = sourceKind === "boq" ? records.find((item) => item.kind === "boq" && item.id === boqId) : undefined;
  const requirement = sourceKind === "document" ? documents.find((file) => file.id === requirementId) : undefined;
  const source = requirement ?? boqItem;
  const verdict = complianceVerdict(rows, comments) as keyof typeof overallLabels;
  // An empty form (e.g. right after saving) has no result yet; its default "not stated" row would read as "complies with comments".
  const hasValues = rows.some((row) => row.parameter.trim() || row.required.trim() || row.submitted.trim());
  const rowProblem = rows.some((row) => !row.parameter.trim());
  const ready = Boolean(subject && source && clause.trim() && rows.length && !rowProblem && signature?.image);
  const missing1 = [!subject && text("submittal", "inzending"), !source && text("source", "bron"), !clause.trim() && text("section or clause", "artikel of paragraaf")].filter(Boolean) as string[];
  const missing2 = [!rows.length || rowProblem ? text("a parameter on every row", "een parameter op elke rij") : "", rows.every((row) => !row.required.trim() && !row.submitted.trim()) ? text("required and submitted values", "vereiste en aangeboden waarden") : ""].filter(Boolean) as string[];
  const missing3 = [!signature?.image && text("signature", "handtekening")].filter(Boolean) as string[];
  const supersededId = (fileId: string | null) => isSuperseded(projectFiles.find((item) => item.id === fileId));
  const flagged = useMemo(() => (flagSupersededChecks as (checks: StoredCheck[], isSuperseded: (fileId: string) => boolean) => Array<{ check: StoredCheck; superseded: boolean }>)(checks, (fileId: string | null) => supersededId(fileId)), [checks, projectFiles, revisions]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The assistant reads both documents here in the browser and proposes the rows; the supervisor confirms them. */
  const suggestRows = async () => {
    if (!subject || !requirement) return;
    setBusy(true);
    setError("");
    setAssistantMessage("");
    try {
      const read = async (file: FileRecord) => {
        const blob = await loadProjectFileBlob(client, file.id);
        const controller = new AbortController();
        return (await indexFile(new File([blob], file.original_name, { type: blob.type || file.mime_type }), controller.signal, () => undefined)).pages;
      };
      const proposed = proposeComplianceRows(await read(requirement), await read(subject));
      if (!proposed.length) {
        setAssistantMessage(text("The assistant found no requirement with a figure and a unit in the specification. Fill the rows by hand.", "De assistent vond in het bestek geen eis met een getal en eenheid. Vul de rijen zelf in."));
      } else {
        setRows(proposed as ComplianceRow[]);
        setAssisted(true);
        setViewPage(Number(proposed.find((row) => row.page)?.page) || 1);
        setAssistantMessage(text(`${proposed.length} rows proposed. Check each against the documents; you sign the result.`, `${proposed.length} rijen voorgesteld. Controleer elke rij aan de hand van de documenten; jij ondertekent het resultaat.`));
      }
    } catch {
      setAssistantMessage(text("The assistant could not read one of the documents (PDF or text only, up to 25 MB).", "De assistent kon een van de documenten niet lezen (alleen pdf of tekst, tot 25 MB)."));
    } finally {
      setBusy(false);
    }
  };

  const setRow = (index: number, patch: Partial<ComplianceRow>) => setRows((current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)));

  const save = async () => {
    if (!ready || !subject || !source || !signature) return;
    setBusy(true);
    setError("");
    const result = await client.rpc("record_spec_compliance_check", {
      p_project_id: projectId,
      p_subject_kind: subjectKind,
      p_subject_file_id: subject.id,
      p_subject_record_id: subjectKind === "document" ? null : recordId || null,
      p_subject_label: `${record ? `${record.label} · ` : ""}${fileLabel(subject)}`.slice(0, 240),
      p_requirement_file_id: requirement?.id ?? null,
      p_requirement_label: requirement ? fileLabel(requirement).slice(0, 240) : `BOQ ${boqItem!.label}`.slice(0, 240),
      p_clause: clause.trim(),
      p_material_group: materialGroup.trim() || null,
      p_rows: rows.map((row) => ({ ...row, parameter: row.parameter.trim(), source: requirement ? fileLabel(requirement) : `BOQ ${boqItem!.label}`, source_status: requirement ? (isSuperseded(requirement) ? "superseded" : requirement.status) : "boq", reference: clause.trim() })),
      p_comments: comments.trim() || null,
      p_proposed_by_assistant: assisted,
      p_signed_by: signature.name,
      p_signature_image: signature.image,
      p_idempotency_key: `spec-check:${saveKey}`,
    });
    setBusy(false);
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    autosave.discard();
    setSaved(result.data as StoredCheck);
    setSaveKey(crypto.randomUUID());
    setRows([emptyRow()]);
    setComments("");
    setSignature(null);
    setAssisted(false);
    setAssistantMessage("");
    await load();
  };

  /** "Does not comply → one tap creates an NCR or Issue (pre-filled)". */
  const createFollowUp = async (check: StoredCheck, kind: "ncr" | "issue") => {
    setBusy(true);
    setRowError(null);
    try {
      const failed = check.rows.filter((row) => row.result === "does_not_comply");
      const finding = await createFinding(client, {
        projectId,
        buildingId: projectFiles.find((file) => file.id === check.subject_file_id)?.building_id || buildingId,
        type: kind === "ncr" ? "ncr" : "deficiency",
        title: `${check.subject_label} — ${text("does not comply with", "voldoet niet aan")} ${check.clause}`.slice(0, 240),
        description: [
          `${text("Spec compliance check", "Bestekcontrole")} ${check.check_number}: ${check.subject_label} ${text("against", "tegen")} ${check.requirement_label} (${check.clause}).`,
          ...failed.map((row) => `• ${row.parameter}: ${text("required", "vereist")} ${row.required || "—"}, ${text("submitted", "aangeboden")} ${row.submitted || "—"}${row.page ? ` (p. ${row.page})` : ""}${row.comment ? ` — ${row.comment}` : ""}`),
        ].join("\n"),
        severity: "medium",
        idempotencyKey: `spec-check-${kind}:${check.id}`,
      });
      const link = await client.rpc("link_spec_check_follow_up", { p_check_id: check.id, p_finding_id: (finding as { id: string }).id });
      if (link.error) throw link.error;
      await load();
      setSaved(null);
    } catch (caught) {
      setRowError({ checkId: check.id, message: userFacingError(caught, text) });
    } finally {
      setBusy(false);
    }
  };

  /** "…or returns the submittal to the contractor via the Contractor Portal" (Revise & resubmit with the reason). */
  const returnSubmittal = async (check: StoredCheck) => {
    const reason = (notes[check.id] ?? "").trim() || `${text("Does not comply with", "Voldoet niet aan")} ${check.clause} (${check.check_number})`;
    setBusy(true); setRowError(null);
    const result = await client.rpc("return_spec_check_submittal", { p_check_id: check.id, p_comment: reason });
    setBusy(false);
    if (result.error) { setRowError({ checkId: check.id, message: userFacingError(result.error, text) }); return; }
    setSaved(null);
    await load();
  };
  /** "Complies with comments → stays in Actions until resolved". */
  const resolveCheck = async (check: StoredCheck) => {
    setBusy(true); setRowError(null);
    const result = await client.rpc("resolve_spec_compliance_check", { p_check_id: check.id, p_note: (notes[check.id] ?? "").trim() });
    setBusy(false);
    if (result.error) { setRowError({ checkId: check.id, message: userFacingError(result.error, text) }); return; }
    setSaved(null);
    await load();
  };
  const failedOpen = (check: StoredCheck) => check.overall_result === "does_not_comply" && !check.follow_up_kind && !check.follow_up_finding_id;
  const commentsOpen = (check: StoredCheck) => check.overall_result === "complies_with_comments" && !check.resolved_at;
  const waiting = checks.filter((check) => failedOpen(check) || commentsOpen(check)).length;
  const followUpActions = (check: StoredCheck) => {
    if (!canVerify) return null;
    const refusal = rowError?.checkId === check.id ? <small className="field-error" role="alert">{rowError.message}</small> : null;
    if (failedOpen(check)) {
      return (
        <span className="spec-compliance-follow-up">
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => void createFollowUp(check, "ncr")}><AlertTriangle size={15} /> {text("Create NCR", "NCR aanmaken")}</button>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => void createFollowUp(check, "issue")}><CircleAlert size={15} /> {text("Create issue", "Issue aanmaken")}</button>
          {(check.subject_kind ?? "document") === "document" ? (
            <>
              <input aria-label={text(`Reason for returning ${check.check_number}`, `Reden van terugsturen ${check.check_number}`)} placeholder={text("Reason for the contractor", "Reden voor de aannemer")} value={notes[check.id] ?? ""} maxLength={500} onChange={(event) => setNotes({ ...notes, [check.id]: event.target.value })} />
              <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => void returnSubmittal(check)}><Undo2 size={15} /> {text("Return to contractor", "Terugsturen naar aannemer")}</button>
            </>
          ) : null}
          {refusal}
        </span>
      );
    }
    if (commentsOpen(check)) {
      return (
        <span className="spec-compliance-follow-up">
          <input aria-label={text(`How the comments of ${check.check_number} were resolved`, `Hoe de opmerkingen van ${check.check_number} zijn opgelost`)} placeholder={text("How were the comments resolved?", "Hoe zijn de opmerkingen opgelost?")} value={notes[check.id] ?? ""} maxLength={1000} onChange={(event) => setNotes({ ...notes, [check.id]: event.target.value })} />
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || (notes[check.id] ?? "").trim().length < 3} onClick={() => void resolveCheck(check)}><CheckCircle2 size={15} /> {text("Mark resolved", "Markeren als opgelost")}</button>
          {refusal}
        </span>
      );
    }
    return null;
  };
  const followUpText = (check: StoredCheck) => check.follow_up_kind === "returned" ? text("Returned to the contractor", "Teruggestuurd naar de aannemer")
    : check.follow_up_kind === "issue" ? text("Issue created", "Issue aangemaakt")
    : check.follow_up_kind === "ncr" || check.follow_up_finding_id ? text("NCR created", "NCR aangemaakt")
    : check.resolved_at ? `${text("Resolved", "Opgelost")}: ${check.resolution_note ?? ""}` : "";

  const fileOption = (file: FileRecord) => <option value={file.id} key={file.id}>{fileLabel(file)}{isSuperseded(file) ? ` (${text("superseded", "vervangen")})` : ""}</option>;
  const when = (stamp: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date(stamp));

  return (
    <section className="spec-compliance" aria-label={text("Spec compliance check", "Bestekcontrole")}>
      <p className="form-intro">{text("Compare a submittal with the bestek clause it must meet. One row per requirement; the overall result is signed and stored with both documents.", "Vergelijk een inzending met het bestekartikel waaraan ze moet voldoen. Eén rij per eis; het totaalresultaat wordt getekend en met beide documenten bewaard.")}</p>
      {revisionQuery.isError ? <LoadError message={text("It could not be checked whether these documents have been superseded.", "Er kon niet worden gecontroleerd of deze documenten zijn vervangen.")} retry={() => void revisionQuery.refetch()} /> : null}
      {canVerify ? (
        <div className="spec-compliance-form">
          {documents.length ? null : <p className="form-hint" role="status">{text("No specification or submittal documents yet. Register them under Project Documents with a type other than Drawing, then choose them here.", "Nog geen bestekken of inzendingen. Registreer ze onder Projectdocumenten met een ander type dan Tekening en kies ze dan hier.")}</p>}
          {waiting ? <button className="text-link spec-compliance-waiting" type="button" onClick={() => storedRef.current?.scrollIntoView({ block: "start" })}><ArrowDown size={15} aria-hidden="true" /> {waiting === 1 ? text("1 stored check needs a follow-up", "1 bewaarde controle wacht op opvolging") : text(`${waiting} stored checks need a follow-up`, `${waiting} bewaarde controles wachten op opvolging`)}</button> : null}
          <DraftNotice status={autosave.status} savedAt={autosave.savedAt} onDiscard={startOver} />
          <section className="compliance-step" aria-labelledby="cs-1">
          <h3 id="cs-1">{text("1. Choose the submittal and the source", "1. Kies de inzending en de bron")}</h3>
          <p className="form-hint" role="status">{missing1.length ? `${text("Still missing", "Nog nodig")}: ${missing1.join(", ")}` : text("Step 1 is complete.", "Stap 1 is compleet.")}</p>
          <div className="form-grid-2">
            <label className="form-field"><span>{text("What is checked", "Wat wordt gecontroleerd")}</span>
              <select value={subjectKind} onChange={(event) => { setSubjectKind(event.target.value as typeof subjectKind); setRecordId(""); setSubjectId(""); }}>
                <option value="document">{text("Submittal document (revision)", "Inzending (revisie)")}</option>
                <option value="delivery">{text("Materials Delivery record", "Materiaallevering")}</option>
                <option value="inspection">{text("Inspection record", "Inspectie")}</option>
              </select>
            </label>
            {subjectKind === "document" ? (
              <label className="form-field"><span>{text("Submittal / datasheet to check", "Inzending / datasheet om te controleren")}</span>
                <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)}><option value="">{text("Choose a document", "Kies een document")}</option>{documents.map(fileOption)}</select>
              </label>
            ) : (
              <>
                <label className="form-field"><span>{subjectKind === "delivery" ? text("Materials Delivery", "Materiaallevering") : text("Inspection", "Inspectie")}</span>
                  <select value={recordId} onChange={(event) => {
                    const next = records.find((item) => item.kind === subjectKind && item.id === event.target.value);
                    setRecordId(event.target.value); setSubjectId("");
                    if (next?.materialGroup && !materialGroup.trim()) setMaterialGroup(next.materialGroup);
                  }}>
                    <option value="">{records.some((item) => item.kind === subjectKind) ? text("Choose a record", "Kies een registratie") : text("No records of this form yet", "Nog geen registraties van dit formulier")}</option>
                    {records.filter((item) => item.kind === subjectKind).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
                <label className="form-field"><span>{text("Attachment of the record", "Bijlage van de registratie")}</span>
                  <select value={subjectId} disabled={!record} onChange={(event) => setSubjectId(event.target.value)}>
                    <option value="">{record && !recordFiles.length ? text("This record has no attachment", "Deze registratie heeft geen bijlage") : text("Choose the certificate or document", "Kies het certificaat of document")}</option>
                    {recordFiles.map(fileOption)}
                  </select>
                </label>
              </>
            )}
            <label className="form-field"><span>{text("Kind of source", "Soort bron")}</span>
              <select value={sourceKind} onChange={(event) => { setSourceKind(event.target.value as typeof sourceKind); setRequirementId(""); setBoqId(""); }}>
                <option value="document">{text("Bestek or drawing (document)", "Bestek of tekening (document)")}</option>
                <option value="boq">{text("BOQ item", "BOQ-item")}</option>
              </select>
            </label>
            {sourceKind === "document" ? (
              <label className="form-field"><span>{text("Source: bestek, drawing or BOQ document", "Bron: bestek, tekening of BOQ-document")}</span>
                <select value={requirementId} onChange={(event) => setRequirementId(event.target.value)}><option value="">{text("Choose a document", "Kies een document")}</option>{documents.map(fileOption)}</select>
              </label>
            ) : (
              <label className="form-field"><span>{text("BOQ item", "BOQ-item")}</span>
                <select value={boqId} onChange={(event) => setBoqId(event.target.value)}>
                  <option value="">{records.some((item) => item.kind === "boq") ? text("Choose a BOQ item", "Kies een BOQ-item") : text("This project has no BOQ items yet", "Dit project heeft nog geen BOQ-items")}</option>
                  {records.filter((item) => item.kind === "boq").map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            )}
            <label className="form-field"><span>{text("Material group (optional)", "Materiaalgroep (optioneel)")}</span>
              <input value={materialGroup} maxLength={120} onChange={(event) => setMaterialGroup(event.target.value)} />
              {requirementList ? (
                <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={loadRequirementList} data-requirement-list><ListChecks size={15} aria-hidden="true" /> {text(`Load the requirement list (version ${requirementList.version}, ${requirementList.rows.length} rows)`, `Eisenlijst laden (versie ${requirementList.version}, ${requirementList.rows.length} rijen)`)}</button>
              ) : null}
            </label>
            <label className="form-field"><span>{text("Section / clause", "Artikel / paragraaf")}</span>
              <input value={clause} maxLength={240} placeholder={text("e.g. Bestek § 4.3 Beton", "bv. Bestek § 4.3 Beton")} onChange={(event) => setClause(event.target.value)} />
              {suggestedClause && !clause ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setClause(suggestedClause)}><History size={15} aria-hidden="true" /> {text(`Use last clause: ${suggestedClause}`, `Laatst gebruikt: ${suggestedClause}`)}</button> : null}
            </label>
          </div>
          </section>

          <section className="compliance-step" aria-labelledby="cs-2">
          <h3 id="cs-2">{text("2. Compare each requirement", "2. Vergelijk per eis")}</h3>
          <p className="form-hint" role="status">{missing2.length ? `${text("Still missing", "Nog nodig")}: ${missing2.join(", ")}` : text("Step 2 is complete.", "Stap 2 is compleet.")}</p>
          {subject && source ? (
            <>
            <div className="compliance-pane-switch" role="group" aria-label={text("Document shown", "Getoond document")}>
              <button type="button" className={`ui-button ui-button--${shownPane === "submittal" ? "secondary" : "quiet"} ui-button--md`} aria-pressed={shownPane === "submittal"} onClick={() => setShownPane("submittal")}><FileText size={15} aria-hidden="true" /> {text("Submittal", "Inzending")}</button>
              <button type="button" className={`ui-button ui-button--${shownPane === "bestek" ? "secondary" : "quiet"} ui-button--md`} aria-pressed={shownPane === "bestek"} onClick={() => setShownPane("bestek")}><BookOpen size={15} aria-hidden="true" /> {text("Source (bestek)", "Bron (bestek)")}</button>
            </div>
            {[subject, requirement].some((file) => isSuperseded(file)) ? <p className="field-warning" role="status">{text("A document in this check has been superseded by a newer revision. Check against the current revision unless you mean to use this one.", "Een document in deze controle is vervangen door een nieuwere revisie. Controleer tegen de actuele revisie, tenzij je dit document bewust gebruikt.")}</p> : null}
            <div className="compliance-viewer" data-compliance-viewer data-shown={shownPane}>
              <div className="compliance-pane compliance-pane--submittal"><ComplianceDocumentPane client={client} file={subject} label={text("Submittal", "Inzending")} page={viewPage} /></div>
              <div className="compliance-pane compliance-pane--bestek">{requirement ? <ComplianceDocumentPane client={client} file={requirement} label={text("Bestek / specification", "Bestek / specificatie")} /> : <section className="compliance-pane-boq"><h4>{text("BOQ item", "BOQ-item")}</h4><p><strong>{boqItem!.label}</strong></p><p>{boqItem!.text}</p></section>}</div>
            </div>
            </>
          ) : null}
          <div className="compliance-assistant">
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !subject || !requirement} onClick={() => void suggestRows()} data-compliance-assistant>
              <ListChecks size={15} aria-hidden="true" />
              {text("Propose rows from the documents", "Rijen voorstellen uit de documenten")}
            </button>
            {assistantMessage ? <p className="form-hint" role="status">{assistantMessage}</p> : <p className="form-hint">{sourceKind === "boq" ? text("Proposing rows needs a source document; with a BOQ item, type the rows yourself.", "Rijen voorstellen vraagt een brondocument; bij een BOQ-item vul je de rijen zelf in.") : text("The assistant reads figures with a unit (for example min. 500 MPa) and proposes a row for each. It only proposes; you decide.", "De assistent leest getallen met eenheid (bijvoorbeeld min. 500 MPa) en stelt per eis een rij voor. Hij stelt alleen voor; jij beslist.")}</p>}
          </div>

          <div className="spec-compliance-table" role="table" aria-label={text("Comparison table", "Vergelijkingstabel")}>
            <div className="spec-compliance-head" role="row">
              <span>{text("Parameter", "Parameter")}</span><span>{text("Required (bestek)", "Vereist (bestek)")}</span><span>{text("Submitted", "Aangeboden")}</span><span>{text("Result", "Resultaat")}</span><span>{text("Comment", "Opmerking")}</span><span>{text("Page", "Pagina")}</span><span />
            </div>
            {rows.map((row, index) => (
              <div className="spec-compliance-row" role="row" key={index}>
                <input aria-label={text("Parameter", "Parameter")} value={row.parameter} maxLength={120} placeholder={text("Strength class, thickness, standard…", "Sterkteklasse, dikte, norm…")} onChange={(event) => setRow(index, { parameter: event.target.value })} />
                <input aria-label={text("Required value", "Vereiste waarde")} value={row.required} maxLength={240} onChange={(event) => setRow(index, { required: event.target.value })} />
                <input aria-label={text("Submitted value", "Aangeboden waarde")} value={row.submitted} maxLength={240} onChange={(event) => setRow(index, { submitted: event.target.value })} />
                <select aria-label={text("Result", "Resultaat")} value={row.result} onChange={(event) => setRow(index, { result: event.target.value as ComplianceRow["result"] })}>
                  {(complianceRowResults as Array<keyof typeof resultLabels>).map((result) => <option value={result} key={result}>{text(resultLabels[result].en, resultLabels[result].nl)}</option>)}
                </select>
                <input aria-label={text("Comment", "Opmerking")} value={row.comment} maxLength={500} onChange={(event) => setRow(index, { comment: event.target.value })} />
                <input aria-label={text("Page reference", "Paginaverwijzing")} value={row.page} maxLength={40} onFocus={() => setViewPage(Number(row.page) || viewPage)} onChange={(event) => { setRow(index, { page: event.target.value }); if (Number(event.target.value) > 0) setViewPage(Number(event.target.value)); }} />
                <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={rows.length === 1} onClick={() => setRows((current) => current.filter((_, position) => position !== index))} aria-label={text("Remove row", "Rij verwijderen")}><Trash2 size={14} /></button>
              </div>
            ))}
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setRows((current) => [...current, emptyRow()])}><Plus size={14} /> {text("Add row", "Rij toevoegen")}</button>
            {materialGroup.trim().length >= 2 ? (
              <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy || rowProblem} onClick={() => void saveRequirementList()}><Save size={15} aria-hidden="true" /> {text("Save these requirements as the list for this material group", "Deze eisen bewaren als lijst voor deze materiaalgroep")}</button>
            ) : null}
          </div>

          </section>

          <section className="compliance-step" aria-labelledby="cs-3">
          <h3 id="cs-3">{text("3. Review and sign", "3. Beoordelen en ondertekenen")}</h3>
          <p className="form-hint" role="status">{missing3.length ? `${text("Still missing", "Nog nodig")}: ${missing3.join(", ")}` : text("Ready to sign.", "Klaar om te ondertekenen.")}</p>
          <label className="form-field"><span>{text("Comments on the whole check", "Opmerkingen bij de hele controle")}</span><textarea rows={2} maxLength={2000} value={comments} onChange={(event) => setComments(event.target.value)} /></label>
          {hasValues ? <p className={`spec-compliance-verdict ${verdict}`} role="status"><strong>{text("Overall result", "Totaalresultaat")}:</strong> {text(overallLabels[verdict].en, overallLabels[verdict].nl)}</p> : null}
          <SignatureField
            label={text("Sign the result", "Onderteken het resultaat")}
            declaration={text("I have compared the submittal with the specification and confirm this result.", "Ik heb de inzending met het bestek vergeleken en bevestig dit resultaat.")}
            nameSuggestion={currentUserName}
            lockName
            value={signature}
            onChange={setSignature}
          />
          {error ? <p className="field-error" role="alert">{error}</p> : null}
          <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !ready} onClick={() => void save()}>
            {busy ? <Loader2 className="spin" size={15} /> : <PenLine size={15} />} {text("Sign and store the check", "Controle ondertekenen en bewaren")}
          </button>
          </section>
        </div>
      ) : <p className="form-helper">{text("Only a verifier can record a compliance check.", "Alleen een verificateur kan een bestekcontrole vastleggen.")}</p>}

      {saved ? <p className="operation-alert" role="status">{saved.check_number} · {text(overallLabels[saved.overall_result].en, overallLabels[saved.overall_result].nl)}{saved.overall_result === "does_not_comply" ? ` · ${text("choose a follow-up below", "kies hieronder een vervolgactie")}` : saved.overall_result === "complies_with_comments" ? ` · ${text("stays in Actions until resolved", "blijft in Acties tot opgelost")}` : ""}</p> : null}
      {saved && saved.overall_result === "does_not_comply" && !saved.follow_up_finding_id ? (
        <div className="operation-alert warning"><AlertTriangle size={17} /><div><strong>{text("Does not comply", "Voldoet niet")}</strong><span>{saved.check_number}</span></div>
          {followUpActions(saved)}
        </div>
      ) : null}

      <h3 ref={storedRef}>{text("Stored checks", "Bewaarde controles")}</h3>
      {checksFailed ? <LoadError message={text("The stored checks could not be loaded.", "De bewaarde controles konden niet worden geladen.")} retry={() => void load()} /> : null}
      {flagged.length ? (
        <ul className="spec-compliance-list">
          {flagged.map(({ check, superseded }) => (
            <li key={check.id} data-row-id={check.id} {...(check.id === openedCheckId ? { className: "record-focused", tabIndex: -1 } : {})}>
              <strong>{check.check_number}</strong>
              <span className={`ui-status-badge ui-status-badge--${overallTone[check.overall_result]}`}>{text(overallLabels[check.overall_result].en, overallLabels[check.overall_result].nl)}</span>
              <span>{check.subject_label} → {check.requirement_label} · {check.clause} · {check.signed_by} · {when(check.signed_at)}</span>
              {superseded ? <em className="spec-compliance-superseded">{text("Based on superseded revision", "Gebaseerd op vervangen revisie")}</em> : null}
              {followUpActions(check)}
              {followUpText(check) ? <small>{followUpText(check)}</small> : null}
            </li>
          ))}
        </ul>
      ) : checksFailed ? null : <small>{text("No checks recorded yet.", "Nog geen controles vastgelegd.")}</small>}
      <span hidden>{language}</span>
    </section>
  );
}
