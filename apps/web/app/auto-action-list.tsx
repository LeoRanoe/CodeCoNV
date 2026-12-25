"use client";

import { ArrowRight, Filter, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { NothingFound } from "@/app/forms/record-list";
import { useLanguage } from "@/lib/i18n";
import { useReturnToRow } from "@/lib/navigation/record-focus";
import {
  autoActionCounts,
  autoActionFormLabel,
  autoActionForms,
  autoActionRows,
  autoActionViews,
  filterAutoActions,
  inView,
} from "@/lib/actions/auto-list.mjs";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import { codeText } from "@/lib/status-labels";
import { reportDateInSuriname } from "@/lib/supabase/data";
import type { OperationSnapshot } from "@/lib/supabase/operations";

type Row = {
  key: string; form: string; id: string; tab: string; code: string; title: string; status: string; owner: string; due: string;
  priority: string; discipline: string; buildingIds: string[]; contractor: string; waitingOn: string;
};

/** The list as it stood when a row was opened, to return to. */
export type FollowUpPlace = { view: string; form: string; contractor: string; building: string; discipline: string; priority: string; search: string; filtersOpen: boolean };

/** Words auto-list.mjs writes itself, outside the lists that already have Dutch labels. */
const fixedTexts: Record<string, string> = {
  "Project Manager": "Projectmanager",
  "Submitting contractor": "Indienende aannemer",
  "Does not comply": "Voldoet niet",
  "Complies with comments": "Voldoet met opmerkingen",
};

const viewLabels: Record<string, [string, string]> = {
  all: ["All open", "Alles open"],
  overdue: ["Overdue", "Te laat"],
  week: ["Due this week", "Deze week"],
  contractor: ["Waiting for contractor", "Wacht op aannemer"],
  supervision: ["Waiting for Supervision", "Wacht op Supervisie"],
  pm: ["Pending PM approval", "Wacht op goedkeuring PM"],
};

/**
 * Actions (developer specification v5.0, chapter 9): every submitted form that still needs follow-up,
 * listed automatically from its source record. A row is the record itself; it leaves when the record
 * is closed, approved or verified. Nothing is typed in a second time.
 */
export function AutoActionList({ data, buildings, parties, openRecord, openCheck, place = null, openedId = "", keepPlace }: {
  data: OperationSnapshot;
  buildings: Array<{ id: string; name: string }>;
  parties: Array<{ id: string; name: string }>;
  openRecord: (tab: string, recordId: string) => void;
  /** A compliance check is read in Rapid Verify, on that check. */
  openCheck: (checkId: string) => void;
  place?: FollowUpPlace | null;
  openedId?: string;
  keepPlace: (place: FollowUpPlace, openedId: string) => void;
}) {
  const { locale, text } = useLanguage();
  const lang = locale === "nl-NL" ? "nl" : "en";
  // The site day decides what is overdue: in UTC the list ran a day ahead from 21:00 on site.
  const today = reportDateInSuriname();
  const [view, setView] = useState(place?.view ?? "all");
  const [form, setForm] = useState(place?.form ?? "");
  const [contractor, setContractor] = useState(place?.contractor ?? "");
  const [building, setBuilding] = useState(place?.building ?? "");
  const [discipline, setDiscipline] = useState(place?.discipline ?? "");
  const [priority, setPriority] = useState(place?.priority ?? "");
  const [search, setSearch] = useState(place?.search ?? "");
  const [filtersOpen, setFiltersOpen] = useState(place?.filtersOpen ?? false);

  const rows = useMemo(() => autoActionRows({ ...data, buildings, parties } as unknown as Record<string, unknown>, { now: today }) as unknown as Row[], [data, buildings, parties, today]);
  const filtered = useMemo(() => filterAutoActions(rows, { form, contractor, buildingId: building, discipline, priority, search }) as Row[], [rows, form, contractor, building, discipline, priority, search]);
  const shown = filtered.filter((row) => inView(row, view, today));
  const counts = autoActionCounts(rows) as Record<string, number>;
  const disciplines = useMemo(() => Array.from(new Set(rows.map((row) => row.discipline).filter(Boolean))).sort(), [rows]);
  const priorities = useMemo(() => Array.from(new Set(rows.map((row) => row.priority).filter(Boolean))).sort(), [rows]);
  /** A stored code or a choice of the client's own lists, in the words of the interface. */
  const valueText = (value: string) => fixedTexts[value] ? text(value, fixedTexts[value]) : specLabel(codeText(value, text), lang);
  const dayText = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)) : value;
  const waitingText = (value: string) => value === "pm" ? text("Project Manager", "Projectmanager") : value === "supervision" ? text("Supervision", "Supervisie") : value === "client" ? text("Client", "Opdrachtgever") : text("Contractor", "Aannemer");

  /** Long text wraps; codes, dates and short states stay on one line. */
  const wrap = (value: string) => value.length > 24 ? "is-long" : undefined;

  const filtersActive = [contractor.trim(), building, discipline, priority].filter(Boolean).length;
  const open = (row: Row) => {
    if (row.tab === "verify") openCheck(row.id); else openRecord(row.tab, row.id);
    // Last: going to another screen starts that screen clean.
    keepPlace({ view, form, contractor, building, discipline, priority, search, filtersOpen }, row.id);
  };
  useReturnToRow(openedId, shown.some((row) => row.id === openedId));

  if (!rows.length) return <p className="empty-state" data-auto-actions>{text("Nothing needs follow-up in this project.", "In dit project is geen opvolging nodig.")}</p>;
  return (
    <div className="auto-actions" data-auto-actions>
      <div className="form-log-toolbar">
        <label className="document-register-search"><Search size={15} aria-hidden="true" /><span className="sr-only">{text("Search code, title or responsible", "Zoek op code, titel of verantwoordelijke")}</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text("Search code, title or responsible", "Zoek op code, titel of verantwoordelijke")} /></label>
        <button className={`ui-button ui-button--secondary ui-button--md workspace-filter-toggle${filtersOpen ? " active" : ""}`} type="button" aria-expanded={filtersOpen} aria-controls="auto-action-filters" onClick={() => setFiltersOpen((open) => !open)}>
          <Filter size={15} aria-hidden="true" /> {text("Filters", "Filters")}
          {filtersActive ? <b>{filtersActive}</b> : null}
        </button>
      </div>
      <div className="form-log-filters" id="auto-action-filters" hidden={!filtersOpen}>
        <label className="form-field"><span>{text("Contractor / owner", "Aannemer / actiehouder")}</span><input value={contractor} onChange={(event) => setContractor(event.target.value)} /></label>
        <label className="form-field"><span>{text("Location", "Locatie")}</span>
          <select value={building} onChange={(event) => setBuilding(event.target.value)}><option value="">{text("All", "Alle")}</option>{buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        </label>
        <label className="form-field"><span>{text("Discipline", "Discipline")}</span>
          <select value={discipline} onChange={(event) => setDiscipline(event.target.value)}><option value="">{text("All", "Alle")}</option>{disciplines.map((item) => <option key={item} value={item}>{valueText(item)}</option>)}</select>
        </label>
        <label className="form-field"><span>{text("Priority", "Prioriteit")}</span>
          <select value={priority} onChange={(event) => setPriority(event.target.value)}><option value="">{text("All", "Alle")}</option>{priorities.map((item) => <option key={item} value={item}>{valueText(item)}</option>)}</select>
        </label>
      </div>

      <div className="auto-action-views" role="tablist" aria-label={text("Views", "Weergaven")}>
        {autoActionViews.map((id: string) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} className={`form-log-type${view === id ? " is-selected" : ""}`} onClick={() => setView(id)}>
            {viewLabels[id][lang === "nl" ? 1 : 0]}<span>{filtered.filter((row) => inView(row, id, today)).length}</span>
          </button>
        ))}
      </div>

      <div className="form-log-types" role="tablist" aria-label={text("Actions by form", "Acties per formulier")}>
        <button type="button" role="tab" aria-selected={form === ""} className={`form-log-type${form === "" ? " is-selected" : ""}`} onClick={() => setForm("")}>
          {text("All forms", "Alle formulieren")}<span>{rows.length}</span>
        </button>
        {autoActionForms.filter((key: string) => counts[key]).map((key: string) => (
          <button key={key} type="button" role="tab" aria-selected={form === key} className={`form-log-type${form === key ? " is-selected" : ""}`} onClick={() => setForm(key)}>
            {autoActionFormLabel(key, lang)}<span>{counts[key]}</span>
          </button>
        ))}
      </div>

      {shown.length ? (
        <div className="form-log-scroll">
          <table className="form-log-table">
            <thead>
              <tr>
                <th scope="col">{text("Record", "Registratie")}</th>
                <th scope="col">{text("Form", "Formulier")}</th>
                <th scope="col">{text("Title", "Titel")}</th>
                <th scope="col">{text("Responsible", "Verantwoordelijke")}</th>
                <th scope="col">{text("Due date", "Uiterste datum")}</th>
                <th scope="col">{text("Status", "Status")}</th>
                <th scope="col">{text("Waiting for", "Wacht op")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                // The code button is the way in for a keyboard; its press reaches the row, which opens the record.
                <tr key={row.key} data-row-id={row.id} onClick={() => open(row)}>
                  <td><button className="text-link" type="button">{row.code || "—"} <ArrowRight size={12} /></button></td>
                  <td data-cell="form" className={wrap(autoActionFormLabel(row.form, lang))}>{autoActionFormLabel(row.form, lang)}</td>
                  <td data-cell="title" className={wrap(row.title)}>{row.title || "—"}</td>
                  <td data-cell="owner" className={wrap(row.owner)}>{(fixedTexts[row.owner] ? valueText(row.owner) : row.owner) || "—"}</td>
                  <td data-cell="due" className={inView(row, "overdue", today) ? "is-overdue" : undefined}>{dayText(row.due) || "—"}</td>
                  <td data-cell="status" className={wrap(valueText(row.status))}>{valueText(row.status) || "—"}</td>
                  <td data-cell="waiting" data-label={text("Waiting for", "Wacht op")}>{waitingText(row.waitingOn)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        search.trim() || filtersActive ? <NothingFound searched={Boolean(search.trim())} /> : <p className="empty-state">{text("Nothing needs follow-up in this view.", "In deze weergave is geen opvolging nodig.")}</p>
      )}
    </div>
  );
}
