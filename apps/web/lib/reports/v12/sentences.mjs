/**
 * Rapportsjablonen v1.2 §6: fixed sentences with placeholders, without AI.
 *
 * - The library (sentence-library.en.json) holds the 71 codes with their approved variants, copied verbatim from the
 *   source tables §6.2, §6.4 and §6.5. A project may hold its own edited library (Project Admin, §6.1); it is passed in
 *   as `library` and always keeps at least one active variant per code.
 * - Each code has a condition (`conditions` below). A sentence whose condition is false is skipped.
 * - Codes in the same situation group exclude each other; the first true one in priority order wins (§6.3 middel 3).
 * - The variant is fixed, not random: hash(project id + report type + period start + code) modulo the number of usable
 *   variants; when that is the variant the previous issued report of the same type used, the next one is taken
 *   (§6.3 middel 2). Regenerating the same report therefore gives exactly the same text (R1).
 * - Only variants whose placeholders all have a value are usable ("–" is not a value). A sentence without a usable variant
 *   is left out rather than printed with a gap.
 * - 0 / 1 / more: counts are written so that "1 issue was closed" and "3 issues were closed" both read correctly, and a
 *   zero count reads "No …" (§6.1).
 */
import { createHash } from "node:crypto";
import defaultLibrary from "./sentence-library.en.json" with { type: "json" };
import dutchLibrary from "./sentence-library.nl.json" with { type: "json" };

export { defaultLibrary, dutchLibrary };
/** The library of a report language (B1): English (approved start set) or the optional Dutch set. */
export const libraryFor = (language) => (language === "nl" ? dutchLibrary : defaultLibrary);

/** The placeholders that are counts (drive singular / plural). */
export const countKeys = new Set([
  "activities_count", "activities_completed", "deliveries", "rejected", "inspections", "pass", "fail", "issues_new", "issues_closed",
  "issues_open", "issues_overdue", "ncr_open", "ncr_major", "ncr_critical", "ncr_new", "ncr_closed", "hse_obs", "hse_high", "incidents",
  "co_count", "co_approved", "co_pending", "ti_count", "ti_unack", "actions_due", "workers_total", "top_discipline_count", "overdue_total",
  "discipline_count", "issues_open_prev", "items", "ok", "not_ok",
]);

const placeholderPattern = /\{\{\s*([a-z0-9_]+)\s*\}\}/g;
export const placeholdersOf = (text) => [...new Set([...String(text).matchAll(placeholderPattern)].map((match) => match[1]))];

const has = (value) => value !== undefined && value !== null && value !== "" && value !== "–" && !(typeof value === "number" && !Number.isFinite(value));

/**
 * Conditions per code, on the facts of one report (`f`). Codes not listed here are always true when chosen by the plan.
 * Thresholds come from `t` (B6, instelbaar per project).
 */
export const conditions = {
  // §6.2 startset
  S01: () => true,
  S02: (f) => f.hours_lost === 0,
  S03: (f) => f.workers_total > 0,
  S04: (f) => f.workforce_days > 0,
  S05: (f) => f.works_ongoing > 0,
  S06: (f) => f.deliveries > 0,
  S07: (f) => f.inspections > 0,
  S08: () => true,
  S09: (f) => f.ncr_open > 0,
  S10: (f) => f.ncr_new === 0 && f.ncr_open === 0,
  S11: (f) => f.hse_obs > 0,
  S12: (f) => f.incidents === 0,
  S13: (f) => f.incidents > 0,
  S14: (f) => f.delay_days > 0,
  S15: (f) => f.utility_outage > 0,
  S16: (f) => f.co_count > 0,
  S17: (f) => f.ti_count > 0,
  S18: (f) => f.actions_due > 0,
  S19: () => true,
  // §6.4 Daily
  D01: () => true,
  D02: (f) => f.weather_recorded && f.hours_lost === 0,
  D03: (f) => f.hours_lost > 0,
  D04: (f) => f.workers_total > 0,
  D05: (f, t) => f.workers_total > 0 && f.workers_avg7 > 0 && f.workers_total < (t.workforce_low_pct / 100) * f.workers_avg7,
  D06: (f) => f.works_ongoing > 0,
  D07: (f) => f.issues_new === 0,
  D08: (f) => f.issues_new > 0,
  D09: (f) => f.overdue_total > 0,
  D10: (f) => f.incidents === 0,
  D11: (f) => f.incidents > 0,
  D12: (f) => f.delay_reports > 0,
  D13: (f) => f.utility_outage > 0,
  D14: () => true,
  // §6.4 Weekly (also on month level, compared with the previous month)
  W01: () => true,
  W02: (f) => f.delay_cp_days === 0 && f.delay_days === 0,
  W03: (f) => f.delay_days > 0 && f.delay_cp_days === 0,
  W04: (f) => f.delay_cp_days > 0,
  W05: (f, t) => f.workers_trend_pct !== null && f.workers_trend_pct > t.trend_pct,
  W06: (f, t) => f.workers_trend_pct !== null && f.workers_trend_pct < -t.trend_pct,
  W07: (f, t) => f.workers_trend_pct !== null && Math.abs(f.workers_trend_pct) <= t.trend_pct,
  W08: (f, t) => f.inspections > 0 && f.pass_rate >= t.pass_good_pct && !(f.ncr_new_major_critical > 0),
  W09: (f, t) => (f.inspections > 0 && f.pass_rate < t.pass_weak_pct) || f.ncr_new_major_critical > 0,
  W10: (f) => f.issues_closed > f.issues_new,
  W11: (f) => f.issues_open_prev !== null && f.issues_open > f.issues_open_prev,
  W12: (f, t) => f.incidents === 0 && f.days_since_lti !== null && f.days_since_lti >= t.lti_milestone_days,
  W13: () => true,
  // §6.4 Monthly
  M01: () => true,
  M02: (f) => f.workers_trend_pct !== null,
  M03: (f) => Boolean(f.milestone_achieved),
  M04: (f) => Boolean(f.milestone_at_risk) && f.delay_cp_days > 0,
  M05: (f) => f.inspections > 0 || f.ncr_open > 0 || f.ncr_closed > 0,
  M06: (f) => f.co_cum_count > 0,
  M07: () => true,
  // §6.5 record reports
  C01: () => true,
  C02: (f) => f.co_status === "approved",
  C03: (f) => f.co_status === "pending",
  C04: (f) => f.co_status === "rejected",
  C05: (f) => f.co_no_cost === true || f.co_no_time === true,
  N01: () => true,
  N02: (f) => f.ncr_severity === "Critical",
  N03: (f) => f.ncr_is_open && f.days_overdue > 0,
  N04: (f) => f.ncr_is_closed,
  H01: () => true,
  H02: (f) => f.no_injury === true,
  H03: (f) => f.is_lti === true,
  H04: (f) => f.notified === true,
  H05: (f) => f.investigation_open === true,
  I01: (f) => f.inspection_result === "Pass",
  I02: (f) => f.inspection_result === "Pass with comments",
  I03: (f) => f.inspection_result === "Fail",
  I04: (f) => Boolean(f.ncr_id),
};

/**
 * The summary plan per report type: the order of §6.2 ("S01–S04, S05–S07, S08–S13, S14–S15, S16–S18, Opmerking
 * supervisor, S19"), with the D/W/M codes in the place of the S code they replace. An array is a situation group: the
 * first code whose condition holds is used, the others are skipped. `REMARK` is the supervisor's remark of the summary.
 * A group ending in an S code falls back to that neutral source sentence when no situation applies.
 */
export const summaryPlans = {
  daily: ["D01", ["D03", "D02"], "D04", "D05", "D06", "S06", "S07", ["D08", "D07"], "D09", ["S09", "S10"], "S11", ["D11", "D10"], "D12", "D13", "S16", "S17", "S18", "REMARK", "D14"],
  weekly: ["W01", ["W05", "W06", "W07", "S04"], "S05", "S06", ["W09", "W08", "S07"], ["W11", "W10", "S08"], "D09", ["S09", "S10"], "S11", ["D11", "W12", "S12"], ["W04", "W03", "W02"], "D13", "S16", "S17", "W13", "REMARK", "S19"],
  monthly: ["M01", ["M02", "S04"], "S05", "S06", "M05", "W09", ["W11", "W10", "S08"], "D09", "S11", ["D11", "W12", "S12"], ["W04", "W03", "W02"], "M03", "M04", "D13", "S16", "M06", "S17", "M07", "REMARK", "S19"],
  // §7.8 types use the S codes their row names.
  delay: ["S14", "S15", "REMARK", "S19"],
  workforce: ["S03", "S04", "REMARK", "S19"],
  materials: ["S06", "REMARK", "S19"],
  quality: ["S07", ["S09", "S10"], "REMARK", "S19"],
  inspection_summary: ["S07", ["S09", "S10"], "REMARK", "S19"],
  hse: ["S11", ["S13", "S12"], "REMARK", "S19"],
  change_orders: ["S16", "REMARK", "S19"],
  actions: ["S18", "REMARK", "S19"],
  contractor_performance: ["S08", "S07", "REMARK", "S19"],
  photos: ["REMARK", "S19"],
  documents: ["REMARK", "S19"],
  custom: ["S01", "S03", "S04", "S05", "S06", "S07", "S08", ["S09", "S10"], "S11", ["S13", "S12"], "S14", "S15", "S16", "S17", "S18", "REMARK", "S19"],
  // §6.5 record reports
  change_order: ["C01", ["C02", "C04", "C03"], "C05", "REMARK"],
  ncr: ["N01", "N02", ["N04", "N03"], "REMARK"],
  hse_incident: ["H01", ["H03", "H02"], "H04", "H05", "REMARK"],
  inspection: [["I03", "I02", "I01"], "I04", "REMARK"],
  record: ["REMARK"],
};

/** B6 defaults (source values; ≥ and < as written in §6.4 and §13). */
export const defaultThresholds = { pass_good_pct: 90, pass_weak_pct: 75, trend_pct: 10, workforce_low_pct: 75, lti_milestone_days: 30 };

/** The usable variants of a code in a library: active ones, in letter order. */
export function activeVariants(library, code) {
  const entry = library.codes.find((item) => item.code === code);
  if (!entry) return [];
  return entry.variants.filter((variant) => variant.active !== false).sort((left, right) => left.letter.localeCompare(right.letter));
}

/** The fixed variant index: hash(project + type + period start + code) mod n (§6.3 middel 2). */
export function hashIndex({ projectId, reportType, periodStart, code }, count) {
  if (count <= 0) return -1;
  const digest = createHash("sha256").update(`${projectId}|${reportType}|${periodStart}|${code}`).digest();
  return digest.readUInt32BE(0) % count;
}

/**
 * The variant a report uses for a code. `usable` are the variants with all their values available; the choice is made
 * over the active variants (so a missing value does not shift the choice of other reports), then moved to the next
 * usable one when needed, and moved once more when it equals the previous issued report's choice.
 */
export function chooseVariant({ library, code, key, values, previous }) {
  const variants = activeVariants(library, code);
  if (!variants.length) return null;
  const usable = variants.filter((variant) => placeholdersOf(variant.text).every((name) => has(values[name])));
  if (!usable.length) return null;
  let index = hashIndex({ ...key, code }, variants.length);
  // Walk to the first usable variant from the hashed position.
  const ordered = [...variants.slice(index), ...variants.slice(0, index)].filter((variant) => usable.includes(variant));
  let chosen = ordered[0];
  if (previous && previous === chosen.letter && ordered.length > 1) chosen = ordered[1];
  index = variants.indexOf(chosen);
  return { code, letter: chosen.letter, text: chosen.text, index };
}

const singular = {
  issues: "issue", deliveries: "delivery", inspections: "inspection", "non-conformance reports": "non-conformance report",
  observations: "observation", incidents: "incident", "change orders": "change order", instructions: "instruction",
  actions: "action", items: "item", workers: "worker", activities: "activity", disciplines: "discipline", NCRs: "NCR",
  "follow-up items": "follow-up item", "open actions": "open action", "material deliveries": "material delivery",
  "technical instructions": "technical instruction", "HSE observations": "HSE observation", "new issues": "new issue",
};
const verbs = { were: "was", are: "is", have: "has", remain: "remains", fall: "falls", require: "requires", affect: "affects" };

/** Fill in the values and make the counts agree (0 / 1 / more). */
export function renderSentence(text, values, language = "en") {
  // The Dutch set is written number-neutral ("Nieuwe issues: 3"); only the placeholders are filled.
  if (language === "nl") return String(text).replace(placeholderPattern, (match, key) => String(values[key])).replace(/\s+/g, " ").trim();
  let output = String(text);
  // Counts followed by a noun phrase: singular when 1.
  output = output.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}((?:\s+[A-Za-z-]+){0,3}?)\s+([A-Za-z-]+?)\(s\)/g, (match, key, between, noun) => {
    const count = Number(values[key]);
    return `{{${key}}}${between} ${noun}${count === 1 ? "" : "s"}`;
  });
  for (const key of placeholdersOf(output)) {
    if (!countKeys.has(key) || Number(values[key]) !== 1) continue;
    // "{{n}} new issues were raised" -> "1 new issue was raised"
    const pattern = new RegExp(`(\\{\\{\\s*${key}\\s*\\}\\}\\s+)([^.;:()]*?)(\\b(?:were|are|have|remain|fall|require|affect)\\b|[.;:(]|$)`);
    output = output.replace(pattern, (match, head, phrase, tail) => {
      let fixed = phrase;
      for (const [plural, single] of Object.entries(singular).sort((left, right) => right[0].length - left[0].length)) {
        if (new RegExp(`\\b${plural}\\b`).test(fixed)) { fixed = fixed.replace(new RegExp(`\\b${plural}\\b`), single); break; }
      }
      return `${head}${fixed}${verbs[tail] ?? tail}`;
    });
  }
  output = output.replace(placeholderPattern, (match, key) => {
    const value = values[key];
    if (countKeys.has(key) && Number(value) === 0) return "\u0000ZERO\u0000";
    return String(value);
  });
  // Zero counts: "No" at the start of a sentence, "no" inside it; a bare zero before a verb reads "none".
  output = output.replace(/\u0000ZERO\u0000(\s+(?:were|are|have)\b)/g, "none$1");
  // A zero before a participle ("0 failed", "0 pending") stays a figure.
  output = output.replace(/\u0000ZERO\u0000(\s+(?:failed|passed|pending|approved|rejected|closed|open)\b)/g, "0$1");
  output = output.replace(/(^|[.;:]\s+)\u0000ZERO\u0000/g, (match, lead) => `${lead}No`);
  output = output.replace(/\u0000ZERO\u0000/g, language === "nl" ? "geen" : "no");
  // "a EBS power outage" → "an EBS power outage": the article before an initialism read with a vowel sound (A, E, F, H,
  // I, L, M, N, O, R, S, X are read "ay", "ee", "ef", …); "a USD …" stays.
  output = output.replace(/\ba (?=[AEFHILMNORSX][A-Z0-9]{1,5}\b)/g, "an ");
  // Durations of exactly one: "1 day", "1 working day", "1 hour".
  output = output.replace(/(^|[^\d.,])1 (working )?(day|hour)s\b/g, "$11 $2$3");
  return output.replace(/\s+/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
}

/**
 * The rule-based text of one report: the plan's codes whose condition holds, one per situation group, each in its fixed
 * variant. Returns the sentences in order plus the choices to store with the issued version.
 * @param {{ type: string, facts: Record<string, any>, values: Record<string, any>, key: { projectId: string, reportType: string, periodStart: string }, library?: any, thresholds?: Record<string, number>, previousChoices?: Record<string, string>, remark?: string }} input
 */
export function ruleBasedSummary({ type, facts, values, key, library = defaultLibrary, thresholds = defaultThresholds, previousChoices = {}, remark = "", language = library.language === "nl" ? "nl" : "en" }) {
  const plan = summaryPlans[type] ?? summaryPlans.custom;
  const t = { ...defaultThresholds, ...thresholds };
  const sentences = [];
  const choices = {};
  const considered = [];
  for (const step of plan) {
    if (step === "REMARK") {
      if (remark.trim()) sentences.push({ code: "REMARK", letter: "", text: remark, literal: true });
      continue;
    }
    const group = Array.isArray(step) ? step : [step];
    for (const code of group) {
      const holds = Boolean((conditions[code] ?? (() => true))(facts, t));
      considered.push({ code, holds });
      if (!holds) continue;
      const forced = values[`__${code.toLowerCase()}`];
      const choice = forced ? forcedVariant(library, code, forced) : chooseVariant({ library, code, key, values, previous: previousChoices[code] });
      if (!choice) continue;
      choices[code] = choice.letter;
      sentences.push({ code, letter: choice.letter, text: renderSentence(choice.text, values, language), literal: false });
      break;
    }
  }
  return { sentences, choices, considered, libraryVersion: library.version };
}

/**
 * A code whose variants carry different meanings (C05 A = no cost impact, B = no time extension) uses the variant whose
 * meaning holds; when that variant is switched off the first active one is used.
 */
function forcedVariant(library, code, letter) {
  const variants = activeVariants(library, code);
  const chosen = variants.find((variant) => variant.letter === letter) ?? variants[0];
  return chosen ? { code, letter: chosen.letter, text: chosen.text, index: variants.indexOf(chosen) } : null;
}

/** A single fixed sentence of a section (e.g. §7.4 section 5, §7.7 section 4) through the same renderer. */
export const fixedSentence = (text, values) => renderSentence(text, values);
