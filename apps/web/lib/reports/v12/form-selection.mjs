/**
 * G07 · Word §11.1 "a checkbox per form (15 forms + Actions + Project Documents)" and v1.2 §2: one form selection for the
 * preview, Word, PDF, Excel, the ZIP and the scheduled report. The builder's option ids are mapped to the forms of the
 * report model; records of a form that is switched off are left out of every section, key figure and table. A section
 * whose forms are all switched off is left out, and the remaining sections are numbered consecutively. Without a
 * selection (no list) every form is in; an explicitly empty list means no form records at all.
 */

/** Builder option id → the model's record forms (normalize.mjs). */
export const optionForms = {
  photos: ["photo"],
  key_photos: ["photo"],
  works_ongoing: ["works_ongoing"],
  works_completed: ["works_completed"],
  workforce: ["workforce"],
  delays: ["delay_report"],
  issues: ["issue"],
  hse: ["hse"],
  materials_delivery: ["delivery"],
  inspections: ["inspection"],
  technical_instructions: ["technical_instruction"],
  change_order: ["change_order"],
  ncr: ["ncr"],
  deadlines: ["action"],
  hse_incident: ["hse_incident"],
  agreements_made: ["agreement"],
  lessons_learned: ["lessons_learned"],
  document_register: ["document"],
};

/** Every model form a selection can switch. */
export const selectableForms = [...new Set(Object.values(optionForms).flat())];

/**
 * The forms a report section is made of. Sections that are not listed (summary, weather, signature, record sections)
 * are always kept; a listed section is kept while at least one of its forms is selected.
 */
export const sectionForms = {
  workforce: ["workforce"],
  works_ongoing: ["works_ongoing"],
  works_completed: ["works_completed"],
  progress: ["works_ongoing", "works_completed"],
  materials: ["delivery"],
  inspections: ["inspection"],
  quality: ["inspection", "ncr"],
  hse: ["hse", "hse_incident"],
  issues_hse: ["issue", "hse", "hse_incident"],
  issues_ti: ["issue", "technical_instruction"],
  instructions: ["technical_instruction", "ncr", "change_order", "agreement"],
  delays: ["delay_report"],
  change_orders: ["change_order"],
  agreements: ["agreement"],
  change_orders_agreements: ["change_order", "agreement"],
  lookahead: ["action"],
  actions: ["action"],
  photos: ["photo"],
  key_photos: ["photo"],
};

/**
 * The selected model forms, or null when there is no selection (every form is in).
 * @param {string[] | undefined | null} options  builder option ids
 * @returns {Set<string> | null}
 */
export function selectedForms(options) {
  if (!Array.isArray(options)) return null;
  return new Set(options.flatMap((id) => optionForms[id] ?? []));
}

/**
 * The records of the selected forms only (the per-record report's own record is never taken away).
 * @param {Record<string, any[]>} records  normalizeSnapshot().records
 * @param {Set<string> | null} forms
 * @param {string} [keepId]
 */
export function selectRecords(records, forms, keepId = "") {
  if (!forms) return records;
  return Object.fromEntries(Object.entries(records).map(([form, rows]) => [form, selectableForms.includes(form) && !forms.has(form) ? rows.filter((row) => keepId && row.id === keepId) : rows]));
}

/** Whether a section stays in the report under the selection. */
export function sectionSelected(sectionId, forms) {
  if (!forms) return true;
  const made = sectionForms[sectionId];
  return !made || made.some((form) => forms.has(form));
}
