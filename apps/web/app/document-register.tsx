"use client";

import { AlertTriangle, ChevronDown, Download, Eraser, Eye, FileUp, Filter, Paperclip, Link2, Loader2, Plus, Search, X, ClipboardCheck, Grid3x3, Pencil, Save, Trash2, Unlink } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { askConfirm } from "@/app/ask-dialog";
import { DocumentWindow } from "@/app/document-preview";
import { LoadError } from "@/app/load-error";
import { PortalSharePanel } from "@/app/portal-share-panel";
import { useLanguage } from "@/lib/i18n";
import { pageAll } from "@/lib/supabase/page-all.mjs";
import { useBackToClose } from "@/lib/navigation/app-history";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { RegisterExportButtons } from "@/app/register-export-buttons";
import { downloadProjectFile, uploadProjectFile } from "@/lib/storage/gateway";
import {
  awaitsReview,
  documentFoldersFor,
  documentStatuses,
  documentTypes,
  filterRegister,
  registerTable,
  registerRows,
  reviewerStatuses,
  revisionStanding,
  sortRegister,
  statusesNeedingReason,
  statusMeta,
  suggestNextRevision,
  uploaderStatuses,
} from "@/lib/documents/document-register.mjs";
import { saveSpecConfiguration, type OperationSnapshot } from "@/lib/supabase/operations";
import { MoreActions } from "./forms/more-actions";
import { projectList, type SpecConfiguration } from "@/lib/forms/spec-forms";
import { settingsKey } from "@/lib/forms/spec-configuration";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import { parseGridLabels, type DrawingGrid } from "@/lib/forms/drawing-grid.mjs";
import { userFacingError } from "@/lib/user-facing-error";

type Party = { id: string; name: string; type: string };
type Building = { id: string; name: string };
type DocumentRow = {
  id: string; project_id: string; document_number: string | null; title: string; folder_code: string; discipline: string | null;
  document_type: string | null; originator_party_id: string | null; originator_name: string | null; building_ids: string[]; level_node_id?: string | null;
  drawing_grid?: DrawingGrid | null;
  work_package: string | null; current_revision_id: string | null; latest_revision_id?: string | null; created_at: string; updated_at: string;
};
type RevisionRow = {
  id: string; document_id: string; revision: string; file_id: string; review_status: string; issue_date: string | null;
  transmittal_ref: string | null; notes: string | null; uploaded_by: string; uploaded_at: string; reviewed_by: string | null;
  reviewed_at: string | null; review_comment: string | null; superseded_by: string | null; superseded_at: string | null;
};
type RegisterRow = { document: DocumentRow; current: RevisionRow | null; latest: RevisionRow | null; pending: RevisionRow | null; history: RevisionRow[]; fileName?: string };

const toneClass: Record<string, string> = {
  red: "ui-status-badge ui-status-badge--red",
  amber: "ui-status-badge ui-status-badge--amber",
  green: "ui-status-badge ui-status-badge--green",
  blue: "ui-status-badge ui-status-badge--blue",
  neutral: "ui-status-badge portal-badge-neutral",
};

/** The folder entry for documents whose folder code is no longer in the project's list. */
const otherFolders = "?";

/** Two refusals of the register name what to do; the rest is described by its category. */
function registerError(error: unknown, text: (english: string, dutch: string) => string) {
  const message = String((error as { message?: unknown } | null)?.message ?? "");
  if (message.startsWith("This revision already exists")) return text("This revision mark already exists. Enter the next one.", "Deze revisie bestaat al. Vul de volgende in.");
  if (message.startsWith("A superseded revision keeps its status")) return text("The status of a superseded revision cannot be changed.", "De status van een vervangen revisie kan niet worden gewijzigd.");
  return userFacingError(error, text);
}

function StatusBadge({ status, language }: { status: string; language: "en" | "nl" }) {
  const meta = statusMeta(status);
  return <span className={toneClass[meta.tone] ?? toneClass.neutral}>{language === "nl" ? meta.nl : meta.en}</span>;
}

function day(value: string | null | undefined, locale: string) {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "America/Paramaribo" });
}

async function loadRegister(client: SupabaseClient, projectId: string) {
  const [documents, revisions, people, files] = await Promise.all([
    // F11: paged past the API's 1,000-row response cap, in a stable order.
    pageAll((from: number, to: number) => client.from("project_documents").select("*").eq("project_id", projectId).order("folder_code").order("id").range(from, to), 50000),
    pageAll((from: number, to: number) => client.from("project_document_revisions").select("*").eq("project_id", projectId).order("uploaded_at", { ascending: false }).order("id").range(from, to), 100000),
    client.rpc("list_project_people", { p_project_id: projectId }),
    pageAll((from: number, to: number) => client.from("project_document_revisions").select("file_id,files(original_name)").eq("project_id", projectId).order("id").range(from, to), 100000),
  ]);
  if (documents.error) throw documents.error;
  if (revisions.error) throw revisions.error;
  const names = new Map<string, string>(((people.data ?? []) as Array<{ user_id: string; display_name: string }>).map((person) => [person.user_id, person.display_name]));
  const fileNames = new Map<string, string>();
  for (const row of (files.data ?? []) as Array<{ file_id: string; files: { original_name: string } | { original_name: string }[] | null }>) {
    const file = Array.isArray(row.files) ? row.files[0] : row.files;
    if (file?.original_name) fileNames.set(row.file_id, file.original_name);
  }
  return { documents: (documents.data ?? []) as DocumentRow[], revisions: (revisions.data ?? []) as RevisionRow[], names, fileNames };
}

/**
 * Project Documents, requirements section 4: the controlled register. One record per document,
 * revisions that are never overwritten, a review status only a reviewer changes, superseded
 * revisions marked, links to the records that use them, and the register as a search, a filter
 * and an export.
 */
export function DocumentRegister({
  initialDocumentId,
  client,
  projectId,
  projectName,
  buildings,
  parties,
  data,
  defaultBuildingId,
  otherAdditions,
}: {
  initialDocumentId?: string;
  client: SupabaseClient;
  projectId: string;
  projectName: string;
  buildings: Building[];
  parties: Party[];
  data: OperationSnapshot;
  defaultBuildingId: string;
  /** The other ways to add something, for the "More actions" menu. */
  otherAdditions?: ReactNode;
}) {
  const { language, locale, text } = useLanguage();
  const permissions = useProjectPermissions();
  const queryClient = useQueryClient();
  const canManage = permissions.can("documents.manage");
  const canReview = permissions.can("documents.review");
  const folders = documentFoldersFor((data.settings as { spec_configuration?: { document_folders?: unknown } } | null)?.spec_configuration?.document_folders) as Array<{ code: string; en: string; nl: string }>;
  const [folder, setFolder] = useState("");
  const [search, setSearch] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [status, setStatus] = useState("");
  const [originator, setOriginator] = useState("");
  const [revision, setRevision] = useState("");
  const [building, setBuilding] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [toReview, setToReview] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortKey, setSortKey] = useState("number");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [openId, setOpenId] = useState<string | null>(initialDocumentId || null);
  const [creating, setCreating] = useState(false);
  const [allFolders, setAllFolders] = useState(false);
  const [saved, setSaved] = useState("");
  const queryKey = ["document-register", projectId];
  const query = useQuery({ queryKey, queryFn: () => loadRegister(client, projectId) });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey });
    // Rapid Verify gets selectable files from the shared project snapshot.
    void queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] });
    // Drawings and the forms take from this list which revision is replaced or withdrawn.
    void queryClient.invalidateQueries({ queryKey: ["spec-document-revisions", projectId] });
  };

  const rows = useMemo(() => {
    const base = registerRows(query.data?.documents ?? [], query.data?.revisions ?? []) as RegisterRow[];
    return base.map((row) => ({ ...row, fileName: row.current ? query.data?.fileNames.get(row.current.file_id) : undefined }));
  }, [query.data]);
  const knownFolder = (code: string) => folders.some((item) => item.code === code);
  const strayRows = rows.filter((row) => !knownFolder(row.document.folder_code));
  const inFolder = folder === otherFolders ? strayRows : rows;
  const filtered = sortRegister(filterRegister(inFolder, { folder: folder === otherFolders ? "" : folder, search, discipline, status, originator, building, revision, from, to, toReview }), sortKey, direction) as RegisterRow[];
  const waiting = rows.filter(awaitsReview).length;
  const configuration = (data.settings as { spec_configuration?: SpecConfiguration } | null)?.spec_configuration;
  const disciplineOptions = useMemo(() => projectList("disciplines", configuration).map((option) => option.value), [configuration]);
  // The filter offers the project's list and any older value still in use, so no document drops out of it.
  const disciplines = [...disciplineOptions, ...([...new Set(rows.map((row) => row.document.discipline).filter(Boolean))] as string[]).filter((item) => !disciplineOptions.includes(item)).sort()];
  const revisions = [...new Set(rows.flatMap((row) => [row.current?.revision, row.pending?.revision]).filter(Boolean))].sort() as string[];
  const partyName = (id: string | null) => parties.find((party) => party.id === id)?.name ?? "";
  const buildingName = (id: string) => buildings.find((item) => item.id === id)?.name ?? "";
  const folderName = (code: string) => {
    if (code === otherFolders) return text("Other folders", "Overige mappen");
    const item = folders.find((entry) => entry.code === code);
    return item ? `${item.code} ${language === "nl" ? item.nl : item.en}` : code;
  };
  const originators = [...new Map(rows.map((row) => [row.document.originator_party_id ?? row.document.originator_name ?? "", row.document.originator_party_id ? partyName(row.document.originator_party_id) : row.document.originator_name ?? ""])).entries()].filter(([key]) => key);
  const openRow = rows.find((row) => row.document.id === openId) ?? null;

  const filtersActive = [discipline, status, originator, building, revision, from, to].filter(Boolean).length;
  const narrowed = filtersActive > 0 || toReview || Boolean(folder) || Boolean(search);
  const clearFilters = () => { setFolder(""); setSearch(""); setDiscipline(""); setStatus(""); setOriginator(""); setBuilding(""); setRevision(""); setFrom(""); setTo(""); setToReview(false); };
  const clearButton = <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={clearFilters}><Eraser size={15} aria-hidden="true" /> {text("Clear filters", "Wis filters")}</button>;
  const exportFilters = [
    folder && folderName(folder),
    toReview && text("To review", "Te beoordelen"),
    discipline && specLabel(discipline, language),
    status && statusMeta(status)[language],
    originator && originators.find(([id]) => id === originator)?.[1],
    building && buildingName(building),
    revision && `${text("Revision", "Revisie")} ${revision}`,
    from && `≥ ${from}`,
    to && `≤ ${to}`,
    search && `“${search}”`,
  ].filter(Boolean).join(" · ") || text("none", "geen");
  const exportReport = () => ({
    title: `${projectName} · ${text("Document register", "Documentregister")}`,
    metadata: [
      `${text("Generated", "Gegenereerd")}: ${new Date().toLocaleString(locale, { timeZone: "America/Paramaribo" })}`,
      `${text("Data cut-off", "Peildatum")}: ${new Date(query.dataUpdatedAt).toLocaleString(locale, { timeZone: "America/Paramaribo" })}`,
      `${text("Filters", "Filters")}: ${exportFilters}`,
    ],
    ...registerTable(filtered, { language, folders, buildingName, partyName, disciplineName: (value: string) => specLabel(value, language) }),
  });

  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.document.folder_code, (counts.get(row.document.folder_code) ?? 0) + 1);
  const shownFolders = allFolders ? folders : folders.filter((item) => counts.get(item.code) || item.code === folder);

  return (
    <section className="document-register" aria-label={text("Document register", "Documentregister")}>
      <div className="document-register-layout">
        <nav className="document-folders" aria-label={text("Folders", "Mappen")}>
          <button type="button" className={folder === "" ? "active" : ""} aria-current={folder === "" ? "true" : undefined} onClick={() => setFolder("")}>
            <span>{text("All folders", "Alle mappen")}</span><b>{rows.length}</b>
          </button>
          {shownFolders.map((item) => (
            <button key={item.code} type="button" className={folder === item.code ? "active" : ""} aria-current={folder === item.code ? "true" : undefined} onClick={() => setFolder(item.code)}>
              <span><small>{item.code}</small> {language === "nl" ? item.nl : item.en}</span><b>{counts.get(item.code) ?? 0}</b>
            </button>
          ))}
          {strayRows.length ? (
            <button type="button" className={folder === otherFolders ? "active" : ""} aria-current={folder === otherFolders ? "true" : undefined} onClick={() => setFolder(otherFolders)}>
              <span>{folderName(otherFolders)}</span><b>{strayRows.length}</b>
            </button>
          ) : null}
          {shownFolders.length < folders.length ? <button type="button" className="document-folders-all" onClick={() => setAllFolders(true)}><ChevronDown size={15} aria-hidden="true" /> {text(`Show all folders (${folders.length})`, `Toon alle mappen (${folders.length})`)}</button> : null}
        </nav>
        <div className="document-register-main">
          <div className="document-register-toolbar">
            <label className="document-register-search"><Search size={15} /><span className="sr-only">{text("Search the register", "Doorzoek het register")}</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text("Number, title, keyword or file name", "Nummer, titel, trefwoord of bestandsnaam")} />
            </label>
            <button className={`ui-button ui-button--secondary ui-button--md workspace-filter-toggle${filtersOpen ? " active" : ""}`} type="button" aria-expanded={filtersOpen} aria-controls="document-register-filters" onClick={() => setFiltersOpen((open) => !open)}>
              <Filter size={15} /> {text("Filters", "Filters")}
              {filtersActive ? <b>{filtersActive}</b> : null}
            </button>
            <div className="document-register-actions">
              <MoreActions>
                {otherAdditions}
                <small className="more-actions-caption">{text("Save this list", "Deze lijst bewaren")}</small>
                <div className="download-group">
                  <RegisterExportButtons getReport={exportReport} filename={`${projectName.replace(/[^a-z0-9]+/gi, "-")}-document-register`} disabled={query.isError || query.isLoading || !filtered.length} />
                </div>
              </MoreActions>
              {canManage ? <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => { setSaved(""); setCreating(true); }}><Plus size={15} /> {text("Register document", "Document registreren")}</button> : null}
            </div>
          </div>
          {(canReview && (waiting || toReview)) || (narrowed && filtered.length) ? (
            <div className="document-register-state">
              {canReview && (waiting || toReview) ? (
                <button className={`ui-button ui-button--secondary ui-button--md${toReview ? " active" : ""}`} type="button" aria-pressed={toReview} onClick={() => { setToReview(!toReview); if (!toReview) setFolder(""); }}>
                  <ClipboardCheck size={15} aria-hidden="true" /> {text("To review", "Te beoordelen")} ({waiting})
                </button>
              ) : null}
              {narrowed && filtered.length ? clearButton : null}
            </div>
          ) : null}
          <div className="document-register-filters" id="document-register-filters" hidden={!filtersOpen}>
            <label className="form-field"><span>{text("Discipline", "Discipline")}</span><select value={discipline} onChange={(event) => setDiscipline(event.target.value)}><option value="">{text("All", "Alle")}</option>{disciplines.map((item) => <option key={item} value={item}>{specLabel(item, language)}</option>)}</select></label>
            <label className="form-field"><span>{text("Status", "Status")}</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">{text("All", "Alle")}</option>{documentStatuses.map((item) => <option key={item.id} value={item.id}>{item[language]}</option>)}</select></label>
            <label className="form-field"><span>{text("Originator", "Opsteller")}</span><select value={originator} onChange={(event) => setOriginator(event.target.value)}><option value="">{text("All", "Alle")}</option>{originators.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
            <label className="form-field"><span>{text("Building", "Gebouw")}</span><select value={building} onChange={(event) => setBuilding(event.target.value)}><option value="">{text("All", "Alle")}</option>{buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="form-field"><span>{text("Revision", "Revisie")}</span><select value={revision} onChange={(event) => setRevision(event.target.value)}><option value="">{text("All", "Alle")}</option>{revisions.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
            <label className="form-field"><span>{text("Received from", "Ontvangen vanaf")}</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
            <label className="form-field"><span>{text("Received through", "Ontvangen tot en met")}</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
            <label className="form-field"><span>{text("Sort", "Sorteren")}</span>
              <select value={`${sortKey}:${direction}`} onChange={(event) => { const [key, dir] = event.target.value.split(":"); setSortKey(key); setDirection(dir as "asc" | "desc"); }}>
                <option value="number:asc">{text("Number", "Nummer")}</option>
                <option value="title:asc">{text("Title", "Titel")}</option>
                <option value="received:desc">{text("Newest received", "Laatst ontvangen")}</option>
                <option value="received:asc">{text("Oldest received", "Eerst ontvangen")}</option>
                <option value="revision:desc">{text("Revision", "Revisie")}</option>
                <option value="status:asc">{text("Status", "Status")}</option>
              </select>
            </label>
          </div>
          {saved ? <p className="portal-note" role="status">{saved}</p> : null}
          {query.isLoading ? <p className="portal-loading"><Loader2 className="spin" size={15} /> {text("Loading…", "Laden…")}</p> : query.isError ? (
            <LoadError message={text("The register could not be loaded.", "Het register kon niet worden geladen.")} retry={() => void query.refetch()} />
          ) : filtered.length ? (
            <div className="portal-table-wrap">
              <table className="portal-table document-register-table">
                <thead><tr>
                  <th>{text("Number", "Nummer")}</th><th>{text("Title", "Titel")}</th><th>{text("Folder", "Map")}</th><th>{text("Discipline", "Discipline")}</th>
                  <th>{text("Rev.", "Rev.")}</th><th>{text("Status", "Status")}</th><th>{text("Received", "Ontvangen")}</th>
                </tr></thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.document.id}>
                      <td>{row.document.document_number ?? "–"}</td>
                      <td><button className="portal-link" type="button" onClick={() => setOpenId(row.document.id)}>{row.document.title}</button>
                        <small className="portal-cell-meta">{row.document.originator_party_id ? partyName(row.document.originator_party_id) : row.document.originator_name ?? ""}{row.history.length > 1 ? ` · ${row.history.length} ${text("revisions", "revisies")}` : ""}</small></td>
                      <td>{folderName(row.document.folder_code)}</td>
                      <td>{specLabel(row.document.discipline ?? "", language)}</td>
                      <td>{row.current?.revision ?? ""}{row.pending ? <small className="portal-cell-meta">{text(`rev ${row.pending.revision} ${statusMeta(row.pending.review_status).en.toLowerCase()}`, `rev ${row.pending.revision} ${statusMeta(row.pending.review_status).nl.toLowerCase()}`)}</small> : null}</td>
                      <td>{row.current ? <StatusBadge status={row.current.review_status} language={language} /> : null}</td>
                      <td>{day(row.current?.uploaded_at, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : rows.length ? <div className="record-list-empty">{text("No document matches these filters.", "Geen document voldoet aan deze filters.")} {clearButton}</div> : <div className="record-list-empty">{text("No documents yet. The official drawings, contracts and other documents come here.", "Nog geen documenten. Hier komen de officiële tekeningen, contracten en andere documenten.")}</div>}
        </div>
      </div>
      {creating ? (
        <RegisterDocumentDialog client={client} projectId={projectId} folders={folders} parties={parties} buildings={buildings} levels={drawingLevels(data, buildings)} defaultFolder={folder && folder !== otherFolders ? folder : "01"}
          defaultBuildingId={defaultBuildingId} numberPattern={(data.settings as { spec_configuration?: { document_number_pattern?: string } } | null)?.spec_configuration?.document_number_pattern} disciplineOptions={disciplineOptions}
          existingNumbers={rows.map((row) => row.document.document_number ?? "").filter(Boolean)} close={() => setCreating(false)}
          done={(title, folderCode) => { setCreating(false); setSaved(text(`${title} registered in ${folderName(folderCode)}.`, `${title} geregistreerd in ${folderName(folderCode)}.`)); refresh(); }} />
      ) : null}
      {openRow ? (
        <DocumentDetail client={client} projectId={projectId} row={openRow} names={query.data?.names ?? new Map()} fileNames={query.data?.fileNames ?? new Map()}
          folderName={folderName} partyName={partyName} buildingName={buildingName} parties={parties} data={data} defaultBuildingId={defaultBuildingId} disciplineOptions={disciplineOptions} folders={folders}
          close={() => setOpenId(null)} changed={refresh} />
      ) : null}
    </section>
  );
}

/**
 * The project's configured discipline list (Management → Workflows & lists → Project disciplines).
 * A value that is not on the list (a free-text discipline from before the list existed, or one
 * the project has since retired) stays selectable and is marked, so editing a document never
 * silently rewrites its discipline.
 */
function DisciplineSelect({ value, options, onChange }: { value: string; options: string[]; onChange: (value: string) => void }) {
  const { text, language } = useLanguage();
  const older = value && !options.includes(value);
  return (
    <label className="form-field" data-document-field="discipline"><span>{text("Discipline", "Discipline")}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{text("None", "Geen")}</option>
        {older ? <option value={value}>{specLabel(value, language)} · {text("older value, not on the project list", "oudere waarde, niet op de projectlijst")}</option> : null}
        {options.map((item) => <option key={item} value={item}>{specLabel(item, language)}</option>)}
      </select>
    </label>
  );
}

type DrawingLevel = { id: string; building_id: string; label: string };

/** The floors of the project's Location Register, as a drawing's level (Form Steps & Location L1). */
function drawingLevels(data: OperationSnapshot, buildings: Array<{ id: string; name: string }>): DrawingLevel[] {
  const names = new Map(buildings.map((building) => [building.id, building.name]));
  return (data.locationNodes ?? [])
    .filter((node) => node.node_type === "floor" && node.status !== "archived")
    .map((node) => ({ id: node.id, building_id: node.building_id, label: `${names.get(node.building_id) ? `${names.get(node.building_id)} · ` : ""}${node.code} ${node.name}`.trim() }));
}

/** Every way out asks first when something was filled in, and none works while it is being sent. */
function useAskBeforeClose(filled: boolean, busy: boolean, close: () => void) {
  const { text } = useLanguage();
  const tryClose = async () => {
    if (busy) return false;
    if (filled && !await askConfirm({ title: text("Close without saving?", "Sluiten zonder opslaan?"), action: text("Close", "Sluiten"), danger: true })) return false;
    close();
    return true;
  };
  // The back button has already left this dialog's history entry; staying open needs a new one.
  const [backArmed, setBackArmed] = useState(true);
  useBackToClose(backArmed, () => {
    setBackArmed(false);
    void tryClose().then((closed) => { if (!closed) setBackArmed(true); });
  });
  return tryClose;
}

function RegisterDocumentDialog({ client, projectId, folders, parties, buildings, levels, defaultFolder, defaultBuildingId, numberPattern, existingNumbers, disciplineOptions, close, done }: {
  client: SupabaseClient; projectId: string; folders: Array<{ code: string; en: string; nl: string }>; parties: Party[]; buildings: Building[]; levels: DrawingLevel[];
  defaultFolder: string; defaultBuildingId: string; numberPattern?: string; existingNumbers: string[]; disciplineOptions: string[]; close: () => void; done: (title: string, folderCode: string) => void;
}) {
  const { language, text } = useLanguage();
  const permissions = useProjectPermissions();
  const statuses = permissions.can("documents.review") ? [...uploaderStatuses, ...reviewerStatuses.filter((id: string) => id !== "withdrawn")] : uploaderStatuses;
  const [form, setForm] = useState({ number: "", title: "", folder: defaultFolder, discipline: "", type: "drawing", originatorParty: "", originatorName: "", workPackage: "", revision: "A", status: "submitted", issueDate: "", transmittal: "", notes: "" });
  const [selectedBuildings, setSelectedBuildings] = useState<string[]>(defaultBuildingId ? [defaultBuildingId] : []);
  // V5-03 · Form Steps & Location L1/L3: a drawing names the level it shows, so a form takes building and level from it.
  const [level, setLevel] = useState("");
  const levelChoices = levels.filter((item) => !selectedBuildings.length || selectedBuildings.includes(item.building_id));
  const [file, setFile] = useState<File | null>(null);
  /** Registered already, only its level still failed: trying again must not register it a second time. */
  const [registeredId, setRegisteredId] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tryClose = useAskBeforeClose(Boolean(file || form.number.trim() || form.title.trim() || form.notes.trim()), busy, close);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async () => {
    if (!file) { setError(text("Choose the document file.", "Kies het documentbestand.")); return; }
    if (form.title.trim().length < 2) { setError(text("Add a title.", "Voeg een titel toe.")); return; }
    if (numberPattern && form.number.trim()) {
      // A broken pattern refuses nothing.
      const follows = (number: string) => { try { return new RegExp(numberPattern ?? "").test(number); } catch { return true; } };
      if (!follows(form.number.trim())) {
        const example = existingNumbers.find(follows);
        setError(text("The number does not follow the numbering of this project.", "Het nummer volgt de nummering van dit project niet.")
          + (example ? text(` Example: ${example}.`, ` Voorbeeld: ${example}.`) : ""));
        return;
      }
    }
    setBusy(true); setError("");
    try {
      const register = async () => {
        const uploaded = await uploadProjectFile(client, { projectId, buildingId: selectedBuildings[0] ?? defaultBuildingId, category: form.type === "drawing" ? "drawing" : "document", file, onProgress: setProgress });
        const result = await client.rpc("register_project_document", {
          p_project_id: projectId, p_document_number: form.number, p_title: form.title, p_folder_code: form.folder, p_discipline: form.discipline,
          p_document_type: form.type, p_originator_party_id: form.originatorParty || null, p_originator_name: form.originatorParty ? null : form.originatorName,
          p_building_ids: selectedBuildings, p_work_package: form.workPackage, p_revision: form.revision, p_review_status: form.status,
          p_issue_date: form.issueDate || null, p_transmittal_ref: form.transmittal, p_notes: form.notes, p_file_id: uploaded.fileId,
        });
        if (result.error) throw result.error;
        setRegisteredId(String(result.data));
        return String(result.data);
      };
      const documentId = registeredId || await register();
      if (form.type === "drawing" && level && levelChoices.some((item) => item.id === level)) {
        const levelResult = await client.rpc("set_document_level", { p_document_id: documentId, p_level_node_id: level });
        if (levelResult.error) throw levelResult.error;
      }
      done(form.title.trim(), form.folder);
    } catch (caught) {
      setError(registerError(caught, text));
    } finally {
      setBusy(false); setProgress(null);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) void tryClose(); }}>
      <aside className="modal portal-detail" role="dialog" aria-modal="true" aria-label={text("Register document", "Document registreren")}>
        <div className="portal-detail-head"><h2>{text("Register document", "Document registreren")}</h2><button className="icon-button" type="button" aria-label={text("Close", "Sluiten")} disabled={busy} onClick={() => void tryClose()}><X size={18} /></button></div>
        <div className="form-grid form-grid-2">
          <label className="form-field"><span>{text("Document number", "Documentnummer")}</span><input value={form.number} maxLength={80} onChange={set("number")} /></label>
          <label className="form-field"><span>{text("Title (required)", "Titel (verplicht)")}</span><input value={form.title} maxLength={240} onChange={set("title")} /></label>
          <label className="form-field"><span>{text("Folder", "Map")}</span><select value={form.folder} onChange={set("folder")}>{folders.map((item) => <option key={item.code} value={item.code}>{item.code} {language === "nl" ? item.nl : item.en}</option>)}</select></label>
          <label className="form-field"><span>{text("Document type", "Documenttype")}</span><select value={form.type} onChange={set("type")}>{documentTypes.map((item) => <option key={item.id} value={item.id}>{item[language]}</option>)}</select></label>
          <DisciplineSelect value={form.discipline} options={disciplineOptions} onChange={(value) => setForm((current) => ({ ...current, discipline: value }))} />
          <label className="form-field"><span>{text("Originator / contractor", "Opsteller / aannemer")}</span>
            <select value={form.originatorParty} onChange={set("originatorParty")}><option value="">{text("Other (type below)", "Anders (hieronder typen)")}</option>{parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}</select>
          </label>
          {form.originatorParty ? null : <label className="form-field"><span>{text("Originator name", "Naam opsteller")}</span><input value={form.originatorName} maxLength={180} onChange={set("originatorName")} /></label>}
          <label className="form-field"><span>{text("Revision (as on the document)", "Revisie (zoals op het document)")}</span><input value={form.revision} maxLength={20} onChange={set("revision")} /></label>
          <label className="form-field"><span>{text("Status", "Status")}</span><select value={form.status} onChange={set("status")}>{statuses.map((id: string) => <option key={id} value={id}>{statusMeta(id)[language]}</option>)}</select></label>
          <label className="form-field"><span>{text("Issue date", "Datum document")}</span><input type="date" value={form.issueDate} onChange={set("issueDate")} /></label>
          <label className="form-field"><span>{text("Transmittal", "Verzendbrief")}</span><input value={form.transmittal} maxLength={80} onChange={set("transmittal")} /></label>
          <label className="form-field"><span>{text("Work package", "Werkpakket")}</span><input value={form.workPackage} maxLength={120} onChange={set("workPackage")} /></label>
        </div>
        {buildings.length > 1 ? (
          <fieldset className="portal-file-choice"><legend>{text("Buildings / locations", "Gebouwen / locaties")}</legend>
            {buildings.map((item) => <label key={item.id} className="portal-check"><input type="checkbox" checked={selectedBuildings.includes(item.id)} onChange={(event) => setSelectedBuildings((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /><span>{item.name}</span></label>)}
          </fieldset>
        ) : null}
        {form.type === "drawing" ? (
          <label className="form-field" data-document-field="level"><span>{text("Level / floor (drawing)", "Niveau / verdieping (tekening)")}</span>
            <select value={level} onChange={(event) => setLevel(event.target.value)}>
              <option value="">{levelChoices.length ? text("Not one level", "Geen enkel niveau") : text("No floors in the Location Register yet", "Nog geen verdiepingen in het locatieregister")}</option>
              {levelChoices.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
        ) : null}
        <label className="form-field"><span>{text("Notes", "Notities")}</span><textarea rows={2} maxLength={2000} value={form.notes} onChange={set("notes")} /></label>
        <label className="form-field"><span>{text("File", "Bestand")}</span><input type="file" accept=".pdf,.dwg,.doc,.docx,.xls,.xlsx,.csv,.txt,image/png,image/jpeg,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
        {progress !== null ? <p role="status">{text("Uploading", "Uploaden")} {progress}%</p> : null}
        <p className="portal-note">{text("An uploaded drawing is not approved for construction until a reviewer sets that status.", "Een geüploade tekening is pas vrijgegeven voor uitvoering als een beoordelaar die status zet.")}</p>
        {error ? <p className="field-warning" role="alert">{error}</p> : null}
        <div className="portal-response-actions">
          <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void tryClose()}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
          <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void submit()}>{busy ? <Loader2 className="spin" size={15} /> : <FileUp size={15} />} {text("Register", "Registreren")}</button>
        </div>
      </aside>
    </div>
  );
}

function DocumentDetail({ client, projectId, row, names, fileNames, folderName, partyName, buildingName, parties, data, defaultBuildingId, disciplineOptions, folders, close, changed }: {
  client: SupabaseClient; projectId: string; row: RegisterRow; names: Map<string, string>; fileNames: Map<string, string>;
  folderName: (code: string) => string; partyName: (id: string | null) => string; buildingName: (id: string) => string; parties: Party[];
  data: OperationSnapshot; defaultBuildingId: string; disciplineOptions: string[]; folders: Array<{ code: string; en: string; nl: string }>; close: () => void; changed: () => void;
}) {
  const { language, locale, text } = useLanguage();
  const permissions = useProjectPermissions();
  // V5-03: the level a drawing shows (Form Steps & Location L1/L3), set by who may change the register.
  const canSetLevel = permissions.can("documents.manage");
  const setDrawingLevel = async (levelId: string) => {
    const result = await client.rpc("set_document_level", { p_document_id: row.document.id, p_level_node_id: levelId || null });
    if (result.error) { setNotice(""); setError(registerError(result.error, text)); return; }
    setError(""); setNotice(text("Saved.", "Opgeslagen."));
    changed();
  };
  const canManage = permissions.can("documents.manage");
  const canReview = permissions.can("documents.review");
  const [mode, setMode] = useState<"" | "revision" | "status" | "link" | "details" | "grid">("");
  // G03 · Form Steps & Location L3: the drawing's grid, so a pin fills the exact location ("Grid C/4").
  const storedGrid = row.document.drawing_grid ?? null;
  const percent = (value: number | undefined, fallback: number) => String(Math.round((value ?? fallback) * 1000) / 10);
  const [grid, setGrid] = useState({
    columns: storedGrid?.columns.join(", ") ?? "", rows: storedGrid?.rows.join(", ") ?? "",
    left: percent(storedGrid?.left, 0), top: percent(storedGrid?.top, 0), right: percent(storedGrid?.right, 1), bottom: percent(storedGrid?.bottom, 1),
  });
  const saveGrid = async (clear = false) => {
    const columns = parseGridLabels(grid.columns);
    const rows = parseGridLabels(grid.rows);
    if (!clear && (!columns.length || !rows.length)) { setError(text("Give the column and the row labels, e.g. A-H and 1-12.", "Geef de kolom- en rijlabels, bv. A-H en 1-12.")); return; }
    const bound = (value: string) => Math.min(1, Math.max(0, Number(value.replace(",", ".")) / 100));
    setBusy(true); setError(""); setNotice("");
    const result = await client.rpc("set_document_grid", { p_document_id: row.document.id, p_grid: clear ? null : { columns, rows, left: bound(grid.left), top: bound(grid.top), right: bound(grid.right), bottom: bound(grid.bottom) } });
    setBusy(false);
    if (result.error) { setError(registerError(result.error, text)); return; }
    setMode("");
    setNotice(text("Saved.", "Opgeslagen."));
    changed();
  };
  const [details, setDetails] = useState({ number: row.document.document_number ?? "", title: row.document.title, folder: row.document.folder_code, discipline: row.document.discipline ?? "", type: row.document.document_type ?? "drawing", originatorParty: row.document.originator_party_id ?? "", originatorName: row.document.originator_name ?? "", workPackage: row.document.work_package ?? "" });
  const [revision, setRevision] = useState(suggestNextRevision((row.latest ?? row.current)?.revision));
  // Review applies to the newer revision awaiting review; otherwise to the current one.
  const reviewTarget = row.pending ?? row.current;
  const [revisionStatus, setRevisionStatus] = useState("submitted");
  const [issueDate, setIssueDate] = useState("");
  const [transmittal, setTransmittal] = useState("");
  const [notes, setNotes] = useState("");
  const [newStatus, setNewStatus] = useState("");
  const [comment, setComment] = useState("");
  const [linkRecord, setLinkRecord] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revisionFile, setRevisionFile] = useState<File | null>(null);
  // A chosen revision is only sent with the button below it, so closing may not drop it without a question.
  const tryClose = useAskBeforeClose(Boolean(revisionFile || (mode === "revision" && notes.trim()) || (mode === "status" && comment.trim())), busy, close);
  const [preview, setPreview] = useState<{ fileId: string; title: string } | null>(null);
  const openFile = (fileId: string) => setPreview({ fileId, title: fileNames.get(fileId) ?? row.document.title });
  const fileInput = useRef<HTMLInputElement | null>(null);
  const eventsQuery = useQuery({
    queryKey: ["document-events", row.document.id],
    queryFn: async () => {
      const [events, links] = await Promise.all([
        client.from("project_document_events").select("*").eq("document_id", row.document.id).order("sequence", { ascending: false }).limit(500),
        client.from("project_document_links").select("*").eq("document_id", row.document.id).limit(500),
      ]);
      if (events.error) throw events.error;
      if (links.error) throw links.error;
      return { events: events.data ?? [], links: links.data ?? [] };
    },
    // Records link themselves to a revision when they are saved (F11): read the links afresh on open.
    refetchOnMount: "always",
  });
  const refreshAll = () => { changed(); void eventsQuery.refetch(); };
  const historyState = eventsQuery.isLoading ? <p className="portal-loading"><Loader2 className="spin" size={15} /> {text("Loading…", "Laden…")}</p>
    : eventsQuery.isError ? <LoadError message={text("The history and links could not be loaded.", "De historie en koppelingen konden niet worden geladen.")} retry={() => void eventsQuery.refetch()} /> : null;
  const run = async (operation: () => Promise<void>, success = text("Saved.", "Opgeslagen.")) => {
    setBusy(true); setError(""); setNotice("");
    try { await operation(); setMode(""); setComment(""); setNotice(success); refreshAll(); }
    catch (caught) { setError(registerError(caught, text)); }
    finally { setBusy(false); setProgress(null); }
  };
  const uploadRevision = (file: File) => run(async () => {
    if (!revision.trim()) throw new Error(text("Enter the revision mark.", "Vul de revisie in."));
    // Refused before the upload: a file without a revision would stand between the drawings as a valid one.
    if (row.history.some((item) => item.revision.toLowerCase() === revision.trim().toLowerCase())) throw new Error("This revision already exists");
    const uploaded = await uploadProjectFile(client, { projectId, buildingId: row.document.building_ids[0] ?? defaultBuildingId, category: row.document.document_type === "drawing" ? "drawing" : "document", file, onProgress: setProgress });
    const result = await client.rpc("add_project_document_revision", { p_document_id: row.document.id, p_revision: revision.trim(), p_file_id: uploaded.fileId, p_review_status: revisionStatus, p_issue_date: issueDate || null, p_transmittal_ref: transmittal, p_notes: notes });
    if (result.error) throw result.error;
    setRevisionFile(null);
    // The next revision has its own date, transmittal and notes.
    setIssueDate(""); setTransmittal(""); setNotes("");
    setRevision(suggestNextRevision(revision.trim()));
  }, ["submitted", "under_review"].includes(revisionStatus) ? text(`Revision ${revision.trim()} uploaded. It waits for review.`, `Revisie ${revision.trim()} geüpload. Deze wacht op beoordeling.`) : undefined);
  const saveDetails = () => run(async () => {
    if (details.title.trim().length < 2) throw new Error(text("Add a title.", "Voeg een titel toe."));
    const result = await client.rpc("update_project_document", {
      p_document_id: row.document.id, p_document_number: details.number, p_title: details.title, p_folder_code: details.folder, p_discipline: details.discipline,
      p_document_type: details.type, p_originator_party_id: details.originatorParty || null, p_originator_name: details.originatorParty ? null : details.originatorName,
      p_building_ids: row.document.building_ids, p_work_package: details.workPackage,
    });
    if (result.error) throw result.error;
  });
  const setStatus = () => run(async () => {
    if (!reviewTarget) return;
    if (!newStatus) throw new Error(text("Choose the new status.", "Kies de nieuwe status."));
    if (statusesNeedingReason.includes(newStatus) && comment.trim().length < 3) throw new Error(text("A reason is required.", "Een reden is verplicht."));
    const result = await client.rpc("set_project_document_revision_status", { p_revision_id: reviewTarget.id, p_status: newStatus, p_comment: comment });
    if (result.error) throw result.error;
    setNewStatus("");
  });
  const recordOptions = [
    ...data.findings.map((item) => ({ key: `finding:${item.id}`, type: "finding", id: item.id, code: item.finding_number, title: item.title })),
    ...data.inspections.map((item) => ({ key: `inspection:${item.id}`, type: "inspection", id: item.id, code: item.inspection_number, title: item.title })),
    ...data.registerEntries.map((item) => ({ key: `register_entry:${item.id}`, type: "register_entry", id: item.id, code: item.entry_number, title: item.title })),
  ];
  const link = (unlink: boolean, target?: { record_type: string; record_id: string; record_code: string | null }) => run(async () => {
    const option = target ? { type: target.record_type, id: target.record_id, code: target.record_code ?? "" } : recordOptions.find((item) => item.key === linkRecord);
    if (!option) throw new Error(text("Choose a record.", "Kies een registratie."));
    const result = await client.rpc("link_project_document", { p_document_id: row.document.id, p_record_type: option.type, p_record_id: option.id, p_record_code: option.code, p_unlink: unlink });
    if (result.error) throw result.error;
  });
  const reviewChoices = reviewerStatuses as string[];
  const eventLabel = (action: string) => ({
    register: text("Registered", "Geregistreerd"), revision: text("New revision", "Nieuwe revisie"), status: text("Status changed", "Status gewijzigd"),
    supersede: text("Superseded", "Vervangen"), reinstate: text("Reinstated", "Hersteld"), update: text("Details changed", "Gegevens gewijzigd"), link: text("Linked", "Gekoppeld"), unlink: text("Unlinked", "Ontkoppeld"), share: text("Shared", "Gedeeld"),
  } as Record<string, string>)[action] ?? action;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) void tryClose(); }}>
      <aside className="modal portal-detail document-detail" role="dialog" aria-modal="true" aria-label={row.document.title}>
        <div className="portal-detail-head">
          <div><span className="record-number">{row.document.document_number ?? text("No number", "Geen nummer")} · {folderName(row.document.folder_code)}</span><h2>{row.document.title}</h2></div>
          <button className="icon-button" type="button" aria-label={text("Close", "Sluiten")} disabled={busy} onClick={() => void tryClose()}><X size={18} /></button>
        </div>
        {row.current ? (
          <div className={`document-current${row.current.review_status === "superseded" || row.current.review_status === "withdrawn" ? " document-current--stale" : ""}`}>
            <div>
              <small>{text("Current revision", "Actuele revisie")}</small>
              <strong>{row.current.revision}</strong>
              <StatusBadge status={row.current.review_status} language={language} />
              <small>{fileNames.get(row.current.file_id) ?? ""}{row.current.issue_date ? ` · ${day(row.current.issue_date, locale)}` : ""}{row.current.transmittal_ref ? ` · ${row.current.transmittal_ref}` : ""}</small>
            </div>
            <div className="document-current-actions">
              <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => openFile(row.current!.file_id)}><Eye size={14} /> {text("Open", "Openen")}</button>
              <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => void downloadProjectFile(client, row.current!.file_id, fileNames.get(row.current!.file_id) ?? "document").catch((caught) => setError(userFacingError(caught, text)))}><Download size={14} /> {text("Download", "Downloaden")}</button>
            </div>
          </div>
        ) : null}
        {row.current && !["for_construction", "approved", "approved_with_comments"].includes(row.current.review_status) ? (
          <p className="portal-note"><AlertTriangle size={14} /> {text("This revision is not issued for construction.", "Deze revisie is niet vrijgegeven voor uitvoering.")}</p>
        ) : null}
        {row.pending ? (
          <div className="document-current document-pending" data-pending-revision={row.pending.revision}>
            <div>
              <small>{text("Newer revision, not yet current", "Nieuwere revisie, nog niet actueel")}</small>
              <strong>{row.pending.revision}</strong>
              <StatusBadge status={row.pending.review_status} language={language} />
              <small>{fileNames.get(row.pending.file_id) ?? ""}{row.pending.issue_date ? ` · ${day(row.pending.issue_date, locale)}` : ""}{row.pending.transmittal_ref ? ` · ${row.pending.transmittal_ref}` : ""}</small>
            </div>
            <div className="document-current-actions">
              <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => openFile(row.pending!.file_id)}><Eye size={14} /> {text("Open", "Openen")}</button>
            </div>
          </div>
        ) : null}
        <dl className="portal-facts">
          <div><dt>{text("Discipline", "Discipline")}</dt><dd>{specLabel(row.document.discipline ?? "–", language)}</dd></div>
          <div><dt>{text("Type", "Type")}</dt><dd>{documentTypes.find((item) => item.id === row.document.document_type)?.[language] ?? row.document.document_type ?? "–"}</dd></div>
          <div><dt>{text("Originator", "Opsteller")}</dt><dd>{row.document.originator_party_id ? partyName(row.document.originator_party_id) : row.document.originator_name ?? "–"}</dd></div>
          <div><dt>{text("Buildings", "Gebouwen")}</dt><dd>{row.document.building_ids.map(buildingName).filter(Boolean).join(", ") || "–"}</dd></div>
          {row.document.document_type === "drawing" ? <div><dt>{text("Level / floor", "Niveau / verdieping")}</dt><dd>
            {canSetLevel ? (
              <select aria-label={text("Level / floor of this drawing", "Niveau / verdieping van deze tekening")} value={row.document.level_node_id ?? ""} onChange={(event) => void setDrawingLevel(event.target.value)}>
                <option value="">{text("Not one level", "Geen enkel niveau")}</option>
                {drawingLevels(data, []).filter((item) => !row.document.building_ids.length || row.document.building_ids.includes(item.building_id)).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            ) : (drawingLevels(data, []).find((item) => item.id === row.document.level_node_id)?.label ?? "–")}
          </dd></div> : null}
          {row.document.document_type === "drawing" ? <div data-document-grid><dt>{text("Grid", "Stramien")}</dt><dd>{storedGrid ? `${storedGrid.columns[0]}-${storedGrid.columns[storedGrid.columns.length - 1]} / ${storedGrid.rows[0]}-${storedGrid.rows[storedGrid.rows.length - 1]}` : text("None: a pin does not fill the exact location", "Geen: een pin vult de exacte locatie niet")}</dd></div> : null}
          {row.document.work_package ? <div><dt>{text("Work package", "Werkpakket")}</dt><dd>{row.document.work_package}</dd></div> : null}
        </dl>

        <div className="portal-steps">
          {canManage ? <button className="ui-button ui-button--sm ui-button--secondary" type="button" aria-pressed={mode === "revision"} onClick={() => setMode(mode === "revision" ? "" : "revision")}><FileUp size={14} /> {text("Upload new revision", "Nieuwe revisie uploaden")}</button> : null}
          {canReview && reviewTarget && !reviewTarget.superseded_at ? <button className="ui-button ui-button--sm ui-button--secondary" type="button" aria-pressed={mode === "status"} onClick={() => setMode(mode === "status" ? "" : "status")}><ClipboardCheck size={15} aria-hidden="true" /> {text("Review status", "Beoordelingsstatus")}</button> : null}
          {canManage ? (
            <MoreActions>
              <button className="ui-button ui-button--md ui-button--secondary" type="button" aria-pressed={mode === "details"} onClick={() => setMode(mode === "details" ? "" : "details")}><Pencil size={15} aria-hidden="true" /> {text("Edit details", "Gegevens wijzigen")}</button>
              {row.document.document_type === "drawing" ? <button className="ui-button ui-button--md ui-button--secondary" type="button" aria-pressed={mode === "grid"} onClick={() => setMode(mode === "grid" ? "" : "grid")}><Grid3x3 size={15} aria-hidden="true" /> {text("Drawing grid", "Stramien tekening")}</button> : null}
              <button className="ui-button ui-button--md ui-button--secondary" type="button" aria-pressed={mode === "link"} onClick={() => setMode(mode === "link" ? "" : "link")}><Link2 size={14} /> {text("Link a record", "Registratie koppelen")}</button>
            </MoreActions>
          ) : permissions.can("records.edit") ? <button className="ui-button ui-button--sm ui-button--secondary" type="button" aria-pressed={mode === "link"} onClick={() => setMode(mode === "link" ? "" : "link")}><Link2 size={14} /> {text("Link a record", "Registratie koppelen")}</button> : null}
        </div>
        {mode === "revision" ? (
          <div className="portal-response-form">
            <div className="form-grid form-grid-2">
              <label className="form-field"><span>{text("Revision mark", "Revisie")}</span><input value={revision} maxLength={20} onChange={(event) => setRevision(event.target.value)} /></label>
              <label className="form-field"><span>{text("Status", "Status")}</span><select value={revisionStatus} onChange={(event) => setRevisionStatus(event.target.value)}>{(canReview ? [...uploaderStatuses, ...reviewerStatuses.filter((id: string) => id !== "withdrawn")] : uploaderStatuses).map((id: string) => <option key={id} value={id}>{statusMeta(id)[language]}</option>)}</select></label>
              <label className="form-field"><span>{text("Issue date", "Datum document")}</span><input type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></label>
              <label className="form-field"><span>{text("Transmittal", "Verzendbrief")}</span><input value={transmittal} maxLength={80} onChange={(event) => setTransmittal(event.target.value)} /></label>
            </div>
            <label className="form-field"><span>{text("What changed", "Wat is gewijzigd")}</span><textarea rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
            <input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,.dwg,.doc,.docx,.xls,.xlsx,.csv,.txt,image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) setRevisionFile(file); event.target.value = ""; }} />
            <p className="portal-note">{text("The current revision stays in use until a reviewer approves the new one; it is then marked superseded and kept in the history.", "De actuele revisie blijft geldig tot een beoordelaar de nieuwe goedkeurt; daarna wordt die als vervangen gemarkeerd en blijft in de historie.")}</p>
            <div className="portal-response-actions">
              {progress !== null ? <span role="status">{text("Uploading", "Uploaden")} {progress}%</span> : null}
              {revisionFile && progress === null ? <span data-revision-file>{revisionFile.name}</span> : null}
              <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => fileInput.current?.click()}><Paperclip size={15} aria-hidden="true" /> {text("Choose file", "Bestand kiezen")}</button>
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !revisionFile} onClick={() => { if (revisionFile) void uploadRevision(revisionFile); }}>{busy ? <Loader2 className="spin" size={15} /> : <FileUp size={15} />} {text(`Upload revision ${revision.trim()}`, `Revisie ${revision.trim()} uploaden`)}</button>
            </div>
          </div>
        ) : null}
        {mode === "details" ? (
          <div className="portal-response-form" data-document-edit>
            <div className="form-grid form-grid-2">
              <label className="form-field"><span>{text("Document number", "Documentnummer")}</span><input value={details.number} maxLength={80} onChange={(event) => setDetails({ ...details, number: event.target.value })} /></label>
              <label className="form-field"><span>{text("Title (required)", "Titel (verplicht)")}</span><input value={details.title} maxLength={240} onChange={(event) => setDetails({ ...details, title: event.target.value })} /></label>
              <label className="form-field"><span>{text("Folder", "Map")}</span><select value={details.folder} onChange={(event) => setDetails({ ...details, folder: event.target.value })}>{folders.map((item) => <option key={item.code} value={item.code}>{item.code} {language === "nl" ? item.nl : item.en}</option>)}</select></label>
              <label className="form-field"><span>{text("Document type", "Documenttype")}</span><select value={details.type} onChange={(event) => setDetails({ ...details, type: event.target.value })}>{documentTypes.map((item) => <option key={item.id} value={item.id}>{item[language]}</option>)}</select></label>
              <DisciplineSelect value={details.discipline} options={disciplineOptions} onChange={(value) => setDetails({ ...details, discipline: value })} />
              <label className="form-field"><span>{text("Originator / contractor", "Opsteller / aannemer")}</span>
                <select value={details.originatorParty} onChange={(event) => setDetails({ ...details, originatorParty: event.target.value })}><option value="">{text("Other (type below)", "Anders (hieronder typen)")}</option>{parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}</select>
              </label>
              {details.originatorParty ? null : <label className="form-field"><span>{text("Originator name", "Naam opsteller")}</span><input value={details.originatorName} maxLength={180} onChange={(event) => setDetails({ ...details, originatorName: event.target.value })} /></label>}
              <label className="form-field"><span>{text("Work package", "Werkpakket")}</span><input value={details.workPackage} maxLength={120} onChange={(event) => setDetails({ ...details, workPackage: event.target.value })} /></label>
            </div>
            <p className="portal-note">{text("Changing the details does not change the revisions or their status. The change is kept in the document history.", "Wijzigen van de gegevens verandert de revisies en hun status niet. De wijziging blijft in de documenthistorie.")}</p>
            <div className="portal-response-actions"><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void saveDetails()}>{busy ? <Loader2 className="spin" size={15} /> : <Save size={15} aria-hidden="true" />} {text("Save details", "Gegevens opslaan")}</button></div>
          </div>
        ) : null}
        {mode === "grid" ? (
          <div className="portal-response-form" data-document-grid-edit>
            <div className="form-grid form-grid-2">
              <label className="form-field"><span>{text("Column labels (left to right)", "Kolomlabels (links naar rechts)")}</span><input value={grid.columns} maxLength={400} placeholder="A-H" onChange={(event) => setGrid({ ...grid, columns: event.target.value })} /></label>
              <label className="form-field"><span>{text("Row labels (top to bottom)", "Rijlabels (boven naar beneden)")}</span><input value={grid.rows} maxLength={400} placeholder="1-12" onChange={(event) => setGrid({ ...grid, rows: event.target.value })} /></label>
              <label className="form-field"><span>{text("Grid starts from the left (% of page width)", "Stramien begint vanaf links (% paginabreedte)")}</span><input inputMode="decimal" value={grid.left} onChange={(event) => setGrid({ ...grid, left: event.target.value })} /></label>
              <label className="form-field"><span>{text("Grid ends at (% of page width)", "Stramien eindigt op (% paginabreedte)")}</span><input inputMode="decimal" value={grid.right} onChange={(event) => setGrid({ ...grid, right: event.target.value })} /></label>
              <label className="form-field"><span>{text("Grid starts from the top (% of page height)", "Stramien begint vanaf boven (% paginahoogte)")}</span><input inputMode="decimal" value={grid.top} onChange={(event) => setGrid({ ...grid, top: event.target.value })} /></label>
              <label className="form-field"><span>{text("Grid ends at (% of page height)", "Stramien eindigt op (% paginahoogte)")}</span><input inputMode="decimal" value={grid.bottom} onChange={(event) => setGrid({ ...grid, bottom: event.target.value })} /></label>
            </div>
            <p className="portal-note">{text("A pin or an area placed on this drawing then fills the exact location, e.g. Grid C/4. Labels: a range (A-H, 1-12) or a list (A, B, C).", "Een pin of gebied op deze tekening vult dan de exacte locatie, bv. Stramien C/4. Labels: een reeks (A-H, 1-12) of een lijst (A, B, C).")}</p>
            <div className="portal-response-actions">
              {storedGrid ? <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={busy} onClick={() => void saveGrid(true)}><Trash2 size={15} aria-hidden="true" /> {text("Remove grid", "Stramien verwijderen")}</button> : null}
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void saveGrid()}>{busy ? <Loader2 className="spin" size={15} /> : <Save size={15} aria-hidden="true" />} {text("Save grid", "Stramien opslaan")}</button>
            </div>
          </div>
        ) : null}
        {mode === "status" ? (
          <div className="portal-response-form">
            <label className="form-field"><span>{text("New status for revision", "Nieuwe status voor revisie")} {reviewTarget?.revision}</span>
              <select value={newStatus} onChange={(event) => setNewStatus(event.target.value)}><option value="">{text("Choose…", "Kies…")}</option>{reviewChoices.map((id) => <option key={id} value={id}>{statusMeta(id)[language]}</option>)}</select>
            </label>
            <label className="form-field"><span>{statusesNeedingReason.includes(newStatus) ? text("Reason (required)", "Reden (verplicht)") : text("Review comment", "Opmerking bij de beoordeling")}</span><textarea rows={2} value={comment} onChange={(event) => setComment(event.target.value)} /></label>
            <div className="portal-response-actions"><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void setStatus()}>{busy ? <Loader2 className="spin" size={15} /> : <Save size={15} aria-hidden="true" />} {text("Save status", "Status opslaan")}</button></div>
          </div>
        ) : null}
        {mode === "link" ? (
          <div className="portal-response-form">
            <label className="form-field"><span>{text("Record", "Registratie")}</span>
              <select value={linkRecord} onChange={(event) => setLinkRecord(event.target.value)}><option value="">{text("Choose…", "Kies…")}</option>{recordOptions.map((item) => <option key={item.key} value={item.key}>{item.code} · {item.title}</option>)}</select>
            </label>
            <div className="portal-response-actions"><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !linkRecord} onClick={() => void link(false)}><Link2 size={15} /> {text("Link", "Koppelen")}</button></div>
          </div>
        ) : null}
        {error ? <p className="field-warning" role="alert">{error}</p> : null}
        {notice ? <p className="portal-note" role="status">{notice}</p> : null}

        <section className="portal-detail-section">
          <h3>{text("Revision history", "Revisiehistorie")}</h3>
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{text("Rev.", "Rev.")}</th><th>{text("Status", "Status")}</th><th>{text("Uploaded", "Geüpload")}</th><th>{text("Review", "Beoordeling")}</th><th>{text("File", "Bestand")}</th></tr></thead>
              <tbody>
                {row.history.map((item) => (
                  <tr key={item.id} className={item.id === row.document.current_revision_id ? "portal-current" : ""}>
                    <td>{item.revision}{item.id === row.document.current_revision_id ? ` · ${text("current", "actueel")}` : ""}</td>
                    <td><StatusBadge status={item.review_status} language={language} />{item.superseded_by ? <small className="portal-cell-meta">{text("by", "door")} {row.history.find((other) => other.id === item.superseded_by)?.revision ?? ""}</small> : null}</td>
                    <td>{day(item.uploaded_at, locale)}<small className="portal-cell-meta">{names.get(item.uploaded_by) ?? ""}</small></td>
                    <td>{item.reviewed_at ? <>{day(item.reviewed_at, locale)}<small className="portal-cell-meta">{names.get(item.reviewed_by ?? "") ?? ""}{item.review_comment ? ` · ${item.review_comment}` : ""}</small></> : "–"}</td>
                    <td><button className="ui-button ui-button--quiet ui-button--sm" type="button" onClick={() => void downloadProjectFile(client, item.file_id, fileNames.get(item.file_id) ?? `revision-${item.revision}`).catch((caught) => setError(userFacingError(caught, text)))}><Download size={14} /> <span className="sr-only">{text("Download revision", "Revisie downloaden")} {item.revision}</span></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="portal-detail-section">
          <h3>{text("Related records", "Gerelateerde registraties")}</h3>
          {historyState ?? (eventsQuery.data?.links.length ? (
            <ul className="portal-files">
              {eventsQuery.data.links.map((item) => (
                <li key={String(item.id)}><span>{String(item.record_code ?? item.record_type)}</span>
                  {(() => {
                    // F11: the exact revision the record was written against, and whether it is still the one to use.
                    const pinned = item.revision_id ? row.history.find((revision) => revision.id === item.revision_id) : null;
                    if (!pinned) return null;
                    const standing = revisionStanding(pinned.id, [row.document], row.history);
                    return <small className={`portal-cell-meta${standing?.stale ? " document-link-stale" : ""}`} data-link-revision={pinned.revision}>
                      {text(`rev ${pinned.revision}`, `rev ${pinned.revision}`)}{standing?.stale ? text(standing.newerApproved ? ` · rev ${standing.newerApproved.revision} approved since` : " · no longer valid", standing.newerApproved ? ` · sindsdien rev ${standing.newerApproved.revision} goedgekeurd` : " · niet meer geldig") : ""}
                    </small>;
                  })()}
                  {canManage ? <button className="ui-button ui-button--quiet ui-button--sm" type="button" onClick={() => void link(true, item as { record_type: string; record_id: string; record_code: string | null })}><Unlink size={15} aria-hidden="true" /> {text("Unlink", "Ontkoppelen")}</button> : null}
                </li>
              ))}
            </ul>
          ) : <p className="record-list-empty">{text("No linked records.", "Geen gekoppelde registraties.")}</p>)}
        </section>

        <PortalSharePanel client={client} projectId={projectId} recordType="document" recordId={row.document.id} recordTitle={row.document.title} parties={parties.map((party) => ({ ...party, party_type: party.type }))} />

        <section className="portal-detail-section">
          <h3>{text("Document history", "Documenthistorie")}</h3>
          {historyState ?? <ol className="portal-timeline">
            {(eventsQuery.data?.events ?? []).map((event) => (
              <li key={String(event.id)}>
                <strong>{eventLabel(String(event.action))}</strong>
                <small>{names.get(String(event.actor_user_id)) ?? ""} · {new Date(String(event.created_at)).toLocaleString(locale, { timeZone: "America/Paramaribo" })}
                  {event.to_status ? ` · ${event.from_status ? `${statusMeta(String(event.from_status))[language]} → ` : ""}${statusMeta(String(event.to_status))[language]}` : ""}
                  {(event.details as { revision?: string } | null)?.revision ? ` · ${text("rev.", "rev.")} ${(event.details as { revision?: string }).revision}` : ""}</small>
                {event.comment ? <p>{String(event.comment)}</p> : null}
              </li>
            ))}
          </ol>}
        </section>
        {preview ? <DocumentWindow key={preview.fileId} client={client} fileId={preview.fileId} title={preview.title} mimeType={data.files.find((file) => file.id === preview.fileId)?.mime_type} close={() => setPreview(null)} /> : null}
      </aside>
    </div>
  );
}

/**
 * Management → Document settings (requirements 4.1, 4.2 and 13): the project's folders, the
 * numbering convention and the review period. Stored with the project's specification settings.
 */
export function DocumentSettings({ client, projectId, configuration, noteUnsaved }: {
  client: SupabaseClient;
  projectId: string;
  configuration: SpecConfiguration | null | undefined;
  /** Tells the screen around it whether leaving this section loses typed changes. */
  noteUnsaved: (unsaved: boolean) => void;
}) {
  const { text } = useLanguage();
  const permissions = useProjectPermissions();
  const queryClient = useQueryClient();
  const stored = {
    folders: (documentFoldersFor(configuration?.document_folders) as Array<{ code: string; en: string; nl: string }>).map((folder) => ({ ...folder })),
    pattern: configuration?.document_number_pattern ?? "",
    days: String(configuration?.document_review_days ?? 7),
  };
  const [folders, setFolders] = useState(stored.folders);
  const [pattern, setPattern] = useState(stored.pattern);
  const [days, setDays] = useState(stored.days);
  const [savedKey, setSavedKey] = useState(settingsKey(stored));
  const typedKey = settingsKey({ folders, pattern, days });
  const show = (values: typeof stored) => { setFolders(values.folders); setPattern(values.pattern); setDays(values.days); setSavedKey(settingsKey(values)); };
  // The newest settings can arrive after the section opened: show them, unless someone is already typing.
  const [shownKey, setShownKey] = useState(savedKey);
  if (settingsKey(stored) !== shownKey) {
    setShownKey(settingsKey(stored));
    if (typedKey === savedKey) show(stored);
  }
  const unsaved = typedKey !== savedKey;
  useEffect(() => {
    noteUnsaved(unsaved);
    return () => noteUnsaved(false);
  }, [unsaved, noteUnsaved]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const canEdit = permissions.can("project.configure");
  const update = (index: number, key: "code" | "en" | "nl", value: string) => setFolders((current) => current.map((folder, position) => position === index ? { ...folder, [key]: value } : folder));
  const save = async () => {
    setError(""); setMessage("");
    const codes = folders.map((folder) => folder.code.trim());
    if (!codes.length || codes.some((code) => !/^[0-9A-Za-z][0-9A-Za-z_-]{0,15}$/.test(code))) { setError(text("Every folder needs a short code (letters, digits, - or _).", "Elke map heeft een korte code nodig (letters, cijfers, - of _).")); return; }
    if (new Set(codes).size !== codes.length) { setError(text("Folder codes must be unique.", "Mapcodes moeten uniek zijn.")); return; }
    if (pattern.trim()) { try { new RegExp(pattern.trim()); } catch { setError(text("The numbering pattern is not a valid expression.", "Het nummeringspatroon is geen geldige expressie.")); return; } }
    const reviewDays = Number(days);
    if (!Number.isInteger(reviewDays) || reviewDays < 1 || reviewDays > 120) { setError(text("Review period: 1 to 120 days.", "Beoordelingstermijn: 1 tot 120 dagen.")); return; }
    setBusy(true);
    try {
      const tidied = { folders: folders.map((folder) => ({ code: folder.code.trim(), en: folder.en.trim() || folder.code.trim(), nl: folder.nl.trim() || folder.en.trim() || folder.code.trim() })), pattern: pattern.trim(), days: String(reviewDays) };
      await saveSpecConfiguration(client, projectId, {
        document_folders: tidied.folders,
        document_number_pattern: tidied.pattern || undefined,
        document_review_days: reviewDays,
      });
      show(tidied);
      setMessage(text("Document settings saved.", "Documentinstellingen opgeslagen."));
      void queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] });
    } catch (caught) {
      setError(userFacingError(caught, text));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="ui-panel document-settings" aria-label={text("Document settings", "Documentinstellingen")}>
      <div className="ui-panel__heading"><h2>{text("Document settings", "Documentinstellingen")}</h2></div>
      <div className="portal-table-wrap">
        <table className="portal-table">
          <thead><tr><th>{text("Code", "Code")}</th><th>{text("Folder (English)", "Map (Engels)")}</th><th>{text("Folder (Dutch)", "Map (Nederlands)")}</th><th><span className="sr-only">{text("Remove", "Verwijderen")}</span></th></tr></thead>
          <tbody>
            {folders.map((folder, index) => (
              <tr key={index}>
                <td><input aria-label={`${text("Code of folder", "Code van map")} ${index + 1}`} value={folder.code} maxLength={16} disabled={!canEdit} onChange={(event) => update(index, "code", event.target.value)} /></td>
                <td><input aria-label={`${text("English name of folder", "Engelse naam van map")} ${index + 1}`} value={folder.en} maxLength={80} disabled={!canEdit} onChange={(event) => update(index, "en", event.target.value)} /></td>
                <td><input aria-label={`${text("Dutch name of folder", "Nederlandse naam van map")} ${index + 1}`} value={folder.nl} maxLength={80} disabled={!canEdit} onChange={(event) => update(index, "nl", event.target.value)} /></td>
                <td>{canEdit ? <button className="ui-button ui-button--quiet ui-button--sm" type="button" aria-label={`${text("Remove folder", "Map verwijderen")} ${folder.code}`} onClick={() => setFolders((current) => current.filter((_, position) => position !== index))}><X size={14} /></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit ? <div className="portal-steps"><button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => setFolders((current) => [...current, { code: String(current.length).padStart(2, "0"), en: "", nl: "" }])}><Plus size={14} /> {text("Add folder", "Map toevoegen")}</button></div> : null}
      <p className="portal-note">{text("A document keeps the folder code it was registered with. Removing a folder here does not move its documents.", "Een document houdt de mapcode waarmee het is geregistreerd. Een map verwijderen verplaatst de documenten niet.")}</p>
      <div className="form-grid form-grid-2">
        <label className="form-field"><span>{text("Document numbering pattern (regular expression, optional)", "Nummeringspatroon documenten (reguliere expressie, optioneel)")}</span>
          <input value={pattern} disabled={!canEdit} placeholder={"^[A-Z]{1,4}-[0-9]{3}$"} onChange={(event) => setPattern(event.target.value)} />
          <small>{text("Leave empty unless your administrator gave you a pattern.", "Laat leeg tenzij je beheerder een patroon heeft gegeven.")}</small>
        </label>
        <label className="form-field"><span>{text("Review reminder after (days)", "Herinnering beoordeling na (dagen)")}</span>
          <input type="number" min={1} max={120} value={days} disabled={!canEdit} onChange={(event) => setDays(event.target.value)} />
        </label>
      </div>
      <p className="portal-note">{text("Every supervisor may register documents. The lead supervisor, the project manager and the HSE or quality manager may also approve them.", "Elke supervisor mag documenten registreren. De lead supervisor, de projectleider en de HSE- of kwaliteitsmanager mogen ze ook goedkeuren.")}</p>
      {error ? <p className="field-warning" role="alert">{error}</p> : null}
      {message ? <p className="portal-note" role="status">{message}</p> : null}
      {canEdit ? <div className="portal-response-actions">{unsaved ? <span className="settings-unsaved" role="status">{text("Not saved yet", "Nog niet opgeslagen")}</span> : null}<button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void save()}>{busy ? <Loader2 className="spin" size={15} /> : <Save size={15} aria-hidden="true" />} {text("Save document settings", "Documentinstellingen opslaan")}</button></div> : null}
    </section>
  );
}
