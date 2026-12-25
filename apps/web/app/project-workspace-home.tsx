"use client";

import {
  MapPinned,
  ArrowRight,
  CalendarClock,
  Calculator,
  ChevronDown,
  Clock3,
  Filter,
  Search,
  Eraser,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { useLanguage } from "@/lib/i18n";
import { filterRecordDirectory, kindsWithoutProgress, recordRowDay } from "@/lib/records/record-directory.mjs";
import { tileName } from "@/lib/records/workspace-folders";
import { plainWord, type PlainWordKey } from "@/lib/plain-words";
import { SpecFacetFilterBar } from "@/app/forms/spec-facet-filter";
import type { SpecFacets } from "@/lib/forms/spec-facets";
import type { BuildingOption } from "@/app/building-picker";
import { statusText, typeText } from "@/lib/status-labels";
import type { FormIconKey } from "@/app/forms/form-icons";
import { ModuleIcon } from "@/app/forms/module-icon";

type WorkspaceDestination = "inspections" | "findings" | "ncr" | "hse" | "daily" | "documents" | "registers" | "visual" | "drawings" | "tools" | "files" | "assets";

/** One record in the project, as the code search knows it. */
export type WorkspaceRecord = {
  /** Discipline, type, status and priority of the record's specification fields. */
  facets?: SpecFacets | null;
  id: string;
  kind: string;
  tab: string;
  code: string;
  title: string;
  subtitle: string;
  buildingIds: string[];
  date: string;
  status: string;
  author: string;
};

const emptyFilters = { kind: "", buildingId: "", status: "", dateFrom: "", dateTo: "", author: "", discipline: "", specType: "", specStatus: "", priority: "" };
/** What was searched here; the shell keeps it while a result is open, so going back shows the same list. */
export type WorkspaceSearch = { query: string; filters: typeof emptyFilters; filtersOpen: boolean; shown: number };

const resultsStep = 50;

type ProjectWorkspaceHomeProps = {
  counts: {
    inspections: number;
    issues: number;
    ncr: number;
    hse: number;
    hseIncidents?: number;
    worksOngoing?: number;
    worksCompleted?: number;
    workforceDays?: number;
    photos: number;
    deliveries: number;
    agreements: number;
    technicalInstructions: number;
    changeOrders: number;
    lessons: number;
    delayReports: number;
    deadlines: number;
  };
  modules: Record<string, boolean>;
  /** Everything in this project that carries a unique code, for the search box. */
  records: WorkspaceRecord[];
  buildings: BuildingOption[];
  initialSearch?: WorkspaceSearch | null;
  keepSearch?: (search: WorkspaceSearch) => void;
  openRecord: (tab: string, recordId: string, kind: string) => void;
  openPhotoLibrary: () => void;
  openTask: (destination: WorkspaceDestination, create?: boolean, preset?: { registerType?: string; hseEventType?: string }) => void;
  /** The workforce register itself: organisation, crew, discipline, headcount, visitors. */
  openWorkforce: () => void;
  openFinding: (scope: "issue" | "ncr", create?: boolean) => void;
  openDailyWork: (view: "works_ongoing" | "works_completed" | "delays") => void;
  openActionCenter: (view?: "work" | "deadlines") => void;
  /** Kept for callers; Rapid Verify is a main menu and no longer repeated in the supporting tools. */
  openRapidVerify?: () => void;
};

type WorkspaceTile = {
  id: PlainWordKey;
  label: string;
  icon: FormIconKey;
  count?: number;
  module?: string;
  action: () => void;
};

export function ProjectWorkspaceHome({
  counts,
  modules,
  records,
  buildings,
  initialSearch,
  keepSearch,
  openRecord,
  openPhotoLibrary,
  openTask,
  openWorkforce,
  openFinding,
  openActionCenter,
}: ProjectWorkspaceHomeProps) {
  const { locale, text } = useLanguage();
  const permissions = useProjectPermissions();
  const [query, setQuery] = useState(initialSearch?.query ?? "");
  const [filters, setFilters] = useState(initialSearch?.filters ?? emptyFilters);
  const [shown, setShown] = useState(initialSearch?.shown ?? resultsStep);
  const search = (nextQuery: string, nextFilters: typeof emptyFilters) => {
    setQuery(nextQuery);
    setFilters(nextFilters);
    setShown(resultsStep);
  };
  const changeFilters = (next: typeof emptyFilters) => search(query, next);
  /* Folded behind a button beside the search: open, they pushed the modules half a screen down. */
  const [filtersOpen, setFiltersOpen] = useState(initialSearch?.filtersOpen ?? false);
  const moduleEnabled = (module?: string) => !module || modules[module] !== false;

  const tiles = useMemo<WorkspaceTile[]>(() => [
    {
      id: "photos",
      // The camera used to open on this tap, before anybody had said what the photo was
      // for. It opens the photo library instead: the photos that are already there, with
      // taking one, uploading one and a 360° upload as the choices on top of them.
      label: text("Photos", "Foto's"),
      icon: "photos",
      count: counts.photos,
      module: "visual_evidence",
      action: openPhotoLibrary,
    },
    {
      id: "works-ongoing",
      label: text("Works ongoing", "Werkzaamheden gaande"),
      icon: "works_ongoing",
      count: counts.worksOngoing,
      // The Works Ongoing sheet of the specification workbook: one record per activity.
      action: () => openTask("registers", false, { registerType: "works_ongoing" }),
    },
    {
      id: "works-completed",
      label: text("Works completed", "Werkzaamheden afgerond"),
      icon: "works_completed",
      count: counts.worksCompleted,
      action: () => openTask("registers", false, { registerType: "works_completed" }),
    },
    {
      id: "workforce",
      label: text("Workforce", "Workforce"),
      icon: "workforce",
      count: counts.workforceDays,
      // §4.3 of the product plan: the workforce register, not the day's work list.
      action: openWorkforce,
    },
    {
      /* Daily delays remain available in the daily work register. The PDR is the
         separate formal report for schedule changes that need evidence and sign-off. */
      id: "delay-report",
      label: text("Project Delay Report (PDR)", "Vertragingsrapport (PDR)"),
      icon: "delay_report",
      count: counts.delayReports,
      action: () => openTask("registers", false, { registerType: "delay_report" }),
    },
    {
      id: "issues",
      label: text("Issues", "Issues"),
      icon: "issue",
      count: counts.issues,
      module: "quality",
      action: () => openFinding("issue", false),
    },
    {
      id: "hse",
      label: "HSE",
      icon: "hse",
      count: counts.hse,
      module: "hse",
      action: () => openTask("hse", false, { hseEventType: "observation" }),
    },
    {
      id: "materials-delivery",
      label: text("Materials delivery", "Materiaallevering"),
      icon: "delivery",
      count: counts.deliveries,
      action: () => openTask("registers", false, { registerType: "delivery" }),
    },
    {
      id: "inspections",
      label: text("Inspections", "Inspecties"),
      icon: "inspection",
      count: counts.inspections,
      module: "inspections",
      action: () => openTask("inspections", false),
    },
    {
      id: "technical-instructions",
      label: text("Technical instructions", "Technische instructies"),
      icon: "technical_instruction",
      count: counts.technicalInstructions,
      action: () => openTask("registers", false, { registerType: "technical_instruction" }),
    },
    {
      id: "change-order",
      label: text("Change order (CO)", "Change order (CO)"),
      icon: "change_order",
      count: counts.changeOrders,
      action: () => openTask("registers", false, { registerType: "change_order" }),
    },
    {
      id: "ncr",
      label: "NCR",
      icon: "ncr",
      count: counts.ncr,
      module: "quality",
      action: () => openFinding("ncr", false),
    },
    {
      /* The client struck Deadlines off this grid and wrote Lessons Learned over it:
         a deadline is not a thing you record here, it is a state the action centre
         already keeps. It moved to the supporting tools, below the grid. */
      id: "lessons-learned",
      label: text("Lessons Learned (LL)", "Geleerde lessen (LL)"),
      icon: "lessons_learned",
      count: counts.lessons,
      action: () => openTask("registers", false, { registerType: "lessons_learned" }),
    },
    {
      id: "hse-incident",
      label: text("HSE incident", "HSE-incident"),
      icon: "hse_incident",
      count: counts.hseIncidents,
      module: "hse",
      action: () => openTask("hse", false, { hseEventType: "incident" }),
    },
    {
      id: "agreements-made",
      label: text("Agreements Made", "Gemaakte afspraken"),
      icon: "agreement",
      count: counts.agreements,
      action: () => openTask("registers", false, { registerType: "agreement" }),
    },
  ], [counts, openFinding, openPhotoLibrary, openTask, openWorkforce, text]);

  // A tile opens a module the user must be able to read; otherwise it is an empty page.
  const readPermission: Record<string, string> = {
    photos: "files.read",
    workforce: "attendance.read",
    issues: "findings.read",
    ncr: "findings.read",
    hse: "hse.read",
    "hse-incident": "hse.read",
    inspections: "inspections.read",
  };
  const visibleTiles = tiles.filter((tile) => {
    if (!moduleEnabled(tile.module)) return false;
    if (!permissions.can(readPermission[tile.id] ?? "records.read")) return false;
    const term = query.trim().toLocaleLowerCase(locale);
    return !term || `${tile.label} ${plainWord(tile.id, text)}`.toLocaleLowerCase(locale).includes(term);
  });

  /**
   * The same box that filters the modules also looks up a record by the unique code that
   * stands on the document: type Q-2026-0004, NCR - 51 or PHO-2026-0031 and the record
   * itself is one tap away, instead of hunting through the module it happens to live in.
   */
  const matches = useMemo(() => filterRecordDirectory(records, query, {
    kind: filters.kind,
    buildingIds: filters.buildingId ? [filters.buildingId] : [],
    status: filters.status,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    author: filters.author,
    discipline: filters.discipline,
    specType: filters.specType,
    specStatus: filters.specStatus,
    priority: filters.priority,
  }, { buildings }, Number.MAX_SAFE_INTEGER) as WorkspaceRecord[], [buildings, filters, query, records]);
  const recordFacets = useMemo(() => records.flatMap((record) => (record.facets ? [record.facets] : [])), [records]);
  const filtersActive = Object.values(filters).some(Boolean);
  const authors = useMemo(() => Array.from(new Set(records.map((record) => record.author).filter(Boolean))).sort(), [records]);
  const showResults = query.trim().length >= 2 || filtersActive;
  const groupedMatches = useMemo(() => Array.from(matches.slice(0, shown).reduce((groups, record) => {
    const group = groups.get(record.kind) ?? [];
    group.push(record);
    groups.set(record.kind, group);
    return groups;
  }, new Map<string, WorkspaceRecord[]>()).entries()), [matches, shown]);
  /** The second line of a result: which form, where, when and how it stands. */
  const resultFacts = (record: WorkspaceRecord) => {
    const day = recordRowDay(record);
    return [
      record.kind === "register" ? typeText(record.subtitle, text) : "",
      buildings.length > 1 && record.buildingIds.length >= buildings.length
        ? text("All buildings", "Alle gebouwen")
        : buildings.filter((building) => record.buildingIds.includes(building.id)).map((building) => building.name).join(", "),
      day ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(new Date(`${day}T12:00:00-03:00`)) : "",
      kindsWithoutProgress.includes(record.kind) ? "" : statusText(record.status, text),
    ].filter(Boolean).join(" · ");
  };
  const openResult = (record: WorkspaceRecord) => {
    if (record.kind === "building") {
      // A building has no page of its own: everything filed under it is the answer.
      search("", { ...emptyFilters, buildingId: record.id });
      setFiltersOpen(true);
      window.scrollTo({ top: 0 });
      return;
    }
    openRecord(record.tab, record.id, record.kind);
    // Opening leaves this screen and starts the workspace clean, so what was searched is handed over last.
    keepSearch?.({ query, filters, filtersOpen, shown });
  };
  const kindLabels: Record<string, string> = {
    ncr: "NCR",
    finding: text("Issue", "Issue"),
    inspection: text("Inspection", "Inspectie"),
    hse: "HSE",
    register: text("Form", "Formulier"),
    workforce: "Workforce",
    report: text("Day report", "Dagrapport"),
    photo: text("Photo", "Foto"),
    drawing: text("Drawing", "Tekening"),
    file: text("File", "Bestand"),
    folder: text("Folder", "Map"),
    building: text("Building", "Gebouw"),
    daily_work: text("Daily work", "Dagwerk"),
    delay: text("Delay", "Vertraging"),
  };

  const results = showResults && matches.length ? (
    <div className="workspace-code-results" role="region" aria-label={text("Search results", "Zoekresultaten")}>
      <header><Search size={15} /> <strong>{matches.length === 1 ? text("1 record found", "1 registratie gevonden") : text(`${matches.length} records found`, `${matches.length} registraties gevonden`)}</strong></header>
      {groupedMatches.map(([kind, group]) => <section className="workspace-code-group" key={kind}>
        <h3>{kindLabels[kind] ?? kind} <span>{matches.filter((record) => record.kind === kind).length}</span></h3>
        {group.map((record) => (
          <button className="ui-list-row" type="button" onClick={() => openResult(record)} key={`${record.kind}:${record.id}`}>
            {record.code ? <span className="workspace-code-chip">{record.code}</span> : null}
            <span><strong>{record.title}</strong><small>{resultFacts(record)}</small></span>
            <ArrowRight size={15} />
          </button>
        ))}</section>)}
      {matches.length > shown ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setShown(shown + resultsStep)}><ChevronDown size={15} aria-hidden="true" /> {text(`Show ${Math.min(resultsStep, matches.length - shown)} more`, `Toon ${Math.min(resultsStep, matches.length - shown)} meer`)}</button> : null}
    </div>
  ) : null;

  const grid = visibleTiles.length ? (
    <div className="workspace-launcher-grid client-workspace-grid">
      {visibleTiles.map((tile) => {
        return (
          <button className="workspace-launcher-tile ui-list-row" type="button" onClick={tile.action} aria-describedby={`workspace-line-${tile.id}${typeof tile.count === "number" ? ` workspace-count-${tile.id}` : ""}`} data-workspace-destination={tile.id} key={tile.id}>
            <span className="workspace-launcher-icon"><ModuleIcon name={tile.icon} /></span>
            {typeof tile.count === "number" ? <span className={`workspace-launcher-count${tile.count ? "" : " is-zero"}`} id={`workspace-count-${tile.id}`} aria-hidden="true">{tile.count}</span> : null}
            <strong>{tileName(tile.label)}</strong>
            <small id={`workspace-line-${tile.id}`} aria-hidden="true">{plainWord(tile.id, text)}</small>
            <ArrowRight className="workspace-launcher-arrow" size={15} />
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <section className="workspace-launcher" aria-labelledby="workspace-launcher-title">
      {/* One row: the page title on the left, search and filters on the right. */}
      <div className="workspace-launcher-toolbar ui-page-header">
        <div className="workspace-launcher-title">
          <h1 id="workspace-launcher-title">{text("Workspace", "Werkruimte")}</h1>
          <p>{plainWord("workspace", text)}</p>
        </div>
        <div className="workspace-launcher-tools">
          <label className="workspace-launcher-search">
            <Search size={16} />
            <span className="sr-only">{text("Search workspace", "Doorzoek werkruimte")}</span>
            <input type="search" value={query} onChange={(event) => search(event.target.value, filters)} placeholder={text("Search by number, title or module", "Zoek op nummer, titel of module")} />
          </label>
          <button className={`ui-button ui-button--secondary ui-button--md workspace-filter-toggle${filtersOpen ? " active" : ""}`} type="button" aria-expanded={filtersOpen} aria-controls="workspace-search-filters" onClick={() => setFiltersOpen((open) => !open)}>
            <Filter size={15} /> {text("Filters", "Filters")}
            {filtersActive ? <b>{Object.values(filters).filter(Boolean).length}</b> : null}
          </button>
        </div>
      </div>

      {/* Six filters stacked full width filled a phone screen before anything was found.
          They fold away behind their own summary there and on a tablet, where they pushed the modules
          half a screen down; on a desktop they stand open. */}
      {filtersOpen ? <div className="workspace-search-filters" id="workspace-search-filters" aria-label={text("Search filters", "Zoekfilters")}>
        <label><span>{text("Kind", "Soort")}</span><select value={filters.kind} onChange={(event) => changeFilters({ ...filters, kind: event.target.value })}><option value="">{text("All kinds", "Alle soorten")}</option>{Object.entries(kindLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label><span>{text("Building", "Gebouw")}</span><select value={filters.buildingId} onChange={(event) => changeFilters({ ...filters, buildingId: event.target.value })}><option value="">{text("All buildings", "Alle gebouwen")}</option>{buildings.map((building) => <option value={building.id} key={building.id}>{building.name}</option>)}</select></label>
        <label><span>{text("Status", "Status")}</span><select value={filters.status} onChange={(event) => changeFilters({ ...filters, status: event.target.value })}><option value="">{text("All statuses", "Alle statussen")}</option><option value="open">Open</option><option value="closed">{text("Closed", "Gesloten")}</option><option value="completed">{text("Completed", "Afgerond")}</option><option value="urgent">{text("Urgent", "Urgent")}</option></select></label>
        <label><span>{text("From", "Van")}</span><input type="date" value={filters.dateFrom} onChange={(event) => changeFilters({ ...filters, dateFrom: event.target.value })} /></label>
        <label><span>{text("Through", "Tot en met")}</span><input type="date" value={filters.dateTo} onChange={(event) => changeFilters({ ...filters, dateTo: event.target.value })} /></label>
        {authors.length ? <label><span>{text("Author", "Auteur")}</span><select value={filters.author} onChange={(event) => changeFilters({ ...filters, author: event.target.value })}><option value="">{text("All authors", "Alle auteurs")}</option>{authors.map((author) => <option value={author} key={author}>{author}</option>)}</select></label> : null}
        <SpecFacetFilterBar id="workspace-spec-facets" labels={{ type: text("Type on the form", "Soort in formulier"), status: text("Status on the form", "Status in formulier") }} facets={recordFacets} value={{ discipline: filters.discipline, type: filters.specType, status: filters.specStatus, priority: filters.priority }} onChange={(next) => changeFilters({ ...filters, discipline: next.discipline ?? "", specType: next.type ?? "", specStatus: next.status ?? "", priority: next.priority ?? "" })} />
        {filtersActive ? <button className="ui-button ui-button--quiet ui-button--sm" type="button" onClick={() => changeFilters(emptyFilters)}><Eraser size={15} aria-hidden="true" /> {text("Clear filters", "Wis filters")}</button> : null}
      </div> : null}

      {showResults && !matches.length && visibleTiles.length ? <p className="workspace-no-records" role="status">{text("No records found", "Geen registraties gevonden")}</p> : null}
      {/* A word that names a module is most likely meant as that module: it stands before its records. */}
      {query.trim() && grid ? <>{grid}{results}</> : <>{results}{grid}</>}

      {!grid && !results ? <div className="workspace-launcher-empty"><span>{text("Nothing found. Try another word or clear the filters.", "Niets gevonden. Probeer een ander woord of wis de filters.")}</span><button className="ui-button ui-button--quiet ui-button--sm" type="button" onClick={() => search("", emptyFilters)}><Eraser size={15} aria-hidden="true" /> {text("Clear", "Wissen")}</button></div> : null}

      <div className="workspace-support-strip" aria-label={text("Supporting project tools", "Ondersteunende projecttools")}>
        <span><Clock3 size={15} /> {text("Supporting tools", "Hulpmiddelen")}</span>
        {/* Rapid Verify and Project Documents are main menus (Word section 2) and the files of the project are in
            Project Documents and Records & Photos: they are not repeated here (OPUS-F06). */}
        <button type="button" onClick={() => openTask("drawings", false)}><MapPinned size={15} /> {text("Drawings & pins", "Tekeningen & pins")}</button>
        {/* The calculator and the notepad of the field tools had no way in from here. */}
        <button type="button" onClick={() => openTask("tools", false)}><Calculator size={15} /> {text("Calculator & notes", "Rekenmachine & notities")}</button>
        {/* Deadlines lost their tile, not their way in: the action centre still opens
            on the deadline view, next to the other supporting tools. */}
        <button type="button" onClick={() => openActionCenter("deadlines")}><CalendarClock size={15} /> {text("Deadlines", "Deadlines")}{counts.deadlines ? <span className="workspace-support-count">{counts.deadlines} {text("late", "te laat")}</span> : null}</button>
        {/* Reports and Management are in the main navigation; they are not repeated here. */}
      </div>
    </section>
  );
}
