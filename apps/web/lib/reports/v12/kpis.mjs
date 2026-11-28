/**
 * Rapportsjablonen v1.2 §5 (rekenregels) and §9 (Suriname-context). Every figure is computed from the canonical records
 * of normalize.mjs within the period and filters; the same function gives the previous period (trend, kpis_previous).
 *
 * Conventions (§5 Afronding): counts are whole numbers, percentages 0 decimals, money 2 decimals, quantities as entered.
 * A figure without data is null (printed "–"); a real zero stays 0.
 *
 * Interpretations recorded in docs/operations/client-spec-audit/V5-RAPPORTSJABLONEN-V1-2-REGISTER.md (werkbesluiten):
 * WB-05 delay hours → days at 8 h = 1 working day; Working Days and Calendar Days are taken as days.
 * WB-06 average workforce over days with a Workforce record, holidays (project list per year) left out of the average.
 * WB-07 pass rate over held inspections (Accepted, Accepted with Comments, Rejected, Re-inspection Required).
 * WB-08 approved CO amount/days = the Project Manager's approved amount / approved days (Excel v5.0 Change Order row 20,
 *       entered in the approval dialog); without them the dialog's default, the requested cost / time impact.
 * WB-09 open at period end uses the record's close date (history), overdue is judged at the cut-off day.
 */
import { addDays, dayDifference, daysBetween, projectDayOf } from "./format.mjs";

const inRange = (day, start, end) => Boolean(day) && day >= start && day <= end;
const sum = (values) => values.reduce((total, value) => total + (Number(value) || 0), 0);
const num = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
};
const ratio = (part, whole) => (whole > 0 ? (part / whole) * 100 : null);
const increment = (map, key, by = 1) => map.set(key, (map.get(key) ?? 0) + by);
const sortedEntries = (map) => [...map.entries()].sort((left, right) => right[1] - left[1] || String(left[0]).localeCompare(String(right[0])));

export const approvedStatuses = new Set(["Approved", "Implemented", "Closed"]);
/** Excel v5.0 Change Order row 20: approved amount / days from the PM's approval dialog (default = requested impact). */
export const approvedAmount = (spec) => num(spec.approved_amount) ?? num(spec.cost_impact) ?? 0;
export const approvedDays_ = (spec) => num(spec.approved_days) ?? num(spec.time_impact) ?? 0;
export const rejectedStatuses = new Set(["Rejected", "Withdrawn"]);
export const hoursPerWorkingDay = 8;

/** A delay's duration in working days (§5 Vertraging: 8 h = 1 werkdag). */
export function delayDays(spec) {
  const value = num(spec.delay_duration);
  if (value === null) return 0;
  return String(spec.duration_unit) === "Hours" ? value / hoursPerWorkingDay : value;
}
export function delayHours(spec) {
  const value = num(spec.delay_duration);
  if (value === null) return 0;
  return String(spec.duration_unit) === "Hours" ? value : value * hoursPerWorkingDay;
}
export const utilityOf = (spec) => {
  const category = String(spec.delay_cause_category ?? "");
  if (/EBS|Power Outage/i.test(category)) return "EBS";
  if (/SWM|Water Supply/i.test(category)) return "SWM";
  return "";
};
export const isCustomsDelay = (spec) => /Customs|Import/i.test(String(spec.delay_cause_category ?? ""));

/** Status of open/closed/overdue for a record kind at the period end and cut-off (WB-09). */
function lifecycle(records, start, end, cutoff) {
  const created = (record) => record.createdDay || record.day;
  const openAt = (record, day) => created(record) <= day && !(record.closedDay && record.closedDay <= day) && !(record.status === "Cancelled" && (!record.closedDay || record.closedDay <= day));
  const fresh = records.filter((record) => inRange(created(record), start, end));
  const closed = records.filter((record) => record.isClosed && inRange(record.closedDay, start, end));
  const open = records.filter((record) => openAt(record, end));
  const overdue = records.filter((record) => openAt(record, cutoff) && record.dueDay && record.dueDay < cutoff);
  const leadTimes = closed.filter((record) => record.closedDay && created(record)).map((record) => dayDifference(created(record), record.closedDay));
  const ageing = { "0–7": 0, "8–14": 0, "15–30": 0, "> 30": 0 };
  for (const record of open) {
    const age = dayDifference(created(record), end);
    ageing[age <= 7 ? "0–7" : age <= 14 ? "8–14" : age <= 30 ? "15–30" : "> 30"] += 1;
  }
  return {
    fresh, closed, open, overdue,
    counts: { new: fresh.length, closed: closed.length, open: open.length, overdue: overdue.length },
    leadTime: leadTimes.length ? sum(leadTimes) / leadTimes.length : null,
    ageing,
  };
}

/**
 * All §5 figures for one period.
 * @param {Record<string, any[]>} records canonical records (period plus earlier history up to the cut-off)
 * @param {{ start: string, end: string, cutoff: string, holidays?: string[], projectStart?: string }} period
 */
export function computeKpis(records, { start, end, cutoff, holidays = [], projectStart = "", weatherAggregation = "max_per_day_shift" }) {
  const holidaySet = new Set(holidays);
  const r = (form) => records[form] ?? [];
  const days = daysBetween(start, end);

  // Workforce (§5 rows 1-5)
  const workforce = r("workforce").filter((row) => inRange(row.day, start, end));
  const dayTotals = new Map();
  const byDiscipline = new Map();
  const byContractor = new Map();
  const matrix = new Map(); // contractor -> discipline -> n
  const dayDiscipline = new Map(); // day -> discipline -> n
  const contractorDays = new Map(); // contractor -> Set(day)
  for (const row of workforce) {
    increment(dayTotals, row.day, row.number);
    increment(byDiscipline, row.discipline || "–", row.number);
    increment(byContractor, row.contractor || "–", row.number);
    const line = matrix.get(row.contractor || "–") ?? new Map();
    increment(line, row.discipline || "–", row.number);
    matrix.set(row.contractor || "–", line);
    const perDay = dayDiscipline.get(row.day) ?? new Map();
    increment(perDay, row.discipline || "–", row.number);
    dayDiscipline.set(row.day, perDay);
    const seen = contractorDays.get(row.contractor || "–") ?? new Set();
    seen.add(row.day);
    contractorDays.set(row.contractor || "–", seen);
  }
  const workforceDays = [...dayTotals.keys()];
  const averageDays = workforceDays.filter((day) => !holidaySet.has(day));
  const manDays = sum([...dayTotals.values()]);
  const peak = sortedEntries(dayTotals).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0];
  const topDiscipline = sortedEntries(byDiscipline)[0];
  const sevenDays = daysBetween(addDays(end, -7), addDays(end, -1));
  const sevenTotals = new Map();
  for (const row of r("workforce").filter((item) => sevenDays.includes(item.day) && !holidaySet.has(item.day))) increment(sevenTotals, row.day, row.number);

  // Weather (§5 row 6, §9): first Works Ongoing of the day gives the weather; rainfall and hours lost are summed.
  const ongoing = r("works_ongoing").filter((row) => inRange(row.day, start, end));
  // WB-15: rain and hours lost describe the site, so several Works Ongoing records of one day and shift report the same
  // weather: the day's value is the highest per shift, summed over the shifts. "sum" (Project setting) adds every record,
  // the literal reading of §5.
  const weatherDays = new Map();
  for (const row of [...ongoing].sort((left, right) => left.day.localeCompare(right.day) || String(left.spec.start_time ?? "").localeCompare(String(right.spec.start_time ?? "")) || String(left.raw.created_at ?? "").localeCompare(String(right.raw.created_at ?? "")))) {
    const entry = weatherDays.get(row.day) ?? { day: row.day, weather: "", shift: "", rain: null, hoursLost: null, records: 0, shifts: new Map() };
    if (!entry.records) { entry.weather = String(row.spec.weather ?? ""); entry.shift = String(row.spec.shift ?? ""); }
    const rain = num(row.spec.rainfall);
    const lost = num(row.spec.weather_hours_lost);
    const shift = String(row.spec.shift ?? "Day");
    const perShift = entry.shifts.get(shift) ?? { rain: null, lost: null };
    if (weatherAggregation === "sum") {
      if (rain !== null) perShift.rain = (perShift.rain ?? 0) + rain;
      if (lost !== null) perShift.lost = (perShift.lost ?? 0) + lost;
    } else {
      if (rain !== null) perShift.rain = Math.max(perShift.rain ?? 0, rain);
      if (lost !== null) perShift.lost = Math.max(perShift.lost ?? 0, lost);
    }
    entry.shifts.set(shift, perShift);
    const shifts = [...entry.shifts.values()];
    entry.rain = shifts.some((item) => item.rain !== null) ? sum(shifts.map((item) => item.rain)) : null;
    entry.hoursLost = shifts.some((item) => item.lost !== null) ? sum(shifts.map((item) => item.lost)) : null;
    entry.records += 1;
    weatherDays.set(row.day, entry);
  }
  const weatherList = [...weatherDays.values()].map((day) => ({ day: day.day, weather: day.weather, shift: day.shift, rain: day.rain, hoursLost: day.hoursLost, records: day.records }));
  const rainTotal = weatherList.some((day) => day.rain !== null) ? sum(weatherList.map((day) => day.rain)) : null;
  const hoursLost = weatherList.some((day) => day.hoursLost !== null) ? sum(weatherList.map((day) => day.hoursLost)) : (weatherList.length ? 0 : null);

  // Progress (§5 row 7): latest progress per Activity + location; quantities per unit.
  const progressKey = (row) => `${row.spec.activity ?? row.title}||${row.location || row.building}`;
  const latest = new Map();
  const startProgress = new Map();
  const ordered = [...r("works_ongoing")].sort((left, right) => left.day.localeCompare(right.day) || String(left.raw.created_at ?? "").localeCompare(String(right.raw.created_at ?? "")));
  for (const row of ordered) {
    if (row.day < start) startProgress.set(progressKey(row), row);
    if (inRange(row.day, start, end)) latest.set(progressKey(row), row);
  }
  const quantities = new Map();
  for (const row of ongoing) {
    const quantity = num(row.spec.quantity);
    if (quantity === null || String(row.spec.quantity_na) === "yes") continue;
    increment(quantities, String(row.spec.unit ?? row.spec.quantity_unit ?? "–"), quantity);
  }
  const areaCounts = new Map();
  const activityCounts = new Map();
  for (const row of ongoing) { increment(areaCounts, row.building || "–"); increment(activityCounts, String(row.spec.activity ?? row.title)); }
  const completed = r("works_completed").filter((row) => inRange(row.day, start, end));

  // Deliveries (§5 row 9)
  const deliveries = r("delivery").filter((row) => inRange(row.day, start, end));
  const materialGroups = new Map();
  for (const row of deliveries) {
    const key = `${row.spec.material_group ?? "–"}||${row.spec.unit ?? row.spec.delivery_unit ?? "–"}`;
    const entry = materialGroups.get(key) ?? { group: String(row.spec.material_group ?? "–"), unit: String(row.spec.unit ?? row.spec.delivery_unit ?? "–"), ordered: 0, delivered: 0, deliveries: 0, rejected: 0 };
    entry.ordered += num(row.spec.ordered_quantity) ?? 0;
    entry.delivered += num(row.spec.delivered_quantity) ?? 0;
    entry.deliveries += 1;
    if (String(row.spec.inspection_result) === "Rejected") entry.rejected += 1;
    materialGroups.set(key, entry);
  }
  const rejected = deliveries.filter((row) => String(row.spec.inspection_result) === "Rejected").length;

  // Inspections (§5 row 10)
  const inspections = r("inspection").filter((row) => inRange(row.day, start, end) && row.outcome);
  const byResult = new Map();
  for (const row of inspections) increment(byResult, row.result);
  const pass = inspections.filter((row) => row.outcome === "Pass" || row.outcome === "Pass with comments").length;
  const fail = inspections.filter((row) => row.outcome === "Fail").length;
  const failActivities = new Map();
  for (const row of inspections.filter((item) => item.outcome === "Fail")) increment(failActivities, String(row.spec.related_record ?? row.title ?? row.spec.inspection_type));

  // Issues / NCR / HSE (§5 rows 11-13)
  const issues = lifecycle(r("issue"), start, end, cutoff);
  const ncr = lifecycle(r("ncr"), start, end, cutoff);
  const hse = lifecycle(r("hse"), start, end, cutoff);
  const ti = lifecycle(r("technical_instruction"), start, end, cutoff);
  const riskCounts = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  for (const row of hse.fresh) if (row.risk in riskCounts) riskCounts[row.risk] += 1;

  // Incidents (§5 row 14)
  const incidents = r("hse_incident").filter((row) => inRange(row.day, start, end));
  const incidentByType = new Map();
  const incidentBySeverity = new Map();
  for (const row of incidents) { increment(incidentByType, row.incidentType || "–"); increment(incidentBySeverity, row.incidentSeverity || "–"); }
  const lti = (row) => row.injury === "Lost Time";
  const lastLti = r("hse_incident").filter((row) => lti(row) && row.day && row.day <= cutoff).map((row) => row.day).sort().at(-1) ?? "";
  const daysSinceLti = lastLti ? dayDifference(lastLti, cutoff) : projectStart && projectStart <= cutoff ? dayDifference(projectStart, cutoff) : null;

  // Delays (§5 row 15, §9 EBS/SWM, customs)
  const delays = r("delay_report").filter((row) => inRange(row.day, start, end));
  const byCause = new Map();
  const byParty = new Map();
  for (const row of delays) { increment(byCause, String(row.spec.delay_cause_type ?? "–"), delayDays(row.spec)); increment(byParty, String(row.spec.responsible_party ?? "–"), delayDays(row.spec)); }
  const critical = delays.filter((row) => String(row.spec.critical_path) === "Yes");
  const outage = { EBS: sum(delays.filter((row) => utilityOf(row.spec) === "EBS").map((row) => delayHours(row.spec))), SWM: sum(delays.filter((row) => utilityOf(row.spec) === "SWM").map((row) => delayHours(row.spec))) };
  const customs = delays.filter((row) => isCustomsDelay(row.spec));

  // Change orders (§5 row 16): SRD and USD apart, never added; proposed and approved apart.
  const changeOrders = r("change_order").filter((row) => String(row.spec.approval_status ?? "") !== "Draft");
  const periodCo = changeOrders.filter((row) => inRange(row.day, start, end));
  const cumulativeCo = changeOrders.filter((row) => row.day && row.day <= end);
  const coFigures = (rows) => {
    const byStatus = new Map();
    const proposed = { SRD: 0, USD: 0 };
    const approved = { SRD: 0, USD: 0 };
    let proposedDays = 0;
    let approvedDays = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    for (const row of rows) {
      const status = String(row.spec.approval_status ?? "Submitted");
      increment(byStatus, status);
      const currency = String(row.spec.cost_currency ?? "") === "USD" ? "USD" : "SRD";
      const cost = num(row.spec.cost_impact) ?? 0;
      const time = num(row.spec.time_impact) ?? 0;
      proposed[currency] += cost;
      proposedDays += time;
      if (approvedStatuses.has(status)) { approved[currency] += approvedAmount(row.spec); approvedDays += approvedDays_(row.spec); approvedCount += 1; }
      if (rejectedStatuses.has(status)) rejectedCount += 1;
    }
    return { count: rows.length, byStatus: Object.fromEntries(byStatus), proposed, approved, proposedDays, approvedDays, approvedCount, rejectedCount, pendingCount: rows.length - approvedCount - rejectedCount };
  };

  // Technical instructions (§5 row 17)
  const acknowledged = (row) => Boolean(String(row.spec.acknowledged_by ?? "").trim()) || row.acknowledged === true;
  const tiIssued = r("technical_instruction").filter((row) => inRange(row.day, start, end));
  const tiOverdue = r("technical_instruction").filter((row) => row.day <= cutoff && row.isOpen && !acknowledged(row) && row.spec.response_required_by && projectDayOf(row.spec.response_required_by) < cutoff);

  // Agreements (§5 row 18)
  const agreements = r("agreement");
  const agreementsNew = agreements.filter((row) => inRange(row.day, start, end));
  const agreementOpenAction = agreements.filter((row) => row.day <= end && row.isOpen && String(row.spec.action_required ?? "Yes") !== "No");
  const agreementOverdue = agreementOpenAction.filter((row) => row.dueDay && row.dueDay < cutoff);

  // Open actions (§5 row 19)
  const actions = r("action").filter((row) => row.isOpen).sort((left, right) => (left.dueDay || "9999").localeCompare(right.dueDay || "9999"));
  const dueWithin = (daysAhead) => actions.filter((row) => row.dueDay && row.dueDay > cutoff && row.dueDay <= addDays(cutoff, daysAhead));
  const overdueActions = actions.filter((row) => row.dueDay && row.dueDay < cutoff);

  const overdueItems = [...issues.overdue, ...ncr.overdue, ...hse.overdue, ...tiOverdue, ...agreementOverdue].sort((left, right) => left.dueDay.localeCompare(right.dueDay));

  return {
    period: { start, end, cutoff, days: days.length },
    workforce: {
      dayTotals: Object.fromEntries([...dayTotals.entries()].sort()), byDiscipline: Object.fromEntries(sortedEntries(byDiscipline)), byContractor: Object.fromEntries(sortedEntries(byContractor)),
      matrix: Object.fromEntries([...matrix.entries()].map(([contractor, line]) => [contractor, Object.fromEntries(line)])),
      dayDiscipline: Object.fromEntries([...dayDiscipline.entries()].sort().map(([day, line]) => [day, Object.fromEntries(line)])),
      contractorAverage: Object.fromEntries([...byContractor.entries()].map(([contractor, total]) => [contractor, total / ((contractorDays.get(contractor)?.size) || 1)])),
      days: workforceDays.length,
      manDays: workforce.length ? manDays : null,
      average: averageDays.length ? sum(averageDays.map((day) => dayTotals.get(day))) / averageDays.length : null,
      peak: peak ? { value: peak[1], day: peak[0] } : null,
      top: topDiscipline ? { discipline: topDiscipline[0], count: topDiscipline[1] } : null,
      disciplines: byDiscipline.size,
      average7: sevenTotals.size ? sum([...sevenTotals.values()]) / sevenTotals.size : null,
    },
    weather: { days: weatherList, rain: rainTotal, hoursLost },
    progress: {
      worksOngoing: ongoing.length,
      activities: latest.size,
      rows: [...latest.entries()].map(([key, row]) => ({
        key, activity: String(row.spec.activity ?? row.title), location: row.location || row.building, building: row.building || "–",
        startPercent: num(startProgress.get(key)?.spec.progress_percent), endPercent: num(row.spec.progress_percent), status: String(row.spec.progress_status ?? ""),
        quantity: row.spec.quantity ?? null, unit: row.spec.unit ?? "", recordId: row.recordId,
      })).sort((left, right) => left.building.localeCompare(right.building) || left.activity.localeCompare(right.activity)),
      quantities: Object.fromEntries(quantities),
      topArea: sortedEntries(areaCounts)[0]?.[0] ?? null,
      topActivities: sortedEntries(activityCounts).slice(0, 3).map(([name]) => name),
      completed: completed.length,
    },
    deliveries: { count: deliveries.length, rejected, groups: [...materialGroups.values()], customs: customs.length },
    inspections: { total: inspections.length, pass, fail, passWithComments: inspections.filter((row) => row.outcome === "Pass with comments").length, passRate: ratio(pass, inspections.length), byResult: Object.fromEntries(byResult), topFailActivity: sortedEntries(failActivities)[0]?.[0] ?? null },
    issues: { ...issues.counts, leadTime: issues.leadTime, ageing: issues.ageing },
    ncr: { ...ncr.counts, leadTime: ncr.leadTime, ageing: ncr.ageing, major: ncr.open.filter((row) => row.severity === "Major").length, critical: ncr.open.filter((row) => row.severity === "Critical").length, newMajorCritical: ncr.fresh.filter((row) => ["Major", "Critical"].includes(row.severity)).length },
    hse: { ...hse.counts, leadTime: hse.leadTime, ageing: hse.ageing, risk: riskCounts, high: riskCounts.High + riskCounts.Critical },
    ti: { issued: tiIssued.length, acknowledged: tiIssued.filter(acknowledged).length, unacknowledged: tiIssued.filter((row) => !acknowledged(row)).length, overdue: tiOverdue.length, ageing: ti.ageing, open: ti.counts.open },
    incidents: { count: incidents.length, byType: Object.fromEntries(incidentByType), bySeverity: Object.fromEntries(incidentBySeverity), lti: incidents.filter(lti).length, lastLti: lastLti || null, daysSinceLti },
    delays: {
      count: delays.length, days: delays.length ? sum(delays.map((row) => delayDays(row.spec))) : 0, criticalDays: sum(critical.map((row) => delayDays(row.spec))),
      byCause: Object.fromEntries(sortedEntries(byCause)), byParty: Object.fromEntries(sortedEntries(byParty)), mainCause: sortedEntries(byCause)[0]?.[0] ?? null,
      outageHours: outage, customs: customs.length,
    },
    changeOrders: { period: coFigures(periodCo), cumulative: coFigures(cumulativeCo) },
    agreements: { new: agreementsNew.length, openAction: agreementOpenAction.length, overdue: agreementOverdue.length },
    actions: { open: actions.length, overdue: overdueActions.length, due7: dueWithin(7).length, due14: dueWithin(14).length, dueTomorrow: actions.filter((row) => row.dueDay && row.dueDay <= addDays(cutoff, 1)).length },
    overdue: { total: overdueItems.length, oldest: overdueItems[0] ? { recordId: overdueItems[0].recordId, days: dayDifference(overdueItems[0].dueDay, cutoff) } : null },
    lists: { overdueItems, actions, dueWithin14: dueWithin(14), overdueActions, delays, ongoing, completed, deliveries, inspections, incidents, issuesFresh: issues.fresh, issuesClosed: issues.closed, issuesOpen: issues.open, ncrFresh: ncr.fresh, ncrOpen: ncr.open, hseFresh: hse.fresh, tiIssued, agreementsNew, periodCo, cumulativeCo },
  };
}

/** The previous comparable period (week → previous week, month → previous month, day → previous day). */
export function previousPeriod(type, start, end) {
  if (type === "monthly") {
    const first = new Date(`${start.slice(0, 8)}01T12:00:00Z`);
    first.setUTCMonth(first.getUTCMonth() - 1);
    const prevStart = first.toISOString().slice(0, 10);
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0, 12)).toISOString().slice(0, 10);
    return { start: prevStart, end: last };
  }
  const length = dayDifference(start, end) + 1;
  return { start: addDays(start, -length), end: addDays(start, -1) };
}

/**
 * §7.3 KPI dashboard "W1–W5 + maand" (WB-04/O-15): the weeks of a month are the day blocks 1–7, 8–14, 15–21, 22–28 and
 * 29 to the month end, so a month always has at most five week columns, each named with its dates.
 */
export function monthWeeks(start, end) {
  const weeks = [];
  for (let first = 1; first <= 29; first += 7) {
    const from = `${start.slice(0, 8)}${String(first).padStart(2, "0")}`;
    if (from > end) break;
    const lastDay = first === 29 ? Number(end.slice(8, 10)) : first + 6;
    weeks.push({ start: from, end: `${start.slice(0, 8)}${String(Math.min(lastDay, Number(end.slice(8, 10)))).padStart(2, "0")}` });
  }
  return weeks;
}
