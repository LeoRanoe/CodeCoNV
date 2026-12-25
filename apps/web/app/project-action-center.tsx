"use client";

import { AutoActionList, type FollowUpPlace } from "@/app/auto-action-list";
import { SectionNav } from "@/app/section-nav";
import { autoActionRows } from "@/lib/actions/auto-list.mjs";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Filter,
  MapPin,
  MessageCircle,
  PackageCheck,
  Plus,
  Search,
  ShieldAlert,
  UserRound,
  Eraser,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { useLanguage } from "@/lib/i18n";
import { useReturnToRow } from "@/lib/navigation/record-focus";
import {
  compareActionItems,
  daysUntilOnSite,
  isEscalatedItem,
  isOpenItem,
  isOverdueItem,
  isSettledStatus,
  nextStepFor,
} from "@/lib/actions/action-center.mjs";
import { isWorklistRegister } from "@/lib/actions/open-work.mjs";
import type { OperationSnapshot } from "@/lib/supabase/operations";
import { reportDateInSuriname, type ProjectParty } from "@/lib/supabase/data";
import { statusText, typeText, priorityText } from "@/lib/status-labels";

type ProjectActionItem = {
  id: string;
  title: string;
  action_number: string;
  status: string;
  priority: string;
  due_at: string | null;
  owner_user_id?: string | null;
  owner_party_id?: string | null;
  action_category?: string | null;
};

type ActionType = "all" | "action" | "wcr" | "rfi" | "rfa" | "wir" | "issue" | "punchlist" | "document";
/**
 * The action centre is one page that answers one question: what is expected of me, and what
 * has to happen next with it. It has three ways of looking at the same worklist — the work
 * that is mine, all work on the project, and the work that has to be met by a date. The
 * client asked for the action centre; the deadline tile of the workspace opens the same page
 * on its deadline view.
 */
/** "work" starts on somebody's own work when they have any; "all" is always the whole project. */
export type ActionCenterView = "mine" | "work" | "all" | "deadlines" | "followup";
type WorkFilter = "open" | "escalated" | "verification" | "closed" | "all";
/** The menu's action views: contractor, corrective and preventive actions. */
type FocusFilter = "all" | "contractor" | "corrective" | "preventive";
type DeadlineFilter = "overdue" | "week" | "later" | "none" | "all";
/** The worklist as it stood when a row was opened, to return to. */
export type ActionsPlace = {
  view: ActionCenterView; typeFilter: ActionType; workFilter: WorkFilter; deadlineFilter: DeadlineFilter; focusFilter: FocusFilter;
  contractorFilter: string; withoutOwner: boolean; search: string; followUp: FollowUpPlace | null; openedId: string;
};
/** Which record a row opens, so tapping it never lands on a list the record is not in. */
export type ActionCenterTarget = "findings" | "ncr" | "registers" | "drawings" | "inspections" | "hse";

type UnifiedItem = {
  id: string;
  source: "action" | "finding" | "register";
  type: Exclude<ActionType, "all">;
  title: string;
  reference: string;
  status: string;
  priority: string;
  /** The deadline itself. A record without one is never given a substitute date. */
  dueAt: string | null;
  meta: string;
  /** The person this record is waiting on, when the record knows one. */
  ownerUserId: string | null;
  /** Who has to act, in words: a CODECO colleague or an external party. */
  ownerLabel: string;
  /** Marked for escalation on the client's own issue form. */
  escalationRequired: boolean;
  /** For a finding: the finding type, so an NCR opens in the NCR module. */
  recordKind?: string;
  /** The responsible organisation, when the record names one. */
  partyId?: string | null;
  /** Corrective, preventive or follow-up (actions only). */
  category?: string | null;
  action?: ProjectActionItem;
};

function typeIcon(type: UnifiedItem["type"]) {
  if (type === "rfi") return <MessageCircle size={16} />;
  if (type === "rfa") return <PackageCheck size={16} />;
  if (type === "wir") return <ClipboardCheck size={16} />;
  if (type === "issue") return <AlertTriangle size={16} />;
  if (type === "punchlist") return <CheckCircle2 size={16} />;
  return <FileCheck2 size={16} />;
}

export function ProjectActionCenter({
  data,
  buildings,
  actions,
  initialView = "work",
  currentUserId,
  parties,
  resolveUserName,
  openAction,
  createAction,
  openProjectArea,
  openCheck,
  place = null,
  keepPlace,
}: {
  data: OperationSnapshot;
  buildings: Array<{ id: string; name: string }>;
  actions: ProjectActionItem[];
  /** "deadlines" when the workspace deadline tile opened this page. */
  initialView?: ActionCenterView;
  /** Who is looking, so the page can start with the work that is theirs. */
  currentUserId: string;
  parties: ProjectParty[];
  resolveUserName: (userId: string | null) => string;
  openAction: (actionId: string) => void;
  createAction: () => void;
  /** Opens the module with the record itself in front of the user, not just its list. */
  openProjectArea: (tab: ActionCenterTarget, recordId?: string) => void;
  /** Opens Rapid Verify on one stored compliance check. */
  openCheck: (checkId: string) => void;
  /** Where the user was before opening a record; only read when the page opens. */
  place?: ActionsPlace | null;
  keepPlace?: (place: ActionsPlace) => void;
}) {
  const { locale, text } = useLanguage();
  const permissions = useProjectPermissions();
  // Saving an action assigns it to a company employee, which the database allows only with
  // actions.manage. A button for someone who only holds actions.create always ended in a refusal.
  const canCreateAction = permissions.can("actions.create") && permissions.can("actions.manage");
  const [typeFilter, setTypeFilter] = useState<ActionType>(place?.typeFilter ?? "all");
  const [workFilter, setWorkFilter] = useState<WorkFilter>(place?.workFilter ?? "open");
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>(place?.deadlineFilter ?? "overdue");
  const [focusFilter, setFocusFilter] = useState<FocusFilter>(place?.focusFilter ?? "all");
  /** One contractor (party id) or "" for all: the list, the tiles and the tabs follow it. */
  const [contractorFilter, setContractorFilter] = useState(place?.contractorFilter ?? "");
  /** Only the open work nobody has yet; chosen in the card beside the list. */
  const [withoutOwner, setWithoutOwner] = useState(place?.withoutOwner ?? false);
  const [search, setSearch] = useState(place?.search ?? "");

  const partyName = (partyId: string | null | undefined) => parties.find((party) => party.id === partyId)?.name ?? "";

  const items = useMemo<UnifiedItem[]>(() => {
    const projectActions: UnifiedItem[] = actions.map((action) => ({
      id: action.id,
      source: "action",
      type: "action",
      title: action.title,
      reference: action.action_number,
      status: action.status,
      priority: action.priority,
      dueAt: action.due_at,
      meta: text("Assigned project action", "Toegewezen projectactie"),
      ownerUserId: action.owner_user_id ?? null,
      ownerLabel: resolveUserName(action.owner_user_id ?? null) || partyName(action.owner_party_id),
      escalationRequired: false,
      partyId: action.owner_party_id ?? null,
      category: action.action_category ?? null,
      action,
    }));
    const findings: UnifiedItem[] = data.findings.map((finding) => ({
      id: finding.id,
      source: "finding",
      type: finding.finding_type === "observation" || finding.finding_type === "improvement" ? "punchlist" : "issue",
      title: finding.title,
      reference: finding.finding_number,
      status: finding.status,
      priority: finding.priority,
      // Only the deadline itself. The creation date used to stand here, which made
      // every record look like it had a deadline it never had.
      dueAt: finding.due_at,
      meta: typeText(finding.finding_type, text),
      ownerUserId: finding.assigned_user_id ?? null,
      ownerLabel: resolveUserName(finding.assigned_user_id) || partyName(finding.responsible_party_id),
      escalationRequired: Boolean(finding.issue_management?.escalation_required),
      recordKind: finding.finding_type,
      partyId: finding.responsible_party_id ?? null,
    }));
    // Everything with a deadline belongs on a deadline page: contractor submissions as
    // well as the controlled documents CODECO issues itself.
    const registers: UnifiedItem[] = data.registerEntries
      .filter(isWorklistRegister)
      .map((entry) => ({
        id: entry.id,
        source: "register",
        type: entry.register_type === "inspection_request"
          ? "wir"
          : entry.register_type === "punch_list"
          ? "punchlist"
          : ["wcr", "rfi", "rfa"].includes(entry.register_type)
          ? entry.register_type as "wcr" | "rfi" | "rfa"
          : "document",
        title: entry.title,
        reference: entry.entry_number,
        status: entry.status,
        priority: String(entry.details.priority ?? "normal"),
        dueAt: entry.due_at,
        meta: typeText(entry.register_type, text),
        // A controlled document is addressed to a party, never to a single colleague.
        ownerUserId: null,
        ownerLabel: String(entry.details.requested_to ?? entry.details.contractor ?? "") || partyName((entry as { responsible_party_id?: string | null }).responsible_party_id),
        escalationRequired: false,
        partyId: (entry as { responsible_party_id?: string | null }).responsible_party_id ?? null,
      }));
    return [...projectActions, ...findings, ...registers].sort((left, right) => compareActionItems(left, right));
    // partyName and resolveUserName are derived from parties, which is in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions, data.findings, data.registerEntries, parties, resolveUserName, text]);

  const followUpCount = useMemo(() => (autoActionRows({ ...data, buildings, parties } as unknown as Record<string, unknown>, { now: reportDateInSuriname() }) as unknown[]).length, [data, buildings, parties]);
  const mine = useMemo(() => items.filter((item) => Boolean(currentUserId) && item.ownerUserId === currentUserId), [currentUserId, items]);
  // Somebody who has work of their own starts on it: that is the question the page exists
  // to answer. Somebody without assigned work would only see an empty page, so they start
  // on the whole project instead.
  const [view, setView] = useState<ActionCenterView>(() => place?.view ?? (initialView === "work" && mine.some(isOpenItem) ? "mine" : initialView === "all" ? "work" : initialView));

  const isOpen = (item: UnifiedItem) => isOpenItem(item);
  const isEscalated = (item: UnifiedItem) => isEscalatedItem(item);
  // A deadline only counts while the record is still open; a closed record with a date
  // in the past is not an arrear.
  const overdue = (item: UnifiedItem) => isOverdueItem(item);
  const withinWeek = (item: UnifiedItem) => isOpen(item) && Boolean(item.dueAt) && daysUntilOnSite(item.dueAt as string) >= 0 && daysUntilOnSite(item.dueAt as string) <= 7;
  const later = (item: UnifiedItem) => isOpen(item) && Boolean(item.dueAt) && daysUntilOnSite(item.dueAt as string) > 7;
  const withoutDeadline = (item: UnifiedItem) => isOpen(item) && !item.dueAt;
  const unassigned = (item: UnifiedItem) => isOpen(item) && !item.ownerUserId && !item.ownerLabel;
  const matchesWorkFilter = (item: UnifiedItem) => workFilter === "all"
    || workFilter === "open" && isOpen(item)
    || workFilter === "escalated" && isEscalated(item)
    || workFilter === "verification" && item.status === "ready_for_verification"
    || workFilter === "closed" && isSettledStatus(item.status);
  const contractorPartyIds = new Set(parties.filter((party) => ["contractor", "subcontractor"].includes(party.type)).map((party) => party.id));
  const matchesFocus = (item: UnifiedItem) => focusFilter === "all"
    || focusFilter === "contractor" && Boolean(item.partyId && contractorPartyIds.has(item.partyId))
    || focusFilter === item.category;
  const matchesDeadlineFilter = (item: UnifiedItem) => deadlineFilter === "all"
    || deadlineFilter === "overdue" && overdue(item)
    || deadlineFilter === "week" && withinWeek(item)
    || deadlineFilter === "later" && later(item)
    || deadlineFilter === "none" && withoutDeadline(item);
  // Only the contractors that actually have follow-up in this project are offered, each with how many items it holds.
  const contractorOptions = parties
    .filter((party) => ["contractor", "subcontractor"].includes(party.type))
    .map((party) => ({ id: party.id, name: party.name, count: items.filter((item) => item.partyId === party.id).length }))
    .filter((option) => option.count > 0)
    .sort((left, right) => left.name.localeCompare(right.name, locale));
  const activeContractor = contractorOptions.some((option) => option.id === contractorFilter) ? contractorFilter : "";
  const inScope = (item: UnifiedItem) => matchesFocus(item) && (!activeContractor || item.partyId === activeContractor) && (!withoutOwner || unassigned(item));
  const scopedItems = (view === "mine" ? mine : items).filter(inScope);
  const filtersActive = Boolean(activeContractor || focusFilter !== "all" || typeFilter !== "all" || withoutOwner || search.trim());
  /** Another tile than the one this view opens on. */
  const tileChanged = view === "deadlines" ? deadlineFilter !== "overdue" : workFilter !== "open";
  const resetFilters = () => { setContractorFilter(""); setFocusFilter("all"); setWithoutOwner(false); setTypeFilter("all"); setSearch(""); setWorkFilter("open"); setDeadlineFilter("overdue"); };
  // A number on a tile or a tab is what the list shows after pressing it: tiles count within
  // the chosen type, tabs within the chosen state.
  const typeScopedItems = scopedItems.filter((item) => typeFilter === "all" || item.type === typeFilter);
  const stateScopedItems = scopedItems.filter((item) => view === "deadlines" ? matchesDeadlineFilter(item) : matchesWorkFilter(item));
  const visibleItems = scopedItems.filter((item) => {
    const matchesType = typeFilter === "all" || item.type === typeFilter;
    const matchesState = view === "deadlines" ? matchesDeadlineFilter(item) : matchesWorkFilter(item);
    const term = search.trim().toLocaleLowerCase(locale);
    const matchesSearch = !term || `${item.title} ${item.reference} ${item.type} ${item.status} ${item.ownerLabel}`.toLocaleLowerCase(locale).includes(term);
    return matchesType && matchesState && matchesSearch;
  });

  /** The deadline in words, because "Jul 20" alone does not say that it passed. */
  const deadlineLabel = (item: UnifiedItem) => {
    if (!item.dueAt) return text("No deadline", "Geen deadline");
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(new Date(item.dueAt));
    if (!isOpen(item)) return date;
    const days = daysUntilOnSite(item.dueAt);
    if (days < 0) return `${date} · ${text(`${Math.abs(days)} day(s) overdue`, `${Math.abs(days)} dag(en) te laat`)}`;
    if (days === 0) return `${date} · ${text("due today", "vandaag")}`;
    if (days === 1) return `${date} · ${text("due tomorrow", "morgen")}`;
    return `${date} · ${text(`in ${days} days`, `over ${days} dagen`)}`;
  };

  /**
   * The one instruction that belongs on this row. A worklist that shows a status but never
   * says what to do with it is exactly what the client could not read.
   */
  const nextStepLabel = (item: UnifiedItem) => {
    const step = nextStepFor(item);
    if (step === "done") return text("Closed · nothing to do", "Afgerond · niets te doen");
    if (step === "finish") return text("Finish and submit this record", "Maak deze registratie af en dien hem in");
    if (step === "verify") return text("Check the work on site and close it out", "Controleer het werk op locatie en sluit af");
    if (step === "decide") return text("Record the decision on this submission", "Leg het besluit over deze indiening vast");
    // Only someone who manages actions can assign; everybody else is told what the record is waiting for.
    if (step === "assign") return permissions.can("actions.manage") ? text("Assign who has to do this", "Wijs toe wie dit moet doen") : text("Waiting for someone to be assigned", "Wacht tot iemand is toegewezen");
    if (step === "progress") return text("Add evidence and report it ready", "Voeg bewijs toe en meld het gereed");
    return text("Start the follow-up", "Start de opvolging");
  };

  const ownerLabel = (item: UnifiedItem) => {
    if (currentUserId && item.ownerUserId === currentUserId) return text("Yours", "Van jou");
    return item.ownerLabel || (item.ownerUserId ? text("Name not available", "Naam niet beschikbaar") : text("Nobody yet", "Nog niemand"));
  };

  const typeTabs: Array<{ id: ActionType; label: string }> = [
    { id: "all", label: text("All work", "Alle opvolging") },
    { id: "action", label: text("Actions", "Acties") },
    { id: "issue", label: text("Issues / NCR", "Issues / NCR") },
    { id: "document", label: text("TI / CO / documents", "TI / CO / documenten") },
    { id: "wcr", label: "WCR" },
    { id: "rfi", label: "RFI" },
    { id: "rfa", label: "RFA" },
    { id: "wir", label: "WIR" },
    { id: "punchlist", label: "Punchlist" },
  ];

  // After opening: going to another screen starts that screen clean, so what is kept has to come last.
  const keep = (followUp: FollowUpPlace | null, openedId: string) => keepPlace?.({ view, typeFilter, workFilter, deadlineFilter, focusFilter, contractorFilter, withoutOwner, search, followUp, openedId });
  const openItem = (item: UnifiedItem) => {
    if (item.source === "action" && item.action) openAction(item.action.id);
    // An NCR lives in its own module; sending the user to Issues would be a dead end. The
    // record itself is opened, not the list it happens to be in.
    else if (item.source === "finding") openProjectArea(item.recordKind === "ncr" ? "ncr" : "findings", item.id);
    else openProjectArea("registers", item.id);
    keep(null, item.id);
  };
  useReturnToRow(view === "followup" ? "" : place?.openedId ?? "", visibleItems.some((item) => item.id === place?.openedId));

  const viewCopy: Record<ActionCenterView, string> = {
    mine: text("Open work in your name.", "Open werk op jouw naam."),
    work: text("Actions, issues, NCRs and submissions of the whole project.", "Acties, issues, NCR's en inzendingen van het hele project."),
    all: "",
    deadlines: text("The same work, by date.", "Hetzelfde werk, op datum."),
    followup: text("Every form that still needs something. This is the number in the menu.", "Elk formulier waar nog iets mee moet gebeuren. Dit is het getal in het menu."),
  };
  /** Each number is what the list shows after pressing it. "Within 7 days" opens Deadlines, which is always the whole project. */
  const inType = (item: UnifiedItem) => typeFilter === "all" || item.type === typeFilter;
  const lateOrUrgent = typeScopedItems.filter(isEscalated).length;
  const noOwner = typeScopedItems.filter(unassigned).length;
  const dueSoon = items.filter((item) => inScope(item) && inType(item) && withinWeek(item)).length;
  const showWork = (filter: WorkFilter) => { if (view === "deadlines") setView("work"); setWorkFilter(filter); };
  return (
    <section className="action-center">
      <header className="action-center-hero">
        <div><h1>{text("Actions", "Acties")}</h1><p>{viewCopy[view]}</p></div>
        {canCreateAction ? <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={createAction}><Plus size={15} /> {text("New action", "Nieuwe actie")}</button> : null}
      </header>

      {/* One page, three ways of looking at the same worklist. */}
      <SectionNav
        className="action-center-views"
        label={text("Action center view", "Weergave actiecentrum")}
        items={[
          { id: "mine", label: text("My work", "Mijn werk"), count: mine.filter(isOpen).length, icon: <UserRound size={18} />, selected: view === "mine", onSelect: () => setView("mine") },
          { id: "work", label: text("All project work", "Al het projectwerk"), count: items.filter(isOpen).length, icon: <ClipboardCheck size={18} />, selected: view === "work", onSelect: () => setView("work") },
          { id: "deadlines", label: text("Deadlines", "Deadlines"), count: items.filter(overdue).length, icon: <CalendarClock size={18} />, selected: view === "deadlines", onSelect: () => setView("deadlines") },
          { id: "followup", label: text("Follow-up per form", "Opvolging per formulier"), count: followUpCount, icon: <FileCheck2 size={18} />, selected: view === "followup", onSelect: () => setView("followup") },
        ]}
      />

      {view === "followup" ? (
        <AutoActionList data={data} buildings={buildings} parties={parties} openRecord={(tab, recordId) => openProjectArea(tab as ActionCenterTarget, recordId)} openCheck={openCheck} place={place?.followUp} openedId={place?.followUp ? place.openedId : ""} keepPlace={keep} />
      ) : !items.length ? (
        <div className="action-center-empty"><Filter size={24} /><div><strong>{text("No follow-up in this project yet", "Nog geen opvolging in dit project")}</strong></div></div>
      ) : <>
      {view === "deadlines" ? (
        <div className="action-center-summary deadline-summary">
          {([
            ["overdue", text("Overdue", "Te laat"), typeScopedItems.filter(overdue).length],
            ["week", text("Within 7 days", "Binnen 7 dagen"), typeScopedItems.filter(withinWeek).length],
            ["later", text("Later", "Later"), typeScopedItems.filter(later).length],
            ["none", text("No deadline", "Geen deadline"), typeScopedItems.filter(withoutDeadline).length],
            ["all", text("All records", "Alle registraties"), typeScopedItems.length],
          ] as Array<[DeadlineFilter, string, number]>).map(([id, label, count]) => <button className={`${deadlineFilter === id ? "active" : ""}${id === "overdue" && count ? " overdue" : ""}`} type="button" onClick={() => setDeadlineFilter(id)} key={id}><strong>{count}</strong><span>{label}</span></button>)}
        </div>
      ) : (
        <div className="action-center-summary">
          {([
            ["open", text("Still open", "Nog open"), typeScopedItems.filter(isOpen).length],
            ["escalated", text("Late or urgent", "Te laat of urgent"), typeScopedItems.filter(isEscalated).length],
            ["verification", text("Waiting for verification", "Wacht op verificatie"), typeScopedItems.filter((item) => item.status === "ready_for_verification").length],
            ["closed", text("Completed / closed", "Afgerond / gesloten"), typeScopedItems.filter((item) => isSettledStatus(item.status)).length],
            ["all", text("All records", "Alle registraties"), typeScopedItems.length],
          ] as Array<[WorkFilter, string, number]>).map(([id, label, count]) => <button className={`${workFilter === id ? "active" : ""}${id === "escalated" && count ? " overdue" : ""}`} type="button" onClick={() => setWorkFilter(id)} key={id}><strong>{count}</strong><span>{label}</span></button>)}
        </div>
      )}

      <div className="action-center-layout">
        <div className="action-center-worklist">
          <div className="action-center-toolbar">
            {/* Every type stands in view with its count. A menu of nine that had to be scrolled
                hid where the list was and which types held anything (client, 01-11-2026). */}
            <div className="action-type-tabs action-type-chips" role="tablist" aria-label={text("Action type", "Actietype")}>
              {typeTabs.map((tab) => {
                const count = tab.id === "all" ? stateScopedItems.length : stateScopedItems.filter((item) => item.type === tab.id).length;
                const selected = typeFilter === tab.id;
                return (
                  <button type="button" role="tab" aria-selected={selected} className={`${selected ? "active" : ""}${count ? "" : " empty"}`} onClick={() => setTypeFilter(tab.id)} key={tab.id}>
                    <span className="section-nav__label">{tab.label}</span>
                    <span className="section-nav__count">{count}</span>
                  </button>
                );
              })}
            </div>
            {withoutOwner ? <div className="action-type-chips action-owner-filter"><button className="active" type="button" aria-label={text("Without an owner, clear this filter", "Zonder verantwoordelijke, wis dit filter")} onClick={() => setWithoutOwner(false)}>{text("Without an owner", "Zonder verantwoordelijke")} <X size={14} aria-hidden="true" /></button></div> : null}
            <label className="action-center-focus"><span className="sr-only">{text("Show actions", "Acties tonen")}</span>
              <select aria-label={text("Show actions", "Acties tonen")} value={focusFilter} onChange={(event) => setFocusFilter(event.target.value as FocusFilter)}>
                <option value="all">{text("All responsible parties and kinds", "Alle partijen en soorten")}</option>
                <option value="contractor">{text("Contractor actions", "Acties aannemer")}</option>
                <option value="corrective">{text("Corrective actions", "Corrigerende acties")}</option>
                <option value="preventive">{text("Preventive actions", "Preventieve acties")}</option>
              </select>
            </label>
            {contractorOptions.length ? <label className="action-center-focus"><span className="sr-only">{text("Contractor", "Aannemer")}</span>
              <select aria-label={text("Contractor", "Aannemer")} value={activeContractor} onChange={(event) => setContractorFilter(event.target.value)} data-action-contractor>
                <option value="">{text("All contractors", "Alle aannemers")}</option>
                {contractorOptions.map((option) => <option value={option.id} key={option.id}>{option.name} ({option.count})</option>)}
              </select>
            </label> : null}
            {filtersActive && visibleItems.length ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={resetFilters} data-action-reset><Eraser size={15} aria-hidden="true" /> {text("Clear filters", "Wis filters")}</button> : null}
            <label className="action-center-search"><Search size={15} /><span className="sr-only">{text("Search action center", "Doorzoek actiecentrum")}</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text("Search reference, title or person", "Zoek referentie, titel of persoon")} /></label>
          </div>

          <div className="unified-action-list">
            {visibleItems.length ? visibleItems.map((item) => (
              <button className={overdue(item) ? "overdue" : ""} type="button" data-row-id={item.id} onClick={() => openItem(item)} key={`${item.source}:${item.id}`}>
                <span className={`unified-action-icon ${item.type}`}>{typeIcon(item.type)}</span>
                <span className="unified-action-copy">
                  <span><b>{typeTabs.find((tab) => tab.id === item.type)?.label ?? item.type}</b><em>{item.reference}</em>{isEscalated(item) && (item.escalationRequired || !overdue(item)) ? <i className="unified-action-flag"><ShieldAlert size={10} /> {item.escalationRequired ? text("Escalation", "Escalatie") : text("Urgent", "Urgent")}</i> : null}</span>
                  <strong>{item.title}</strong>
                  {/* What has to happen next, in words, so the row can be acted on without
                      opening it first. */}
                  <span className={`unified-action-next step-${nextStepFor(item)}`}><ArrowRight size={11} /> {nextStepLabel(item)}</span>
                  <small className={overdue(item) ? "overdue" : ""}>{ownerLabel(item)} · {deadlineLabel(item)}</small>
                </span>
                <span className={`unified-action-priority ${item.priority}`}>{priorityText(item.priority, text)}</span>
                <span className={`document-status ${isSettledStatus(item.status) ? "approved" : ""}`}>{statusText(item.status, text)}</span>
                <ArrowRight size={15} />
              </button>
            )) : <div className="action-center-empty"><Filter size={24} /><div><strong>{filtersActive ? text("Nothing found. Change the search or clear the filters.", "Niets gevonden. Pas de zoekterm aan of wis de filters.") : view === "mine" ? text("Nothing is waiting for you", "Er wacht niets op jou") : view === "deadlines" && deadlineFilter === "overdue" ? text("Nothing is overdue", "Niets is te laat") : text("No records match this view", "Geen registraties in deze weergave")}</strong></div>{filtersActive || tileChanged ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { resetFilters(); setWorkFilter("all"); setDeadlineFilter("all"); }}><Eraser size={15} aria-hidden="true" /> {text("Clear filters", "Wis filters")}</button> : null}</div>}
          </div>
        </div>

        {/* What needs a decision today, instead of a drawing of a floor plan that was not
            the real one. */}
        <div className="action-focus-card">
          <header><span><ShieldAlert size={17} /></span><div><h2>{text("Needs attention now", "Vraagt nu aandacht")}</h2></div></header>
          <button className="action-focus-count" type="button" disabled={!lateOrUrgent} onClick={() => showWork("escalated")}><strong>{lateOrUrgent}</strong> <span>{text("late or urgent", "te laat of urgent")}</span> <ArrowRight size={14} aria-hidden="true" /></button>
          <button className="action-focus-count" type="button" disabled={!noOwner} onClick={() => { showWork("open"); setWithoutOwner(true); }}><strong>{noOwner}</strong> <span>{text("without an owner", "zonder verantwoordelijke")}</span> <ArrowRight size={14} aria-hidden="true" /></button>
          <button className="action-focus-count" type="button" disabled={!dueSoon} onClick={() => { setView("deadlines"); setDeadlineFilter("week"); }}><strong>{dueSoon}</strong> <span>{text("due within 7 days", "binnen 7 dagen")}</span> <ArrowRight size={14} aria-hidden="true" /></button>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openProjectArea("drawings")}><MapPin size={14} /> {text("Drawings & pins", "Tekeningen & pins")} · {data.drawingPins.length} {text("points", "punten")} <ArrowRight size={14} /></button>
        </div>
      </div>
      </>}
    </section>
  );
}
