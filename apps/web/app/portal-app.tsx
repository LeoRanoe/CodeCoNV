"use client";

import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  FolderOpen,
  History,
  LayoutDashboard,
  ListChecks,
  ListTodo,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Paperclip,
  PenLine,
  RefreshCw,
  TrendingUp,
  Undo2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SplitBar } from "@/app/bars";
import { DocumentPreview } from "@/app/document-preview";
import { DraftNotice } from "@/app/forms/draft-notice";
import { LoadError } from "@/app/load-error";
import { NotificationHistory, useNotificationCounts } from "@/app/older-notifications";
import { SectionNav } from "@/app/section-nav";
import { SignatureField, type HandwrittenSignature } from "@/app/signature-pad";
import { PortalGuide } from "@/app/visual-walkthrough";
import { LanguageSwitcher, useLanguage } from "@/lib/i18n";
import { useBackToClose } from "@/lib/navigation/app-history";
import { notificationTitle } from "@/lib/notification-text.mjs";
import { requestProjectNotificationDispatch } from "@/lib/notifications/client";
import { plainWord } from "@/lib/plain-words";
import { formDraftKey } from "@/lib/offline/form-drafts";
import { useFormAutosave } from "@/lib/offline/use-form-autosave";
import { downloadProjectFile, loadProjectFilePreviewObjectUrl, uploadProjectFile } from "@/lib/storage/gateway";
import { statusMeta } from "@/lib/documents/document-register.mjs";
import { priorityText, statusText, typeText } from "@/lib/status-labels";
import { userFacingError } from "@/lib/user-facing-error";
import {
  clientSections,
  contractorSections,
  decisionLog,
  eventLabels,
  eventsByRound,
  expectedStepFor,
  isFinishedShare,
  isOverdueShare,
  label,
  partyStatus,
  payloadLabels,
  portalStepsFor,
  publicationTypes,
  recordTypeLabels,
  requestedActionLabels,
  shareForLink,
  shareStatusLabels,
  snapshotForParty,
  stepNeedsComment,
  stepNeedsContent,
  turnReason,
  visiblePayload,
} from "@/lib/portal/portal-model.mjs";
import {
  loadPortalContext,
  loadPortalSnapshot,
  recordPortalAccess,
  respondInPortal,
  signInPortal,
  type PortalAudience,
  type PortalEvent,
  type PortalShare,
  type PortalSnapshot,
} from "@/lib/portal/portal-data";
import { portalError } from "@/lib/portal/portal-error";

type ProjectOption = { id: string; name: string; code: string };
type BuildingOption = { id: string; name: string };

const toneClass: Record<string, string> = {
  red: "ui-status-badge ui-status-badge--red",
  amber: "ui-status-badge ui-status-badge--amber",
  green: "ui-status-badge ui-status-badge--green",
  blue: "ui-status-badge ui-status-badge--blue",
  neutral: "ui-status-badge portal-badge-neutral",
};

export function ShareStatusBadge({ status, language }: { status: string; language: "en" | "nl" }) {
  const meta = (shareStatusLabels as Record<string, { en: string; nl: string; tone: string }>)[status];
  return <span className={toneClass[meta?.tone ?? "neutral"]}>{meta ? (language === "nl" ? meta.nl : meta.en) : status}</span>;
}

/** The same state for the organisation itself: whose turn it is, and the state behind it when that says more. */
function PartyStatusBadge({ share, language }: { share: PortalShare; language: "en" | "nl" }) {
  const state = partyStatus(share) as { en: string; nl: string; tone: string; detail: { en: string; nl: string } | null };
  return <><span className={toneClass[state.tone]}>{state[language]}</span>{state.detail ? <small className="portal-cell-meta">{state.detail[language]}</small> : null}</>;
}

/** Who wrote an entry of the history: the reader's own organisation or CODECO, with the name. */
function eventWho(event: PortalEvent, text: (en: string, nl: string) => string) {
  return [event.actor_side === "codeco" ? "CODECO" : text("You", "Jij"), event.actor_name].filter(Boolean).join(" · ");
}

const stepIcons: Record<string, ReactNode> = {
  acknowledge: <CheckCircle2 size={15} />,
  sign: <PenLine size={15} />,
  respond: <MessageSquare size={15} />,
  submit_evidence: <Paperclip size={15} />,
  mark_complete: <ClipboardCheck size={15} />,
  comment: <MessageSquare size={15} />,
  approve: <Check size={15} />,
  reject: <X size={15} />,
  request_clarification: <MessageSquare size={15} />,
};

function formatDate(value: string | null | undefined, locale: string, withTime = false) {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale, withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Paramaribo" }
    : { day: "numeric", month: "short", year: "numeric", timeZone: "America/Paramaribo" });
}

/**
 * The contractor's and the client's own environment (requirements 6 and 21). A separate shell:
 * a portal user never sees the supervisor workspace, its navigation or its settings, and every
 * row on these screens is already limited to the user's own organisation by the database.
 */
export function PortalApp({
  client,
  mode,
  projectId,
  projectName,
  projects,
  buildings,
  userName,
  brand,
  onSwitchProject,
  onSignOut,
  focusShareId = "",
  preview = false,
  clearFocus,
  viewAs,
}: {
  client: SupabaseClient;
  mode: PortalAudience;
  projectId: string;
  projectName: string;
  projects: ProjectOption[];
  buildings: BuildingOption[];
  userName: string;
  brand: ReactNode;
  onSwitchProject: (projectId: string) => void;
  onSignOut: () => void;
  focusShareId?: string;
  clearFocus: () => void;
  /**
   * Supervision's "View as" (Word v2.0, section 3): the portal of one contractor or client as that
   * organisation sees it. Read-only: no answer, evidence or sign-off is possible, nothing is logged as the
   * organisation, and Supervision's own notifications are not shown.
   */
  viewAs?: { parties: Array<{ id: string; name: string }>; partyId: string; onChange: (partyId: string) => void; onClose: () => void };
  /** Supervision's read-only view inside the workspace: no top bar, no replies, no read receipts. */
  preview?: boolean;
}) {
  const { language, locale, text } = useLanguage();
  const queryClient = useQueryClient();
  const [section, setSection] = useState("dashboard");
  const [openShareId, setOpenShareId] = useState<string | null>(null);
  // Hour in Paramaribo when the portal opened, for the greeting.
  const [hour] = useState(() => Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/Paramaribo" })));

  /** Supervision looking at a portal is read-only and is not the organisation viewing it. */
  const readOnly = preview || Boolean(viewAs);

  const contextQuery = useQuery({
    queryKey: ["portal-context", projectId],
    queryFn: () => loadPortalContext(client, projectId),
    staleTime: 5 * 60_000,
    enabled: !viewAs,
  });
  const snapshotQuery = useQuery({
    queryKey: ["portal-snapshot", projectId],
    queryFn: () => loadPortalSnapshot(client, projectId),
    refetchInterval: 60_000,
  });
  // Loaded with the snapshot, so the client dashboard appears in one piece instead of shifting down.
  const statusQuery = useQuery({ ...projectStatusQuery(client, projectId), enabled: mode === "client" });
  const notificationCounts = useNotificationCounts(client, projectId, "portal-notifications", !readOnly);
  const notificationsQuery = useQuery({
    queryKey: ["portal-notifications", projectId],
    enabled: !readOnly,
    queryFn: async () => {
      const result = await client.from("notifications").select("id,title,body,source_id,created_at,read_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(30);
      if (result.error) throw result.error;
      return result.data ?? [];
    },
    refetchInterval: 60_000,
  });

  const loadedSnapshot = snapshotQuery.data;
  const viewAsPartyId = viewAs?.partyId ?? "";
  // "View as" shows the rows the organisation's own account is allowed to read, in either portal.
  const snapshot = useMemo(() => loadedSnapshot && viewAsPartyId ? snapshotForParty(loadedSnapshot, mode, viewAsPartyId) as PortalSnapshot : loadedSnapshot, [loadedSnapshot, viewAsPartyId, mode]);
  const shares = useMemo(() => snapshot?.shares ?? [], [snapshot]);
  const context = viewAs ? undefined : contextQuery.data;
  const rights = readOnly ? { respond: false, review: false, approve: false } : { respond: Boolean(context?.can_respond), review: Boolean(context?.can_review), approve: Boolean(context?.can_approve) };
  const buildingName = (id: string | null) => buildings.find((building) => building.id === id)?.name ?? "";
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["portal-snapshot", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["portal-notifications", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["portal-project-status", projectId] });
  };
  // Loaded once and then not refreshed: failed, or waiting for a connection.
  const staleQuery = [snapshotQuery, statusQuery].find((query) => query.data && (query.isError || query.fetchStatus === "paused"));
  // A link to an item is judged on a fresh list: a new item may be missing from the one already loaded.
  const [checkedShareId, setCheckedShareId] = useState("");
  useEffect(() => {
    if (!focusShareId || readOnly) return;
    let active = true;
    void queryClient.refetchQueries({ queryKey: ["portal-snapshot", projectId] }).then(() => { if (active) setCheckedShareId(focusShareId); });
    return () => { active = false; };
  }, [focusShareId, projectId, queryClient, readOnly]);
  const linkGone = Boolean(focusShareId && checkedShareId === focusShareId && !staleQuery && snapshot && !shareForLink(shares, focusShareId));

  const contractor = useMemo(() => contractorSections(shares) as Record<"assigned" | "pendingActions" | "sharedDocuments" | "history" | "awaiting" | "overdue" | "returned" | "upcoming", PortalShare[]>, [shares]);
  const clientView = useMemo(() => clientSections(shares) as Record<"publications" | "currentPublications" | "progress" | "photos" | "documents" | "review" | "openReview" | "overdueReview" | "issues" | "correspondence", PortalShare[]>, [shares]);
  const openIssues = clientView.issues.filter((share) => !isFinishedShare(share));
  // A notification or link names the share, or the record behind it (an action's own id).
  const openShare = shareForLink(shares, openShareId ?? focusShareId) as PortalShare | null;
  const unread = readOnly ? 0 : notificationCounts?.unread ?? (notificationsQuery.data ?? []).filter((item) => !item.read_at).length;
  /** Inside the supervisor workspace the page already has its own main landmark. */
  const Main = (preview ? "div" : "main") as "main";

  const sections = mode === "contractor"
    ? [
      { id: "dashboard", icon: <LayoutDashboard size={16} />, label: text("Dashboard", "Dashboard"), count: contractor.awaiting.length },
      { id: "assigned", icon: <UserCheck size={16} />, label: text("Assigned to me", "Aan mij toegewezen"), count: contractor.assigned.length },
      { id: "responses", icon: <MessageSquare size={16} />, label: text("Responses & submissions", "Reacties & indieningen") },
      { id: "pending", icon: <ListTodo size={16} />, label: text("Pending actions", "Openstaande acties"), count: contractor.pendingActions.length },
      { id: "history", icon: <History size={16} />, label: text("History", "Historie"), count: contractor.history.length },
      { id: "documents", icon: <FileText size={16} />, label: text("Shared documents", "Gedeelde documenten"), count: contractor.sharedDocuments.length },
    ]
    : [
      { id: "dashboard", icon: <LayoutDashboard size={16} />, label: text("Client dashboard", "Dashboard"), count: clientView.openReview.length },
      { id: "status", icon: <ListChecks size={16} />, label: text("Status of the work", "Status van het werk") },
      { id: "progress", more: true, icon: <TrendingUp size={16} />, label: text("Project progress", "Projectvoortgang"), count: clientView.progress.length },
      { id: "reports", icon: <FileText size={16} />, label: text("Reports & publications", "Rapporten"), count: clientView.currentPublications.length },
      { id: "photos", icon: <Camera size={16} />, label: text("Photos & site updates", "Foto's"), count: clientView.photos.length },
      { id: "documents", icon: <FolderOpen size={16} />, label: text("Shared project documents", "Documenten"), count: clientView.documents.length },
      { id: "review", icon: <Eye size={16} />, label: text("Items for client review", "Ter beoordeling"), count: clientView.openReview.length },
      { id: "issues", more: true, icon: <AlertTriangle size={16} />, label: text("Key issues & risks", "Belangrijke issues & risico's"), count: clientView.issues.length },
      { id: "schedule", more: true, icon: <CalendarClock size={16} />, label: text("Milestones & schedule", "Mijlpalen & planning") },
      { id: "decisions", more: true, icon: <Mail size={16} />, label: text("Correspondence & decisions", "Correspondentie & besluiten") },
      { id: "history", more: true, icon: <Bell size={16} />, label: text("History & notifications", "Historie & meldingen"), count: unread || undefined },
    ];

  const row = (share: PortalShare) => (
    <PortalRow key={share.id} share={share} language={language} locale={locale} text={text} buildingName={buildingName(share.building_id)} open={() => setOpenShareId(share.id)} />
  );

  const list = (items: PortalShare[], empty: string) => items.length
    ? <div className="portal-list">{items.map(row)}</div>
    : <p className="record-list-empty">{empty}</p>;

  // The bell of both portals leads here. A preview has no notifications: they belong to a person, not to the organisation.
  const history = snapshot ? <PortalHistory title={mode === "contractor" ? text("Events", "Gebeurtenissen") : text("History", "Historie")} client={client} projectId={projectId} snapshot={snapshot} notifications={readOnly ? null : notificationsQuery.data ?? []} failed={notificationsQuery.isError} open={setOpenShareId} refresh={refresh} /> : null;

  let body: ReactNode = null;
  if (snapshotQuery.isLoading || statusQuery.isLoading) {
    body = <p className="portal-loading"><Loader2 className="spin" size={16} /> {text("Loading…", "Laden…")}</p>;
  } else if (!snapshotQuery.data) {
    body = <p className="field-warning" role="alert">{text("The portal could not be loaded. Try again.", "Het portaal kon niet worden geladen. Probeer opnieuw.")} <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={refresh}><RefreshCw size={14} /> {text("Retry", "Opnieuw")}</button></p>;
  } else if (mode === "contractor") {
    if (section === "dashboard") {
      // Four groups that do not overlap: late comes before waiting.
      const tasks = shares.filter((share) => share.status !== "withdrawn");
      const late = contractor.overdue;
      const waiting = contractor.awaiting.filter((share) => !late.includes(share));
      body = (
        <>
          <div className="portal-stats" role="list">
            <PortalStat icon={<MessageSquare size={20} />} value={contractor.awaiting.length} label={text("Awaiting your response", "Wacht op jouw reactie")} />
            <PortalStat icon={<AlertTriangle size={20} />} value={contractor.overdue.length} label={text("Overdue", "Te laat")} tone={contractor.overdue.length ? "red" : undefined} />
            <PortalStat icon={<Undo2 size={20} />} value={contractor.returned.length} label={text("Returned", "Teruggestuurd")} tone={contractor.returned.length ? "amber" : undefined} />
            <PortalStat icon={<CalendarClock size={20} />} value={contractor.upcoming.length} label={text("Due within 7 days", "Binnen 7 dagen")} />
          </div>
          {/* The one thing only the contractor can do comes before the rest. */}
          {contractor.awaiting.length
            ? <PortalPanel title={text("Needs your response", "Wacht op jouw reactie")}>{list(contractor.awaiting, "")}</PortalPanel>
            : <p className="overview-all-clear portal-all-clear"><CheckCircle2 size={18} /> {text("Nothing is waiting for you.", "Er wacht niets op jou.")}</p>}
          {tasks.length ? <PortalPanel title={text("Status of your tasks", "Stand van jouw taken")}><SplitBar parts={[
            { label: text("done", "afgerond"), count: contractor.history.length, tone: "green" },
            { label: text("being checked by CODECO", "in controle bij CODECO"), count: tasks.length - contractor.history.length - late.length - waiting.length },
            { label: text("waiting for you", "wacht op jou"), count: waiting.length, tone: "amber" },
            { label: text("overdue", "te laat"), count: late.length, tone: "red" },
          ]} /></PortalPanel> : null}
          {contractor.upcoming.length ? <PortalPanel title={text("Upcoming deadlines", "Komende deadlines")}>{list(contractor.upcoming, "")}</PortalPanel> : null}
        </>
      );
    } else if (section === "assigned") {
      body = <PortalPanel title={text("Assigned to me", "Aan mij toegewezen")}>{list(contractor.assigned, text("No assigned records.", "Geen toegewezen registraties."))}</PortalPanel>;
    } else if (section === "responses") {
      body = <ContractorResponses client={client} projectId={projectId} snapshot={snapshot!} readOnly={readOnly} openShare={setOpenShareId} />;
    } else if (section === "pending") {
      body = <PortalPanel title={text("Pending actions", "Openstaande acties")}>{list(contractor.pendingActions, text("No open actions.", "Geen open acties."))}</PortalPanel>;
    } else if (section === "history") {
      body = (
        <>
          {history}
          <PortalPanel title={text("History", "Historie")}>{list(contractor.history, text("No completed items yet.", "Nog geen afgeronde items."))}</PortalPanel>
        </>
      );
    } else {
      body = <SharedDocuments snapshot={snapshot!} shares={contractor.sharedDocuments} open={setOpenShareId} />;
    }
  } else {
    if (section === "dashboard") {
      const latest = clientView.currentPublications[0];
      body = (
        <>
          {/* The one thing only the client can do comes first. */}
          {clientView.openReview.length
            ? <PortalPanel title={text("Waiting for you", "Wacht op jou")}>{list(clientView.openReview, "")}</PortalPanel>
            : <p className="overview-all-clear portal-all-clear"><CheckCircle2 size={18} /> {text("Nothing is waiting for you.", "Er wacht niets op jou.")}</p>}
          <ProjectStatus client={client} projectId={projectId} compact openAll={() => setSection("status")} />
          {latest ? <PortalPanel title={text("Latest published report", "Laatst gepubliceerd rapport")}>{list([latest], "")}</PortalPanel> : null}
          {openIssues.length ? <PortalPanel title={text("Open issues & risks", "Open issues & risico's")}>{list(openIssues.slice(0, 5), "")}</PortalPanel> : null}
          {clientView.photos.length ? <PortalPanel title={text("Latest site photos", "Laatste foto's")}><PhotoGrid client={client} shares={clientView.photos.slice(0, 6)} snapshot={snapshot!} open={setOpenShareId} /></PortalPanel> : null}
          {clientView.documents.length ? <PortalPanel title={text("Recently shared documents", "Recent gedeelde documenten")}>{list(clientView.documents.slice(0, 5), "")}</PortalPanel> : null}
        </>
      );
    } else if (section === "status") {
      body = <ProjectStatus client={client} projectId={projectId} />;
    } else if (section === "progress") {
      body = <PortalPanel title={text("Approved progress updates", "Goedgekeurde voortgangsupdates")}>{list(clientView.progress, text("No progress update has been published.", "Er is nog geen voortgangsupdate gepubliceerd."))}</PortalPanel>;
    } else if (section === "reports") {
      body = <PublicationList shares={clientView.publications} language={language} locale={locale} text={text} open={setOpenShareId} />;
    } else if (section === "photos") {
      body = <PortalPanel title={text("Photos & site updates", "Foto's & updates")}>{clientView.photos.length ? <PhotoGrid client={client} shares={clientView.photos} snapshot={snapshot!} open={setOpenShareId} /> : <p className="record-list-empty">{text("No photos have been released.", "Er zijn geen foto's vrijgegeven.")}</p>}</PortalPanel>;
    } else if (section === "documents") {
      body = <SharedDocuments snapshot={snapshot!} shares={clientView.documents} open={setOpenShareId} />;
    } else if (section === "review") {
      body = <PortalPanel title={text("Items for client review", "Ter beoordeling")}>{list(clientView.review, text("Nothing has been routed to you for review.", "Er is niets ter beoordeling naar je gestuurd."))}</PortalPanel>;
    } else if (section === "issues") {
      body = <PortalPanel title={text("Key issues & risks", "Belangrijke issues & risico's")}>{list(clientView.issues, text("No issues have been shared.", "Er zijn geen issues gedeeld."))}</PortalPanel>;
    } else if (section === "schedule") {
      const schedule = [...clientView.publications.filter((share) => share.publication_type === "schedule" && share.status !== "superseded"),
        ...clientView.documents.filter((share) => snapshot?.documents.get(share.record_id)?.folder_code === "03")];
      body = <PortalPanel title={text("Milestones & schedule", "Mijlpalen & planning")}>{list(schedule, text("No schedule has been shared.", "Er is geen planning gedeeld."))}</PortalPanel>;
    } else if (section === "decisions") {
      body = <DecisionLog snapshot={snapshot!} correspondence={clientView.correspondence} open={setOpenShareId} />;
    } else {
      body = history;
    }
  }
  return (
    <div className="portal-shell">
      {preview ? null : <header className="portal-topbar">
        <div className="portal-brand">{brand}</div>
        <div className="portal-identity">
          <strong>{mode === "contractor" ? text("Contractor portal", "Aannemersportaal") : text("Client portal", "Opdrachtgeversportaal")}</strong>
          <small>{[viewAs ? viewAs.parties.find((party) => party.id === viewAs.partyId)?.name : context?.party_name ?? (contextQuery.isSuccess ? text("Organisation not linked", "Organisatie niet gekoppeld") : ""), userName].filter(Boolean).join(" · ")}</small>
        </div>
        <div className="portal-top-actions">
          {projects.length > 1 ? (
            <label className="portal-project-select">
              <span className="sr-only">{text("Project", "Project")}</span>
              <select value={projectId} onChange={(event) => onSwitchProject(event.target.value)}>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}
              </select>
            </label>
          ) : <span className="portal-project-name">{projectName}</span>}
          {viewAs ? null : <button className="icon-button" type="button" aria-label={`${text("Notifications", "Meldingen")}${unread ? `, ${unread} ${text("unread", "ongelezen")}` : ""}`} onClick={() => setSection("history")}>
            <Bell size={17} />{unread ? <span className="notification-dot" /> : null}
          </button>}
          <PortalGuide audience={mode === "contractor" ? "contractor" : "client"} onNavigate={(target) => setSection(target.area)} />
          <LanguageSwitcher compact />
          {viewAs
            ? <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={viewAs.onClose}><X size={15} /> {text("Close preview", "Voorbeeld sluiten")}</button>
            : <button className="ui-button ui-button--quiet ui-button--sm portal-signout" type="button" onClick={onSignOut} aria-label={text("Sign out", "Afmelden")}><LogOut size={15} /> <span>{text("Sign out", "Afmelden")}</span></button>}
        </div>
      </header>}
      <Main id={preview ? undefined : "main-content"} tabIndex={preview ? undefined : -1} className="portal-main">
        {preview ? (
          <header className="secondary-header ui-page-header"><div>
            <h1>{mode === "contractor" ? text("Contractor Portal", "Aannemersportaal") : text("Client Portal", "Opdrachtgeversportaal")}</h1>
            <p>{plainWord(mode === "contractor" ? "contractor-portal" : "client-portal", text)}</p>
          </div></header>
        ) : null}
        {viewAs ? (
          <div className="portal-view-as" role="status">
            <label className="form-field"><span>{text("View as", "Bekijk als")}</span>
              <select value={viewAs.partyId} onChange={(event) => viewAs.onChange(event.target.value)}>
                {viewAs.parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
              </select>
            </label>
            {preview ? null : <p>{text("Read-only. This is what this organisation sees. Actions are taken from the Workspace and are logged as Supervision.", "Alleen lezen. Dit ziet deze organisatie. Acties doe je vanuit de Werkruimte en worden vastgelegd als Supervisie.")}</p>}
          </div>
        ) : null}
        {preview && viewAs ? (
          <p className="portal-note portal-preview-note" role="note">
            {mode === "contractor"
              ? text(`Preview of the Contractor Portal as ${viewAs.parties.find((party) => party.id === viewAs.partyId)?.name ?? ""}: what this organisation sees. Read-only: nothing here is sent, answered or counted as viewed. Actions are taken from the Workspace.`, `Voorbeeld van het Aannemersportaal als ${viewAs.parties.find((party) => party.id === viewAs.partyId)?.name ?? ""}: dit ziet deze organisatie. Alleen lezen: er wordt niets verstuurd, beantwoord of als gezien geteld. Acties doe je vanuit de Werkruimte.`)
              : text(`Preview of the Client Portal as ${viewAs.parties.find((party) => party.id === viewAs.partyId)?.name ?? ""}: what this organisation sees. Read-only: nothing here is sent, answered or counted as viewed. Actions are taken from the Workspace.`, `Voorbeeld van het Opdrachtgeversportaal als ${viewAs.parties.find((party) => party.id === viewAs.partyId)?.name ?? ""}: dit ziet deze organisatie. Alleen lezen: er wordt niets verstuurd, beantwoord of als gezien geteld. Acties doe je vanuit de Werkruimte.`)}
          </p>
        ) : null}
        {preview && !viewAs ? (
          <p className="portal-note portal-preview-note" role="note">
            {mode === "contractor"
              ? text("Preview of the Contractor Portal: every item shared with a contractor on this project. Read-only: nothing here is sent, answered or counted as viewed.", "Voorbeeld van het Aannemersportaal: alles wat met een aannemer in dit project is gedeeld. Alleen lezen: er wordt niets verstuurd, beantwoord of als gezien geteld.")
              : text("Preview of the Client Portal: every item shared with the client on this project. Read-only: nothing here is sent, answered or counted as viewed.", "Voorbeeld van het Opdrachtgeversportaal: alles wat met de opdrachtgever in dit project is gedeeld. Alleen lezen: er wordt niets verstuurd, beantwoord of als gezien geteld.")}
          </p>
        ) : null}
        {!readOnly && !context && !contextQuery.isLoading && !contextQuery.isSuccess ? (
          <LoadError message={text("Your account details could not be loaded.", "Je accountgegevens konden niet worden geladen.")} retry={() => void contextQuery.refetch()} />
        ) : null}
        {!readOnly && !context && contextQuery.isSuccess ? (
          <p className="field-warning" role="alert">{text("Your account is not linked to a contractor or client organisation on this project yet. Ask CODECO to link it.", "Je account is in dit project nog niet aan een aannemer of opdrachtgever gekoppeld. Vraag CODECO dit te doen.")}</p>
        ) : null}
        {!readOnly && section === "dashboard" && snapshot ? (
          <section className="portal-welcome" aria-labelledby="portal-welcome-title">
            <h1 id="portal-welcome-title">{hour < 12 ? text("Good morning", "Goedemorgen") : hour < 18 ? text("Good afternoon", "Goedemiddag") : text("Good evening", "Goedenavond")}, {userName}</h1>
            <p>
              {mode === "contractor"
                ? contractor.awaiting.length
                  ? text(`${contractor.awaiting.length} ${contractor.awaiting.length === 1 ? "task is" : "tasks are"} waiting for you on ${projectName}.`, `${contractor.awaiting.length} ${contractor.awaiting.length === 1 ? "taak wacht" : "taken wachten"} op jou in ${projectName}.`)
                  : text(`Nothing is waiting for you on ${projectName}.`, `Er wacht niets op jou in ${projectName}.`)
                : clientView.openReview.length
                  ? text(`${clientView.openReview.length} ${clientView.openReview.length === 1 ? "item is" : "items are"} waiting for you on ${projectName}.`, `${clientView.openReview.length} ${clientView.openReview.length === 1 ? "item wacht" : "items wachten"} op jou in ${projectName}.`)
                  : text(`Here is the status of ${projectName}.`, `Hier zie je de status van ${projectName}.`)}
              {mode === "contractor" && contractor.overdue.length ? <strong className="portal-welcome-late"> {text(`${contractor.overdue.length} overdue.`, `${contractor.overdue.length} over tijd.`)}</strong> : null}
            </p>
          </section>
        ) : null}
        <SectionNav
          wrap
          label={mode === "contractor" ? text("Contractor portal", "Aannemersportaal") : text("Client portal", "Opdrachtgeversportaal")}
          items={sections.map((item) => ({ id: item.id, more: "more" in item, icon: item.icon, label: item.label, count: item.count, selected: section === item.id, onSelect: () => setSection(item.id) }))}
        />
        {linkGone && section === "dashboard" ? <p className="portal-note portal-page-note" role="status">{text("This item is no longer shared with you.", "Dit item wordt niet meer met je gedeeld.")}</p> : null}
        {staleQuery ? (
          <p className="portal-note portal-page-note" role="status">
            {staleQuery.fetchStatus === "paused"
              ? text("No connection. You see what was loaded last.", "Geen verbinding. Je ziet wat het laatst is geladen.")
              : text("The page could not be refreshed. You see what was loaded last.", "De pagina kon niet worden vernieuwd. Je ziet wat het laatst is geladen.")}
            <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={refresh}><RefreshCw size={14} /> {text("Retry", "Opnieuw")}</button>
          </p>
        ) : null}
        <div className="portal-section">{body}</div>
      </Main>
      {openShare && snapshot ? (
        <ShareDetail
          client={client}
          share={openShare}
          snapshot={snapshot}
          rights={rights}
          buildingName={buildingName(openShare.building_id)}
          defaultBuildingId={openShare.building_id ?? buildings[0]?.id ?? ""}
          close={() => { setOpenShareId(null); clearFocus(); }}
          changed={refresh}
          readOnly={readOnly}
        />
      ) : null}
    </div>
  );
}

type ProjectStatusData = {
  actions: { open: number; inProgress: number; ready: number; done: number; overdue: number };
  findings: { open: number; ready: number; closed: number; overdue: number };
  inspections: { planned: number; passed: number; failed: number };
  contractorTasks: Array<{ id: string; code: string | null; title: string; party: string; recordType: string; requestedAction: string; status: string; dueAt: string | null }>;
};

const finishedTaskStatuses = new Set(["closed", "accepted", "verified", "approved", "superseded"]);

/**
 * The status of all work on the project for the client (client request 11-12-2026): counts per
 * status and every task assigned to a contractor. Statuses only: the records stay with CODECO.
 */
function projectStatusQuery(client: SupabaseClient, projectId: string) {
  return {
    queryKey: ["portal-project-status", projectId],
    queryFn: async () => {
      const result = await client.rpc("portal_project_status", { p_project_id: projectId });
      if (result.error) throw result.error;
      return result.data as ProjectStatusData;
    },
    refetchInterval: 60_000,
  };
}

function ProjectStatus({ client, projectId, compact = false, openAll }: { client: SupabaseClient; projectId: string; compact?: boolean; openAll?: () => void }) {
  const { language, locale, text } = useLanguage();
  const query = useQuery(projectStatusQuery(client, projectId));
  if (query.isLoading) return <PortalPanel title={text("Status of the work", "Status van het werk")}><p className="portal-loading"><Loader2 className="spin" size={16} /> {text("Loading…", "Laden…")}</p></PortalPanel>;
  if (!query.data) return <PortalPanel title={text("Status of the work", "Status van het werk")}><p className="field-warning" role="alert">{text("The status could not be loaded.", "De status kon niet worden geladen.")} <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => void query.refetch()}><RefreshCw size={14} /> {text("Retry", "Opnieuw")}</button></p></PortalPanel>;
  const { actions, findings, inspections, contractorTasks } = query.data;
  const openTasks = contractorTasks.filter((task) => !finishedTaskStatuses.has(task.status));
  const doneTasks = contractorTasks.length - openTasks.length;
  const overdue = actions.overdue + findings.overdue;
  const tasks = compact ? openTasks.slice(0, 5) : contractorTasks;
  return (
    <>
      <div className="portal-stats" role="list" aria-label={text("Status of the work", "Status van het werk")}>
        <PortalStat icon={<UserCheck size={20} />} value={openTasks.length} label={text("Contractor tasks open", "Taken aannemers open")} done={doneTasks} />
        <PortalStat icon={<ListTodo size={20} />} value={actions.open + actions.inProgress} label={text("Open actions", "Open acties")} done={actions.done} checking={actions.ready} />
        <PortalStat icon={<AlertTriangle size={20} />} value={findings.open + findings.ready} label={text("Open issues / NCRs", "Open issues / NCR's")} done={findings.closed} />
        <PortalStat icon={<CalendarClock size={20} />} value={overdue} label={text("Actions and issues overdue", "Acties en issues te laat")} tone={overdue ? "red" : undefined} />
      </div>
      {compact ? null : (
        <div className="portal-stats" role="list" aria-label={text("Inspections", "Inspecties")}>
          <PortalStat icon={<CalendarClock size={20} />} value={inspections.planned} label={text("Inspections planned", "Inspecties gepland")} />
          <PortalStat icon={<CheckCircle2 size={20} />} value={inspections.passed} label={text("Inspections passed", "Inspecties goedgekeurd")} />
          <PortalStat icon={<Eye size={20} />} value={inspections.failed} label={text("Inspections failed", "Inspecties afgekeurd")} tone={inspections.failed ? "amber" : undefined} />
          <PortalStat icon={<ListChecks size={20} />} value={actions.ready + findings.ready} label={text("Ready for CODECO check", "Klaar voor controle door CODECO")} />
        </div>
      )}
      <PortalPanel title={compact ? text("Open contractor tasks", "Open taken van aannemers") : text("Contractor tasks", "Taken van aannemers")}>
        {tasks.length ? (
          <ul className="portal-list portal-task-list">
            {tasks.map((task) => {
              // The same rule as the contractor's own portal: late only while the contractor has to act.
              const late = isOverdueShare({ status: task.status, due_at: task.dueAt, requested_action: task.requestedAction });
              return (
                <li className="ui-list-row portal-task" key={task.id}>
                  <span className="portal-row-main">
                    <span className="ui-list-row__code">{task.code ?? label(recordTypeLabels, task.recordType, language)} · {task.party}</span>
                    <span className="ui-list-row__title">{task.title}</span>
                    <span className="ui-list-row__meta">{label(requestedActionLabels, task.requestedAction, language)}{task.dueAt ? ` · ${text("due", "uiterlijk")} ${formatDate(task.dueAt, locale)}` : ""}</span>
                  </span>
                  <span className="portal-row-side">
                    {late ? <span className="ui-status-badge ui-status-badge--red"><AlertTriangle size={12} /> {text("Overdue", "Te laat")}</span> : null}
                    <ShareStatusBadge status={task.status} language={language} />
                  </span>
                </li>
              );
            })}
          </ul>
        ) : <p className="record-list-empty">{compact ? text("No contractor task is open.", "Er staat geen taak van een aannemer open.") : text("No task has been assigned to a contractor yet.", "Er is nog geen taak aan een aannemer toegewezen.")}</p>}
        {compact && openAll ? <button className="ui-button ui-button--quiet ui-button--sm portal-more" type="button" onClick={openAll}><ListChecks size={14} /> {text("All tasks and statuses", "Alle taken en statussen")}</button> : null}
      </PortalPanel>
    </>
  );
}

function PortalStat({ icon, value, label: name, tone, done, checking = 0 }: { icon: ReactNode; value: number; label: string; tone?: "red" | "amber"; /** Finished items: adds a bar of how far the work is. */ done?: number; /** Reported ready, not finished yet; counts in the total only. */ checking?: number }) {
  const { text } = useLanguage();
  const total = value + checking + (done ?? 0);
  return (
    <div className={`ui-stat portal-stat${tone ? ` portal-stat--${tone}` : ""}`} role="listitem">
      <span className="ui-stat__icon" aria-hidden="true">{icon}</span>
      <span className="ui-stat__value">{value}</span>
      <span className="ui-stat__label">{name}</span>
      {done !== undefined && total ? <>
        <span className="portal-stat__bar" aria-hidden="true"><i style={{ width: `${(done / total) * 100}%` }} />{checking ? <i data-tone="amber" style={{ width: `${(checking / total) * 100}%` }} /> : null}</span>
        <small>{text(`${done} of ${total} done${checking ? ` · ${checking} being checked` : ""}`, `${done} van ${total} gereed${checking ? ` · ${checking} in controle` : ""}`)}</small>
      </> : null}
    </div>
  );
}

function PortalPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="ui-panel portal-panel">
      <div className="ui-panel__heading"><h2>{title}</h2></div>
      {children}
    </section>
  );
}

function PortalRow({ share, language, locale, text, buildingName, open }: {
  share: PortalShare; language: "en" | "nl"; locale: string; text: (en: string, nl: string) => string; buildingName: string; open: () => void;
}) {
  const overdue = isOverdueShare(share);
  return (
    <button className="ui-list-row portal-row" type="button" onClick={open}>
      <span className="portal-row-main">
        <span className="ui-list-row__code">{share.record_code ?? label(recordTypeLabels, share.record_type, language)} · {label(recordTypeLabels, share.record_type, language)}{share.publication_version > 1 ? ` · v${share.publication_version}` : ""}</span>
        <span className="ui-list-row__title">{share.title}</span>
        <span className="ui-list-row__meta">
          {label(requestedActionLabels, share.requested_action, language)}
          {share.due_at ? ` · ${text("due", "uiterlijk")} ${formatDate(share.due_at, locale)}` : ""}
          {buildingName ? ` · ${buildingName}` : ""}
          {share.round > 1 ? ` · ${text("round", "ronde")} ${share.round}` : ""}
        </span>
      </span>
      <span className="portal-row-side">
        {overdue ? <span className="ui-status-badge ui-status-badge--red"><AlertTriangle size={12} /> {text("Overdue", "Te laat")}</span> : null}
        <PartyStatusBadge share={share} language={language} />
      </span>
    </button>
  );
}

function PublicationList({ shares, language, locale, text, open }: {
  shares: PortalShare[]; language: "en" | "nl"; locale: string; text: (en: string, nl: string) => string; open: (id: string) => void;
}) {
  const [type, setType] = useState("");
  const [period, setPeriod] = useState("");
  const filtered = shares.filter((share) => (!type || share.publication_type === type)
    && (!period || (share.period_start ?? "").slice(0, 7) === period || (share.period_end ?? "").slice(0, 7) === period));
  const typeName = (id: string | null) => publicationTypes.find((item) => item.id === id)?.[language] ?? id ?? "";
  return (
    <PortalPanel title={text("Reports & publications", "Rapporten")}>
      <div className="portal-filters">
        <label className="form-field"><span>{text("Report type", "Rapporttype")}</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">{text("All", "Alle")}</option>
            {publicationTypes.map((item) => <option key={item.id} value={item.id}>{item[language]}</option>)}
          </select>
        </label>
        <label className="form-field"><span>{text("Reporting period (month)", "Rapportageperiode (maand)")}</span>
          <input type="month" value={period} onChange={(event) => setPeriod(event.target.value)} />
        </label>
      </div>
      {filtered.length ? (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead><tr>
              <th>{text("Report", "Rapport")}</th><th>{text("Type", "Type")}</th><th>{text("Period", "Periode")}</th>
              <th>{text("Issued", "Uitgegeven")}</th><th>{text("Version", "Versie")}</th><th>{text("Status", "Status")}</th>
            </tr></thead>
            <tbody>
              {filtered.map((share) => (
                <tr key={share.id}>
                  <td><button className="portal-link" type="button" onClick={() => open(share.id)}>{share.title}</button></td>
                  <td>{typeName(share.publication_type)}</td>
                  <td>{share.period_start ? `${formatDate(share.period_start, locale)}${share.period_end && share.period_end !== share.period_start ? ` – ${formatDate(share.period_end, locale)}` : ""}` : ""}</td>
                  <td>{formatDate(share.assigned_at, locale)}</td>
                  <td>v{share.publication_version}{share.status === "published" ? ` · ${text("current", "actueel")}` : ""}</td>
                  <td><PartyStatusBadge share={share} language={language} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="record-list-empty">{text("No report has been published for this selection.", "Voor deze selectie is geen rapport gepubliceerd.")}</p>}
    </PortalPanel>
  );
}

function SharedDocuments({ snapshot, shares, open }: { snapshot: PortalSnapshot; shares: PortalShare[]; open: (id: string) => void }) {
  const { language, locale, text } = useLanguage();
  if (!shares.length) return <PortalPanel title={text("Shared documents", "Gedeelde documenten")}><p className="record-list-empty">{text("No documents have been shared.", "Er zijn geen documenten gedeeld.")}</p></PortalPanel>;
  return (
    <PortalPanel title={text("Shared documents", "Gedeelde documenten")}>
      <div className="portal-table-wrap">
        <table className="portal-table">
          <thead><tr><th>{text("Number", "Nummer")}</th><th>{text("Title", "Titel")}</th><th>{text("Released revision", "Vrijgegeven revisie")}</th><th>{text("Status", "Status")}</th><th>{text("Shared", "Gedeeld")}</th></tr></thead>
          <tbody>
            {shares.map((share) => {
              const document = snapshot.documents.get(share.record_id);
              // The newest revision released to this share (F15); the register's internal current pointer is not shown.
              const current = snapshot.revisions.filter((revision) => revision.share_id === share.id).sort((a, b) => String(b.uploaded_at).localeCompare(String(a.uploaded_at)))[0];
              const status = statusMeta(current?.review_status ?? "");
              return (
                <tr key={share.id}>
                  <td>{document?.document_number ?? "–"}</td>
                  <td><button className="portal-link" type="button" onClick={() => open(share.id)}>{document?.title ?? share.title}</button><small className="portal-cell-meta">{partyStatus(share)[language]}</small></td>
                  <td>{current?.revision ?? "–"}</td>
                  <td><span className={toneClass[status.tone] ?? toneClass.neutral}>{language === "nl" ? status.nl : status.en}</span></td>
                  <td>{formatDate(share.assigned_at, locale)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </PortalPanel>
  );
}

function PhotoThumb({ client, fileId, alt }: { client: SupabaseClient; fileId: string; alt: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void loadProjectFilePreviewObjectUrl(client, fileId).then((value) => {
      objectUrl = value.url;
      if (active) setUrl(value.url); else URL.revokeObjectURL(value.url);
    }).catch(() => undefined);
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [client, fileId]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} loading="lazy" /> : <Camera size={22} aria-hidden="true" />;
}

function PhotoGrid({ client, shares, snapshot, open }: { client: SupabaseClient; shares: PortalShare[]; snapshot: PortalSnapshot; open: (id: string) => void }) {
  const { language, locale } = useLanguage();
  return (
    <div className="portal-photo-grid">
      {shares.map((share) => {
        const file = snapshot.files.get(share.record_id);
        const isImage = (file?.mime_type ?? "").startsWith("image/");
        return (
          <button key={share.id} type="button" className="portal-photo" onClick={() => open(share.id)}>
            <span className="portal-photo-frame">{isImage ? <PhotoThumb client={client} fileId={share.record_id} alt={share.title} /> : <FileText size={22} aria-hidden="true" />}</span>
            <span className="portal-photo-caption"><strong>{share.title}</strong><small>{partyStatus(share)[language]} · {formatDate(share.assigned_at, locale)}</small></span>
          </button>
        );
      })}
    </div>
  );
}

function ContractorResponses({ client, projectId, snapshot, readOnly, openShare }: { client: SupabaseClient; projectId: string; snapshot: PortalSnapshot; /** CODECO looks along: its own rights would list submissions the contractor cannot read. */ readOnly: boolean; openShare: (id: string) => void }) {
  const { language, locale, text } = useLanguage();
  const submissions = useQuery({
    queryKey: ["portal-own-submissions", projectId],
    enabled: !readOnly,
    queryFn: async () => {
      const result = await client.from("project_register_entries").select("id,register_type,entry_number,title,status,occurred_at,created_at").eq("project_id", projectId)
        .in("register_type", ["wcr", "rfi", "rfa", "inspection_request"]).order("created_at", { ascending: false }).limit(200);
      if (result.error) throw result.error;
      return result.data ?? [];
    },
  });
  const responded = snapshot.shares.filter((share) => snapshot.events.some((event) => event.share_id === share.id && event.actor_side === "contractor" && !["view", "download"].includes(event.action)));
  return (
    <>
      <PortalPanel title={text("My responses", "Mijn reacties")}>
        {responded.length ? (
          <div className="portal-list">
            {responded.map((share) => {
              const last = snapshot.events.filter((event) => event.share_id === share.id && event.actor_side === "contractor").at(-1);
              return (
                <button key={share.id} type="button" className="ui-list-row portal-row" onClick={() => openShare(share.id)}>
                  <span className="portal-row-main">
                    <span className="ui-list-row__code">{share.record_code} · {label(recordTypeLabels, share.record_type, language)}</span>
                    <span className="ui-list-row__title">{share.title}</span>
                    <span className="ui-list-row__meta">{last ? `${label(eventLabels, last.action, language)} · ${formatDate(last.created_at, locale, true)}` : ""}</span>
                  </span>
                  <span className="portal-row-side"><PartyStatusBadge share={share} language={language} /></span>
                </button>
              );
            })}
          </div>
        ) : <p className="record-list-empty">{text("No responses yet.", "Nog geen reacties.")}</p>}
      </PortalPanel>
      {/* The contractor roles do not read submissions; the panel is there for an account that does. */}
      {submissions.data?.length || submissions.isError ? <PortalPanel title={text("My submissions (RFI, RFA, WCR, inspection request)", "Mijn indieningen (RFI, RFA, WCR, inspectieaanvraag)")}>
        {submissions.data?.length ? (
          <div className="portal-list">
            {submissions.data.map((entry) => (
              <div key={String(entry.id)} className="ui-list-row">
                <span className="portal-row-main">
                  <span className="ui-list-row__code">{String(entry.entry_number)} · {typeText(String(entry.register_type), text)}</span>
                  <span className="ui-list-row__title">{String(entry.title)}</span>
                  <span className="ui-list-row__meta">{formatDate(String(entry.created_at), locale)}</span>
                </span>
                <span className="ui-status-badge ui-status-badge--blue">{statusText(String(entry.status), text)}</span>
              </div>
            ))}
          </div>
        ) : <LoadError message={text("Your submissions could not be loaded.", "Je indieningen konden niet worden geladen.")} retry={() => void submissions.refetch()} />}
      </PortalPanel> : null}
    </>
  );
}

function DecisionLog({ snapshot, correspondence, open }: { snapshot: PortalSnapshot; correspondence: PortalShare[]; open: (id: string) => void }) {
  const { language, locale, text } = useLanguage();
  const decisions = decisionLog(snapshot.events) as PortalEvent[];
  const shareById = new Map(snapshot.shares.map((share) => [share.id, share]));
  const letters = [...correspondence, ...snapshot.shares.filter((share) => share.record_type === "document" && snapshot.documents.get(share.record_id)?.folder_code === "09")];
  return (
    <>
      <PortalPanel title={text("Decision log", "Besluitenlog")}>
        {decisions.length ? (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{text("Date", "Datum")}</th><th>{text("Item", "Item")}</th><th>{text("Decision", "Besluit")}</th><th>{text("By", "Door")}</th><th>{text("Comment", "Opmerking")}</th></tr></thead>
              <tbody>
                {decisions.map((event) => {
                  const share = shareById.get(event.share_id);
                  return (
                    <tr key={event.id}>
                      <td>{formatDate(event.created_at, locale, true)}</td>
                      <td>{share ? <button className="portal-link" type="button" onClick={() => open(share.id)}>{share.record_code ?? share.title}</button> : ""}</td>
                      <td>{label(eventLabels, event.action, language)}</td>
                      <td>{event.actor_name ?? ""}</td>
                      <td>{event.comment ?? ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="record-list-empty">{text("Nothing recorded yet.", "Nog niets vastgelegd.")}</p>}
      </PortalPanel>
      <PortalPanel title={text("Correspondence", "Correspondentie")}>
        {letters.length ? <div className="portal-list">{letters.map((share) => (
          <button key={share.id} type="button" className="ui-list-row portal-row" onClick={() => open(share.id)}>
            <span className="portal-row-main"><span className="ui-list-row__code">{share.record_code}</span><span className="ui-list-row__title">{share.title}</span></span>
            <span className="portal-row-side"><PartyStatusBadge share={share} language={language} /></span>
          </button>
        ))}</div> : <p className="record-list-empty">{text("No correspondence has been shared.", "Er is geen correspondentie gedeeld.")}</p>}
      </PortalPanel>
    </>
  );
}

function PortalHistory({ title, client, projectId, snapshot, notifications, failed, open, refresh }: {
  /** The contractor has its completed items under "History". */ title: string;
  failed: boolean;
  client: SupabaseClient; projectId: string; snapshot: PortalSnapshot; /** Null in a preview. */ notifications: Array<{ id: string; title: string; body: string; source_id: string | null; created_at: string; read_at: string | null }> | null;
  open: (id: string) => void; refresh: () => void;
}) {
  const { language, locale, text } = useLanguage();
  const shareById = new Map(snapshot.shares.map((share) => [share.id, share]));
  /** The notification that was pressed while its item is no longer shared. */
  const [goneId, setGoneId] = useState("");
  const events = snapshot.events.filter((event) => !["view"].includes(event.action)).slice().sort((a, b) => Number(b.sequence) - Number(a.sequence)).slice(0, 100);
  return (
    <>
      {notifications ? <PortalPanel title={text("Notifications", "Meldingen")}>
        {notifications.length ? (
          <NotificationHistory client={client} projectId={projectId} listKey="portal-notifications" columns="id,title,body,source_id,created_at,read_at" shown={notifications}>{(rows) => <div className="portal-list">
            {rows.map((item) => {
              const target = shareForLink(snapshot.shares, item.source_id) as PortalShare | null;
              const gone = Boolean(item.source_id) && !target;
              return (
                <Fragment key={item.id}>
                  <button type="button" className={`ui-list-row portal-row${item.read_at ? "" : " portal-row--unread"}`} onClick={() => {
                    if (!item.read_at) void client.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", item.id).then(({ error }) => { if (!error) refresh(); });
                    setGoneId(gone ? item.id : "");
                    if (target) open(target.id);
                  }}>
                    <span className="portal-row-main"><span className="ui-list-row__title">{notificationTitle(item.title, text)}</span><span className="ui-list-row__meta">{formatDate(item.created_at, locale, true)}</span></span>
                    {item.read_at ? null : <span className="ui-status-badge ui-status-badge--blue">{text("New", "Nieuw")}</span>}
                  </button>
                  {gone && goneId === item.id ? <p className="portal-note" role="status">{text("This item is no longer shared with you.", "Dit item wordt niet meer met je gedeeld.")}</p> : null}
                </Fragment>
              );
            })}
          </div>}</NotificationHistory>
        ) : failed ? <LoadError message={text("Notifications could not be loaded.", "De meldingen konden niet worden geladen.")} retry={refresh} />
          : <p className="record-list-empty">{text("No notifications.", "Geen meldingen.")}</p>}
      </PortalPanel> : null}
      <PortalPanel title={title}>
        {events.length ? (
          <ol className="portal-timeline">
            {events.map((event) => {
              const share = shareById.get(event.share_id);
              return (
                <li key={event.id}>
                  {/* One line: what happened · which record (a bare " · " was a grid row of its own). */}
                  <span><strong>{label(eventLabels, event.action, language)}</strong>{share ? <> · <button className="portal-link" type="button" onClick={() => open(share.id)}>{share.record_code ?? share.title}</button></> : null}</span>
                  <small>{eventWho(event, text)} · {formatDate(event.created_at, locale, true)}</small>
                </li>
              );
            })}
          </ol>
        ) : <p className="record-list-empty">{text("No history yet.", "Nog geen historie.")}</p>}
      </PortalPanel>
    </>
  );
}

/** The fields of a contractor response per record type (6.2). Stored in the event payload. */
function responseFields(share: PortalShare, language: "en" | "nl") {
  const name = (key: string) => label(payloadLabels, key, language);
  if (share.record_type === "finding") return [
    { key: "cause", label: name("cause"), type: "textarea" },
    { key: "corrective_action", label: name("corrective_action"), type: "textarea" },
    { key: "target_date", label: name("target_date"), type: "date" },
  ];
  if (share.record_type === "register_entry" && share.requested_action === "propose") return [
    { key: "justification", label: name("justification"), type: "textarea" },
    { key: "cost_impact", label: name("cost_impact"), type: "text" },
    { key: "time_impact_days", label: name("time_impact_days"), type: "number" },
  ];
  if (share.record_type === "register_entry") return [
    { key: "explanation", label: name("explanation"), type: "textarea" },
    { key: "mitigation", label: name("mitigation"), type: "textarea" },
  ];
  return [];
}

function ShareDetail({ client, share, snapshot, rights, buildingName, defaultBuildingId, close, changed, readOnly = false }: {
  readOnly?: boolean;
  client: SupabaseClient; share: PortalShare; snapshot: PortalSnapshot; rights: { respond: boolean; review: boolean; approve: boolean };
  buildingName: string; defaultBuildingId: string; close: () => void; changed: () => void;
}) {
  const { language, locale, text } = useLanguage();
  useBackToClose(true, close);
  const [step, setStep] = useState("");
  const [comment, setComment] = useState("");
  const [payload, setPayload] = useState<Record<string, string>>({});
  // "Send to app": the representative's handwritten signature and job, for a share that asks for a signature.
  const [signature, setSignature] = useState<HandwrittenSignature | null>(null);
  const [position, setPosition] = useState("");
  const [uploads, setUploads] = useState<Array<{ id: string; name: string }>>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The step was sent: the draft is closed until another step is chosen. */
  const [sent, setSent] = useState(false);
  const [preview, setPreview] = useState<SharedFile | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => { if (!readOnly) void recordPortalAccess(client, share.id, "view"); }, [client, share.id, readOnly]);

  const steps = portalStepsFor(share, rights) as string[];
  const files = snapshot.shareFiles.filter((item) => item.share_id === share.id);
  const filesFrom = (source: string) => files.filter((item) => item.source === source).map((item) => snapshot.files.get(item.file_id)).filter((file): file is SharedFile => Boolean(file));
  const shared = filesFrom("shared");
  const responses = filesFrom("response");
  /** The shared photo itself, or the first photo with the item, stands in the window; the others open with "View". */
  const photos = shared.filter((file) => canPreview(file) && file.mime_type.startsWith("image/"));
  const photo = photos.find((file) => file.id === share.record_id) ?? photos[0];
  const rounds = eventsByRound(snapshot.events.filter((event) => event.share_id === share.id)) as Array<{ round: number; events: PortalEvent[] }>;
  const reason = turnReason(share, snapshot.events) as PortalEvent | null;
  const fields = step === "respond" ? responseFields(share, language) : [];
  const document = share.record_type === "document" ? snapshot.documents.get(share.record_id) : undefined;
  const revisions = document ? snapshot.revisions.filter((revision) => revision.share_id === share.id).sort((a, b) => String(b.uploaded_at).localeCompare(String(a.uploaded_at))) : [];
  const latestReleased = revisions[0]?.id;
  const needsComment = step ? stepNeedsComment(step, share.audience) : false;
  const needsContent = share.audience === "contractor" && stepNeedsContent(step);
  const canUpload = share.audience === "contractor" && rights.respond && ["respond", "submit_evidence", "mark_complete", "comment"].includes(step);

  const filled = Boolean(comment.trim() || position.trim() || signature?.image || uploads.length || Object.values(payload).some((value) => value.trim()));
  const autosave = useFormAutosave({
    id: formDraftKey("portal-response", share.project_id, share.id),
    value: filled ? { step, comment, payload, signature, position, uploads } : null,
    enabled: !readOnly && steps.length > 0 && !sent,
    restore: (draft) => {
      if (!draft) return;
      setStep(steps.includes(draft.step) ? draft.step : "");
      setComment(draft.comment); setPayload(draft.payload); setSignature(draft.signature); setPosition(draft.position); setUploads(draft.uploads);
    },
  });
  const emptyForm = () => { setStep(""); setComment(""); setPayload({}); setSignature(null); setPosition(""); setUploads([]); };
  const finish = () => {
    emptyForm(); autosave.clear(); setSent(true); changed();
    // The answer is saved; CODECO's push goes out beside it and a failure there never reaches the sender.
    void requestProjectNotificationDispatch(client, share.project_id).catch(() => false);
  };

  const download = async (fileId: string) => {
    const file = snapshot.files.get(fileId);
    try {
      await downloadProjectFile(client, fileId, file?.original_name ?? "file");
      if (!readOnly) void recordPortalAccess(client, share.id, "download", fileId);
    } catch (caught) {
      setError(`${text("The file could not be downloaded.", "Het bestand kon niet worden gedownload.")} ${userFacingError(caught, text)}`);
    }
  };

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setError("");
    const failed: string[] = [];
    for (const file of Array.from(list)) {
      try {
        setProgress(0);
        const result = await uploadProjectFile(client, {
          projectId: share.project_id,
          buildingId: defaultBuildingId,
          category: file.type.startsWith("image/") ? "photo" : "evidence",
          file,
          onProgress: setProgress,
        });
        setUploads((current) => [...current, { id: result.fileId, name: file.name }]);
      } catch (caught) {
        failed.push(`${file.name}: ${userFacingError(caught, text)}`);
      } finally {
        setProgress(null);
      }
    }
    if (failed.length) setError(failed.join(" "));
  };

  const contentHint = text("Write something or add a file.", "Schrijf iets of voeg een bestand toe.");

  const submit = async () => {
    if (!step) return;
    if (step === "sign") {
      if (!signature?.image) { setError(text("Sign in the box first.", "Teken eerst in het vak.")); return; }
      setBusy(true);
      setError("");
      try {
        await signInPortal(client, { shareId: share.id, signatureImage: signature.image, position, comment });
        finish();
      } catch (caught) {
        setError(portalError(caught, text));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (needsComment && !comment.trim()) { setError(text("Add a comment.", "Voeg een opmerking toe.")); return; }
    if (needsContent && !filled) { setError(contentHint); return; }
    setBusy(true);
    setError("");
    try {
      const cleanPayload = Object.fromEntries(Object.entries(payload).filter(([, value]) => value.trim()));
      await respondInPortal(client, { shareId: share.id, action: step, comment, payload: cleanPayload, fileIds: uploads.map((item) => item.id) });
      finish();
    } catch (caught) {
      setError(portalError(caught, text));
    } finally {
      setBusy(false);
    }
  };

  // The step CODECO asked for is the one primary button until another step is chosen.
  const expectedStep = expectedStepFor(share, steps);

  const stepLabel = (id: string) => ({
    acknowledge: text("Acknowledge receipt", "Ontvangst bevestigen"),
    sign: text("Sign", "Ondertekenen"),
    respond: share.status === "returned" ? text("Resubmit", "Opnieuw indienen") : text("Respond", "Reageren"),
    submit_evidence: text("Submit evidence", "Bewijs indienen"),
    mark_complete: text("Report complete", "Gereed melden"),
    comment: text("Comment", "Opmerking"),
    approve: text("Approve", "Goedkeuren"),
    reject: text("Reject", "Afwijzen"),
    request_clarification: text("Request clarification", "Verduidelijking vragen"),
  } as Record<string, string>)[id] ?? id;

  return (
    <>
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !(step && filled) && close()}>
      <aside className="modal portal-detail" role="dialog" aria-modal="true" aria-label={share.title}>
        <div className="portal-detail-head">
          <div>
            <span className="record-number">{share.record_code ?? label(recordTypeLabels, share.record_type, language)} · {label(recordTypeLabels, share.record_type, language)}</span>
            <h2>{share.title}</h2>
          </div>
          <button className="icon-button" type="button" aria-label={text("Close", "Sluiten")} onClick={close}><X size={18} /></button>
        </div>
        {reason ? <p className="portal-summary"><strong>{label(eventLabels, reason.action, language)} · CODECO:</strong> {reason.comment}</p> : null}
        <dl className="portal-facts">
          <div><dt>{text("Status", "Status")}</dt><dd><PartyStatusBadge share={share} language={language} /></dd></div>
          <div><dt>{text("Requested", "Gevraagd")}</dt><dd>{label(requestedActionLabels, share.requested_action, language)}</dd></div>
          {share.due_at ? <div><dt>{text("Due", "Uiterlijk")}</dt><dd>{formatDate(share.due_at, locale, true)}{isOverdueShare(share) ? ` · ${text("overdue", "te laat")}` : ""}</dd></div> : null}
          <div><dt>{text("Priority", "Prioriteit")}</dt><dd>{priorityText(share.priority, text)}</dd></div>
          {buildingName ? <div><dt>{text("Location", "Locatie")}</dt><dd>{buildingName}</dd></div> : null}
          <div><dt>{share.record_type === "publication" ? text("Published", "Gepubliceerd") : text("Assigned", "Toegewezen")}</dt><dd>{formatDate(share.assigned_at, locale, true)}</dd></div>
          {share.record_type === "publication" ? <div><dt>{text("Version", "Versie")}</dt><dd>v{share.publication_version}{share.status === "superseded" ? ` · ${text("superseded", "vervangen")}` : ` · ${text("current", "actueel")}`}</dd></div> : null}
          {share.round > 1 ? <div><dt>{text("Round", "Ronde")}</dt><dd>{share.round}</dd></div> : null}
        </dl>
        {share.visible_summary ? <p className="portal-summary">{share.visible_summary}</p> : null}
        {share.audience === "contractor" && share.requested_action === "acknowledge" ? (
          <p className="portal-note">{text("Acknowledging receipt confirms you received this item. It is not agreement on liability, cost or time.", "Ontvangst bevestigen betekent dat je dit item hebt ontvangen. Het is geen akkoord over aansprakelijkheid, kosten of tijd.")}</p>
        ) : null}
        {share.audience === "client" && share.requested_action === "approve" ? (
          <p className="portal-note">{text("Approval has only the effect agreed for this approval type. Acknowledging receipt is not approval.", "Goedkeuring heeft alleen het effect dat voor dit type is afgesproken. Ontvangst bevestigen is geen goedkeuring.")}</p>
        ) : null}

        {revisions.length ? (
          <section className="portal-detail-section">
            <h3>{text("Revisions", "Revisies")}</h3>
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead><tr><th>{text("Revision", "Revisie")}</th><th>{text("Status", "Status")}</th><th>{text("Issue date", "Datum")}</th><th>{text("File", "Bestand")}</th></tr></thead>
                <tbody>
                  {revisions.map((revision) => {
                    const status = statusMeta(revision.review_status);
                    const available = files.some((item) => item.file_id === revision.file_id);
                    const file = snapshot.files.get(revision.file_id);
                    return (
                      <tr key={revision.id} className={revision.id === latestReleased ? "portal-current" : ""}>
                        <td>{revision.revision}{revision.id === latestReleased ? ` · ${text("latest released", "laatst vrijgegeven")}` : ""}</td>
                        <td><span className={toneClass[status.tone] ?? toneClass.neutral}>{language === "nl" ? status.nl : status.en}</span></td>
                        <td>{formatDate(revision.issue_date, locale)}</td>
                        <td>{available ? <div className="portal-steps">
                          {canPreview(file) ? <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => setPreview(file)}><Eye size={14} /> {text("View", "Bekijken")}</button> : null}
                          <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => void download(revision.file_id)}><Download size={14} /> {text("Download", "Downloaden")}</button>
                        </div> : <small>{text("Not shared", "Niet gedeeld")}</small>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {!revisions.length && shared.length ? (
          <section className="portal-detail-section">
            <h3>{text("Files from CODECO", "Bestanden van CODECO")}</h3>
            {photo ? <figure className="portal-photo-large"><PhotoThumb client={client} fileId={photo.id} alt={photo.original_name} /></figure> : null}
            <FileList files={shared} download={download} view={setPreview} />
          </section>
        ) : null}
        {responses.length ? (
          <section className="portal-detail-section">
            <h3>{share.audience === "contractor" ? text("Your files", "Jouw bestanden") : text("Files", "Bestanden")}</h3>
            <FileList files={responses} download={download} view={setPreview} />
          </section>
        ) : null}

        {steps.length ? (
          <section className="portal-detail-section portal-respond">
            <h3>{text("Your step", "Jouw stap")}</h3>
            <div className="portal-steps" role="group" aria-label={text("Your step", "Jouw stap")}>
              {steps.map((id) => (
                <button key={id} type="button" className={`ui-button ui-button--md ${(step ? step === id : expectedStep === id) ? "ui-button--primary" : "ui-button--secondary"}`} aria-pressed={step === id} onClick={() => { setStep(id); setError(""); setSent(false); }}>
                  {stepIcons[id]}
                  {stepLabel(id)}
                </button>
              ))}
            </div>
            {filled ? <DraftNotice status={autosave.status} savedAt={autosave.savedAt} onDiscard={() => { emptyForm(); setError(""); autosave.discard(); }} /> : null}
            {step ? (
              <div className="portal-response-form">
                {fields.map((field) => (
                  <label key={field.key} className="form-field">
                    <span>{field.label}</span>
                    {field.type === "textarea"
                      ? <textarea rows={3} value={payload[field.key] ?? ""} onChange={(event) => setPayload((current) => ({ ...current, [field.key]: event.target.value }))} />
                      : <input type={field.type} value={payload[field.key] ?? ""} onChange={(event) => setPayload((current) => ({ ...current, [field.key]: event.target.value }))} />}
                  </label>
                ))}
                {step === "sign" ? (
                  <>
                    <SignatureField
                      label={share.audience === "client" ? text("Client representative", "Vertegenwoordiger opdrachtgever") : text("Contractor representative", "Vertegenwoordiger aannemer")}
                      party={{ label: share.audience === "client" ? text("Client", "Opdrachtgever") : text("Contractor", "Aannemer"), tone: "other" }}
                      declaration={text(
                        "By signing you acknowledge receipt of this record. It is not agreement on liability, cost or time.",
                        "Met je handtekening bevestig je de ontvangst van deze registratie. Het is geen akkoord over aansprakelijkheid, kosten of tijd.",
                      )}
                      hint={text("Your signature is added to the record's sign-off log.", "Je handtekening wordt aan het ondertekeningslog van de registratie toegevoegd.")}
                      value={signature}
                      onChange={setSignature}
                    />
                    <label className="form-field">
                      <span>{text("Position (optional)", "Functie (optioneel)")}</span>
                      <input value={position} maxLength={120} onChange={(event) => setPosition(event.target.value)} />
                    </label>
                  </>
                ) : null}
                {step !== "acknowledge" ? (
                  <label className="form-field">
                    <span>{needsComment ? text("Comment (required)", "Opmerking (verplicht)") : text("Comment", "Opmerking")}</span>
                    <textarea rows={3} value={comment} aria-describedby={needsContent ? "portal-content-hint" : undefined} onChange={(event) => setComment(event.target.value)} />
                  </label>
                ) : null}
                {needsContent ? <small className="form-helper" id="portal-content-hint">{contentHint}</small> : null}
                {canUpload ? (
                  <div className="portal-upload">
                    <input ref={fileInput} className="visually-hidden" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx" onChange={(event) => { void upload(event.currentTarget.files); event.currentTarget.value = ""; }} />
                    <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={progress !== null} onClick={() => fileInput.current?.click()}><Upload size={15} /> {text("Add file or photo", "Bestand of foto toevoegen")}</button>
                    {progress !== null ? <span role="status">{text("Uploading", "Uploaden")} {progress}%</span> : null}
                    {uploads.length ? <ul className="portal-upload-list">{uploads.map((item) => <li key={item.id}><Paperclip size={13} /> <span>{item.name}</span><button className="icon-button" type="button" disabled={busy} aria-label={text(`Remove ${item.name}`, `${item.name} verwijderen`)} onClick={() => setUploads((current) => current.filter((other) => other.id !== item.id))}><X size={15} /></button></li>)}</ul> : null}
                  </div>
                ) : null}
                <div className="portal-response-actions">
                  <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { setStep(""); setError(""); }}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
                  <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || progress !== null} onClick={() => void submit()}>{busy ? <Loader2 className="spin" size={15} /> : stepIcons[step]} {stepLabel(step)}</button>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
        {sent ? <p className="portal-note" role="status">{text("Sent to CODECO.", "Verstuurd naar CODECO.")}</p> : null}
        {error ? <p className="field-warning" role="alert">{error}</p> : null}

        <section className="portal-detail-section">
          <h3><History size={15} /> {text("History", "Historie")}</h3>
          {rounds.map(({ round, events }) => (
            <div key={round} className="portal-round">
              {rounds.length > 1 ? <span className="portal-round-label">{text("Round", "Ronde")} {round}</span> : null}
              <ol className="portal-timeline">
                {events.map((event) => (
                  <li key={event.id}>
                    <strong>{label(eventLabels, event.action, language)}</strong>
                    <small>{eventWho(event, text)} · {formatDate(event.created_at, locale, true)}</small>
                    {event.comment ? <p>{event.comment}</p> : null}
                    {visiblePayload(event.payload).length ? (
                      <dl className="portal-payload">
                        {visiblePayload(event.payload).map(([key, value]) => (
                          <div key={key}><dt>{label(payloadLabels, key, language)}</dt><dd>{String(value)}</dd></div>
                        ))}
                      </dl>
                    ) : null}
                    {event.file_ids?.length ? <small className="portal-timeline-files"><Paperclip size={12} /> {text(`${event.file_ids.length} file(s)`, `${event.file_ids.length} bestand(en)`)}</small> : null}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      </aside>
    </div>
    {preview ? <FilePreview client={client} file={preview} close={() => setPreview(null)} /> : null}
    </>
  );
}

type SharedFile = NonNullable<ReturnType<PortalSnapshot["files"]["get"]>>;

/** What a browser can show by itself; anything else is downloaded. */
function canPreview(file: SharedFile | undefined): file is SharedFile {
  return /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(file?.mime_type ?? "");
}

/** A shared photo or PDF, on top of the item it belongs to. */
function FilePreview({ client, file, close }: { client: SupabaseClient; file: SharedFile; close: () => void }) {
  const { text } = useLanguage();
  useBackToClose(true, close);
  const [shown, setShown] = useState<{ url: string; mimeType: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void loadProjectFilePreviewObjectUrl(client, file.id).then((value) => {
      objectUrl = value.url;
      if (active) setShown(value); else URL.revokeObjectURL(value.url);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [client, file.id]);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <aside className="modal portal-detail" role="dialog" aria-modal="true" aria-label={file.original_name}>
        <div className="portal-detail-head">
          <h2>{file.original_name}</h2>
          <button className="icon-button" type="button" aria-label={text("Close", "Sluiten")} onClick={close}><X size={18} /></button>
        </div>
        {shown ? <DocumentPreview url={shown.url} mimeType={shown.mimeType} title={file.original_name} />
          : failed ? <p className="field-warning" role="alert">{text("The file could not be opened. Check your connection and try again.", "Het bestand kon niet worden geopend. Controleer je verbinding en probeer het opnieuw.")}</p>
            : <p className="portal-loading"><Loader2 className="spin" size={16} /> {text("Loading…", "Laden…")}</p>}
      </aside>
    </div>
  );
}

function FileList({ files, download, view }: { files: SharedFile[]; download: (id: string) => Promise<void>; view: (file: SharedFile) => void }) {
  const { text } = useLanguage();
  return (
    <ul className="portal-files">
      {files.map((file) => (
        <li key={file.id}>
          <span>{file.mime_type.startsWith("image/") ? <Camera size={14} /> : <FileText size={14} />} {file.original_name}</span>
          <div className="portal-steps">
            {canPreview(file) ? <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => view(file)}><Eye size={14} /> {text("View", "Bekijken")}</button> : null}
            <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => void download(file.id)}><Download size={14} /> {text("Download", "Downloaden")}</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
