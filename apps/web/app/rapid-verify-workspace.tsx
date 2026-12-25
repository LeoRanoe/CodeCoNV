"use client";

import { LoadError } from "@/app/load-error";
import { SectionNav } from "@/app/section-nav";
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Copy,
  FileSearch,
  FileText,
  Loader2,
  Plus,
  Search,
  ShieldQuestion,
  Upload,
  X,
  ClipboardCheck,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { copyText } from "@/lib/browser/clipboard";
import { extractPdfPages } from "@/lib/rapid-verify/pdf-pages.mjs";
import { compareSpecificationValues } from "@/lib/rapid-verify/compare-values.mjs";
import { normalizeEvidence, searchDocuments, searchTerms } from "@/lib/rapid-verify/search.mjs";
import { appendDictation, DictateButton } from "@/app/dictate-button";
import { statusMeta } from "@/lib/documents/document-register.mjs";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { useLanguage } from "@/lib/i18n";
import { loadProjectFileBlob } from "@/lib/storage/gateway";
import type { FileRecord } from "@/lib/supabase/operations";
import { pageAll } from "@/lib/supabase/page-all.mjs";
import { SpecComplianceCheck, type ComplianceRecord } from "@/app/spec-compliance-check";

type IndexedPage = {
  page: number;
  text: string;
};

type IndexedDocument = {
  id: string;
  name: string;
  kind: "pdf" | "text";
  pages: IndexedPage[];
};

type VerifyResult = {
  documentId: string;
  document: string;
  page: number;
  excerpt: string;
  score: number;
};

export async function indexFile(file: File, signal: AbortSignal, onProgress: (page: number, total: number) => void): Promise<IndexedDocument> {
  if (!file.size || file.size > 25 * 1024 * 1024) throw new Error("Choose a non-empty document up to 25 MB.");
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const bytes = new Uint8Array(data);
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const id = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  if (!isPdf) {
    if (!/\.(txt|md)$/i.test(file.name) && !file.type.startsWith("text/")) throw new Error("Only PDF or plain text sources are supported.");
    if (bytes.includes(0)) throw new Error("This file contains binary data, not plain text.");
    const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!content.trim() || content.length > 2_000_000) throw new Error("Text source is empty or too large. Split it first.");
    return { id, name: file.name, kind: "text", pages: [{ page: 1, text: content }] };
  }
  if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes("%PDF-")) throw new Error("This file is not a PDF document.");
  const pdfjs = await import("pdfjs-dist");
  signal.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: bytes });
  const pages = await extractPdfPages(task, { signal, onProgress });
  return { id, name: file.name, kind: "pdf", pages };
}

type FileRevision = { revision: string; status: string; superseded: boolean };

/** The register revision behind every file, so a source or a stored check names the revision that was really used. */
export async function loadFileRevisions(client: SupabaseClient, projectId: string) {
  const result = await pageAll((from: number, to: number) => client.from("project_document_revisions").select("file_id,revision,review_status,superseded_at").eq("project_id", projectId).order("id").range(from, to), 100000);
  if (result.error) throw result.error;
  return new Map<string, FileRevision>(((result.data ?? []) as Array<{ file_id: string; revision: string; review_status: string; superseded_at: string | null }>).map((row) => [row.file_id, { revision: row.revision, status: row.superseded_at ? "superseded" : row.review_status, superseded: Boolean(row.superseded_at) }]));
}

const indexErrors: Record<string, string> = {
  "Choose a non-empty document up to 25 MB.": "Kies een document met inhoud, tot 25 MB.",
  "Only PDF or plain text sources are supported.": "Alleen pdf of platte tekst kan als bron worden gebruikt.",
  "This file contains binary data, not plain text.": "Dit bestand bevat geen platte tekst.",
  "Text source is empty or too large. Split it first.": "De tekst is leeg of te groot. Splits het bestand eerst.",
  "This file is not a PDF document.": "Dit bestand is geen pdf.",
  "Document text is too large. Split the document first.": "De tekst van dit document is te groot. Splits het document eerst.",
  "This PDF has no searchable text. Add a text or OCR export.": "Deze pdf heeft geen doorzoekbare tekst. Voeg een tekst- of OCR-versie toe.",
};

function indexError(caught: unknown, text: (english: string, dutch: string) => string) {
  const message = caught instanceof Error ? caught.message : "";
  if (indexErrors[message]) return text(message, indexErrors[message]);
  const pages = message.match(/^PDF contains more than (\d+) pages/)?.[1];
  return pages ? text(message, `De pdf heeft meer dan ${pages} pagina's. Splits het document eerst.`) : text("This file could not be read.", "Dit bestand kon niet worden gelezen.");
}

export function RapidVerifyWorkspace({
  projectId,
  projectFiles = [],
  client,
}: {
  projectId: string;
  projectFiles?: FileRecord[];
  client: SupabaseClient;
}) {
  const { language, text } = useLanguage();
  const permissions = useProjectPermissions();
  const canAddSources = permissions.can("files.manage");
  const canReadRegister = permissions.can("documents.read");
  const revisionQuery = useQuery({
    queryKey: ["compliance-revisions", projectId, projectFiles.length],
    queryFn: () => loadFileRevisions(client, projectId),
    enabled: canReadRegister,
  });
  /** Revision and status in the register: a source is not approved because it can be searched. */
  const standing = (fileId: string) => {
    if (!canReadRegister || !revisionQuery.data) return "";
    const revision = revisionQuery.data.get(fileId);
    return revision ? `rev ${revision.revision} · ${statusMeta(revision.status)[language]}` : text("Not in the document register", "Niet in het documentregister");
  };
  const [showAllFiles, setShowAllFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"question" | "compare">("question");
  const [documents, setDocuments] = useState<IndexedDocument[]>([]);
  const [question, setQuestion] = useState("");
  const [comparison, setComparison] = useState("");
  const [storedResults, setResults] = useState<VerifyResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadingProjectFileId, setLoadingProjectFileId] = useState("");
  const [error, setError] = useState("");
  const [verifiedInput, setVerifiedInput] = useState<{ documents: IndexedDocument[]; query: string; mode: typeof mode } | null>(null);
  const searched = verifiedInput?.documents === documents && verifiedInput.query === (mode === "question" ? question : comparison) && verifiedInput.mode === mode;
  const results = useMemo(() => searched ? storedResults : [], [searched, storedResults]);
  const [progress, setProgress] = useState("");
  const [projectSourceIds, setProjectSourceIds] = useState<Record<string, string>>({});
  const indexingRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; indexingRef.current?.abort(); };
  }, []);

  const indexedPages = useMemo(
    () => documents.flatMap((document) => document.pages.map((page) => ({ document, page }))),
    [documents],
  );

  /** Gives back everything read so far: whoever searches right after cannot wait for the state. */
  const indexSources = async (sources: Array<{ file?: File; record?: FileRecord }>) => {
    let read = documents;
    if (indexingRef.current || !sources.length) return read;
    const controller = new AbortController();
    indexingRef.current = controller;
    setBusy(true);
    setError("");
    const failures: string[] = [];
    try {
      for (const [position, source] of sources.slice(0, 25).entries()) {
        controller.signal.throwIfAborted();
        const name = source.file?.name ?? source.record!.original_name;
        setProgress(`${position + 1} / ${Math.min(25, sources.length)} · ${name}`);
        try {
          const blob = source.file ?? await loadProjectFileBlob(client, source.record!.id);
          controller.signal.throwIfAborted();
          const file = source.file ?? new File([blob], name, { type: source.record!.mime_type });
          const indexed = await indexFile(file, controller.signal, (page, total) => {
            if (mountedRef.current && !controller.signal.aborted) setProgress(`${name} · ${page} / ${total}`);
          });
          controller.signal.throwIfAborted();
          if (!mountedRef.current) return [];
          read = [...new Map([...read, indexed].map((document) => [document.id, document])).values()];
          setDocuments(read);
          if (source.record) setProjectSourceIds((current) => ({ ...current, [source.record!.id]: indexed.id }));
        } catch (caught) {
          if (controller.signal.aborted) return [];
          failures.push(`${name}: ${indexError(caught, text)}`);
        }
      }
      if (sources.length > 25) failures.push(text("25 sources are read at a time. Add the rest next.", "Er worden 25 bronnen per keer gelezen. Voeg daarna de rest toe."));
      if (mountedRef.current) setError(failures.join(" · "));
      return read;
    } finally {
      if (indexingRef.current === controller) indexingRef.current = null;
      if (mountedRef.current) { setBusy(false); setLoadingProjectFileId(""); setProgress(""); }
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };
  /** An indexed document is known by its content; the project file it was read from carries the revision. */
  const standingOf = (documentId: string) => {
    const fileId = Object.keys(projectSourceIds).find((id) => projectSourceIds[id] === documentId);
    return fileId ? standing(fileId) : "";
  };
  const receiveFiles = (files: FileList | null) => indexSources(files ? [...files].map((file) => ({ file })) : []);
  const addProjectFile = async (file: FileRecord) => {
    if (indexingRef.current) return;
    setLoadingProjectFileId(file.id);
    await indexSources([{ record: file }]);
  };

  const availableProjectFiles = projectFiles.filter((file) =>
    file.status === "available"
    && (file.mime_type === "application/pdf" || file.mime_type.startsWith("text/") || /\.(pdf|txt|md)$/i.test(file.original_name)),
  );
  const indexExistingSources = async () => {
    return indexSources(availableProjectFiles.filter((file) => !projectSourceIds[file.id] || !documents.some((document) => document.id === projectSourceIds[file.id])).map((record) => ({ record })));
  };

  const query = mode === "question" ? question : comparison;
  const verify = async () => {
    const sources = documents.length ? documents : await indexExistingSources();
    if (!sources.length) return;
    setVerifiedInput({ documents: sources, query, mode });
    setResults(searchDocuments(sources, query));
  };

  const coverage = useMemo(() => {
    if (mode !== "compare" || !comparison.trim() || !results.length) return 0;
    const terms = searchTerms(comparison);
    if (!terms.length) return 0;
    const evidence = results.map((result) => normalizeEvidence(result.excerpt)).join(" ");
    return Math.round((terms.filter((term) => evidence.includes(term)).length / terms.length) * 100);
  }, [comparison, mode, results]);

  /** Figures with a unit and colour words, compared one by one against the whole pages that matched. */
  const valueChecks = useMemo(() => {
    if (mode !== "compare" || !comparison.trim() || !results.length) return [];
    const pages = results.map((result) => documents.find((document) => document.id === result.documentId)?.pages.find((page) => page.page === result.page)?.text ?? result.excerpt);
    return compareSpecificationValues(comparison, pages.join(" "));
  }, [comparison, documents, mode, results]);
  const differing = valueChecks.filter((check) => check.status === "differs");

  const conclusion = mode === "compare" && differing.length
    ? { tone: "error", title: text("Submitted values differ from the specification", "Aangeleverde waarden wijken af van de specificatie"), copy: text(`${differing.length} value${differing.length === 1 ? "" : "s"} below ${differing.length === 1 ? "does" : "do"} not match the project sources. Human technical verification remains required.`, `${differing.length} waarde${differing.length === 1 ? "" : "n"} hieronder ${differing.length === 1 ? "komt" : "komen"} niet overeen met de projectbronnen. Menselijke technische verificatie blijft vereist.`) }
    : mode === "compare"
    ? coverage >= 60
      ? { tone: "success", title: text("Relevant requirements found", "Relevante eisen gevonden"), copy: text(`${coverage}% of the submitted specification terms occur in the selected project sources. Human technical verification remains required.`, `${coverage}% van de termen uit de aangeleverde specificatie komt terug in de geselecteerde projectbronnen. Menselijke technische verificatie blijft vereist.`) }
      : results.length
        ? { tone: "warning", title: text("Partial evidence", "Gedeeltelijk bewijs"), copy: text(`Only ${coverage}% source coverage was found. Treat this as insufficient until a supervisor checks the full documents.`, `Er is slechts ${coverage}% brondekking gevonden. Behandel dit als onvoldoende totdat een supervisor de volledige documenten heeft gecontroleerd.`) }
        : { tone: "error", title: text("Insufficient evidence", "Onvoldoende bewijs"), copy: text("No supporting project passage was found.", "Er is geen ondersteunende projectpassage gevonden.") }
    : results.length
      ? { tone: "success", title: text("Source passages found", "Bronpassages gevonden"), copy: text("Rapid Verify found the most relevant passages. Read the cited pages before making a technical decision.", "Rapid Verify heeft de relevantste passages gevonden. Lees de genoemde pagina's voordat een technisch besluit wordt genomen.") }
      : { tone: "error", title: text("Insufficient evidence", "Onvoldoende bewijs"), copy: text("No matching passage was found in the documents that were read.", "Er is geen overeenkomende passage gevonden in de gelezen documenten.") };

  return (
    <>
      <header className="secondary-header rapid-verify-header ui-page-header">
        <div>
          <h2>{text("Search project documents", "Zoeken in projectdocumenten")}</h2>
        </div>
        {canAddSources ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => fileInputRef.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="spin" size={16} /> : <Upload size={16} />}
          {text("Add sources", "Bronnen toevoegen")}
        </button> : null}
        <input ref={fileInputRef} className="visually-hidden" aria-hidden="true" tabIndex={-1} type="file" accept=".pdf,.txt,.md,text/plain,application/pdf" multiple onChange={(event) => void receiveFiles(event.currentTarget.files)} />
      </header>

      <p className="rapid-safety-note">{text("What has been read stays until you refresh the page.", "Wat gelezen is, blijft staan tot je de pagina ververst.")}</p>
      {progress ? <p role="status">{progress}</p> : null}
      {error ? <div className="operation-alert error"><AlertTriangle size={17} /> {error}</div> : null}

      <section className="rapid-verify-layout">
        <div className="rapid-source-panel">
          <div className="rapid-panel-heading">
            <span><BookOpenCheck size={19} /></span>
            <div><strong>{text("Project sources", "Projectbronnen")}</strong><small>{indexedPages.length === 1 ? text("1 page read", "1 pagina gelezen") : text(`${indexedPages.length} pages read`, `${indexedPages.length} pagina's gelezen`)}</small></div>
          </div>
          {availableProjectFiles.length ? (
            <div className="rapid-project-library">
              <span>{text("In Project Documents", "In Projectdocumenten")}</span>
              <button className="rapid-index-all" type="button" disabled={busy || availableProjectFiles.every((file) => documents.some((document) => document.id === projectSourceIds[file.id]))} onClick={() => void indexExistingSources()}><BookOpenCheck size={14} /><span><strong>{text("Use existing sources", "Gebruik bestaande bronnen")}</strong><small>{text("PDFs and text files, whatever their status", "Pdf's en tekstbestanden, ongeacht hun status")}</small></span></button>
              {revisionQuery.isError ? <LoadError message={text("Revision and status could not be loaded.", "Revisie en status konden niet worden geladen.")} retry={() => void revisionQuery.refetch()} /> : null}
              {(showAllFiles ? availableProjectFiles : availableProjectFiles.slice(0, 8)).map((file) => {
                const indexed = documents.some((document) => document.id === projectSourceIds[file.id]);
                return <button className={indexed ? "indexed" : ""} type="button" disabled={indexed || busy} onClick={() => void addProjectFile(file)} key={file.id}><FileText size={14} /><span><strong>{file.original_name}</strong><small>{[standing(file.id), indexed ? text("Read", "Gelezen") : text("Use as source", "Gebruik als bron")].filter(Boolean).join(" · ")}</small></span>{loadingProjectFileId === file.id ? <Loader2 className="spin" size={13} /> : indexed ? <CheckCircle2 size={13} /> : <Plus size={13} />}</button>;
              })}
              {!showAllFiles && availableProjectFiles.length > 8 ? <button type="button" onClick={() => setShowAllFiles(true)}><FileText size={14} /><span><strong>{text(`Show ${availableProjectFiles.length - 8} more`, `Nog ${availableProjectFiles.length - 8} tonen`)}</strong></span><Plus size={13} /></button> : null}
            </div>
          ) : null}
          <div className="rapid-source-list">
            {documents.length === 0 ? <p>{text("No documents read yet.", "Nog geen documenten gelezen.")}</p> : null}
            {documents.map((document) => (
              <article key={document.id}>
                <span><FileText size={16} /></span>
                <div><strong>{document.name}</strong><small>{document.pages.length} {document.pages.length === 1 ? text("page", "pagina") : text("pages", "pagina's")}</small></div>
                <button type="button" disabled={busy} aria-label={text(`Remove ${document.name}`, `Verwijder ${document.name}`)} onClick={() => setDocuments((current) => current.filter((item) => item.id !== document.id))}><X size={14} /></button>
              </article>
            ))}
          </div>
        </div>

        <div className="rapid-query-panel">
          <SectionNav
            className="rapid-mode-tabs"
            label={text("Verification mode", "Verificatiemodus")}
            items={[
              { id: "question", label: text("Ask project documents", "Vraag projectdocumenten"), icon: <ShieldQuestion size={18} />, selected: mode === "question", onSelect: () => { setMode("question"); setResults([]); setVerifiedInput(null); } },
              { id: "compare", label: text("Compare specification", "Vergelijk specificatie"), icon: <FileSearch size={18} />, selected: mode === "compare", onSelect: () => { setMode("compare"); setResults([]); setVerifiedInput(null); } },
            ]}
          />

          {mode === "question" ? (
            <label className="rapid-query-field">
              <span>{text("Question", "Vraag")}</span>
              <textarea rows={5} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={text("Example: Which concrete strength is prescribed for the ground-floor shear wall?", "Voorbeeld: Welke betonsterkte is voorgeschreven voor de schijfwand op de begane grond?")} />
              <DictateButton onText={(transcript) => setQuestion((current) => appendDictation(current, transcript))} />
            </label>
          ) : (
            <label className="rapid-query-field">
              <span>{text("Specification to verify", "Te verifiëren specificatie")}</span>
              <textarea rows={7} value={comparison} onChange={(event) => setComparison(event.target.value)} />
              <DictateButton onText={(transcript) => setComparison((current) => appendDictation(current, transcript))} />
            </label>
          )}

          {documents.length ? null : <p className="form-helper">{availableProjectFiles.length
            ? text("The first search reads the project documents. This can take a minute.", "De eerste keer worden de projectdocumenten gelezen. Dat kan een minuut duren.")
            : canAddSources ? text("No documents to search yet. Add a PDF or text file.", "Nog geen documenten om in te zoeken. Voeg een pdf of tekstbestand toe.")
            : text("No documents to search yet.", "Nog geen documenten om in te zoeken.")}</p>}
          <button className="ui-button ui-button--primary ui-button--md rapid-run-button" type="button" disabled={busy || !(documents.length || availableProjectFiles.length) || !query.trim()} onClick={() => void verify()}>
            {busy ? <Loader2 className="spin" size={16} /> : <Search size={16} />} {mode === "question" ? text("Find answer in sources", "Vind antwoord in bronnen") : text("Verify against sources", "Toets aan bronnen")}
          </button>

          {searched ? (
            <section className={`rapid-conclusion ${conclusion.tone}`}>
              {conclusion.tone === "success" ? <CheckCircle2 size={21} /> : <AlertTriangle size={21} />}
              <div><strong>{conclusion.title}</strong><p>{conclusion.copy}</p></div>
            </section>
          ) : null}

          {searched && valueChecks.length ? (
            <section className="rapid-value-checks" aria-label={text("Values compared", "Vergeleken waarden")}>
              <h2>{text("Values compared", "Vergeleken waarden")}</h2>
              <ul>
                {valueChecks.map((check) => (
                  <li key={`${check.kind}:${check.submitted}`} data-status={check.status}>
                    <strong>{check.submitted}</strong>
                    <span>{check.status === "matches"
                      ? text("matches the sources", "komt overeen met de bronnen")
                      : check.status === "differs"
                        ? text(`differs: the sources give ${check.prescribed.join(", ")}`, `wijkt af: de bronnen noemen ${check.prescribed.join(", ")}`)
                        : text("not found in the matched pages", "niet gevonden op de gevonden pagina's")}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <div className="rapid-results">
            {results.map((result) => (
              <article key={`${result.documentId}:${result.page}`}>
                <header><span>{[result.document, standingOf(result.documentId), `${text("page", "pagina")} ${result.page}`].filter(Boolean).join(" · ")}</span><button type="button" onClick={() => { void copyText(result.excerpt).catch(() => setError(text("Copy failed. Select the passage and copy manually.", "Kopiëren mislukt. Selecteer de passage en kopieer handmatig."))); }} aria-label={text("Copy passage", "Kopieer passage")}><Copy size={14} /></button></header>
                <p>{result.excerpt}</p>
              </article>
            ))}
          </div>
          <p className="rapid-safety-note"><AlertTriangle size={14} /> {text("Rapid Verify retrieves evidence; it does not replace approval by the responsible engineer or supervisor.", "Rapid Verify zoekt bewijs; het vervangt geen goedkeuring door de verantwoordelijke engineer of supervisor.")}</p>
        </div>
      </section>
    </>
  );
}

/**
 * Rapid Verify as the client's Word 10 describes it: the source search of the project documents, and the
 * spec compliance check of a submittal against the bestek.
 */
export function RapidVerifyHome({ projectFiles = [], client, projectId, buildingId, currentUserName, only, records = [], openedCheckId = "" }: {
  /** One of the two tools on its own (the Rapid Verify section menu has an entry for each); without it both show behind a switch. */
  only?: "sources" | "compliance";
  projectFiles?: FileRecord[];
  client: SupabaseClient;
  projectId: string;
  buildingId: string;
  currentUserName: string;
  /** V5-10: the Materials Delivery and Inspection records a compliance check can be about. */
  records?: ComplianceRecord[];
  /** The stored check Actions sent the user to. */
  openedCheckId?: string;
}) {
  const { text } = useLanguage();
  const canVerify = useProjectPermissions().can("findings.verify");
  const [chosen, setView] = useState<"sources" | "compliance">("sources");
  const view = only ?? chosen;
  return (
    <div className="rapid-verify-home">
      {only ? null : <div className="rapid-verify-switch" role="tablist" aria-label={text("Rapid Verify", "Rapid Verify")}>
        <button className={`ui-button ui-button--${view === "sources" ? "secondary" : "quiet"} ui-button--md`} type="button" role="tab" aria-selected={view === "sources"} onClick={() => setView("sources")}><Search size={15} aria-hidden="true" /> {text("Search project documents", "Zoeken in projectdocumenten")}</button>
        <button className={`ui-button ui-button--${view === "compliance" ? "secondary" : "quiet"} ui-button--md`} type="button" role="tab" aria-selected={view === "compliance"} onClick={() => setView("compliance")}><ClipboardCheck size={15} aria-hidden="true" /> {text("Start spec compliance check", "Bestekcontrole starten")}</button>
      </div>}
      {view === "sources"
        ? <RapidVerifyWorkspace projectId={projectId} projectFiles={projectFiles} client={client} />
        : <SpecComplianceCheck client={client} projectId={projectId} projectFiles={projectFiles} records={records} buildingId={buildingId} currentUserName={currentUserName} canVerify={canVerify} openedCheckId={openedCheckId} />}
    </div>
  );
}
