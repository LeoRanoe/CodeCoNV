/**
 * Rapportsjablonen v1.2 §6: the facts the sentence conditions read (plain numbers, null when unknown) and the values the
 * placeholders are filled with (formatted for the report language, "–" when unknown).
 */
import { formatAmount, formatCount, formatDate, formatDecimal, formatPercent, isoWeek, monthName, weekdayName, addDays, missing } from "./format.mjs";

const n = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const trend = (current, previous) => (n(current) !== null && n(previous) !== null && previous > 0 ? ((current - previous) / previous) * 100 : null);

/**
 * @param {{ type: string, kpis: any, previous: any, project: { name: string, code?: string }, period: { start: string, end: string }, cutoffLabel: string, language?: "en" | "nl", settings?: any }} input
 */
export function periodFacts({ type, kpis, previous, project, period, cutoffLabel, language = "en", settings = {} }) {
  const k = kpis;
  const p = previous;
  const lang = language;
  const workersTrend = trend(k.workforce.average, p?.workforce.average);
  const milestones = Array.isArray(settings.milestones) ? settings.milestones : [];
  const achieved = milestones.find((item) => item.achieved_date && item.achieved_date >= period.start && item.achieved_date <= period.end);
  const criticalDelay = k.lists.delays.find((row) => String(row.spec.critical_path) === "Yes" && String(row.spec.milestone_impact ?? "").trim());
  const firstDelay = [...k.lists.delays].sort((left, right) => right.spec.delay_duration - left.spec.delay_duration)[0];
  const outageUtility = k.delays.outageHours.EBS >= k.delays.outageHours.SWM ? "EBS" : "SWM";
  const topIssue = [...k.lists.issuesFresh].sort((left, right) => priorityRank(right.priority) - priorityRank(left.priority))[0];
  const incident = k.lists.incidents[0];
  const co = k.changeOrders;

  const facts = {
    hours_lost: n(k.weather.hoursLost), weather_recorded: k.weather.days.length > 0,
    workers_total: k.workforce.manDays ?? 0, workforce_days: k.workforce.days, workers_avg7: n(k.workforce.average7),
    works_ongoing: k.progress.worksOngoing, deliveries: k.deliveries.count, inspections: k.inspections.total, pass_rate: n(k.inspections.passRate),
    issues_new: k.issues.new, issues_closed: k.issues.closed, issues_open: k.issues.open, issues_open_prev: p ? p.issues.open : null,
    ncr_new: k.ncr.new, ncr_open: k.ncr.open, ncr_closed: k.ncr.closed, ncr_new_major_critical: k.ncr.newMajorCritical,
    hse_obs: k.hse.new, incidents: k.incidents.count, days_since_lti: n(k.incidents.daysSinceLti),
    delay_days: k.delays.days, delay_cp_days: k.delays.criticalDays, delay_reports: k.delays.count,
    utility_outage: k.delays.outageHours.EBS + k.delays.outageHours.SWM,
    co_count: co.period.count, co_cum_count: co.cumulative.count, ti_count: k.ti.issued,
    actions_due: k.actions.due7, overdue_total: k.overdue.total,
    workers_trend_pct: workersTrend === null ? null : workersTrend,
    milestone_achieved: Boolean(achieved), milestone_at_risk: Boolean(criticalDelay),
  };

  const week = isoWeek(period.start);
  const values = {
    project: project.name, date: formatDate(period.start), weekday: weekdayName(period.start, lang), period: `${formatDate(period.start)} – ${formatDate(period.end)}`,
    week: String(week.week), month: monthName(period.start, lang), prev_month: monthName(addDays(period.start, -1), lang), next_month: monthName(addDays(period.end, 1), lang),
    cutoff: cutoffLabel,
    weather: k.weather.days[0]?.weather || missing, rain_mm: formatDecimal(k.weather.rain, lang), hours_lost: formatDecimal(k.weather.hoursLost, lang),
    workers_total: formatCount(k.workforce.manDays, lang), top_discipline: k.workforce.top?.discipline ?? missing, top_discipline_count: formatCount(k.workforce.top?.count, lang),
    discipline_count: formatCount(k.workforce.disciplines || null, lang),
    workers_avg: formatCount(k.workforce.average, lang), workers_avg_prev: formatCount(p?.workforce.average ?? null, lang), workers_avg7: formatCount(k.workforce.average7, lang),
    workers_peak: formatCount(k.workforce.peak?.value, lang), peak_date: k.workforce.peak ? formatDate(k.workforce.peak.day) : missing, man_days: formatCount(k.workforce.manDays, lang),
    trend_pct: workersTrend === null ? missing : formatPercent(Math.abs(workersTrend), lang),
    trend_word: workersTrend === null ? missing : workersTrend > settingsTrend(settings) ? (lang === "nl" ? "steeg" : "increased") : workersTrend < -settingsTrend(settings) ? (lang === "nl" ? "daalde" : "decreased") : (lang === "nl" ? "bleef gelijk" : "remained stable"),
    activities_count: formatCount(k.progress.activities, lang), activities_completed: formatCount(k.progress.completed, lang),
    top_area: k.progress.topArea ?? missing, top_activities: k.progress.topActivities.length ? k.progress.topActivities.join(", ") : missing,
    deliveries: formatCount(k.deliveries.count, lang), rejected: formatCount(k.deliveries.rejected, lang),
    inspections: formatCount(k.inspections.total, lang), pass: formatCount(k.inspections.pass, lang), fail: formatCount(k.inspections.fail, lang),
    pass_rate: formatPercent(k.inspections.passRate, lang), prev_pass_rate: formatPercent(p?.inspections.passRate ?? null, lang),
    top_fail_activity: k.inspections.topFailActivity ?? missing,
    issues_new: formatCount(k.issues.new, lang), issues_closed: formatCount(k.issues.closed, lang), issues_open: formatCount(k.issues.open, lang),
    issues_overdue: formatCount(k.issues.overdue, lang), issues_open_prev: formatCount(p?.issues.open ?? null, lang),
    top_issue_title: topIssue?.title || missing, top_issue_priority: topIssue?.priority || missing, top_issue_party: topIssue?.contractor || missing,
    overdue_total: formatCount(k.overdue.total, lang), overdue_oldest_id: k.overdue.oldest?.recordId ?? missing, overdue_oldest_days: formatCount(k.overdue.oldest?.days ?? null, lang),
    ncr_open: formatCount(k.ncr.open, lang), ncr_major: formatCount(k.ncr.major, lang), ncr_critical: formatCount(k.ncr.critical, lang), ncr_new: formatCount(k.ncr.new, lang), ncr_closed: formatCount(k.ncr.closed, lang),
    hse_obs: formatCount(k.hse.new, lang), hse_high: formatCount(k.hse.high, lang),
    incidents: formatCount(k.incidents.count, lang), days_since_lti: formatCount(k.incidents.daysSinceLti, lang),
    incident_title: incident?.title || missing, incident_severity: incident?.incidentSeverity || missing,
    delay_days: formatDecimal(k.delays.days, lang), delay_cp_days: formatDecimal(k.delays.criticalDays, lang), main_cause: k.delays.mainCause ?? missing,
    delay_duration: firstDelay ? `${firstDelay.spec.delay_duration} ${String(firstDelay.spec.duration_unit ?? "").toLowerCase()}`.trim() : missing,
    delay_activity: firstDelay ? String(firstDelay.spec.affected_activity || firstDelay.spec.affected_activity_text || missing) : missing,
    delay_cause: firstDelay ? String(firstDelay.spec.delay_cause_category || firstDelay.spec.delay_cause_type || missing) : missing,
    recovery_action: firstDelay?.spec.recovery_action || missing,
    recovery_actions: k.lists.delays.map((row) => row.spec.recovery_action).filter(Boolean).join("; ") || missing,
    utility: outageUtility === "EBS" ? (lang === "nl" ? "EBS (stroom)" : "EBS power") : (lang === "nl" ? "SWM (water)" : "SWM water"), outage_hours: formatDecimal(facts.utility_outage || null, lang),
    co_count: formatCount(co.period.count, lang), co_approved: formatCount(co.period.approvedCount, lang), co_pending: formatCount(co.period.pendingCount, lang),
    co_srd: formatAmount(co.period.approved.SRD, lang), co_usd: formatAmount(co.period.approved.USD, lang), co_days: formatDecimal(co.period.approvedDays, lang),
    co_srd_cum: formatAmount(co.cumulative.approved.SRD, lang), co_usd_cum: formatAmount(co.cumulative.approved.USD, lang), co_days_cum: formatDecimal(co.cumulative.approvedDays, lang),
    ti_count: formatCount(k.ti.issued, lang), ti_unack: formatCount(k.ti.unacknowledged, lang),
    actions_due: formatCount(type === "weekly" || type === "monthly" ? k.actions.due7 : k.actions.due7, lang),
    lookahead_activities: lookahead(k),
    milestone: achieved?.name ?? criticalDelay?.spec.milestone_impact ?? missing, milestone_date: achieved ? formatDate(achieved.achieved_date) : missing,
    section_ref: missing,
  };
  return { facts, values };
}

const settingsTrend = (settings) => Number(settings?.thresholds?.trend_pct ?? 10);
const priorityRank = (priority) => ({ Low: 1, Medium: 2, High: 3, Critical: 4 })[priority] ?? 0;

/** Look-ahead: the activities still in progress at period end (latest progress < 100 %). */
function lookahead(k) {
  const names = [...new Set(k.progress.rows.filter((row) => row.endPercent === null || row.endPercent < 100).map((row) => row.activity))].slice(0, 3);
  return names.length ? names.join(", ") : missing;
}
