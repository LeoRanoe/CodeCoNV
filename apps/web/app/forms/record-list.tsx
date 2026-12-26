"use client";

import { Ban, Eye, Pencil, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";

const subscribeToNothing = () => () => {};
import { recordAnchorId, useRecordFocus } from "@/lib/navigation/record-focus";
import { isPendingRecordId } from "@/lib/offline/record-queue";
import { pendingStatus } from "@/lib/offline/pending-records";
import { useLanguage } from "@/lib/i18n";
import { matchesWords } from "@/lib/records/record-rules";
import { MoreActions } from "@/app/forms/more-actions";
import { SpecFacetFilterBar, type ExtraFilters } from "@/app/forms/spec-facet-filter";
import { matchesSpecFacets, type SpecFacetFilter, type SpecFacets } from "@/lib/forms/spec-facets";

export type RecordListRow = {
  id: string;
  icon: LucideIcon;
  title: string;
  meta: string;
  status: string;
  tone: string;
  onOpen?: () => void;
  onEdit?: () => void;
  /** Names what editing does when it is the next step, e.g. continuing a checklist. It then stays in view. */
  editLabel?: string;
  /** The next step of the record, in view beside "View". */
  next?: ReactNode;
  onWithdraw?: () => void;
  /** Kept for older call sites while all record tabs move to the common actions. */
  open?: { label: string; onOpen: () => void };
  /** Discipline, type, status and priority of the record's specification fields (list filters). */
  facets?: SpecFacets;
  /** Extra actions of the record, e.g. the report template Export (Rapportsjablonen v1.2 §7.4 Selectie). */
  actions?: ReactNode;
};

/** The search box of a record list stands above more than this many rows. */
export const searchableFrom = 8;

export function ListSearch({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const { text } = useLanguage();
  const label = text("Search this list", "Zoek in deze lijst");
  return <label className="document-register-search"><Search size={15} aria-hidden="true" /><span className="sr-only">{label}</span><input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={label} /></label>;
}

/** What an emptied list says: a word that is not found, or filters that leave nothing. */
export function NothingFound({ searched }: { searched: boolean }) {
  const { text } = useLanguage();
  return <div className="empty-list-state record-list-empty"><span>{searched
    ? text("Nothing found. Try another word or clear the filters.", "Niets gevonden. Probeer een ander woord of wis de filters.")
    : text("No records match these filters.", "Geen registraties met deze filters.")}</span></div>;
}

export function RecordList({
  empty,
  rows,
  focusRecordId = "",
  start,
  extraFilters,
}: {
  empty: string;
  rows: RecordListRow[];
  focusRecordId?: string;
  /** The button that makes the first record, under the sentence of an empty list. */
  start?: ReactNode;
  extraFilters?: ExtraFilters;
}) {
  const { text } = useLanguage();
  const [facetFilter, setFacetFilter] = useState<SpecFacetFilter>({});
  useRecordFocus(focusRecordId, rows.some((row) => row.id === focusRecordId));
  const facets = rows.flatMap((row) => (row.facets ? [row.facets] : []));
  const [search, setSearch] = useState("");
  const searchable = rows.length > searchableFrom;
  const query = searchable ? search.trim() : "";
  const shownRows = rows.filter((row) => row.id === focusRecordId
    || ((!row.facets || matchesSpecFacets(row.facets, facetFilter)) && matchesWords(query, row.title, row.meta)));

  if (!rows.length && !extraFilters?.total) {
    return <div className="empty-list-state record-list-empty"><span>{empty}</span>{start}</div>;
  }

  return <>{searchable || facets.length > 1 || extraFilters ? <div className="record-list-tools">
    {searchable ? <ListSearch value={search} onChange={setSearch} /> : null}
    {facets.length > 1 || extraFilters ? <SpecFacetFilterBar foldable id="record-list-facets" labels={{ status: text("Status on the form", "Status in formulier") }} facets={facets} value={facetFilter} onChange={setFacetFilter} shown={shownRows.length} extra={extraFilters} /> : null}
  </div> : null}<div className="record-stack">{shownRows.map((row) => {
    const Icon = row.icon;
    const waiting = isPendingRecordId(row.id);
    const open = row.onOpen ?? row.open?.onOpen;
    const editInMenu = row.onEdit && !row.editLabel;
    const menu = Boolean(editInMenu || row.onWithdraw || row.actions);
    return (
      <article
        className={`record-row ui-list-row ${waiting ? "record-waiting" : ""} ${focusRecordId === row.id ? "record-focused" : ""} ${open ? "record-row-clickable" : ""}`}
        id={recordAnchorId(row.id)}
        key={row.id}
        onClick={waiting ? undefined : open}
      >
        <span className="action-icon"><Icon size={18} /></span>
        <div><strong>{row.title}</strong><span>{row.meta}</span></div>
        {!waiting && (open || row.onEdit || row.onWithdraw || row.next || row.actions) ? (
          <div className="record-row-actions">
            {open ? <button className="ui-button ui-button--secondary ui-button--sm record-row-open" type="button" onClick={(event) => { event.stopPropagation(); open(); }}><Eye size={14} /> {row.open?.label ?? text("View", "Bekijken")}</button> : null}
            {row.onEdit && row.editLabel ? <button className="ui-button ui-button--secondary ui-button--sm record-row-edit" type="button" onClick={(event) => { event.stopPropagation(); row.onEdit?.(); }}><Pencil size={14} /> {row.editLabel}</button> : null}
            {/* The whole row is a tap target; what happens in here is not "open the record". */}
            {row.next || menu ? <div className="record-row-extra" onClick={(event) => event.stopPropagation()}>
              {row.next}
              {menu ? <MoreActions>
                {editInMenu ? <button className="ui-button ui-button--secondary ui-button--md record-row-edit" type="button" onClick={row.onEdit}><Pencil size={15} aria-hidden="true" /> {text("Edit", "Bewerken")}</button> : null}
                {row.actions}
                {row.onWithdraw ? <button className="ui-button ui-button--danger ui-button--md record-row-withdraw" type="button" onClick={row.onWithdraw}><Ban size={15} aria-hidden="true" /> {text("Withdraw", "Intrekken")}</button> : null}
              </MoreActions> : null}
            </div> : null}
          </div>
        ) : null}
        <span className={`task-status ui-status-badge ${waiting ? "waiting" : row.tone} ${row.tone === "red" ? "ui-status-badge--red" : row.tone === "green" ? "ui-status-badge--green" : ""}`}>{row.status === pendingStatus ? text("waiting to be sent", "wacht op verzending") : row.status}</span>
      </article>
    );
  })}{!shownRows.length ? <NothingFound searched={Boolean(query)} /> : null}</div></>;
}

/**
 * The records already saved in a module. While the entry form is open they fold shut under
 * one bar: the client crossed the long lists out under every form, where they pushed the
 * save button off the screen. Closed form, open list — every module behaves the same way.
 */
export function SavedRecordsFold({ formOpen, count, children, storageKey = "", reveal = "" }: { formOpen: boolean; count: number; children: ReactNode; storageKey?: string; /** Opens the bar when it changes to something: a filter chosen above it. */ reveal?: string }) {
  const { text } = useLanguage();
  // Whoever opens the bar keeps it open in that module on this device: a supervisor who
  // verifies records does not have to unfold them every time.
  const key = storageKey ? `codeco-saved-records-open:${storageKey}` : "";
  const stored = useSyncExternalStore(
    subscribeToNothing,
    () => { if (!key) return false; try { return window.localStorage.getItem(key) === "1"; } catch { return false; } },
    () => false,
  );
  const [chosen, setOpen] = useState<boolean | null>(null);
  const [revealed, setRevealed] = useState(reveal);
  if (reveal !== revealed) {
    setRevealed(reveal);
    if (reveal) setOpen(true);
  }
  const open = chosen ?? stored;
  if (!formOpen) return <>{children}</>;
  return (
    <details
      className="saved-records-fold"
      open={open}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        setOpen(next);
        if (key) { try { window.localStorage.setItem(key, next ? "1" : "0"); } catch { /* storage unavailable */ } }
      }}
    >
      <summary>
        <span>{text("Saved records", "Opgeslagen registraties")}</span>
        <b>{count}</b>
      </summary>
      <div className="saved-records-fold-body">{children}</div>
    </details>
  );
}
