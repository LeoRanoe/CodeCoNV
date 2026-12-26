"use client";

import { ArrowLeft, ArrowRight, Search, ChevronDown, ClipboardList, Eraser, Filter, History, Image as ImageIcon, Paperclip, RefreshCw, Table2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FormLogs, type FormLogsView } from "@/app/form-logs";
import { formTabOrder } from "@/lib/forms/record-defaults.mjs";
import { ModuleIcon } from "@/app/forms/module-icon";
import { SectionNav } from "@/app/section-nav";
import { tileName, workspaceFolders } from "@/lib/records/workspace-folders";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import { useLanguage } from "@/lib/i18n";
import { plainWord, type PlainWordKey } from "@/lib/plain-words";
import { buildRecordDirectory, filterRecordDirectory, recordKindTabs, recordRowDay } from "@/lib/records/record-directory.mjs";
import { signoffStatusText, statusText, stepText, typeText } from "@/lib/status-labels";
import type { OperationSnapshot } from "@/lib/supabase/operations";
import { pageAll } from "@/lib/supabase/page-all.mjs";

type DirectoryEntry = { id: string; kind: string; tab: string; code: string; title: string; subtitle: string; date?: string; status?: string; buildingIds?: string[]; subtype?: string; partyId?: string | null; responsible?: string; facets?: { discipline?: string } | null };
/** One row of public.search_project_archive (F04/F11). */
type ArchiveRow = { kind: string; form_type: string; record_id: string; code: string; title: string; status: string; at: string | null; building_ids: string[] | null; total_count: number };
type HistoryRow = { id: string; at: string; source: string; code: string; action: string; actor: string; change?: Array<string | null>; detail: string };

/** What stood on this screen when a record was opened; the shell keeps it, so going back shows the same list. */
export type RecordsView = {
  section: string; query: string; kind: string; folder: string; status: string; building: string; from: string; to: string; historySource: string;
  discipline: string; party: string; responsible: string; linkedAction: string; shown: number; filtersOpen: boolean; openedId: string; logs?: FormLogsView;
};
type OpenRecord = (tab: string, recordId: string, logs?: FormLogsView) => void;

/** Colour says how a record stands; a state that is neither done nor refused has none. */
const doneStatuses = ["closed", "completed", "passed", "approved", "accepted", "signed", "verified"];
const refusedStatuses = ["failed", "rejected", "overdue", "action_required"];

const formKinds = ["ncr", "finding", "inspection", "hse", "register", "workforce", "report", "daily_work", "delay"];
const pageSize = 100;

/** F04: the form-type filter offers each form, register subtype and HSE observation/incident on its own. */
function formTypeOf(entry: DirectoryEntry) {
  if (entry.kind === "register" && entry.subtype) return `register:${entry.subtype}`;
  if (entry.kind === "hse" && entry.subtype) return `hse:${entry.subtype}`;
  return entry.kind;
}

/** Each source is read newest first, `depth` rows deep; "Load older" deepens all four (F04). */
async function loadHistory(client: SupabaseClient, projectId: string, depth: number, codes: Map<string, string>): Promise<{ rows: HistoryRow[]; more: boolean }> {
  const [signoff, portal, documents, verifications, people] = await Promise.all([
    pageAll((from: number, to: number) => client.from("record_signoff_events").select("id,record_kind,record_id,action,actor_name,actor_role,comments,previous_status,new_status,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(from, to), depth),
    pageAll((from: number, to: number) => client.from("portal_events").select("id,share_id,action,actor_name,actor_side,comment,previous_status,resulting_status,created_at,portal_shares(record_code,title)").eq("project_id", projectId).neq("action", "view").order("created_at", { ascending: false }).order("id").range(from, to), depth),
    pageAll((from: number, to: number) => client.from("project_document_events").select("id,document_id,action,actor_user_id,from_status,to_status,comment,created_at,project_documents(document_number,title)").eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(from, to), depth),
    pageAll((from: number, to: number) => client.from("verifications").select("id,record_code,result,comment,verified_by,verified_at").eq("project_id", projectId).order("verified_at", { ascending: false }).order("id").range(from, to), depth),
    client.rpc("list_project_people", { p_project_id: projectId }),
  ]);
  // A source that could not be read is an error, never an empty history.
  const failed = [signoff, portal, documents, verifications].find((result) => result.error);
  if (failed) throw failed.error;
  const names = new Map(((people.data ?? []) as Array<{ user_id: string; display_name: string }>).map((person) => [person.user_id, person.display_name]));
  const one = <T,>(value: T | T[] | null | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;
  const rows: HistoryRow[] = [
    ...((signoff.data ?? []) as Array<Record<string, string | null>>).map((row) => ({
      // F04: the sign-off names the record by its number, not by its kind.
      id: `s:${row.id}`, at: String(row.created_at), source: "signoff", code: codes.get(String(row.record_id)) || String(row.record_kind ?? ""), action: String(row.action ?? ""),
      actor: [row.actor_name, row.actor_role].filter(Boolean).join(" · "), change: row.previous_status && row.new_status ? [row.previous_status, row.new_status] : undefined, detail: row.comments ?? "",
    })),
    ...((portal.data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const share = one(row.portal_shares as { record_code: string | null; title: string } | Array<{ record_code: string | null; title: string }>);
      return {
        id: `p:${row.id}`, at: String(row.created_at), source: "portal", code: share?.record_code ?? share?.title ?? "", action: String(row.action),
        actor: [row.actor_name, row.actor_side].filter(Boolean).join(" · "), change: row.previous_status && row.resulting_status && row.previous_status !== row.resulting_status ? [String(row.previous_status), String(row.resulting_status)] : undefined, detail: String(row.comment ?? ""),
      };
    }),
    ...((documents.data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const document = one(row.project_documents as { document_number: string | null; title: string } | Array<{ document_number: string | null; title: string }>);
      return {
        id: `d:${row.id}`, at: String(row.created_at), source: "document", code: document?.document_number ?? document?.title ?? "", action: String(row.action),
        actor: names.get(String(row.actor_user_id)) ?? "", change: row.from_status || row.to_status ? [row.from_status, row.to_status] as Array<string | null> : undefined, detail: String(row.comment ?? ""),
      };
    }),
    ...((verifications.data ?? []) as Array<Record<string, string | null>>).map((row) => ({
      id: `v:${row.id}`, at: String(row.verified_at), source: "verification", code: String(row.record_code ?? ""), action: String(row.result),
      actor: names.get(String(row.verified_by)) ?? "", detail: String(row.comment ?? ""),
    })),
  ];
  // Each source was read newest first, `depth` rows deep. A source that filled its depth may hold
  // older rows that were not read, so the merged list is complete only down to the newest of those
  // cut-off points; rows older than it wait for "Load older history" (no gaps between sources).
  const cutoffs = [signoff, portal, documents, verifications]
    .map((result, index) => (result.truncated ? rows.filter((row) => row.source === ["signoff", "portal", "document", "verification"][index]).reduce((oldest, row) => (row.at < oldest ? row.at : oldest), "9999") : ""))
    .filter(Boolean);
  const frontier = cutoffs.length ? cutoffs.reduce((newest, at) => (at > newest ? at : newest)) : "";
  return { rows: rows.filter((row) => !frontier || row.at >= frontier).sort((a, b) => b.at.localeCompare(a.at)), more: Boolean(frontier) };
}

/**
 * Records & Photos (requirements section 5 and the menu): the archive of what supervision
 * produced: submitted forms with their filters, the photo library, attachments, and one
 * record history across sign-offs, portal rounds, document revisions and verifications.
 */
export function RecordsArchive({ client, projectId, data, buildings, photoLibrary, attachments, openRecord, initialView = null, keepView }: {
  client: SupabaseClient;
  projectId: string;
  data: OperationSnapshot;
  buildings: Array<{ id: string; name: string }>;
  /** Both open records through the function they are given, so the way back leads here. */
  photoLibrary: (query: string, openRecord: OpenRecord) => ReactNode;
  attachments: (openRecord: OpenRecord) => ReactNode;
  openRecord: (tab: string, recordId: string) => void;
  initialView?: RecordsView | null;
  keepView?: (view: RecordsView) => void;
}) {
  const { language, locale, text } = useLanguage();
  // "Open log" on a Workspace tab leaves the form to open in Form Logs.
  const [requestedLog] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      const form = window.sessionStorage.getItem("codeco.open-form-log") ?? "";
      if (form) window.sessionStorage.removeItem("codeco.open-form-log");
      return form;
    } catch { return ""; }
  });
  const [section, setSection] = useState(requestedLog ? "formlogs" : initialView?.section ?? "forms");
  const [query, setQuery] = useState(initialView?.query ?? "");
  const [kind, setKind] = useState(initialView?.kind ?? "");
  /** The open folder (the same names as the Workspace); empty shows the folders themselves. */
  const [folder, setFolder] = useState(initialView?.folder ?? "");
  const [status, setStatus] = useState(initialView?.status ?? "");
  const [building, setBuilding] = useState(initialView?.building ?? "");
  const [from, setFrom] = useState(initialView?.from ?? "");
  const [to, setTo] = useState(initialView?.to ?? "");
  const [historySource, setHistorySource] = useState(initialView?.historySource ?? "");
  const [discipline, setDiscipline] = useState(initialView?.discipline ?? "");
  const [party, setParty] = useState(initialView?.party ?? "");
  const [responsible, setResponsible] = useState(initialView?.responsible ?? "");
  const [linkedAction, setLinkedAction] = useState(initialView?.linkedAction ?? "");
  const [shown, setShown] = useState(initialView?.shown ?? pageSize);
  const [filtersOpen, setFiltersOpen] = useState(initialView?.filtersOpen ?? false);
  const openFromHere: OpenRecord = (tab, recordId, logs) => {
    openRecord(tab, recordId);
    // Opening leaves this screen and clears what the shell kept, so the view is handed over last.
    keepView?.({ section, query, kind, folder, status, building, from, to, historySource, discipline, party, responsible, linkedAction, shown, filtersOpen, openedId: recordId, logs });
  };
  const [historyDepth, setHistoryDepth] = useState(300);
  const [allFolders, setAllFolders] = useState(false);
  const partiesQuery = useQuery({
    queryKey: ["archive-parties", projectId],
    queryFn: async () => {
      const result = await client.from("parties").select("id,name").eq("project_id", projectId).order("name");
      if (result.error) throw result.error;
      return (result.data ?? []) as Array<{ id: string; name: string }>;
    },
    staleTime: 5 * 60_000,
  });
  const actionSourcesQuery = useQuery({
    queryKey: ["archive-action-sources", projectId],
    queryFn: async () => {
      const result = await pageAll((rangeFrom: number, rangeTo: number) => client.from("actions").select("source_id").eq("project_id", projectId).not("source_id", "is", null).order("id").range(rangeFrom, rangeTo), 50000);
      if (result.error) throw result.error;
      return new Set(((result.data ?? []) as Array<{ source_id: string }>).map((row) => row.source_id));
    },
    enabled: linkedAction !== "",
    staleTime: 60_000,
  });
  const directory = useMemo(() => (buildRecordDirectory({ ...data, buildings }) as DirectoryEntry[]).filter((entry) => formKinds.includes(entry.kind)), [buildings, data]);
  const linkedSources = actionSourcesQuery.data;
  const results = useMemo(() => {
    // F04: no fixed cap; every match is kept and shown a page at a time, newest first.
    const scoped = directory.filter((entry) => (!kind || formTypeOf(entry) === kind || entry.kind === kind)
      && (!party || entry.partyId === party)
      && (!responsible.trim() || String(entry.responsible ?? "").toLowerCase().includes(responsible.trim().toLowerCase()))
      && (!linkedAction || !linkedSources || (linkedAction === "yes") === linkedSources.has(entry.id)));
    const filtered = filterRecordDirectory(scoped, query, { status: status || undefined, buildingIds: building ? [building] : [], dateFrom: from, dateTo: to, discipline: discipline || undefined }, {}, Number.MAX_SAFE_INTEGER) as DirectoryEntry[];
    return query.trim() ? filtered : filtered.slice().sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
  }, [building, directory, discipline, from, kind, linkedAction, linkedSources, party, query, responsible, status, to]);
  // F04/F11: online, Submitted Forms is searched and paged by the database (search_project_archive),
  // so every permitted record is reachable whatever the project's size; offline (or on a database
  // without the function) it filters the cached snapshot above.
  const serverFilters = {
    p_project_id: projectId,
    p_query: query.trim() || null,
    p_kind: kind || null,
    p_status: status || null,
    p_building_id: building || null,
    p_from: from || null,
    p_to: to || null,
    p_discipline: discipline || null,
    p_party_id: party || null,
    p_responsible: responsible.trim() || null,
    p_linked_action: linkedAction ? linkedAction === "yes" : null,
  };
  const online = typeof navigator === "undefined" || navigator.onLine;
  const archiveQuery = useInfiniteQuery({
    queryKey: ["archive-search", serverFilters],
    queryFn: async ({ pageParam }: { pageParam: { at: string | null; id: string } | null }) => {
      const result = await client.rpc("search_project_archive", { ...serverFilters, p_before_at: pageParam?.at ?? null, p_before_id: pageParam?.id ?? null, p_limit: pageSize });
      if (result.error) throw result.error;
      return (result.data ?? []) as ArchiveRow[];
    },
    initialPageParam: null as { at: string | null; id: string } | null,
    getNextPageParam: (last: ArchiveRow[]) => (last.length === pageSize && last[last.length - 1]?.at ? { at: last[last.length - 1].at, id: last[last.length - 1].record_id } : undefined),
    enabled: section === "forms" && online,
    retry: false,
    staleTime: 30_000,
  });
  const fromServer = online && !archiveQuery.isError && Boolean(archiveQuery.data);
  const serverRows: DirectoryEntry[] = useMemo(() => (archiveQuery.data?.pages ?? []).flat().map((row) => ({
    id: row.record_id, kind: row.kind, tab: (recordKindTabs as Record<string, string>)[row.kind] ?? "home", code: row.code, title: row.title, subtitle: "",
    date: row.at ?? undefined, status: row.status, buildingIds: row.building_ids ?? [], subtype: row.form_type.includes(":") ? row.form_type.split(":")[1] : undefined,
  } as DirectoryEntry)), [archiveQuery.data]);
  const serverTotal = Number(archiveQuery.data?.pages[0]?.[0]?.total_count ?? 0);
  const listed = fromServer ? serverRows : results.slice(0, shown);
  const total = fromServer ? serverTotal : results.length;
  // Back from a record: its row stands in view again, once.
  const [returnedTo] = useState(initialView?.openedId ?? "");
  const rowShown = useRef(false);
  const returnedRowListed = section === "forms" && Boolean(returnedTo) && listed.some((entry) => entry.id === returnedTo);
  useEffect(() => {
    if (!returnedRowListed || rowShown.current) return;
    const row = document.getElementById(`archive-${returnedTo}`);
    if (!row) return;
    rowShown.current = true;
    row.scrollIntoView({ block: "center" });
  }, [returnedRowListed, returnedTo]);
  const formTypes = useMemo(() => [...new Set(directory.map(formTypeOf))].sort(), [directory]);
  const disciplines = useMemo(() => [...new Set(directory.map((entry) => entry.facets?.discipline).filter(Boolean))].sort() as string[], [directory]);
  const codes = useMemo(() => new Map(directory.filter((entry) => entry.code).map((entry) => [entry.id, entry.code])), [directory]);
  const statuses = [...new Set(directory.map((entry) => entry.status).filter(Boolean))].sort() as string[];
  const historyQuery = useQuery({ queryKey: ["record-history", projectId, historyDepth], queryFn: () => loadHistory(client, projectId, historyDepth, codes), enabled: section === "history" });
  const history = (historyQuery.data?.rows ?? []).map((row) => ({ ...row, detail: [row.change?.map((status) => signoffStatusText(status, text)).join(" → "), row.detail].filter(Boolean).join(" · ") })).filter((row) => (!historySource || row.source === historySource) && (!query.trim() || `${row.code} ${row.detail} ${row.actor}`.toLowerCase().includes(query.trim().toLowerCase())));
  const kindLabel = (value: string): string => value.startsWith("register:") ? typeText(value.slice(9), text)
    : value === "hse:incident" ? text("HSE incident", "HSE-incident") : value === "hse:observation" ? text("HSE observation", "HSE-observatie") : ({ workforce: text("Workforce", "Workforce"), ncr: "NCR", finding: text("Issue", "Issue"), inspection: text("Inspection", "Inspectie"), hse: "HSE", register: text("Register form", "Registerformulier"), report: text("Day report", "Dagrapport"), daily_work: text("Works / day log", "Werk / daglog"), delay: text("Delay", "Vertraging") } as Record<string, string>)[value] ?? value;
  const sourceLabel = (value: string) => ({ signoff: text("Sign-off", "Ondertekening"), portal: text("Portal", "Portaal"), document: text("Document", "Document"), verification: text("Verification", "Verificatie") } as Record<string, string>)[value] ?? value;

  // Inside a folder the form type is the folder itself, not a filter somebody set.
  const folderOpen = Boolean(folder) && folder !== "*";
  const filtersActive = [folderOpen ? "" : kind, status, building, discipline, party, responsible.trim(), linkedAction, from, to].filter(Boolean).length;
  const clearFilters = () => {
    if (!folderOpen) setKind("");
    setStatus(""); setBuilding(""); setDiscipline(""); setParty(""); setResponsible(""); setLinkedAction(""); setFrom(""); setTo(""); setShown(pageSize);
  };
  const clearButton = filtersActive ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={clearFilters}><Eraser size={15} aria-hidden="true" /> {text("Clear filters", "Wis filters")}</button> : null;
  const listOpen = section === "forms" && Boolean(folder || query.trim());

  const rowDate = (entry: DirectoryEntry) => {
    const day = recordRowDay(entry);
    return day ? new Date(`${day}T12:00:00-03:00`).toLocaleDateString(locale, { timeZone: "America/Paramaribo" }) : "";
  };
  const folderCount = (item: (typeof workspaceFolders)[number]) => item.kind ? directory.filter((entry) => formTypeOf(entry) === item.kind || entry.kind === item.kind).length : data.visualCaptures.filter((capture) => capture.status === "active").length;
  const filledFolders = workspaceFolders.filter((item) => folderCount(item));
  const shownFolders = allFolders || !filledFolders.length ? workspaceFolders : filledFolders;

  let body: ReactNode;
  if (section === "photos") body = photoLibrary(query, openFromHere);
  else if (section === "attachments") body = attachments(openFromHere);
  else if (section === "formlogs") body = <FormLogs client={client} data={data} buildings={buildings} parties={partiesQuery.data ?? []} openRecord={openFromHere} initialView={requestedLog ? undefined : initialView?.logs} initialForm={(formTabOrder.includes(requestedLog) ? requestedLog : "issue") as (typeof formTabOrder)[number]} />;
  else if (section === "history") {
    body = (
      <section className="ui-panel">
        <div className="portal-filters">
          <label className="form-field"><span>{text("Kind of event", "Soort gebeurtenis")}</span>
            <select value={historySource} onChange={(event) => setHistorySource(event.target.value)}>
              <option value="">{text("All", "Alle")}</option>
              {["signoff", "portal", "document", "verification"].map((value) => <option key={value} value={value}>{sourceLabel(value)}</option>)}
            </select>
          </label>
        </div>
        {historyQuery.isLoading ? <p className="portal-loading">{text("Loading…", "Laden…")}</p> : historyQuery.isError ? (
          <div className="records-empty">
            <p className="field-error" role="alert">{text("History could not be loaded.", "De historie kon niet worden geladen.")}</p>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void historyQuery.refetch()}><RefreshCw size={15} aria-hidden="true" /> {text("Try again", "Opnieuw proberen")}</button>
          </div>
        ) : history.length ? (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{text("When", "Wanneer")}</th><th>{text("Kind", "Soort")}</th><th>{text("Record", "Registratie")}</th><th>{text("Step", "Stap")}</th><th>{text("By", "Door")}</th><th>{text("Detail", "Detail")}</th></tr></thead>
              <tbody>{history.map((row) => (
                <tr key={row.id}><td>{new Date(row.at).toLocaleString(locale, { timeZone: "America/Paramaribo" })}</td><td>{sourceLabel(row.source)}</td><td>{row.code}</td><td>{stepText(row.action, text)}</td><td>{row.actor}</td><td>{row.detail}</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="record-list-empty">{historyQuery.data?.rows.length ? text("Nothing found in the loaded history.", "Niets gevonden in de geladen historie.") : text("No history yet.", "Nog geen historie.")}</p>}
        {historyQuery.data?.more && !historyQuery.isFetching ? (
          <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setHistoryDepth((depth) => depth + 300)}><ChevronDown size={15} aria-hidden="true" /> {text("Load older history", "Oudere historie laden")}</button>
        ) : null}
      </section>
    );
  } else if (!folder && !query.trim()) {
    body = (
      <section className="ui-panel records-folders">
        <div className="workspace-launcher-grid client-workspace-grid" role="list" aria-label={text("Folders", "Mappen")}>
          {shownFolders.map((item) => {
            const count = folderCount(item);
            return (
              <button className="workspace-launcher-tile ui-list-row" type="button" role="listitem" aria-describedby={`records-line-${item.id}`} data-records-folder={item.id} key={item.id}
                onClick={() => { if (item.kind) { setKind(item.kind); setFolder(item.id); setShown(pageSize); setFiltersOpen([status, building, discipline, party, responsible.trim(), linkedAction, from, to].some(Boolean)); } else setSection("photos"); }}>
                <span className="workspace-launcher-icon"><ModuleIcon name={item.icon} /></span>
                <span className={`workspace-launcher-count${count ? "" : " is-zero"}`} aria-hidden="true">{count}</span>
                <strong>{tileName(text(item.en, item.nl))}</strong>
                <small id={`records-line-${item.id}`} aria-hidden="true">{plainWord(item.id as PlainWordKey, text)}</small>
                <ArrowRight className="workspace-launcher-arrow" size={15} />
              </button>
            );
          })}
        </div>
        {shownFolders.length < workspaceFolders.length ? <button className="ui-button ui-button--quiet ui-button--md" type="button" data-records-show-empty onClick={() => setAllFolders(true)}><ChevronDown size={15} aria-hidden="true" /> {text(`Show all folders (${workspaceFolders.length})`, `Toon alle mappen (${workspaceFolders.length})`)}</button> : null}
        <button className="ui-button ui-button--secondary ui-button--md" type="button" data-records-folder="all" onClick={() => { setFolder("*"); setFiltersOpen(filtersActive > 0); }}>{text("All records", "Alle registraties")} ({directory.length}) <ArrowRight size={15} aria-hidden="true" /></button>
      </section>
    );  } else {
    body = (
      <section className="ui-panel">
        <div className="records-folder-head">
          <button className="ui-button ui-button--quiet ui-button--sm" type="button" data-records-folder="back" onClick={() => { setFolder(""); setKind(""); setQuery(""); setShown(pageSize); }}><ArrowLeft size={14} /> {text("Folders", "Mappen")}</button>
          {folder && folder !== "*" ? <h2>{(() => { const open = workspaceFolders.find((item) => item.id === folder); return open ? text(open.en, open.nl) : ""; })()}</h2> : <h2>{text("All records", "Alle registraties")}</h2>}
        </div>
        <div className="portal-filters" id="records-filters" hidden={!filtersOpen}>
          <label className="form-field"><span>{text("Form type", "Formuliertype")}</span>
            <select value={kind} onChange={(event) => { setKind(event.target.value); if (folder && folder !== "*") setFolder("*"); setShown(pageSize); }}><option value="">{text("All", "Alle")}</option>{formTypes.map((value) => <option key={value} value={value}>{kindLabel(value)}</option>)}</select>
          </label>
          <label className="form-field"><span>{text("Status", "Status")}</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">{text("All", "Alle")}</option>{statuses.map((value) => <option key={value} value={value}>{statusText(value, text)}</option>)}</select>
          </label>
          <label className="form-field"><span>{text("Building", "Gebouw")}</span>
            <select value={building} onChange={(event) => setBuilding(event.target.value)}><option value="">{text("All", "Alle")}</option>{buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
          <label className="form-field"><span>{text("Discipline", "Discipline")}</span>
            <select value={discipline} onChange={(event) => setDiscipline(event.target.value)}><option value="">{text("All", "Alle")}</option>{disciplines.map((value) => <option key={value} value={value}>{specLabel(value, language)}</option>)}</select>
          </label>
          <label className="form-field"><span>{text("Contractor / party", "Aannemer / partij")}</span>
            <select value={party} onChange={(event) => setParty(event.target.value)}><option value="">{text("All", "Alle")}</option>{(partiesQuery.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
          <label className="form-field"><span>{text("Responsible person", "Verantwoordelijke")}</span><input value={responsible} onChange={(event) => setResponsible(event.target.value)} /></label>
          <label className="form-field"><span>{text("Linked action", "Gekoppelde actie")}</span>
            <select value={linkedAction} onChange={(event) => setLinkedAction(event.target.value)}><option value="">{text("All", "Alle")}</option><option value="yes">{text("With an action", "Met actie")}</option><option value="no">{text("Without an action", "Zonder actie")}</option></select>
          </label>
          <label className="form-field"><span>{text("From", "Van")}</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
          <label className="form-field"><span>{text("Through", "Tot en met")}</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        </div>
        <p className="portal-note" data-archive-source={fromServer ? "server" : "device"}>{total} {total === 1 ? text("record", "registratie") : text("records", "registraties")}{fromServer ? "" : online ? "" : text(" · saved on this device", " · op dit apparaat")}</p>
        {(listed.length && filtersActive) || query.trim() ? (
          <div className="records-count-actions">
            {listed.length ? clearButton : null}
            {query.trim() ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setSection("photos")}><Search size={15} aria-hidden="true" /> {text("Search photos in the photo library", "Zoek foto's in de fotobibliotheek")}</button> : null}
          </div>
        ) : null}
        {listed.length ? (
          <div className="portal-list">
            {listed.map((entry) => (
              <button key={`${entry.kind}:${entry.id}`} id={`archive-${entry.id}`} type="button" className="ui-list-row portal-row" onClick={() => openFromHere(entry.tab, entry.id)}>
                <span className="portal-row-main">
                  <span className="ui-list-row__code">{entry.code || "—"} · {kindLabel(formTypeOf(entry))}</span>
                  <span className="ui-list-row__title">{["report", "workforce"].includes(entry.kind) ? kindLabel(entry.kind) : entry.title}</span>
                  <span className="ui-list-row__meta">{[rowDate(entry), (entry.buildingIds ?? []).map((id) => buildings.find((item) => item.id === id)?.name).filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                </span>
                {entry.status ? <span className={`ui-status-badge${doneStatuses.includes(entry.status) ? " ui-status-badge--green" : refusedStatuses.includes(entry.status) ? " ui-status-badge--red" : ""}`}>{statusText(entry.status, text)}</span> : null}
              </button>
            ))}
          </div>
        ) : <div className="records-empty"><p className="record-list-empty">{text("No record matches this selection.", "Geen registratie voldoet aan deze selectie.")}</p>{clearButton}</div>}
        {fromServer && archiveQuery.hasNextPage ? (
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={archiveQuery.isFetchingNextPage} onClick={() => void archiveQuery.fetchNextPage()}><ChevronDown size={15} aria-hidden="true" /> {text(`Show ${Math.min(pageSize, total - listed.length)} more`, `Toon ${Math.min(pageSize, total - listed.length)} meer`)}</button>
        ) : null}
        {!fromServer && results.length > shown ? (
          <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setShown((count) => count + pageSize)}><ChevronDown size={15} aria-hidden="true" /> {text(`Show ${Math.min(pageSize, results.length - shown)} more`, `Toon ${Math.min(pageSize, results.length - shown)} meer`)}</button>
        ) : null}
      </section>
    );
  }

  return (
    <section className="verification-workspace records-archive">
      <header className="secondary-header ui-page-header"><div><h1>{text("Records & Photos", "Registraties & foto's")}</h1><p>{plainWord("records", text)}</p></div>
        {section === "forms" || section === "history" ? (
          <div className="records-search">
            <label className="document-register-search"><Search size={15} /><span className="sr-only">{text("Search records", "Doorzoek registraties")}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={section === "history" ? text("Number, person or remark", "Nummer, persoon of opmerking") : text("Number or title", "Nummer of titel")} /></label>
            {listOpen ? (
              <button className={`ui-button ui-button--secondary ui-button--md workspace-filter-toggle${filtersOpen ? " active" : ""}`} type="button" aria-expanded={filtersOpen} aria-controls="records-filters" onClick={() => setFiltersOpen((open) => !open)}>
                <Filter size={15} /> {text("Filters", "Filters")}
                {filtersActive ? <b>{filtersActive}</b> : null}
              </button>
            ) : null}
          </div>
        ) : null}
      </header>
      <SectionNav label={text("Records & Photos sections", "Onderdelen registraties & foto's")} items={[
        { id: "forms", icon: <ClipboardList size={16} />, label: text("Submitted forms", "Ingediende formulieren"), count: directory.length },
        { id: "photos", icon: <ImageIcon size={16} />, label: text("Photo library", "Fotobibliotheek") },
        { id: "attachments", icon: <Paperclip size={16} />, label: text("Attachments", "Bijlagen") },
        { id: "formlogs", icon: <Table2 size={16} />, label: text("Form Logs", "Logboeken") },
        { id: "history", icon: <History size={16} />, label: text("Record history", "Registratiehistorie") },
      ].map((item) => ({ ...item, selected: section === item.id, onSelect: () => setSection(item.id) }))} />
      <div className="portal-section">{body}</div>
    </section>
  );
}
