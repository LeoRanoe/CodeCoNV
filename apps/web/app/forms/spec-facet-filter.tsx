"use client";

import { Eraser, Filter } from "lucide-react";
import { useState, type ReactNode } from "react";
import { facetOptions, type SpecFacetFilter, type SpecFacets } from "@/lib/forms/spec-facets";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import { useLanguage } from "@/lib/i18n";

/** Filters a list has of its own (building, date): they stand behind the same "Filters" button. */
export type ExtraFilters = {
  fields: ReactNode;
  active: boolean;
  clear: () => void;
  /** The records before any filter. */
  total: number;
  /** What the list shows while the filters are folded. */
  note?: string;
};

/**
 * Discipline, type / category, status and priority: the four reporting filters of the
 * specification, offered with the values the records actually carry. Nothing shows when the
 * records carry none.
 */
export function SpecFacetFilterBar({ facets, value, onChange, id, foldable = false, labels, shown: shownRecords, extra }: {
  facets: SpecFacets[];
  value: SpecFacetFilter;
  onChange: (next: SpecFacetFilter) => void;
  id: string;
  /** Above a record list the four filters fold behind one "Filters" button (OPUS-F08): open, they filled a phone screen before the first record. */
  foldable?: boolean;
  /** Other words for a filter, where the same screen already has one with that name. */
  labels?: Partial<Record<keyof SpecFacetFilter, string>>;
  /** How many records are left under the filters. */
  shown?: number;
  extra?: ExtraFilters;
}) {
  const { language, text } = useLanguage();
  const active = Object.values(value).filter(Boolean).length;
  const [open, setOpen] = useState(false);
  const options = facetOptions(facets);
  const fields: Array<[keyof SpecFacetFilter, string]> = [
    ["discipline", text("Discipline", "Discipline")],
    ["type", text("Type / category", "Soort / categorie")],
    ["status", text("Status", "Status")],
    ["priority", text("Priority", "Prioriteit")],
  ];
  const shown = fields.filter(([key]) => options[key].length || value[key]);
  if (!shown.length && !extra) return null;
  if (foldable && !open && !active && !extra?.active) {
    return (
      <div className="spec-facet-toggle-row">
        {extra?.note ? <span>{extra.note}</span> : null}
        <button className="ui-button ui-button--secondary ui-button--md spec-facet-toggle" type="button" aria-expanded={false} aria-controls={`${id}-group`} onClick={() => setOpen(true)}>
          <Filter size={15} aria-hidden="true" /> {text("Filters", "Filters")}
        </button>
      </div>
    );
  }
  return (
    <div className="spec-facet-filter" id={`${id}-group`} role="group" aria-label={text("Filter by specification fields", "Filter op specificatievelden")}>
      {extra?.fields}
      {shown.map(([key, label]) => (
        <label className="form-field" key={key} htmlFor={`${id}-${key}`}>
          <span>{labels?.[key] ?? label}</span>
          <select id={`${id}-${key}`} value={value[key] ?? ""} onChange={(event) => onChange({ ...value, [key]: event.target.value })}>
            <option value="">{text("All", "Alle")}</option>
            {options[key].map((option) => <option key={option} value={option}>{specLabel(option, language)}</option>)}
          </select>
        </label>
      ))}
      {foldable ? (
        <div className="spec-facet-summary">
          <span aria-live="polite">{shownRecords === undefined ? "" : text(`${shownRecords} of ${extra?.total ?? facets.length}`, `${shownRecords} van ${extra?.total ?? facets.length}`)}</span>
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { onChange({}); extra?.clear(); setOpen(false); }}><Eraser size={15} aria-hidden="true" /> {text("Clear filters", "Wis filters")}</button>
        </div>
      ) : null}
    </div>
  );
}
