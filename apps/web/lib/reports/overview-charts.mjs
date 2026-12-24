/** The figures behind the charts on the Overview. A day without a record stays empty; it is not counted as zero. */
const dayMs = 86_400_000;

/** People on site per day, over the last `days` days up to and including `today` (YYYY-MM-DD). */
export function workersPerDay(attendance, dayReports, today, days = 14) {
  const dateOf = new Map((dayReports ?? []).map((report) => [report.id, report.report_date]));
  const totals = new Map();
  for (const entry of attendance ?? []) {
    const date = dateOf.get(entry.day_report_id);
    if (!date || entry.entry_type === "visitor") continue;
    totals.set(date, (totals.get(date) ?? 0) + (Number(entry.headcount) || 0));
  }
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.parse(`${today}T12:00:00Z`) - (days - 1 - index) * dayMs).toISOString().slice(0, 10);
    return { date, workers: totals.get(date) ?? null };
  });
}

/** Open work by priority, heaviest first; a level without open work keeps its row. */
export function openByPriority(items) {
  const counts = { critical: 0, high: 0, normal: 0, low: 0 };
  for (const item of items ?? []) counts[Object.hasOwn(counts, item.priority) ? item.priority : "normal"] += 1;
  return Object.entries(counts).map(([level, count]) => ({ level, count }));
}
