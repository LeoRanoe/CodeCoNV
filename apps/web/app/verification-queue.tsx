"use client";

import { AlertTriangle, ArrowRight, Camera, CheckCircle2, ChevronDown, CircleDashed, ClipboardCheck, ClipboardList, Download, Eraser, FileText, HardHat, History, LayoutDashboard, ListChecks, Loader2, MapPin, OctagonAlert, Paperclip, Search, ShieldCheck, X, XCircle } from "lucide-react";

const resultIcons = { pass: <CheckCircle2 size={15} />, partial: <CircleDashed size={15} />, further_action: <AlertTriangle size={15} />, fail: <XCircle size={15} /> };
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CountBars, SplitBar } from "@/app/bars";
import { DraftNotice } from "@/app/forms/draft-notice";
import { LoadError } from "@/app/load-error";
import { SectionNav } from "@/app/section-nav";
import { useLanguage } from "@/lib/i18n";
import { plainWord } from "@/lib/plain-words";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import { useBackToClose } from "@/lib/navigation/app-history";
import { useReturnToRow } from "@/lib/navigation/record-focus";
import { useFormAutosave } from "@/lib/offline/use-form-autosave";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { locateCoordinates } from "@/lib/browser/geolocation";
import { libraryDayKey } from "@/lib/media/photo-library.mjs";
import { downloadProjectFile, loadProjectFileObjectUrl, uploadProjectFile } from "@/lib/storage/gateway";
import { requestProjectNotificationDispatch } from "@/lib/notifications/client";
import { loadPortalSnapshot, loadRecordFiles } from "@/lib/portal/portal-data";
import { loadVerifications } from "@/lib/verification/load-verifications";
import { buildVerificationQueue, verificationResultLabels } from "@/lib/verification/verification-model.mjs";
import type { OperationSnapshot } from "@/lib/supabase/operations";
import { statusText } from "@/lib/status-labels";
import { userFacingError } from "@/lib/user-facing-error";

type QueueItem = {
  key: string;
  kind: "work" | "ncr" | "action" | "inspection" | "evidence";
  recordType: "finding" | "action" | "inspection" | "register_entry" | "portal_share";
  recordId: string;
  code: string;
  title: string;
  status: string;
  buildingId: string | null;
  partyId: string | null;
  since: string | null;
  locationNodeId?: string | null;
  exactLocation?: string;
  /** Finished work: where its inspection stands, in the words of the form. */
  inspectionStatus?: string;
  sourceRecordType?: string;
  sourceRecordId?: string;
};

/** The list as it stood when a record was opened, to return to; `openedId` is a queue key, or a stored check in "compliance". */
export type VerifyPlace = { section: string; search: string; openedId: string };

type Text = (english: string, dutch: string) => string;

const statusOf = (item: QueueItem, language: "en" | "nl", text: Text) => item.inspectionStatus ? specLabel(item.inspectionStatus, language) : statusText(item.status, text);

/** What the saved result did to the record: some records keep waiting, and the list alone does not say why. */
function savedMessage(item: QueueItem, result: string, followUp: boolean, text: Text) {
  const effect = result === "pass" ? text("accepted.", "is akkoord.")
    : item.kind === "ncr" ? text("reopened.", "is heropend.")
    : item.kind === "action" ? text("back to in progress.", "staat weer op in uitvoering.")
    : item.kind === "evidence" ? text("returned to the contractor.", "is teruggestuurd naar de aannemer.")
    : item.kind === "inspection" ? text("recorded. It stays in this list until the inspection is accepted.", "is vastgelegd. Het blijft in deze lijst tot de inspectie akkoord is.")
    : result === "fail" ? text("rejected.", "is afgekeurd.")
    : text("recorded. It stays in this list until you accept or reject it.", "is vastgelegd. Het blijft in deze lijst tot je het goedkeurt of afkeurt.");
  return `${item.code || item.title} ${effect}${followUp ? ` ${text("Follow-up action created.", "Vervolgactie aangemaakt.")}` : ""}`;
}

const toneClass: Record<string, string> = {
  pass: "ui-status-badge ui-status-badge--green",
  partial: "ui-status-badge ui-status-badge--amber",
  further_action: "ui-status-badge ui-status-badge--amber",
  fail: "ui-status-badge ui-status-badge--red",
};

function when(value: string | null | undefined, locale: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Paramaribo" });
}

/** The result of earlier verifications of one record, for its own screen (section 10: "keep the result in the record's history"). */
export function RecordVerifications({ client, projectId, recordType, recordId }: { client: SupabaseClient; projectId: string; recordType: string; recordId: string }) {
  const { language, locale, text } = useLanguage();
  const query = useQuery({ queryKey: ["verifications", projectId], queryFn: () => loadVerifications(client, projectId), staleTime: 30_000 });
  const rows = (query.data?.verifications ?? []).filter((row) => row.record_type === recordType && row.record_id === recordId);
  if (!rows.length) return null;
  return (
    <section className="verification-history" aria-label={text("Verification history", "Verificatiehistorie")}>
      <h3><ShieldCheck size={15} /> {text("Verification history", "Verificatiehistorie")}</h3>
      <ol className="portal-timeline">
        {rows.map((row) => (
          <li key={row.id}>
            <span><span className={toneClass[row.result] ?? "ui-status-badge"}>{verificationResultLabels[row.result as keyof typeof verificationResultLabels]?.[language] ?? row.result}</span></span>
            <small>{query.data?.names.get(row.verified_by) ?? ""} · {when(row.verified_at, locale)}{row.location_label ? ` · ${row.location_label}` : ""}</small>
            {row.comment ? <p>{row.comment}</p> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Rapid Verify (section 10 and the client's menu): one queue of everything that waits for a
 * supervisor's verification on site, a quick result per item, and the verification history. The
 * search through project documents stays as its own view.
 */
export function VerificationWorkspace({
  client,
  projectId,
  data,
  actions,
  buildings,
  parties,
  specSearch,
  specCompliance,
  openRecord,
  place = null,
  keepPlace,
}: {
  client: SupabaseClient;
  projectId: string;
  data: OperationSnapshot;
  actions: Array<{ id: string; title: string; action_number: string; status: string; due_at: string | null; source_type?: string | null; source_id?: string | null }>;
  buildings: Array<{ id: string; name: string }>;
  parties: Array<{ id: string; name: string; type: string }>;
  specSearch: ReactNode;
  /** The spec compliance check, an entry of its own in the section menu. */
  specCompliance: ReactNode;
  openRecord?: (recordType: string, recordId: string) => void;
  /** Where the user was before opening a record; only read when the page opens. */
  place?: VerifyPlace | null;
  keepPlace?: (place: VerifyPlace) => void;
}) {
  const { language, locale, text } = useLanguage();
  const permissions = useProjectPermissions();
  const [section, setSection] = useState(place?.section ?? "dashboard");
  const [search, setSearch] = useState(place?.search ?? "");
  /** The document search and the spec check stay in the page once opened: their input survives a look at another section. */
  const [opened, setOpened] = useState<string[]>([section]);
  const [notice, setNotice] = useState("");
  const [allSections, setAllSections] = useState(false);
  const goTo = (next: string, keepSearch = false) => {
    setSection(next);
    setOpened((current) => current.includes(next) ? current : [...current, next]);
    setNotice("");
    if (!keepSearch) setSearch("");
  };
  const [openKey, setOpenKey] = useState<string | null>(null);
  const portalQuery = useQuery({
    queryKey: ["portal-register", projectId],
    queryFn: () => loadPortalSnapshot(client, projectId),
    enabled: permissions.canAny("portal.share", "records.edit"),
  });
  const historyQuery = useQuery({ queryKey: ["verifications", projectId], queryFn: () => loadVerifications(client, projectId) });

  const queue = useMemo(() => buildVerificationQueue({
    findings: data.findings,
    inspections: data.inspections,
    registerEntries: data.registerEntries,
    actions,
    shares: portalQuery.data?.shares ?? [],
  }) as Record<"work" | "ncr" | "action" | "inspection" | "evidence" | "all", QueueItem[]>, [actions, data.findings, data.inspections, data.registerEntries, portalQuery.data?.shares]);

  const buildingName = (id: string | null) => buildings.find((item) => item.id === id)?.name ?? "";
  const partyName = (id: string | null) => parties.find((item) => item.id === id)?.name ?? "";
  // Exact location on the source record; room or building when the record has none.
  const placeOf = (item: QueueItem) => item.exactLocation || data.locationNodes.find((node) => node.id === item.locationNodeId)?.name || buildingName(item.buildingId);
  const canVerify = (item: QueueItem) => item.recordType === "finding" ? permissions.can("findings.verify")
    : item.recordType === "action" ? permissions.can("actions.manage")
      : item.recordType === "inspection" ? permissions.can("inspections.manage")
        : item.recordType === "portal_share" ? permissions.can("portal.share")
          : permissions.can("records.edit");
  const needle = search.trim().toLowerCase();
  const filter = (items: QueueItem[]) => items.filter((item) => !needle || `${item.code} ${item.title} ${placeOf(item)} ${buildingName(item.buildingId)} ${partyName(item.partyId)}`.toLowerCase().includes(needle));
  const history = (historyQuery.data?.verifications ?? []).filter((row) => !needle || `${row.record_code ?? ""} ${row.comment ?? ""}`.toLowerCase().includes(needle));
  const today = libraryDayKey(new Date());

  const sections = [
    { id: "dashboard", icon: <LayoutDashboard size={16} />, label: text("Verification dashboard", "Overzicht"), count: queue.all.length },
    { id: "work", icon: <HardHat size={16} />, label: text("Work verification", "Werk controleren"), count: queue.work.length },
    { id: "ncr", icon: <OctagonAlert size={16} />, label: text("NCR verification", "NCR's controleren"), count: queue.ncr.length },
    { id: "action", icon: <ListChecks size={16} />, label: text("Action verification", "Acties controleren"), count: queue.action.length },
    { id: "inspection", icon: <ClipboardList size={16} />, label: text("Inspection follow-up", "Inspecties opvolgen"), count: queue.inspection.length },
    { id: "evidence", icon: <Paperclip size={16} />, label: text("Evidence review", "Bewijs beoordelen"), count: queue.evidence.length },
    { id: "pending", icon: <ShieldCheck size={16} />, label: text("Pending verification", "Wacht op controle"), count: queue.all.length },
    { id: "history", icon: <History size={16} />, label: text("Verification history", "Al gecontroleerd"), count: historyQuery.data?.verifications.length },
    { id: "specs", icon: <Search size={16} />, label: text("Search project documents", "Zoeken in projectdocumenten") },
    { id: "compliance", icon: <ClipboardCheck size={16} />, label: text("Start spec compliance check", "Bestekcontrole starten") },
  ];
  // The kinds without work, and what the first screen opens with a large button, stand behind "Show all sections".
  const navSections = allSections ? sections : sections.filter((item) => item.id === section || ["dashboard", "history"].includes(item.id) || (["work", "ncr", "action", "inspection", "evidence"].includes(item.id) && item.count));

  const loading = section === "history" ? historyQuery.isLoading : portalQuery.isLoading || (section === "dashboard" && historyQuery.isLoading);
  useReturnToRow(section === "compliance" ? "" : place?.openedId ?? "", !loading);

  const nothingFound = <div className="verification-nothing-found"><p className="record-list-empty">{text(`Nothing found for “${search.trim()}”.`, `Niets gevonden voor “${search.trim()}”.`)}</p><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setSearch("")}><Eraser size={15} aria-hidden="true" /> {text("Clear search", "Zoekterm wissen")}</button></div>;
  const kindNames: Record<string, string> = { work: text("Work", "Werk"), ncr: "NCR / issue", action: text("Action", "Actie"), inspection: text("Inspection", "Inspectie"), evidence: text("Contractor evidence", "Bewijs aannemer") };
  const list = (items: QueueItem[], empty: string, limit?: number) => {
    const shown = filter(items).slice(0, limit);
    // One orange button: the first record this person may check.
    const first = shown.find(canVerify);
    return shown.length ? (
      <div className="portal-list">
        {shown.map((item) => (
          <div key={item.key} data-row-id={item.key} className="ui-list-row verification-row">
            <span className="portal-row-main">
              <span className="ui-list-row__code">{item.code} · {kindNames[item.kind]}</span>
              <span className="ui-list-row__title">{item.title}</span>
              <span className="ui-list-row__meta">{[statusOf(item, language, text), placeOf(item), partyName(item.partyId), item.since ? when(item.since, locale) : ""].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="portal-row-side">
              {openRecord && item.recordType !== "portal_share" ? <button className="ui-button ui-button--quiet ui-button--sm" type="button" onClick={() => {
                openRecord(item.recordType, item.recordId);
                // Last: going to another screen starts that screen clean.
                keepPlace?.({ section, search, openedId: item.key });
              }}><FileText size={14} /> {text("Open record", "Registratie openen")}</button> : null}
              {canVerify(item) ? <button className={`ui-button ${item === first ? "ui-button--primary" : "ui-button--secondary"} ui-button--sm`} type="button" onClick={() => { setNotice(""); setOpenKey(item.key); }}><ClipboardCheck size={14} /> {text("Verify", "Controleren")}</button> : null}
            </span>
          </div>
        ))}
      </div>
    ) : needle && items.length ? nothingFound : <p className="record-list-empty">{empty}</p>;
  };

  let body: ReactNode = null;
  if (section === "specs" || section === "compliance") body = null;
  else if (loading) {
    body = <p className="portal-loading" role="status"><Loader2 className="spin" size={16} /> {text("Loading verification…", "Controles laden…")}</p>;
  }
  else if (section === "history" && historyQuery.isError) body = <LoadError message={text("The verification history could not be loaded.", "De eerdere controles konden niet worden geladen.")} retry={() => void historyQuery.refetch()} />;
  else if (section === "history") {
    body = (
      <section className="ui-panel">
        <div className="ui-panel__heading"><h2>{text("Verification history", "Al gecontroleerd")}</h2></div>
        {history.length ? (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{text("When", "Wanneer")}</th><th>{text("Record", "Registratie")}</th><th>{text("Result", "Resultaat")}</th><th>{text("Verifier", "Gecontroleerd door")}</th><th>{text("Location", "Locatie")}</th><th>{text("Comment", "Opmerking")}</th></tr></thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id}>
                    <td data-cell="when">{when(row.verified_at, locale)}</td>
                    <td data-cell="record">{row.record_code ?? ""}<small className="portal-cell-meta">{row.previous_status && row.resulting_status && row.previous_status !== row.resulting_status ? `${specLabel(statusText(row.previous_status, text), language)} → ${specLabel(statusText(row.resulting_status, text), language)}` : ""}</small></td>
                    <td data-cell="result"><span className={toneClass[row.result] ?? "ui-status-badge"}>{verificationResultLabels[row.result as keyof typeof verificationResultLabels]?.[language] ?? row.result}</span>{row.follow_up_action_id ? <small className="portal-cell-meta">{text("Follow-up action created", "Vervolgactie aangemaakt")}</small> : null}</td>
                    <td data-cell="verifier">{historyQuery.data?.names.get(row.verified_by) ?? ""}</td>
                    <td data-cell="place">{row.location_label ?? (row.latitude ? `${row.latitude}, ${row.longitude}` : "")}</td>
                    <td data-cell="comment">{row.comment ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : needle && historyQuery.data?.verifications.length ? nothingFound : <p className="record-list-empty">{text("No verifications recorded yet.", "Nog niets gecontroleerd.")}</p>}
      </section>
    );
  } else if (section === "dashboard") {
    const done = historyQuery.data?.verifications ?? [];
    const todayDone = done.filter((row) => libraryDayKey(row.verified_at) === today);
    const notAccepted = done.filter((row) => row.result !== "pass").length;
    const waiting = filter(queue.all).length;
    body = (
      <>
        <div className="rapid-entries">
          <button className="ui-panel rapid-entry" type="button" onClick={() => goTo("pending")}>
            <strong><ShieldCheck size={20} aria-hidden="true" /> {text("Work to verify", "Werk controleren")} <span className="rapid-entry-count">{queue.all.length}</span><ArrowRight size={16} aria-hidden="true" /></strong>
            <span>{text("Is the finished work right?", "Klopt het werk dat klaar is?")}</span>
          </button>
          <button className="ui-panel rapid-entry" type="button" onClick={() => goTo("compliance")}>
            <strong><ClipboardCheck size={20} aria-hidden="true" /> {text("Start spec compliance check", "Bestekcontrole starten")}<ArrowRight size={16} aria-hidden="true" /></strong>
            <span>{text("Does the material match what was agreed?", "Klopt het materiaal met wat is afgesproken?")}</span>
          </button>
          <button className="ui-panel rapid-entry" type="button" onClick={() => goTo("specs")}>
            <strong><Search size={20} aria-hidden="true" /> {text("Search project documents", "Zoeken in projectdocumenten")}<ArrowRight size={16} aria-hidden="true" /></strong>
            <span>{text("Look something up in a drawing or contract.", "Zoek iets op in een tekening of contract.")}</span>
          </button>
        </div>
        <div className="portal-stats verification-figures">
          <button className="ui-stat portal-stat" type="button" onClick={() => goTo("ncr")}><span className="ui-stat__icon" aria-hidden="true"><OctagonAlert size={20} /></span><span className="ui-stat__value">{queue.ncr.length}</span><span className="ui-stat__label">{text("NCRs to verify", "NCR's te controleren")}</span></button>
          <button className="ui-stat portal-stat" type="button" onClick={() => goTo("history")}><span className="ui-stat__icon" aria-hidden="true"><ClipboardCheck size={20} /></span><span className="ui-stat__value">{historyQuery.isError ? "–" : todayDone.length}</span><span className="ui-stat__label">{text("Verified today", "Vandaag gecontroleerd")}</span></button>
          <button className={`ui-stat portal-stat${notAccepted ? " portal-stat--amber" : ""}`} type="button" onClick={() => goTo("history")}><span className="ui-stat__icon" aria-hidden="true"><X size={20} /></span><span className="ui-stat__value">{historyQuery.isError ? "–" : notAccepted}</span><span className="ui-stat__label">{text("Not accepted (all time)", "Niet geaccepteerd (totaal)")}</span></button>
        </div>
        <div className="verification-columns">
        <section className="ui-panel"><div className="ui-panel__heading"><h2>{text("Waiting for verification", "Wacht op controle")}</h2></div>
          {list(queue.all, text("Nothing to check now. Finished work comes here by itself.", "Nu niets te controleren. Werk dat klaar is, komt hier vanzelf."), 5)}
          {waiting > 5 ? <button className="ui-button ui-button--secondary ui-button--md verification-show-all" type="button" onClick={() => goTo("pending", true)}><ArrowRight size={15} aria-hidden="true" /> {text(`Show all ${waiting}`, `Toon alle ${waiting}`)}</button> : null}
        </section>
        {queue.all.length || done.length ? <div className="verification-charts">
          {queue.all.length ? <section className="ui-panel"><div className="ui-panel__heading"><h2>{text("What is waiting", "Wat er wacht")}</h2></div>
            <CountBars parts={sections.filter((item) => ["work", "ncr", "action", "inspection", "evidence"].includes(item.id)).map((item) => ({ label: kindNames[item.id], count: Number(item.count) }))} />
          </section> : null}
          {done.length ? <section className="ui-panel"><div className="ui-panel__heading"><h2>{text("Results so far", "Resultaten tot nu toe")}</h2></div>
            <SplitBar parts={[{ label: text("accepted", "goedgekeurd"), count: done.length - notAccepted, tone: "green" }, { label: text("not accepted", "niet geaccepteerd"), count: notAccepted, tone: "red" }]} />
          </section> : null}
        </div> : null}
        </div>
      </>
    );
  } else {
    const items = section === "pending" ? queue.all : queue[section as "work" | "ncr" | "action" | "inspection" | "evidence"];
    body = <section className="ui-panel"><div className="ui-panel__heading"><h2>{sections.find((item) => item.id === section)?.label}</h2></div>{list(items, text("Nothing to check here.", "Hier is niets te controleren."))}</section>;
  }

  const openItem = queue.all.find((item) => item.key === openKey) ?? null;
  return (
    <section className="verification-workspace">
      <header className="secondary-header ui-page-header"><div><h1>Rapid Verify</h1><p>{plainWord("rapid-verify", text)}</p></div>
        {section !== "specs" && section !== "compliance" ? <label className="document-register-search"><Search size={15} /><span className="sr-only">{text("Search", "Zoeken")}</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text("Code, title, location or company", "Code, titel, locatie of bedrijf")} /></label> : null}
      </header>
      <SectionNav wrap label={text("Rapid Verify sections", "Rapid Verify-onderdelen")} items={navSections.map((item) => ({ id: item.id, icon: item.icon, label: item.label, count: item.count, selected: section === item.id, onSelect: () => goTo(item.id) }))} />
      {navSections.length < sections.length ? <button className="ui-button ui-button--secondary ui-button--md verification-all-sections" type="button" onClick={() => setAllSections(true)}><ChevronDown size={15} aria-hidden="true" /> {text(`Show all sections (${sections.length})`, `Toon alle onderdelen (${sections.length})`)}</button> : null}
      {portalQuery.isError && !["specs", "compliance", "history"].includes(section) ? <LoadError message={text("Contractor evidence could not be loaded. This list is not complete.", "Het bewijs van de aannemer kon niet worden geladen. Deze lijst is niet volledig.")} retry={() => void portalQuery.refetch()} /> : null}
      {notice ? <p className="form-helper verification-notice" role="status">{notice}</p> : null}
      <div className="portal-section">{body}
        {opened.includes("specs") ? <div hidden={section !== "specs"}>{specSearch}</div> : null}
        {opened.includes("compliance") ? <div hidden={section !== "compliance"}>{specCompliance}</div> : null}
      </div>
      {openItem ? <VerifyDialog client={client} projectId={projectId} item={openItem} buildingName={placeOf(openItem)} defaultBuildingId={openItem.buildingId ?? buildings[0]?.id ?? ""} parties={parties} close={(message = "") => { setOpenKey(null); setNotice(message); }} /> : null}
    </section>
  );
}

function EvidenceImage({ client, fileId, name }: { client: SupabaseClient; fileId: string; name: string }) {
  const { text } = useLanguage();
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let url = "";
    void loadProjectFileObjectUrl(client, fileId).then((value) => {
      url = value;
      if (active) setSource(value); else URL.revokeObjectURL(value);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [client, fileId]);
  if (failed) return <span className="field-warning">{text("This photo could not be loaded.", "Deze foto kon niet worden geladen.")}</span>;
  // A private object URL cannot pass through the Next image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return source ? <img className="verify-evidence-image" src={source} alt={name} /> : null;
}

function VerifyDialog({ client, projectId, item, buildingName, defaultBuildingId, parties, close }: {
  client: SupabaseClient; projectId: string; item: QueueItem; buildingName: string; defaultBuildingId: string;
  parties: Array<{ id: string; name: string; type: string }>; close: (message?: string) => void;
}) {
  const { language, text } = useLanguage();
  const permissions = useProjectPermissions();
  const queryClient = useQueryClient();
  useBackToClose(true, () => close());
  const [result, setResult] = useState<"pass" | "partial" | "fail" | "further_action" | "">("");
  const [comment, setComment] = useState("");
  const [locationLabel, setLocationLabel] = useState(buildingName);
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [photos, setPhotos] = useState<Array<{ id: string; name: string }>>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [followUp, setFollowUp] = useState({ create: false, title: "", due: "", priority: "normal", party: item.partyId ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement | null>(null);
  // A tap beside the window, Escape or the phone's back button closes it: what was typed stays on the device.
  const autosave = useFormAutosave({
    id: `form:verify:${projectId}:${item.key}`,
    value: { result, comment, locationLabel, coordinates, photos, followUp },
    restore: (draft) => {
      setResult(draft.result); setComment(draft.comment); setLocationLabel(draft.locationLabel);
      setCoordinates(draft.coordinates); setPhotos(draft.photos); setFollowUp(draft.followUp);
    },
  });
  const startOver = () => {
    autosave.discard();
    setResult(""); setComment(""); setLocationLabel(buildingName); setCoordinates(null); setPhotos([]); setError("");
    setFollowUp({ create: false, title: "", due: "", priority: "normal", party: item.partyId ?? "" });
  };
  const evidence = useQuery({
    queryKey: ["verify-evidence", item.key],
    queryFn: async () => {
      type EvidenceFile = { id: string; original_name: string; mime_type?: string };
      const isShare = item.recordType === "portal_share";
      // What the contractor sent through the portal (note and files), also for a record whose portal item moved it here.
      const snapshot = await loadPortalSnapshot(client, projectId, isShare
        ? { recordType: item.sourceRecordType, recordId: item.sourceRecordId }
        : { recordType: item.recordType, recordId: item.recordId });
      const shareIds = new Set(isShare ? [item.recordId] : snapshot.shares.map((share) => share.id));
      const portalFiles = snapshot.shareFiles.filter((row) => shareIds.has(row.share_id) && row.source === "response")
        .map((row) => snapshot.files.get(row.file_id)).filter(Boolean) as EvidenceFile[];
      const last = snapshot.events.filter((event) => shareIds.has(event.share_id) && event.actor_side === "contractor" && event.comment).at(-1);
      const recordFiles = isShare ? [] : await loadRecordFiles(client, projectId, item.recordType, item.recordId) as EvidenceFile[];
      const files = [...new Map([...recordFiles, ...portalFiles].map((file) => [file.id, file])).values()];
      const summary = isShare ? snapshot.shares.find((share) => share.id === item.recordId)?.visible_summary ?? "" : "";
      // The database sends work that is not accepted back to the contractor, with the comment as the reason (202612240013).
      const goesBack = (item.recordType === "action" || item.recordType === "finding")
        && snapshot.shares.some((share) => share.audience === "contractor" && ["responded", "submitted_for_verification"].includes(share.status));
      return { files, note: last?.comment ?? summary, fromContractor: Boolean(last), goesBack };
    },
  });
  const canFollowUp = permissions.can("actions.manage");

  const locate = async () => {
    setError("");
    try {
      const controller = new AbortController();
      setCoordinates(await locateCoordinates(controller.signal));
    } catch {
      setError(text("Your location could not be read. Type the place in the field next to it.", "Je locatie kon niet worden bepaald. Typ de plaats in het veld ernaast."));
    }
  };
  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      try {
        setProgress(0);
        const uploaded = await uploadProjectFile(client, { projectId, buildingId: defaultBuildingId, category: "evidence", file, onProgress: setProgress });
        setPhotos((current) => [...current, { id: uploaded.fileId, name: file.name }]);
      } catch (caught) {
        setError(`${file.name}: ${userFacingError(caught, text)}`);
      } finally {
        setProgress(null);
      }
    }
  };
  const save = async () => {
    if (!result) { setError(text("Choose the result.", "Kies het resultaat.")); return; }
    if (result === "pass" && !evidence.isSuccess) { setError(text("The evidence has not been loaded yet. Look at it before you give a pass.", "Het bewijs is nog niet geladen. Bekijk het voordat je goedkeurt.")); return; }
    if (result !== "pass" && comment.trim().length < 3) { setError(text("Describe what is not in order.", "Beschrijf wat niet in orde is.")); return; }
    const createsAction = result !== "pass" && canFollowUp && followUp.create;
    if (createsAction && !followUp.title.trim()) { setError(text("Describe the follow-up action, or untick it.", "Beschrijf de vervolgactie of zet het vinkje uit.")); return; }
    setBusy(true); setError("");
    try {
      const response = await client.rpc("record_verification", {
        p_project_id: projectId, p_record_type: item.recordType, p_record_id: item.recordId, p_result: result, p_comment: comment,
        p_file_ids: photos.map((photo) => photo.id), p_latitude: coordinates?.latitude ?? null, p_longitude: coordinates?.longitude ?? null,
        p_location_label: locationLabel,
        p_follow_up: createsAction
          ? { title: followUp.title.trim(), due_at: followUp.due ? new Date(`${followUp.due}T17:00:00-03:00`).toISOString() : null, priority: followUp.priority, owner_party_id: followUp.party || null }
          : null,
      });
      if (response.error) throw response.error;
      // Before the lists reload: a record that leaves the list takes this window with it.
      autosave.clear();
      // The contractor hears the result now; when this fails the server sends it later.
      void requestProjectNotificationDispatch(client, projectId).catch(() => false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["verifications", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["portal-register", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["project-day"] }),
      ]);
      close(savedMessage(item, result, createsAction, text));
    } catch (caught) {
      setError(userFacingError(caught, text));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && progress === null && close()}>
      <aside className="modal portal-detail" role="dialog" aria-modal="true" aria-label={`${text("Verify", "Controleren")} ${item.code}`}>
        <div className="portal-detail-head">
          <div><span className="record-number">{item.code}</span><h2>{item.title}</h2></div>
          <button className="icon-button" type="button" aria-label={text("Close", "Sluiten")} onClick={() => close()}><X size={18} /></button>
        </div>
        <DraftNotice status={autosave.status} savedAt={autosave.savedAt} onDiscard={startOver} />
        <dl className="portal-facts">
          <div><dt>{text("Status", "Status")}</dt><dd>{statusOf(item, language, text)}</dd></div>
          {buildingName ? <div><dt>{text("Location", "Locatie")}</dt><dd>{buildingName}</dd></div> : null}
        </dl>
        {evidence.data?.note ? <p className="portal-summary">{evidence.data.fromContractor ? <strong>{text("Contractor: ", "Aannemer: ")}</strong> : null}{evidence.data.note}</p> : null}
        <section className="portal-detail-section"><h3>{text("Evidence", "Bewijs")}</h3>
          {evidence.data?.files.length ? (
            <ul className="portal-files">{evidence.data.files.map((file) => {
              const isImage = file.mime_type?.startsWith("image/");
              return <li key={file.id}>
                {isImage ? <EvidenceImage client={client} fileId={file.id} name={file.original_name} /> : null}
                <span>{isImage ? <Camera size={14} /> : <FileText size={14} />} {file.original_name}</span>
                {isImage ? null : <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => void downloadProjectFile(client, file.id, file.original_name).catch((caught) => setError(`${file.original_name}: ${userFacingError(caught, text)}`))}><Download size={14} /> {text("Download", "Downloaden")}</button>}
              </li>;
            })}</ul>
          ) : evidence.isError ? <LoadError message={text("The evidence could not be loaded.", "Het bewijs kon niet worden geladen.")} retry={() => void evidence.refetch()} />
            : <p className="record-list-empty" role="status">{evidence.isLoading ? text("Loading evidence…", "Bewijs laden…") : text("No evidence attached.", "Geen bewijs toegevoegd.")}</p>}
        </section>
        <section className="portal-detail-section">
          <h3>{text("Result", "Resultaat")}</h3>
          <div className="portal-steps" role="radiogroup" aria-label={text("Result", "Resultaat")}>
            {(["pass", "partial", "further_action", "fail"] as const).map((id) => (
              <button key={id} type="button" role="radio" aria-checked={result === id} className={`ui-button ui-button--md ${result === id ? "ui-button--primary" : "ui-button--secondary"}`} onClick={() => setResult(id)}>
                {resultIcons[id]}{verificationResultLabels[id][language]}
              </button>
            ))}
          </div>
          <label className="form-field"><span>{result && result !== "pass" ? text("What is not in order (required)", "Wat is niet in orde (verplicht)") : text("Comment", "Opmerking")}</span><textarea rows={3} value={comment} onChange={(event) => setComment(event.target.value)} /></label>
          {result && result !== "pass" && evidence.data?.goesBack ? <p className="form-helper">{text("The contractor sees this text.", "De aannemer ziet deze tekst.")}</p> : null}
          <div className="form-grid form-grid-2">
            <label className="form-field"><span>{text("Location on site", "Locatie op de bouwplaats")}</span><input value={locationLabel} maxLength={240} onChange={(event) => setLocationLabel(event.target.value)} /></label>
            <div className="form-field"><span>{text("My position", "Mijn positie")}</span>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void locate()}><MapPin size={15} /> {coordinates ? `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}` : text("Record my location", "Mijn locatie vastleggen")}</button>
            </div>
          </div>
          <div className="portal-upload">
            <input ref={input} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple onChange={(event) => { void addPhotos(event.currentTarget.files); event.currentTarget.value = ""; }} />
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={progress !== null} onClick={() => input.current?.click()}><Camera size={15} /> {text("Add photo", "Foto toevoegen")}</button>
            {progress !== null ? <span role="status">{text("Uploading", "Uploaden")} {progress}%</span> : null}
            {photos.length ? <ul className="portal-upload-list">{photos.map((photo) => <li key={photo.id}><Camera size={13} /> <span>{photo.name}</span><button className="icon-button" type="button" aria-label={text(`Remove ${photo.name}`, `${photo.name} verwijderen`)} onClick={() => setPhotos((current) => current.filter((item) => item.id !== photo.id))}><X size={16} aria-hidden="true" /></button></li>)}</ul> : null}
          </div>
          {result && result !== "pass" && canFollowUp ? (
            <fieldset className="portal-file-choice">
              <legend>{text("Follow-up action", "Vervolgactie")}</legend>
              <label className="portal-check"><input type="checkbox" checked={followUp.create} onChange={(event) => setFollowUp((current) => ({ ...current, create: event.target.checked, title: current.title || `${text("Correct", "Herstellen")}: ${item.title}`.slice(0, 200) }))} /><span>{text("Create a linked action", "Gekoppelde actie aanmaken")}</span></label>
              {followUp.create ? (
                <div className="form-grid form-grid-2">
                  <label className="form-field"><span>{text("Action", "Actie")}</span><input value={followUp.title} maxLength={200} onChange={(event) => setFollowUp((current) => ({ ...current, title: event.target.value }))} /></label>
                  <label className="form-field"><span>{text("Responsible party", "Verantwoordelijke partij")}</span>
                    <select value={followUp.party} onChange={(event) => setFollowUp((current) => ({ ...current, party: event.target.value }))}><option value="">{text("Not assigned", "Niet toegewezen")}</option>{parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}</select>
                  </label>
                  <label className="form-field"><span>{text("Due", "Uiterlijk")}</span><input type="date" value={followUp.due} onChange={(event) => setFollowUp((current) => ({ ...current, due: event.target.value }))} /></label>
                  <label className="form-field"><span>{text("Priority", "Prioriteit")}</span>
                    <select value={followUp.priority} onChange={(event) => setFollowUp((current) => ({ ...current, priority: event.target.value }))}>
                      <option value="low">{text("Low", "Laag")}</option><option value="normal">{text("Medium", "Middel")}</option><option value="high">{text("High", "Hoog")}</option><option value="critical">{text("Critical", "Kritiek")}</option>
                    </select>
                  </label>
                </div>
              ) : null}
            </fieldset>
          ) : null}
        </section>
        {error ? <p className="field-warning" role="alert">{error}</p> : null}
        <div className="portal-response-actions">
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => close()}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
          <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || progress !== null} onClick={() => void save()}>{busy ? <Loader2 className="spin" size={15} /> : <ClipboardCheck size={15} />} {text("Record verification", "Controle vastleggen")}</button>
        </div>
      </aside>
    </div>
  );
}

/** Corrective, preventive or follow-up (section 9 and the menu). Set by an action manager. */
export function ActionCategoryField({ client, actionId, value, changed }: { client: SupabaseClient; actionId: string; value: string | null | undefined; changed: () => void }) {
  const { text } = useLanguage();
  const permissions = useProjectPermissions();
  const [current, setCurrent] = useState(value ?? "follow_up");
  const [error, setError] = useState("");
  const labels: Record<string, string> = {
    corrective: text("Corrective action", "Corrigerende actie"),
    preventive: text("Preventive action", "Preventieve actie"),
    follow_up: text("Follow-up action", "Vervolgactie"),
  };
  if (!permissions.can("actions.manage")) return <p className="portal-note">{labels[current] ?? current}</p>;
  return (
    <label className="form-field action-category-field"><span>{text("Kind of action", "Soort actie")}</span>
      <select value={current} onChange={async (event) => {
        const next = event.target.value;
        setError("");
        const result = await client.rpc("set_project_action_category", { p_action_id: actionId, p_category: next });
        if (result.error) { setError(userFacingError(result.error, text)); return; }
        setCurrent(next);
        changed();
      }}>
        {Object.entries(labels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      {error ? <small className="field-error">{error}</small> : null}
    </label>
  );
}
