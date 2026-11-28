/**
 * Rapportsjablonen v1.2 §4.3 and §9: how a report writes dates, times, numbers and money.
 * Dates dd-mm-yyyy, times 24-hour, time zone America/Paramaribo (SRT, UTC-3), ISO weeks (Monday-Sunday).
 * Amounts always carry their currency (SRD or USD, never added together); thousands with a point and decimals with a
 * comma in Dutch reports, the other way around in English ones. A figure without data prints "–", never 0 %.
 */

export const projectTimeZone = "America/Paramaribo";
export const missing = "–";

const pad = (value) => String(value).padStart(2, "0");

/** Parts of an instant in project time. */
function zoned(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: projectTimeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map((part) => [part.type, part.value]));
  return parts;
}

/** The project-local day (YYYY-MM-DD) of an instant or a plain date. */
export function projectDayOf(value) {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  // A local date-time without zone (form fields such as "2026-11-20T09:00") is already project time.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text)) return text.slice(0, 10);
  const parts = zoned(text);
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : "";
}

/** dd-mm-yyyy of a day or instant. */
export function formatDate(value) {
  const day = projectDayOf(value);
  if (!day) return missing;
  const [year, month, date] = day.split("-");
  return `${date}-${month}-${year}`;
}

/** dd-mm-yyyy hh:mm in project time. */
export function formatDateTime(value) {
  if (!value) return missing;
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text)) return `${formatDate(text.slice(0, 10))} ${text.slice(11, 16)}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  const parts = zoned(text);
  return parts ? `${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute}` : missing;
}

/** hh:mm in project time. */
export function formatTime(value) {
  if (!value) return missing;
  const text = String(value);
  if (/^\d{2}:\d{2}/.test(text)) return text.slice(0, 5);
  const parts = zoned(text);
  return parts ? `${parts.hour}:${parts.minute}` : missing;
}

const weekdays = { en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], nl: ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"] };
const months = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  nl: ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"],
};

export const weekdayName = (day, language = "en") => weekdays[language === "nl" ? "nl" : "en"][new Date(`${day}T12:00:00Z`).getUTCDay()];
export const monthName = (day, language = "en") => `${months[language === "nl" ? "nl" : "en"][Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

/** ISO week { year, week } of a project day. */
export function isoWeek(day) {
  const date = new Date(`${day}T12:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - weekday + 3);
  const year = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(year, 0, 4, 12));
  const week = 1 + Math.round(((date.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return { year, week };
}
export const isoWeekLabel = (day) => { const { year, week } = isoWeek(day); return `${year}-W${pad(week)}`; };

/** Days from start to end inclusive (YYYY-MM-DD). */
export function daysBetween(start, end) {
  const out = [];
  const date = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (date <= last && out.length < 400) {
    out.push(date.toISOString().slice(0, 10));
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return out;
}
export const addDays = (day, days) => { const date = new Date(`${day}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10); };
export const dayDifference = (from, to) => Math.round((new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86_400_000);

/** Group separators by report language (§4.3): EN 1,234.56, NL 1.234,56. */
function grouped(value, decimals, language) {
  const [whole, fraction] = Math.abs(value).toFixed(decimals).split(".");
  const thousands = language === "nl" ? "." : ",";
  const decimal = language === "nl" ? "," : ".";
  const body = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) + (fraction ? `${decimal}${fraction}` : "");
  return `${value < 0 ? "-" : ""}${body}`;
}

/**
 * §4.3 number format per report language: the model sets the language of the report it builds (synchronously) so every
 * table figure follows it; formatting without an explicit language uses this default.
 */
let defaultLanguage = "en";
/**
 * @template T
 * @param {string} language
 * @param {() => T} build
 * @returns {T}
 */
export function withReportLanguage(language, build) {
  const previous = defaultLanguage;
  defaultLanguage = language === "nl" ? "nl" : "en";
  try { return build(); } finally { defaultLanguage = previous; }
}

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

/** A count: whole number, or "–" without data. A real zero stays 0. */
export const formatCount = (value, language = defaultLanguage) => (isNumber(value) ? grouped(Math.round(value), 0, language) : missing);

/** A percentage on 0 decimals without the sign, or "–" (never 0 % for missing data). */
export const formatPercent = (value, language = defaultLanguage) => (isNumber(value) ? grouped(Math.round(value), 0, language) : missing);

/** Money on 2 decimals. The currency is written by the caller (sentences) or by formatMoney. */
export const formatAmount = (value, language = defaultLanguage) => (isNumber(value) ? grouped(value, 2, language) : missing);
export const formatMoney = (value, currency, language = defaultLanguage) => (isNumber(value) ? `${currency} ${grouped(value, 2, language)}` : missing);

/** A quantity with the decimals as entered (the text the field holds). */
export function formatQuantity(raw, language = defaultLanguage) {
  if (raw === null || raw === undefined || raw === "") return missing;
  const text = String(raw).trim();
  if (!/^-?\d+(\.\d+)?$/.test(text)) return text;
  const decimals = text.includes(".") ? text.split(".")[1].length : 0;
  return grouped(Number(text), decimals, language);
}

/** A decimal figure (days, hours, mm) without trailing zeros, at most 2 decimals. */
export function formatDecimal(value, language = defaultLanguage) {
  if (!isNumber(value)) return missing;
  const rounded = Math.round(value * 100) / 100;
  const decimals = Number.isInteger(rounded) ? 0 : Number.isInteger(rounded * 10) ? 1 : 2;
  return grouped(rounded, decimals, language);
}

/** A part of a file name that is safe on every system (§3, Bestandsnaam). */
export const safeFilePart = (value) => String(value ?? "").normalize("NFKD").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

/**
 * §3 Bestandsnaam: <Projectcode>_<Rapporttype>_<Periode of record-ID>_v<versie>.<ext>; a record report is
 * <Projectcode>_<record-ID>_v<versie> (example CDC-2026-014_CO-0012_v2.docx).
 */
export function reportFileName({ projectCode, typeSlug, periodOrRecord, recordReport = false, version, extension }) {
  const parts = recordReport ? [projectCode, periodOrRecord] : [projectCode, typeSlug, periodOrRecord];
  return `${parts.map(safeFilePart).filter(Boolean).join("_")}_v${Number(version) || 1}.${extension}`;
}
