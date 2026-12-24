"use client";

import type { CSSProperties } from "react";
import { useLanguage } from "@/lib/i18n";
import { priorityText } from "@/lib/status-labels";
import { openByPriority, workersPerDay } from "@/lib/reports/overview-charts.mjs";

type Contractor = { id: string; name: string; open: number; overdue: number; awaiting: number };

const share = (value: number, highest: number) => ({ "--share": value / Math.max(1, highest) }) as CSSProperties;

/** People on site per day. A day without a record shows a dash, not a bar of zero. */
export function WorkersChart({ attendance, dayReports, today }: {
  attendance: Array<{ day_report_id: string; headcount: number; entry_type?: string | null }>;
  dayReports: Array<{ id: string; report_date: string }>;
  today: string;
}) {
  const { locale, text } = useLanguage();
  const days = workersPerDay(attendance, dayReports, today);
  const highest = Math.max(0, ...days.map((day) => day.workers ?? 0));
  if (!highest) return <p className="record-list-empty">{text("No workforce recorded in the last 14 days.", "Geen personeel vastgelegd in de afgelopen 14 dagen.")}</p>;
  const label = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
  return (
    <ol className="chart-columns">
      {days.map(({ date, workers }) => {
        const full = `${label(date, { weekday: "long", day: "numeric", month: "long" })}: ${workers === null ? text("not recorded", "niet vastgelegd") : `${workers} ${workers === 1 ? text("person", "persoon") : text("people", "personen")}`}`;
        return (
          <li key={date} title={full} data-today={date === today || undefined}>
            <span className="sr-only">{full}</span>
            <b aria-hidden="true">{workers ?? "–"}</b>
            <i aria-hidden="true" style={share(workers ?? 0, highest)} />
            <small aria-hidden="true">{label(date, { day: "numeric" })}</small>
          </li>
        );
      })}
    </ol>
  );
}

/** Open work by priority: the same items as "Open follow-up" above. */
export function PriorityChart({ items }: { items: Array<{ priority?: string | null }> }) {
  const { text } = useLanguage();
  const parts = openByPriority(items);
  const highest = Math.max(...parts.map((part) => part.count));
  if (!highest) return <p className="record-list-empty">{text("Nothing is open.", "Er staat niets open.")}</p>;
  return (
    <ul className="chart-rows chart-rows--inline">
      {parts.map((part) => (
        <li key={part.level}>
          <span>{priorityText(part.level, text)}</span>
          <span className="chart-rows__bar" aria-hidden="true" style={share(part.count, highest)}>{part.count ? <i data-late={part.level === "critical" || undefined} /> : null}</span>
          <b>{part.count}</b>
        </li>
      ))}
    </ul>
  );
}

/** Open items per contractor; the red part of the bar is overdue. */
export function ContractorChart({ contractors }: { contractors: Contractor[] }) {
  const { text } = useLanguage();
  const highest = Math.max(...contractors.map((row) => row.open));
  return (
    <ul className="chart-rows">
      {[...contractors].sort((left, right) => right.overdue - left.overdue || right.open - left.open).map((row) => (
        <li key={row.id}>
          <strong>{row.name}</strong>
          <span className="chart-rows__bar" aria-hidden="true" style={share(row.open, highest)}>
            {row.overdue ? <i data-late style={{ flexGrow: row.overdue }} /> : null}
            {row.open > row.overdue ? <i style={{ flexGrow: row.open - row.overdue }} /> : null}
          </span>
          <small>
            {row.open} {text("open", "open")}
            {row.overdue ? <> · <b>{row.overdue} {text("overdue", "te laat")}</b></> : null}
            {row.awaiting ? <> · {row.awaiting} {text("awaiting their response", "wacht op hun reactie")}</> : null}
          </small>
        </li>
      ))}
    </ul>
  );
}
