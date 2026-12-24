/**
 * Rapportsjablonen v1.2 §7: the report types and their fixed section lists in source order. Section ids are stable (they
 * key the builder's on/off switches and the supervisor remarks); titles are the English report headings (B1).
 * The numbering printed in a report is consecutive over the enabled sections (werkbesluit WB-03).
 */

const s = (id, title, empty, extra = {}) => ({ id, title, empty, ...extra });

/** §7.1 Daily Supervision Report (rows 2-14; row 1 is the header block on page 1). */
const daily = [
  s("summary", "Summary", null),
  s("weather", "Weather & working time", "No weather records recorded in this period."),
  s("workforce", "Workforce", "No workforce recorded in this period."),
  s("works_ongoing", "Works ongoing", "No works ongoing recorded in this period."),
  s("works_completed", "Works completed", "No completed works recorded in this period."),
  s("materials", "Materials delivered", "No material deliveries recorded in this period."),
  s("inspections", "Inspections", "No inspections recorded in this period."),
  s("issues_hse", "Issues, HSE & incidents", "No issues, HSE observations or incidents recorded in this period."),
  s("instructions", "Instructions, NCRs, COs, agreements", "No instructions, NCRs, change orders or agreements recorded in this period."),
  s("delays", "Delays", "No delays recorded in this period."),
  s("photos", "Photos", "No photos recorded in this period."),
  s("actions", "Open actions due", "No open actions due recorded in this period."),
  s("signature", "Signature", null),
];

/** §7.2 Weekly Progress Report (rows 2-15; row 1 is cover + contents). */
const weekly = [
  s("summary", "Executive summary", null),
  s("weather", "Weather & lost time", "No weather records recorded in this period."),
  s("workforce", "Workforce", "No workforce recorded in this period.", { landscape: true }),
  s("progress", "Progress per activity / building", "No progress recorded in this period."),
  s("materials", "Materials", "No material deliveries recorded in this period."),
  s("quality", "Quality: inspections & NCRs", "No inspections or NCRs recorded in this period."),
  s("hse", "HSE", "No HSE observations or incidents recorded in this period."),
  s("issues_ti", "Issues & technical instructions", "No issues or technical instructions recorded in this period."),
  s("delays", "Delays & critical path", "No delays recorded in this period."),
  s("change_orders", "Change orders", "No change orders recorded in this period."),
  s("agreements", "Agreements made", "No agreements recorded in this period."),
  s("lookahead", "Look-ahead / open actions", "No open actions recorded in this period."),
  s("photos", "Photo appendix", "No photos recorded in this period."),
  s("signature", "Signature", null),
];

/**
 * §7.3 Monthly Progress Report. Rows 5-12 are "as weekly 3-12, grouped per week, totals per month" (WB-04): weekly 3, 4,
 * 6, 7, 8, 9, 10 each get their own month section; weekly 11 and 12 are bundled under one month heading; weekly 5
 * (progress) is month row 4.
 */
const monthly = [
  s("summary", "Executive summary", null),
  s("kpi_dashboard", "KPI dashboard", null, { landscape: true }),
  s("progress", "Progress & milestones", "No progress recorded in this period."),
  s("weather", "Weather & lost time", "No weather records recorded in this period."),
  s("workforce", "Workforce", "No workforce recorded in this period.", { landscape: true }),
  s("materials", "Materials", "No material deliveries recorded in this period."),
  s("quality", "Quality: inspections & NCRs", "No inspections or NCRs recorded in this period."),
  s("hse", "HSE", "No HSE observations or incidents recorded in this period."),
  s("issues_ti", "Issues & technical instructions", "No issues or technical instructions recorded in this period."),
  s("delays", "Delays & critical path", "No delays recorded in this period."),
  s("change_orders_agreements", "Change orders & agreements", "No change orders or agreements recorded in this period."),
  s("contractor_performance", "Contractor performance", "No contractor records recorded in this period."),
  s("key_photos", "Key photos", "No photos recorded in this period."),
  s("signature", "Signatures", null),
];

/** §7.4 Change Order (rows 2-8; row 1 is the header block). */
const changeOrder = [
  s("summary", "Executive summary", null),
  s("classification", "Classification", null),
  s("description", "Description", null),
  s("cost_time", "Cost & time impact", null),
  s("instruction_status", "Instruction & status", null),
  s("related", "Related records & attachments", "No related records or attachments recorded."),
  s("signoff_log", "Sign-off log", "No sign-off actions recorded."),
  s("signature", "Signatures", null),
];

/** §7.5 NCR. */
const ncr = [
  s("summary", "Executive summary", null),
  s("classification", "Classification", null),
  s("nonconformance", "Non-conformance", null),
  s("containment", "Containment & disposition", null),
  s("root_cause", "Root cause & corrective action", null),
  s("contractor_response", "Contractor response", "No contractor response recorded."),
  s("verification", "Verification", "No verification recorded."),
  s("photos_log", "Photos & sign-off log", "No photos or sign-off actions recorded."),
  s("signature", "Signatures", null),
];

/** §7.6 HSE Incident. */
const incident = [
  s("summary", "Executive summary", null),
  s("classification", "Classification", null),
  s("event", "Event description", null),
  s("people", "People & consequences", null),
  s("response", "Response & notification", null),
  s("investigation", "Investigation", null),
  s("actions", "Corrective / preventive actions", "No corrective or preventive actions recorded."),
  s("evidence_log", "Evidence & sign-off log", "No evidence or sign-off actions recorded."),
  s("signature", "Signatures", null),
];

/** §7.7 Inspection. */
const inspection = [
  s("summary", "Executive summary", null),
  s("scope", "Scope", null),
  s("checklist", "Checklist", "No checklist items recorded."),
  s("result", "Result", null),
  s("follow_up", "Follow-up", null),
  s("photos_log", "Photos & sign-off log", "No photos or sign-off actions recorded."),
  s("signature", "Signatures", null),
];

/** §7.8 base template: header, summary, table(s), photos, supervisor signature. */
const base = (tables) => [s("summary", "Summary", null), ...tables, s("photos", "Photos", "No photos recorded in this period."), s("signature", "Signature", null)];

/** §7.8 Single record (generic): all visible fields in Excel order, photos, signatures, sign-off log. */
const singleRecord = [
  s("fields", "Record", null),
  s("contractor_response", "Contractor response", "No contractor response recorded."),
  s("photos", "Photos", "No photos recorded."),
  s("signoff_log", "Sign-off log", "No sign-off actions recorded."),
  s("signature", "Signatures", null),
];

/**
 * Every type the builder offers. `record` marks a per-record report (selection = one record); `form` names the form it
 * reads. `cover` and `toc` follow §4.1 (week, month and per-record reports have a cover; daily has the header block).
 */
export const reportTypes = [
  { id: "daily", label: "Daily Supervision Report", nl: "Dagrapport supervisie", slug: "Daily-Supervision", source: "§7.1", sections: daily, plan: "daily", period: "day", cover: false, toc: false, photoLimit: { perRecord: 6, total: 24, mode: "thumbnails" }, targetMb: 10, ownText: true },
  { id: "weekly", label: "Weekly Progress Report", nl: "Weekrapport voortgang", slug: "Weekly-Progress", source: "§7.2", sections: weekly, plan: "weekly", period: "week", cover: true, toc: true, photoLimit: { perRecord: 6, total: 60, mode: "thumbnails", perDayPerBuilding: 2 }, targetMb: 25, ownText: true },
  { id: "monthly", label: "Monthly Progress Report", nl: "Maandrapport voortgang", slug: "Monthly-Progress", source: "§7.3", sections: monthly, plan: "monthly", period: "month", cover: true, toc: true, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 40, ownText: true },
  { id: "change_order", label: "Change Order", nl: "Wijzigingsopdracht", slug: "Change-Order", source: "§7.4", sections: changeOrder, plan: "change_order", record: true, form: "change_order", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25, ownText: true },
  { id: "ncr", label: "Non-Conformance Report", nl: "NCR-rapport", slug: "NCR", source: "§7.5", sections: ncr, plan: "ncr", record: true, form: "ncr", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25, ownText: true },
  { id: "hse_incident", label: "HSE Incident Report", nl: "HSE-incidentrapport", slug: "HSE-Incident", source: "§7.6", sections: incident, plan: "hse_incident", record: true, form: "hse_incident", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25, ownText: true },
  { id: "inspection", label: "Inspection Report", nl: "Inspectierapport", slug: "Inspection", source: "§7.7", sections: inspection, plan: "inspection", record: true, form: "inspection", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25, ownText: true },
  // §7.5 / §7.6 / §7.7 optional period views
  { id: "ncr_summary", label: "NCR Summary", nl: "NCR-overzicht", slug: "NCR-Summary", source: "§7.5 Selectie", sections: base([s("table", "Non-conformance reports", "No non-conformance reports recorded in this period.")]), plan: "quality", period: "free", cover: true, toc: false, photoLimit: { perRecord: 2, total: 12, mode: "thumbnails" }, targetMb: 25 },
  { id: "inspection_summary", label: "Inspection Report (period)", nl: "Inspectierapport (periode)", slug: "Inspection-Report", source: "§7.7 Selectie", sections: base([s("table", "Inspection summary", "No inspections recorded in this period."), s("details", "Inspections", "No inspections recorded in this period.")]), plan: "inspection_summary", period: "free", cover: true, toc: false, photoLimit: { perRecord: 4, total: 24, mode: "thumbnails" }, targetMb: 25 },
  // §7.8 other types
  { id: "delay_record", label: "Project Delay Report", nl: "Vertragingsrapport", slug: "PDR", source: "§7.8", sections: singleRecord, plan: "record", record: true, form: "delay_report", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25 },
  { id: "delay", label: "Delay Analysis", nl: "Vertragingsanalyse", slug: "Delay-Analysis", source: "§7.8", sections: base([s("by_cause", "Delays per cause and responsible party", "No delays recorded in this period."), s("register", "Delay register", "No delays recorded in this period.")]), plan: "delay", period: "free", cover: true, toc: false, photoLimit: { perRecord: 2, total: 12, mode: "thumbnails" }, targetMb: 25 },
  { id: "workforce", label: "Workforce / Manpower Report", nl: "Bezettingsrapport", slug: "Workforce", source: "§7.8", sections: base([s("matrix", "Workforce per day, discipline and contractor", "No workforce recorded in this period.", { landscape: true }), s("averages", "Averages and histogram", "No workforce recorded in this period.")]), plan: "workforce", period: "free", cover: true, toc: false, photoLimit: { perRecord: 0, total: 0, mode: "none" }, targetMb: 25 },
  { id: "materials", label: "Materials Delivery Report", nl: "Leveringsrapport materialen", slug: "Materials-Delivery", source: "§7.8", sections: base([s("groups", "Ordered versus delivered", "No material deliveries recorded in this period."), s("register", "Deliveries, rejections and discrepancies", "No material deliveries recorded in this period.")]), plan: "materials", period: "free", cover: true, toc: false, photoLimit: { perRecord: 2, total: 12, mode: "thumbnails" }, targetMb: 25 },
  { id: "quality", label: "Quality Report / NCR Summary", nl: "Kwaliteitsrapport / NCR-overzicht", slug: "Quality", source: "§7.8", sections: base([s("inspections", "Inspections", "No inspections recorded in this period."), s("ncr", "Non-conformance reports", "No non-conformance reports recorded in this period."), s("issues", "Quality issues", "No quality issues recorded in this period.")]), plan: "quality", period: "free", cover: true, toc: false, photoLimit: { perRecord: 2, total: 12, mode: "thumbnails" }, targetMb: 25 },
  { id: "hse", label: "HSE Report and Incident Summary", nl: "HSE-rapport en incidentoverzicht", slug: "HSE", source: "§7.8", sections: base([s("observations", "Observations per risk rating", "No HSE observations recorded in this period."), s("incidents", "Incidents per severity", "No HSE incidents recorded in this period."), s("actions", "Open actions", "No open actions recorded in this period.")]), plan: "hse", period: "free", cover: true, toc: false, photoLimit: { perRecord: 2, total: 12, mode: "thumbnails" }, targetMb: 25 },
  { id: "change_orders", label: "Change Order Register", nl: "Register wijzigingsopdrachten", slug: "CO-Register", source: "§7.8", sections: base([s("register", "Change orders", "No change orders recorded in this period.")]), plan: "change_orders", period: "free", cover: true, toc: false, photoLimit: { perRecord: 0, total: 0, mode: "none" }, targetMb: 25 },
  { id: "technical_instruction", label: "Technical Instruction", nl: "Technische instructie", slug: "TI", source: "§7.8", sections: singleRecord, plan: "record", record: true, form: "technical_instruction", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25 },
  { id: "issue", label: "Issue", nl: "Issue", slug: "Issue", source: "§7.8", sections: singleRecord, plan: "record", record: true, form: "issue", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25 },
  { id: "agreement", label: "Agreement", nl: "Afspraak", slug: "Agreement", source: "§7.8", sections: singleRecord, plan: "record", record: true, form: "agreement", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25 },
  { id: "contractor_performance", label: "Contractor Performance Summary", nl: "Prestatieoverzicht aannemer", slug: "Contractor-Performance", source: "§7.8", sections: base([s("performance", "Performance per contractor", "No contractor records recorded in this period.")]), plan: "contractor_performance", period: "free", cover: true, toc: false, photoLimit: { perRecord: 0, total: 0, mode: "none" }, targetMb: 25 },
  { id: "actions", label: "Action Register / Overdue Actions", nl: "Actieregister / achterstallige acties", slug: "Actions", source: "§7.8", sections: base([s("open", "Open actions", "No open actions recorded in this period."), s("overdue", "Overdue actions", "No overdue actions recorded in this period.")]), plan: "actions", period: "free", cover: true, toc: false, photoLimit: { perRecord: 0, total: 0, mode: "none" }, targetMb: 25 },
  { id: "photos", label: "Photo Report", nl: "Fotorapport", slug: "Photo-Report", source: "§7.8", sections: [s("summary", "Summary", null), s("photos", "Photos", "No photos recorded in this period."), s("signature", "Signature", null)], plan: "photos", period: "free", cover: true, toc: false, photoLimit: { perRecord: 50, total: 200, mode: "two" }, targetMb: 40 },
  { id: "single_record", label: "Single record", nl: "Losse registratie", slug: "Record", source: "§7.8", sections: singleRecord, plan: "record", record: true, form: "any", cover: true, toc: false, photoLimit: { perRecord: 12, total: 12, mode: "large" }, targetMb: 25 },
  // Word v2.0 §11.2 types kept
  { id: "custom", label: "Custom period report", nl: "Rapport over eigen periode", slug: "Custom-Period", source: "Word v2.0 §11.2", sections: weekly.filter((section) => section.id !== "lookahead"), plan: "custom", period: "free", cover: true, toc: true, photoLimit: { perRecord: 6, total: 60, mode: "thumbnails" }, targetMb: 25, ownText: true },
  { id: "documents", label: "Document Register / Outstanding Submittals", nl: "Documentregister / openstaande indieningen", slug: "Document-Register", source: "Word v2.0 §11.2", sections: base([s("documents", "Documents and outstanding submittals", "No documents recorded in this period.")]), plan: "documents", period: "free", cover: true, toc: false, photoLimit: { perRecord: 0, total: 0, mode: "none" }, targetMb: 25 },
];

export const reportTypeById = (id) => reportTypes.find((type) => type.id === id) ?? null;

/** The record kinds a per-record report accepts, for the record pickers and the record detail Export buttons. */
export const recordReportForForm = {
  change_order: "change_order", ncr: "ncr", hse_incident: "hse_incident", inspection: "inspection", delay_report: "delay_record",
  technical_instruction: "technical_instruction", issue: "issue", agreement: "agreement",
  // Every other form uses the generic Single record template (§7.8).
  hse: "single_record", works_ongoing: "single_record", works_completed: "single_record", delivery: "single_record", lessons_learned: "single_record",
};

/**
 * Report setting: the default period of a type (§2 punt 1): day = today, week = the previous complete ISO week, month =
 * the previous calendar month; other types the previous complete week.
 */
export function defaultPeriodFor(type, today) {
  const date = new Date(`${today}T12:00:00Z`);
  const iso = (value) => value.toISOString().slice(0, 10);
  if (type.period === "day") return { start: today, end: today };
  if (type.period === "month") {
    const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1, 12));
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0, 12));
    return { start: iso(first), end: iso(last) };
  }
  const weekday = (date.getUTCDay() + 6) % 7;
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() - weekday - 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return { start: iso(monday), end: iso(sunday) };
}

/** B1 optional Dutch report: section headings and the fixed empty-section sentence (§4.3). Field names stay Excel v5.0. */
const geen = (items) => `Geen ${items} vastgelegd in deze periode.`;
const dutchSection = {
  summary: ["Samenvatting", null], weather: ["Weer en werktijd", geen("weergegevens")], workforce: ["Bezetting", geen("bezetting")],
  works_ongoing: ["Werk in uitvoering", geen("werk in uitvoering")], works_completed: ["Afgerond werk", geen("afgerond werk")], materials: ["Materialen", geen("materiaalleveringen")],
  inspections: ["Inspecties", geen("inspecties")], issues_hse: ["Issues, HSE en incidenten", geen("issues, HSE-observaties of incidenten")],
  instructions: ["Instructies, NCR's, CO's, afspraken", geen("instructies, NCR's, wijzigingsopdrachten of afspraken")], delays: ["Vertragingen", geen("vertragingen")],
  photos: ["Foto's", geen("foto's")], actions: ["Open acties", geen("open acties")], signature: ["Ondertekening", null], progress: ["Voortgang per activiteit / gebouw", geen("voortgang")],
  quality: ["Kwaliteit: inspecties en NCR's", geen("inspecties of NCR's")], hse: ["HSE", geen("HSE-observaties of incidenten")], issues_ti: ["Issues en technische instructies", geen("issues of technische instructies")],
  change_orders: ["Wijzigingsopdrachten", geen("wijzigingsopdrachten")], agreements: ["Gemaakte afspraken", geen("afspraken")], lookahead: ["Vooruitblik / open acties", geen("open acties")],
  kpi_dashboard: ["KPI-overzicht", null], change_orders_agreements: ["Wijzigingsopdrachten en afspraken", geen("wijzigingsopdrachten of afspraken")], contractor_performance: ["Prestaties aannemers", geen("aannemersrecords")],
  key_photos: ["Belangrijkste foto's", geen("foto's")], classification: ["Classificatie", null], description: ["Omschrijving", null], cost_time: ["Kosten- en tijdeffect", null],
  instruction_status: ["Instructie en status", null], related: ["Gerelateerde records en bijlagen", "Geen gerelateerde records of bijlagen vastgelegd."], signoff_log: ["Ondertekeningslog", "Geen ondertekeningsacties vastgelegd."],
  nonconformance: ["Non-conformance", null], containment: ["Beheersing en dispositie", null], root_cause: ["Grondoorzaak en corrigerende maatregel", null],
  contractor_response: ["Reactie aannemer", "Geen reactie van de aannemer vastgelegd."], verification: ["Verificatie", "Geen verificatie vastgelegd."], photos_log: ["Foto's en ondertekeningslog", "Geen foto's of ondertekeningsacties vastgelegd."],
  event: ["Beschrijving van de gebeurtenis", null], people: ["Personen en gevolgen", null], response: ["Reactie en melding", null], investigation: ["Onderzoek", null],
  evidence_log: ["Bewijs en ondertekeningslog", "Geen bewijs of ondertekeningsacties vastgelegd."], scope: ["Scope", null], checklist: ["Checklist", "Geen checklistpunten vastgelegd."], result: ["Resultaat", null], follow_up: ["Opvolging", null],
  fields: ["Record", null], documents: ["Documenten en openstaande indieningen", geen("documenten")],
  // Sections of one report type; "type.section" wins over the shared name.
  "hse_incident.actions": ["Corrigerende en preventieve acties", "Geen corrigerende of preventieve acties vastgelegd."],
  "ncr_summary.table": ["NCR's", geen("NCR's")], "inspection_summary.table": ["Overzicht inspecties", geen("inspecties")], details: ["Inspecties", geen("inspecties")],
  by_cause: ["Vertragingen per oorzaak en verantwoordelijke partij", geen("vertragingen")], "delay.register": ["Vertragingsregister", geen("vertragingen")],
  matrix: ["Bezetting per dag, discipline en aannemer", geen("bezetting")], averages: ["Gemiddelden en histogram", geen("bezetting")],
  groups: ["Besteld en geleverd", geen("materiaalleveringen")], "materials.register": ["Leveringen, afkeuringen en verschillen", geen("materiaalleveringen")],
  ncr: ["NCR's", geen("NCR's")], issues: ["Kwaliteitsissues", geen("kwaliteitsissues")], observations: ["Observaties per risicoklasse", geen("HSE-observaties")],
  incidents: ["Incidenten per ernst", geen("incidenten")], "change_orders.register": ["Wijzigingsopdrachten", geen("wijzigingsopdrachten")],
  performance: ["Prestaties per aannemer", geen("aannemersgegevens")], open: ["Open acties", geen("open acties")], overdue: ["Achterstallige acties", geen("achterstallige acties")],
};

export const reportTypeName = (type, language) => language === "nl" ? type.nl : type.label;
/** The heading and the empty-section sentence of a section, in the language asked for. */
export function sectionWords(type, section, language) {
  const nl = language === "nl" ? dutchSection[`${type.id}.${section.id}`] ?? dutchSection[section.id] : null;
  return { title: nl?.[0] ?? section.title, empty: nl?.[1] ?? section.empty };
}
