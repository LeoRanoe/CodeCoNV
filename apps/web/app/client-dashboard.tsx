"use client";

import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Camera,
  CheckCircle2,
  CloudSun,
  Activity,
  ClipboardCheck,
  ListChecks,
  ShieldAlert,
  FileCheck2,
  FileText,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  Ruler,
  Search,
  ShieldCheck,
  TimerReset,
  Wrench,
  Eraser,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ProgressRing, SplitBar, type BarPart } from "@/app/bars";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { LoadError } from "@/app/load-error";
import { ModuleIcon } from "@/app/forms/module-icon";
import { MoreActions } from "@/app/forms/more-actions";
import { useLanguage } from "@/lib/i18n";
import { plainWord } from "@/lib/plain-words";
import { nonPhotoCategoryList, photoSourceIds } from "@/lib/media/photo-library.mjs";
import { isOpenItem, siteDeadline } from "@/lib/actions/action-center.mjs";
import { isWorklistRegister, summarizeOpenWork, workItemFromAction, workItemFromFinding, workItemFromRegister } from "@/lib/actions/open-work.mjs";
import { getCachedProjectSnapshot, cacheProjectSnapshot } from "@/lib/offline/project-cache";
import type { ProjectRecentPhoto } from "@/lib/supabase/data";
import { loadProjectOperations } from "@/lib/supabase/operations";
import { pageAll, pageAllIn } from "@/lib/supabase/page-all.mjs";
import { useLiveProjectWeather } from "@/lib/weather-client";
import { statusText, typeText, priorityText } from "@/lib/status-labels";
import { loadProjectThumbnailUrl } from "@/lib/images/thumbnail";

/** One dashboard thumbnail, fetched through the private storage gateway like everywhere else. */
function EvidenceThumbnail({ client, fileId, alt }: { client: SupabaseClient | null; fileId: string; alt: string }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    if (!client) return;
    let active = true;
    // A small shared preview, not the camera original (see lib/images/thumbnail.ts).
    void loadProjectThumbnailUrl(client, fileId).then((url) => {
      if (active) setSource(url);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [client, fileId]);
  // A private object URL cannot pass through the Next image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return source ? <img src={source} alt={alt} loading="lazy" /> : <Camera size={20} />;
}

type DashboardEntry = {
  id: string;
  recordId: string;
  tab: SearchDestination;
  time: string;
  kind: string;
  title: string;
  detail: string;
  location: string;
  person: string;
  badgeTone?: "green" | "red";
};

type DashboardAction = {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_at?: string | null;
};

type DashboardWeather = {
  temperatureC: number;
  weatherCondition: string;
} | null;

/** The workspace modules a search result can send the user to. */
export type SearchDestination = "files" | "assets" | "documents" | "drawings" | "findings" | "ncr" | "inspections" | "hse" | "registers" | "daily" | "workforce";

type SearchHit = {
  key: string;
  title: string;
  detail: string;
  open: () => void;
};

type SearchGroup = {
  id: string;
  label: string;
  icon: React.ReactNode;
  hits: SearchHit[];
  /** Everything that was found; `hits` holds only the first few. */
  total: number;
};

/** Below this the term matches half the project and the answer is noise. */
const minimumSearchLength = 2;
/** Enough to find the record without turning the overview into a scrolling list. */
const hitsPerGroup = 6;

function matches(term: string, ...fields: Array<string | null | undefined>) {
  return fields.some((field) => String(field ?? "").toLowerCase().includes(term));
}

/** The day a found record carries, in the reader's own language and the project's timezone. */
function formatDay(value: string | null | undefined, locale: string) {
  if (!value) return "";
  const day = new Date(value);
  if (Number.isNaN(day.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "America/Paramaribo" }).format(day);
}

/** What the search found, grouped by the kind of thing it is. */
function SearchResults({
  groups,
  hitCount,
  term,
  loading,
  failed,
  clear,
}: {
  groups: SearchGroup[];
  hitCount: number;
  term: string;
  loading: boolean;
  failed: boolean;
  clear: () => void;
}) {
  const { text } = useLanguage();
  return (
    <article className="overview-panel overview-search-panel">
      <header className="overview-panel-heading">
        <div>
          <span>{text("Search", "Zoeken")}</span>
          <h2>
            {loading && !hitCount
              ? text("Searching the project…", "Het project wordt doorzocht…")
              : text(`${hitCount} result(s) for “${term}”`, `${hitCount} resultaat(en) voor “${term}”`)}
          </h2>
        </div>
        <button type="button" onClick={clear}><Eraser size={14} /> {text("Clear", "Wissen")}</button>
      </header>

      {/* The day's own records answer at once; the rest of the project follows when the
          snapshot lands, so the panel is never empty while it is still working. */}
      {loading ? (
        <p className="overview-inline-empty" role="status"><Loader2 className="spin" size={14} /> {text("Also searching files, documents and photos…", "Ook bestanden, documenten en foto’s doorzoeken…")}</p>
      ) : null}

      {failed && !hitCount ? (
        <p className="overview-inline-empty">{text("The project could not be searched. Check the connection and try again.", "Het project kon niet worden doorzocht. Controleer de verbinding en probeer opnieuw.")}</p>
      ) : null}

      <div className="overview-search-groups">
        {groups.map((group) => (
          <section className="overview-search-group" key={group.id}>
            <h3><span className="overview-search-group-icon">{group.icon}</span> {group.label} <b>{group.total > group.hits.length ? text(`${group.hits.length} of ${group.total}`, `${group.hits.length} van ${group.total}`) : group.total}</b></h3>
            <div className="overview-search-list">
              {group.hits.map((hit) => (
                <button type="button" onClick={hit.open} key={hit.key}>
                  <span><strong>{hit.title}</strong><small>{hit.detail}</small></span>
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      {!loading && !failed && !hitCount ? (
        <p className="overview-inline-empty">{text("Nothing in this project matches that.", "Niets in dit project komt hiermee overeen.")}</p>
      ) : null}
    </article>
  );
}

function MetricCard({
  label,
  value,
  detail,
  parts,
  onClick,
  icon,
  attention = false,
}: {
  icon: React.ReactNode;
  label: string;
  /** null while the project's own count is still on its way: a dash, never a false zero. */
  value: number | null;
  detail: string;
  /** What the figure is made of, as a bar under it. */
  parts?: BarPart[];
  onClick: () => void;
  /** The detail line names something that needs a decision (high priority, an NCR). */
  attention?: boolean;
}) {
  return (
    <button className={`overview-metric ui-stat${attention ? " is-attention" : ""}`} type="button" onClick={onClick}>
      <span className="ui-stat__icon" aria-hidden="true">{icon}</span>
      <strong className="ui-stat__value">{value ?? "–"}</strong>
      <span className="ui-stat__label">{label}</span>
      {parts && value ? <SplitBar parts={parts} /> : <small>{detail}</small>}
    </button>
  );
}

function EntryIcon({ kind, alert }: { kind: string; alert?: boolean }) {
  if (alert) return <AlertTriangle size={16} />;
  if (kind === "inspection") return <ClipboardCheck size={16} />;
  if (kind === "photo") return <Camera size={16} />;
  if (kind === "finding") return <AlertTriangle size={16} />;
  if (kind === "action") return <FileCheck2 size={16} />;
  return <Wrench size={16} />;
}

export function ClientDashboard({
  entries,
  entriesState,
  retryEntries,
  actions,
  actionsLoaded = true,
  recentPhotos,
  client,
  projectName,
  projectLocation,
  buildingName,
  buildingCount,
  weather,
  organizationId,
  projectId,
  reportId,
  modules,
  openActions,
  openAction,
  openWorkspace,
  openTasks,
  takePhoto,
  reportProblem,
  openWorkforce,
  openReports,
  openDailyQuestions,
  openProjectStart,
  openReportCheck,
  dayStarted = true,
  openRecord,
  attention,
  charts,
}: {
  /** What has to be done, before any figure. */
  attention?: React.ReactNode;
  /** The project charts and the status per subject, straight under the figures. */
  charts?: React.ReactNode;
  /** What was recorded today, newest first. */
  entries: DashboardEntry[];
  entriesState: "loading" | "ready" | "failed";
  retryEntries: () => void;
  actions: DashboardAction[];
  /** False while the project's actions are still loading: the open count would leave them out. */
  actionsLoaded?: boolean;
  /** The project's newest pictures, so the panel shows photos instead of empty slots. */
  recentPhotos: ProjectRecentPhoto[];
  client: SupabaseClient | null;
  projectName: string;
  projectLocation: string;
  buildingName: string;
  buildingCount: number;
  weather: DashboardWeather;
  organizationId: string;
  projectId: string;
  /** The day report this overview stands on, so the search shares the workspace's cache. */
  reportId: string | null;
  /** The project's modules; one that is switched off has no tile here, as in the Workspace. */
  modules: Record<string, boolean>;
  openActions: () => void;
  /** Opens one action's own detail. */
  openAction: (actionId: string) => void;
  openWorkspace: () => void;
  /** The follow-up in the reader's own name. */
  openTasks?: () => void;
  /** The same camera as the button in the bar; it opens from the tap itself. */
  takePhoto: () => void;
  /** A new issue. */
  reportProblem: () => void;
  openWorkforce: () => void;
  openReports?: () => void;
  openDailyQuestions: () => void;
  /** The day start (weather, hours, plan per building), required before the report. */
  openProjectStart?: () => void;
  /** The report check, where the day report is marked ready for review. */
  openReportCheck?: () => void;
  /** Whether today's project start is recorded; until then the start is offered first. */
  /** null: not known yet. */
  dayStarted?: boolean | null;
  /** Opens one found record in the module it lives in, scrolled to that record. */
  openRecord: (tab: SearchDestination, recordId: string) => void;
}) {
  const { locale, text } = useLanguage();
  // Starting the day, answering its questions and checking the report are the supervisor's; a reader does not get the buttons.
  const projectPermissions = useProjectPermissions();
  const canWriteDay = projectPermissions.canAny("reports.create", "reports.edit");
  // On a first visit the rights arrive after the screen: the place of the day controls is kept, unseen, so nothing jumps.
  const keepDayPlace = canWriteDay || !projectPermissions.known;
  const canAddPhotos = projectPermissions.canAny("records.create", "files.manage");
  const [search, setSearch] = useState("");
  // Shared with the top bar so both show the same reading from one request.
  const { weather: liveWeather, error: weatherError, loading: weatherLoading, reload: loadLiveWeather } = useLiveProjectWeather(projectLocation);
  // Every number on this screen is the project's, not today's timeline: an issue written on the
  // Issues form never was a daily record, and an inspection from last week is still an inspection.
  // Open work is read the way the action centre reads it (actions, findings/NCRs and the
  // registers with a deadline), so the two screens cannot disagree about what is open.
  const projectCounts = useQuery({
    queryKey: ["project-operations", projectId, "overview-counts"],
    enabled: Boolean(client),
    staleTime: 30_000,
    queryFn: async () => {
      const [findings, registers, inspectionCount, photoCount, captureRows] = await Promise.all([
        pageAll((from, to) => client!.from("findings").select("id,finding_number,title,status,finding_type,priority,due_at,issue_management").eq("project_id", projectId).order("id").range(from, to)),
        pageAll((from, to) => client!.from("project_register_entries").select("id,entry_number,title,status,register_type,due_at,details").eq("project_id", projectId).order("id").range(from, to)),
        client!.from("inspections").select("id", { count: "exact", head: true }).eq("project_id", projectId),
        client!.from("files").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "available").like("mime_type", "image/%").not("category", "in", `(${nonPhotoCategoryList.join(",")})`),
        pageAll((from, to) => client!.from("visual_captures").select("file_id,spec").eq("project_id", projectId).order("id").range(from, to)),
      ]);
      if (findings.error) throw findings.error;
      if (registers.error) throw registers.error;
      if (inspectionCount.error) throw inspectionCount.error;
      if (photoCount.error) throw photoCount.error;
      if (captureRows.error) throw captureRows.error;
      // An answer that lost its total is a failed answer, never a zero.
      if (inspectionCount.count === null || photoCount.count === null) throw new Error("The project count is missing.");
      // A preserved original belongs to its photo; the Workspace tile does not list it as a second picture, so neither does this count.
      const originals = [...photoSourceIds((captureRows.data ?? []) as Array<{ file_id: string; spec?: { _original?: { file_id?: string } } }>)];
      let originalPhotos = 0;
      if (originals.length) {
        const counted = await pageAllIn(originals, (part, from, to) => client!.from("files").select("id").eq("project_id", projectId).eq("status", "available").like("mime_type", "image/%").not("category", "in", `(${nonPhotoCategoryList.join(",")})`).in("id", part).order("id").range(from, to));
        if (counted.error) throw counted.error;
        originalPhotos = (counted.data ?? []).length;
      }
      return {
        findings: (findings.data ?? []).map((row) => ({ ...row, due_at: siteDeadline(row.due_at, row.issue_management?.expected_resolution_date) })),
        registers: (registers.data ?? []).filter(isWorklistRegister),
        inspections: inspectionCount.count,
        photos: Math.max(0, photoCount.count - originalPhotos),
      };
    },
  });
  const workItems = useMemo(() => [
    ...actions.map(workItemFromAction),
    ...(projectCounts.data?.findings ?? []).map(workItemFromFinding),
    ...(projectCounts.data?.registers ?? []).map(workItemFromRegister),
  ], [actions, projectCounts.data]);
  const completedItems = actions.filter((action) => ["verified", "cancelled"].includes(action.status));
  const completion = actions.length ? Math.round((completedItems.length / actions.length) * 100) : 0;
  const openWork = useMemo(() => summarizeOpenWork(workItems), [workItems]);
  const openFindings = (projectCounts.data?.findings ?? []).filter((row) => isOpenItem(row));
  const qualityOpen = openFindings.length;
  const qualityNcr = openFindings.filter((row) => row.finding_type === "ncr").length;
  const inspectionTotal = projectCounts.data?.inspections ?? 0;
  const photoTotal = projectCounts.data?.photos ?? 0;
  // A queue without the actions would call a project "under control" too early.
  const queueReady = Boolean(projectCounts.data) && (actionsLoaded || entriesState === "failed");

  /**
   * Searching from the overview reaches the whole project, not only the day on the screen:
   * the client asked to find "files, documents and photos and more" from here. The project
   * snapshot that answers it is the one the workspace already loads, under the same query
   * key, so opening a module after a search costs nothing — and the overview itself stays
   * as light as it was, because this only starts once something has actually been typed.
   */
  const term = search.trim().toLocaleLowerCase(locale);
  const searching = term.length >= minimumSearchLength;
  const projectSearch = useQuery({
    queryKey: ["project-operations", projectId, reportId],
    queryFn: async () => {
      if (!client) throw new Error("PROJECT_SEARCH_OFFLINE");
      try {
        const snapshot = await loadProjectOperations(client, projectId, organizationId, reportId);
        await cacheProjectSnapshot(projectId, reportId, snapshot).catch(() => undefined);
        return snapshot;
      } catch (error) {
        const cached = await getCachedProjectSnapshot(projectId, reportId).catch(() => null);
        if (cached) return cached;
        throw error;
      }
    },
    enabled: searching && Boolean(client),
  });

  const searchGroups = useMemo<SearchGroup[]>(() => {
    if (!searching) return [];
    const snapshot = projectSearch.data;
    const groups: SearchGroup[] = [];
    const add = (id: string, label: string, icon: React.ReactNode, hits: SearchHit[]) => {
      if (hits.length) groups.push({ id, label, icon, hits: hits.slice(0, hitsPerGroup), total: hits.length });
    };

    if (snapshot) {
      const files = snapshot.files.filter((file) => file.status !== "deleted" && matches(term, file.original_name, file.document_code, file.category));
      const isPhoto = (mime: string) => mime.startsWith("image/");
      const isDrawing = (file: { category: string }) => file.category === "drawing";
      add("photos", text("Photos", "Foto's"), <Camera size={15} />, files.filter((file) => isPhoto(file.mime_type)).map((file) => ({
        key: `photo:${file.id}`,
        title: file.original_name,
        detail: [file.document_code, formatDay(file.created_at, locale)].filter(Boolean).join(" · "),
        open: () => openRecord("files", file.id),
      })));
      add("drawings", text("Drawings", "Tekeningen"), <Ruler size={15} />, files.filter((file) => !isPhoto(file.mime_type) && isDrawing(file)).map((file) => ({
        key: `drawing:${file.id}`,
        title: file.original_name,
        detail: [file.document_code, formatDay(file.created_at, locale)].filter(Boolean).join(" · "),
        open: () => openRecord("assets", file.id),
      })));
      add("documents", text("Documents", "Documenten"), <FileText size={15} />, files.filter((file) => !isPhoto(file.mime_type) && !isDrawing(file)).map((file) => ({
        key: `document:${file.id}`,
        title: file.original_name,
        detail: [file.document_code, formatDay(file.created_at, locale)].filter(Boolean).join(" · "),
        open: () => openRecord("assets", file.id),
      })));
      add("findings", text("Issues and NCRs", "Issues en NCR's"), <AlertTriangle size={15} />, snapshot.findings
        .filter((finding) => matches(term, finding.finding_number, finding.title, finding.description))
        .map((finding) => ({
          key: `finding:${finding.id}`,
          title: finding.title,
          detail: [finding.finding_number, statusText(finding.status, text)].filter(Boolean).join(" · "),
          open: () => openRecord(finding.finding_type === "ncr" ? "ncr" : "findings", finding.id),
        })));
      add("inspections", text("Inspections", "Inspecties"), <ClipboardCheck size={15} />, snapshot.inspections
        .filter((inspection) => matches(term, inspection.inspection_number, inspection.title))
        .map((inspection) => ({
          key: `inspection:${inspection.id}`,
          title: inspection.title,
          detail: [inspection.inspection_number, statusText(inspection.status, text)].filter(Boolean).join(" · "),
          open: () => openRecord("inspections", inspection.id),
        })));
      add("hse", "HSE", <ShieldCheck size={15} />, snapshot.hseEvents
        .filter((event) => matches(term, event.event_number, event.title, event.description))
        .map((event) => ({
          key: `hse:${event.id}`,
          title: event.title,
          detail: [event.event_number, formatDay(event.occurred_at, locale)].filter(Boolean).join(" · "),
          open: () => openRecord("hse", event.id),
        })));
      add("registers", text("Registers", "Registers"), <FileCheck2 size={15} />, snapshot.registerEntries
        .filter((entry) => matches(term, entry.entry_number, entry.title, entry.register_type))
        .map((entry) => ({
          key: `register:${entry.id}`,
          title: entry.title,
          detail: [entry.entry_number, typeText(entry.register_type, text)].filter(Boolean).join(" · "),
          open: () => openRecord("registers", entry.id),
        })));
    }

    // These two are already on this screen, so they answer instantly while the project
    // snapshot is still on its way.
    add("actions", text("Actions", "Acties"), <FileCheck2 size={15} />, actions
      .filter((action) => matches(term, action.title))
      .map((action) => ({
        key: `action:${action.id}`,
        title: action.title,
        detail: [statusText(action.status, text), priorityText(action.priority, text)].filter(Boolean).join(" · "),
        open: () => openAction(action.id),
      })));
    add("work", text("Recorded work", "Vastgelegd werk"), <Wrench size={15} />, entries
      // Once the project's own records are here, only the day's forms without a group of their own are left.
      .filter((entry) => (!snapshot || entry.tab === "daily" || entry.tab === "workforce") && matches(term, entry.title, entry.detail, entry.location, entry.person))
      .map((entry) => ({
        key: `entry:${entry.id}`,
        title: entry.title,
        detail: [entry.time, entry.location || buildingName].filter(Boolean).join(" · "),
        open: () => openRecord(entry.tab, entry.recordId),
      })));

    return groups;
  }, [actions, buildingName, entries, locale, openAction, openRecord, projectSearch.data, searching, term, text]);

  const searchHitCount = searchGroups.reduce((total, group) => total + group.total, 0);

  const openWorkItem = (item: { source: string; id: string }) => {
    if (item.source === "action") openAction(item.id);
    else if (item.source === "register") openRecord("registers", item.id);
    else openRecord(openFindings.find((row) => row.id === item.id)?.finding_type === "ncr" ? "ncr" : "findings", item.id);
  };

  /** The things a supervisor comes here for, in the order of the day. The day tile keeps its place while the day is loading. */
  const may = (...codes: string[]) => projectPermissions.canAny(...codes) || !projectPermissions.known;
  const tasks: Array<{ id: string; label: string; icon: React.ReactNode; open: () => void; className?: string; module?: string }> = [
    ...(!keepDayPlace || !openProjectStart ? [] : dayStarted
      ? [{ id: "close-day", label: text("Close the day", "Werkdag afsluiten"), icon: <ModuleIcon name="works_completed" />, open: openDailyQuestions }]
      : [{ id: "start-day", label: text("Start today", "Werkdag starten"), icon: <ModuleIcon name="works_ongoing" />, open: openProjectStart, className: dayStarted === null || !canWriteDay ? "is-unknown" : "overview-start-button" }]),
    ...(may("records.create", "files.manage") ? [{ id: "photo", label: text("Take photo", "Foto maken"), icon: <ModuleIcon name="photos" />, open: takePhoto, module: "visual_evidence" }] : []),
    ...(may("findings.create") ? [{ id: "problem", label: text("Report a problem", "Probleem melden"), icon: <ModuleIcon name="issue" />, open: reportProblem, module: "quality" }] : []),
    ...(may("attendance.manage") ? [{ id: "workforce", label: text("Who is here today?", "Wie is er vandaag?"), icon: <ModuleIcon name="workforce" />, open: openWorkforce }] : []),
    ...(openTasks ? [{ id: "tasks", label: text("My tasks", "Mijn taken"), icon: <ModuleIcon name="inspection" />, open: openTasks }] : []),
    ...(openReports && keepDayPlace ? [{ id: "report", label: text("Make a report", "Rapport maken"), icon: <ModuleIcon name="report" />, open: openReports }] : []),
  ].filter((task: { module?: string }) => !task.module || modules[task.module] !== false);

  const activityEntries = entries.slice(0, 8);
  const evidencePhotos = recentPhotos.slice(0, 4);
  const today = new Date();
  const buildingContextLabel = buildingCount > 1 ? text(`${buildingCount} buildings`, `${buildingCount} gebouwen`) : buildingName;
  const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(today);
  const todayLabel = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "America/Paramaribo" }).format(today);
  const weatherLabel = weather
    ? ({
      sunny: text("Clear", "Helder"),
      partly_cloudy: text("Partly cloudy", "Licht bewolkt"),
      cloudy: text("Cloudy", "Bewolkt"),
      rain: text("Rain", "Regen"),
      heavy_rain: text("Heavy rain", "Zware regen"),
    } as Record<string, string>)[weather.weatherCondition] ?? text("Recorded", "Vastgelegd")
    : text("Not confirmed", "Niet bevestigd");

  return (
    <section className="project-overview" aria-label={text("Project command center", "Projectcommandocentrum")}>
      <header className="overview-hero">
        <div className="overview-hero-copy">
          <h1>{projectName}</h1>
          <p className="overview-plain">{plainWord("overview", text)}</p>
          <p>
            <span>{buildingContextLabel}</span>
            <time dateTime={todayIso}>{todayLabel}</time>
            {keepDayPlace ? (
              <span className={`overview-day-state${dayStarted === null || !canWriteDay ? " is-unknown" : dayStarted ? " is-started" : ""}`}>
                {dayStarted ? <CheckCircle2 size={14} aria-hidden="true" /> : <TimerReset size={14} aria-hidden="true" />}
                {dayStarted ? text("Day started", "Werkdag gestart") : text("Day not started", "Werkdag niet gestart")}
              </span>
            ) : null}
          </p>
        </div>
      </header>

      {tasks.length > 1 ? (
        <section className={`overview-tasks${projectPermissions.known ? "" : " is-unknown"}`} aria-labelledby="overview-tasks-title">
          <h2 id="overview-tasks-title">{text("What do you want to do?", "Wat wil je doen?")}</h2>
          <div className="overview-tasks-grid">
            {tasks.map((task) => (
              <button className={`overview-task${task.className ? ` ${task.className}` : ""}`} type="button" onClick={task.open} key={task.id} data-overview-task={task.id}>
                {task.icon}<span>{task.label}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <div className="overview-hero-actions">
        <label className="overview-search">
          <Search size={16} />
          <span className="sr-only">{text("Search project", "Zoek in project")}</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text("Search project", "Zoek in project")} />
        </label>
        <div className="overview-day-menu">
          <MoreActions>
            {canWriteDay ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={openDailyQuestions}><CalendarDays size={17} aria-hidden="true" /> <span>{text("Day log", "Daglog")}</span></button> : null}
            {canWriteDay && openReportCheck ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={openReportCheck}><FileCheck2 size={17} aria-hidden="true" /> <span>{text("Check report", "Rapport controleren")}</span></button> : null}
            <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={openWorkspace}><LayoutDashboard size={17} aria-hidden="true" /> <span>{text("Open workspace", "Open werkruimte")}</span></button>
          </MoreActions>
        </div>
      </div>

      {searching ? (
        <SearchResults
          groups={searchGroups}
          hitCount={searchHitCount}
          term={search.trim()}
          loading={projectSearch.isLoading}
          failed={projectSearch.isError}
          clear={() => setSearch("")}
        />
      ) : (
        <>
        {attention}

        <div className="overview-metrics">
          <MetricCard icon={<ListChecks size={22} />} label={text("Open follow-up", "Open opvolging")} value={projectCounts.data && actionsLoaded ? openWork.open : null} detail={text("Nothing open", "Niets open")} parts={[{ label: text("critical or high", "kritiek of hoog"), count: openWork.urgent, tone: "red" }, { label: text("other", "overig"), count: openWork.open - openWork.urgent }]} attention={Boolean(projectCounts.data && actionsLoaded && openWork.urgent)} onClick={openActions} />
          <MetricCard icon={<ShieldAlert size={22} />} label={text("Quality issues", "Kwaliteitspunten")} value={projectCounts.data ? qualityOpen : null} detail={text("Nothing open", "Niets open")} parts={[{ label: "NCR", count: qualityNcr, tone: "amber" }, { label: text("other", "overig"), count: qualityOpen - qualityNcr }]} attention={Boolean(projectCounts.data && qualityNcr)} onClick={() => openRecord("findings", "")} />
          <MetricCard icon={<ClipboardCheck size={22} />} label={text("Inspections", "Inspecties")} value={projectCounts.data ? inspectionTotal : null} detail={text("In project", "In project")} onClick={() => openRecord("inspections", "")} />
          <MetricCard icon={<Camera size={22} />} label={text("Pictures", "Foto's")} value={projectCounts.data ? photoTotal : null} detail={text("In project", "In project")} onClick={() => openRecord("files", "")} />
        </div>

        {charts}

        <div className={`overview-primary-grid${entriesState === "loading" ? " is-waiting" : ""}`}>
          <div className="overview-column">
            <article className="overview-panel overview-activity-panel">
              <header className="overview-panel-heading">
                <div className="overview-panel-title"><Activity size={18} aria-hidden="true" /><h2>{text("Recorded today", "Vandaag vastgelegd")}</h2></div>
              </header>
              {/* A line in this list is something that already happened. Tapping it opens the
                  record, whatever it is; a photo line used to hand the user to the camera. */}
              <div className="overview-activity-list">
                {activityEntries.length ? activityEntries.map((entry) => (
                  <button type="button" onClick={() => openRecord(entry.tab, entry.recordId)} key={entry.id}>
                    <i className={entry.badgeTone === "red" ? "alert" : entry.kind}><EntryIcon kind={entry.kind} alert={entry.badgeTone === "red"} /></i>
                    <span><strong>{entry.title}</strong><small>{Array.from(new Set([entry.kind === "activity" ? entry.detail : entry.person, entry.location || buildingName].filter(Boolean).join(" · ").split(" · "))).join(" · ")}</small></span>
                    <time>{entry.time}</time>
                  </button>
                )) : entriesState === "ready" ? <p className="overview-inline-empty">{text("Nothing recorded today yet.", "Vandaag is nog niets vastgelegd.")}</p>
                  : entriesState === "loading" ? <p className="overview-inline-empty" role="status">{text("Loading…", "Laden…")}</p> : <LoadError message={text("Could not load.", "Laden is niet gelukt.")} retry={retryEntries} />}
              </div>
            </article>
          <article className="overview-panel overview-evidence-panel">
            <header className="overview-panel-heading">
              <div className="overview-panel-title"><Camera size={18} aria-hidden="true" /><h2>{text("Latest photo records", "Laatste fotoregistraties")}</h2></div>
              <button type="button" onClick={() => openRecord("files", "")}>{text("View all", "Alles bekijken")} <ArrowRight size={14} /></button>
            </header>
            {/* Straight to the photo library, and to this exact picture in it, rather than
                to the workspace home screen the reader would have to navigate out of. */}
            <div className="overview-evidence-grid">
              {evidencePhotos.length ? evidencePhotos.map((photo) => (
                <button type="button" onClick={() => openRecord("files", photo.fileId)} key={photo.id}>
                  <span className="evidence-thumbnail">
                    <EvidenceThumbnail client={client} fileId={photo.fileId} alt={photo.title} />
                  </span>
                  <span><strong>{photo.title}</strong><small>{new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Paramaribo" }).format(new Date(photo.capturedAt))}</small></span>
                </button>
              )) : <button className="ui-button ui-button--quiet ui-button--md overview-evidence-empty" type="button" onClick={() => openRecord("files", "")}><Camera size={17} aria-hidden="true" /> {canAddPhotos ? text("No photos yet · Take photo", "Nog geen foto’s · Maak een foto") : text("No photos yet · Open the photo library", "Nog geen foto’s · Open de fotobibliotheek")}</button>}
            </div>
          </article>
          </div>
          <div className="overview-column">
          <article className={`overview-panel overview-priority-panel${queueReady ? (openWork.escalated ? " is-attention" : " is-stable") : ""}`}>
            <header className="overview-panel-heading">
              <div className="overview-panel-title"><ListChecks size={18} aria-hidden="true" /><h2>{text("Priority queue", "Prioriteitenlijst")}</h2></div>
              {queueReady && openWork.open ? <span className={`overview-health ${openWork.escalated ? "attention" : "stable"}`}>{openWork.escalated ? text("Action needed", "Actie nodig") : text("Under control", "Onder controle")}</span> : null}
            </header>
            <div className="overview-progress">
              <ProgressRing percent={queueReady && actions.length ? completion : null} />
              <span>{text("Action completion", "Actievoortgang")}</span>
              <small>{queueReady ? `${completedItems.length} ${text("completed", "afgerond")} · ${actions.length - completedItems.length} open` : projectCounts.isError ? "–" : text("Loading…", "Laden…")}</small>
            </div>
            <div className={`overview-priority-list${queueReady ? "" : " is-loading"}`}>
              {projectCounts.isError && !projectCounts.data ? <LoadError message={text("Could not load.", "Laden is niet gelukt.")} retry={() => void projectCounts.refetch()} /> : null}
              {(queueReady ? openWork.top : []).map((item) => (
                <button className="ui-list-row" type="button" onClick={() => openWorkItem(item)} key={`${item.source}:${item.id}`}>
                  <span><strong className="ui-list-row__title">{item.title}</strong><small className="ui-list-row__meta">{[item.reference, statusText(item.status, text)].filter(Boolean).join(" · ")}</small></span>
                  <span className={`ui-status-badge ${item.priority === "critical" ? "ui-status-badge--red" : item.priority === "high" ? "ui-status-badge--amber" : ""}`}>{priorityText(item.priority, text)}</span>
                </button>
              ))}
              {queueReady && !openWork.open ? <div className="overview-clear-state"><CheckCircle2 size={22} /><span><strong>{text("No open actions", "Geen open acties")}</strong></span></div> : null}
            </div>
            <button className="overview-text-link" type="button" onClick={openActions}>{text("All actions", "Alle acties")} <ArrowRight size={14} /></button>
          </article>
          <article className="overview-panel overview-site-panel">
            <header className="overview-panel-heading">
              <div className="overview-panel-title"><CloudSun size={18} aria-hidden="true" /><h2>{text("Conditions & location", "Condities & locatie")}</h2></div>
              <button className="overview-weather-icon" type="button" onClick={loadLiveWeather} disabled={weatherLoading} aria-label={text("Refresh live weather", "Ververs actueel weer")}><RefreshCw className={weatherLoading ? "spin" : ""} size={18} /></button>
            </header>
            <div className="overview-weather">
              <span><strong>{liveWeather ? `${liveWeather.temperatureC}°C` : weather ? `${weather.temperatureC}°C` : "—"}</strong><small>{liveWeather ? liveWeather.resolvedLocation : weatherLabel}</small></span>
              <span className="overview-weather-status"><ShieldCheck size={14} /> {liveWeather ? text(`Live · ${liveWeather.source}`, `Actueel · ${liveWeather.source}`) : weather ? text("Recorded start check", "Vastgelegde startcontrole") : text("Confirm at project start", "Bevestig bij projectstart")}</span>
            </div>
            {liveWeather ? <div className="overview-weather-register">
              <span><small>{text("Feels like", "Gevoelstemperatuur")}</small><strong>{liveWeather.apparentTemperatureC}°C</strong></span>
              <span><small>{text("Humidity", "Luchtvochtigheid")}</small><strong>{liveWeather.relativeHumidityPercent}%</strong></span>
              <span><small>{text("Wind", "Wind")}</small><strong>{liveWeather.windSpeedKph} km/h</strong></span>
              <span><small>{text("Rain", "Regen")}</small><strong>{liveWeather.precipitationMm} mm</strong></span>
            </div> : weatherError ? <p className="overview-weather-error">{text("Live weather could not be loaded. Check it on site.", "Het actuele weer kon niet worden geladen. Controleer het ter plaatse.")}</p> : null}
          </article>
          </div>
        </div>
        </>
      )}

    </section>
  );
}
