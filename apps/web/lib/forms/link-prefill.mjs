/**
 * Link first, then fill (developer package v5, Excel START HERE and Word chapter 3): choosing the
 * record a form is about (the inspected work, the related inspection, the affected activity) copies what
 * that record already says, so nothing is typed twice. Every copied field stays editable, and a field the
 * person already filled is never replaced.
 */

/** The form fields that link to a record and so start a prefill. */
export const linkFirstFields = ["related_inspection", "related_record", "affected_activity", "purchase_order"];

/** What a linked record can give: its discipline, activity and exact location. */
// The linked record's drawing reference and inspection type feed "DEFAULT" fields (mockups 09-12): a form that has the same
// key takes it; the NCR maps them to its requirement reference and "Detected during" (spec-fields).
export const linkPrefillKeys = ["discipline", "secondary_discipline", "activity", "exact_location", "drawing_reference", "drawing_reference_ref", "inspection_type"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * The part of a record's specification that is offered to a form that links to it.
 * @returns {Record<string, string> | null}
 */
export function pickLinkSpec(spec) {
  if (!spec || typeof spec !== "object") return null;
  /** @type {Record<string, string>} */
  const picked = {};
  for (const key of linkPrefillKeys) if (text(spec[key])) picked[key] = text(spec[key]);
  return Object.keys(picked).length ? picked : null;
}

/**
 * Works Completed row 3.1: the Works Ongoing records that can still be completed. A record that an earlier
 * Works Completed record is based on is done; the ones for the activity being entered come first.
 * @template {{ id: string, kind: string, linkedRefs?: string[] | null, linkSpec?: Record<string, string> | null }} T
 * @param {T[]} records the directory
 * @returns {T[]}
 * @param {{ activity?: string, keep?: string }} options `keep` is the record the form already points at
 */
export function candidatesNotYetCompleted(records, { activity = "", keep = "" } = {}) {
  const done = new Set(records.flatMap((record) => record.linkedRefs ?? []));
  const open = records.filter((record) => !done.has(`${record.kind}:${record.id}`) || `${record.kind}:${record.id}` === keep);
  const wanted = text(activity).toLowerCase();
  if (!wanted) return open;
  const same = (record) => text(record.linkSpec?.activity).toLowerCase() === wanted;
  return [...open.filter(same), ...open.filter((record) => !same(record))];
}

/**
 * The values to add to a form when `source` (a directory record with `linkSpec`) is linked.
 * `formKeys` are the field keys of the target form, `values` what it holds now.
 */
export function linkPrefillPatch(source, formKeys, values, follow = []) {
  const given = source?.linkSpec;
  if (!given) return {};
  const keys = new Set(formKeys);
  // Materials Delivery row 5 (v5.0): a purchase order from the register fills supplier, material and the ordered
  // quantity; those fields are then read-only (they follow the order), so they are replaced, not only filled.
  if (source?.registerType === "purchase_order") {
    const patch = {};
    for (const [key, value] of Object.entries(given)) if (keys.has(key) || (key.endsWith("_ref") && keys.has(key.slice(0, -4)))) patch[key] = value;
    return patch;
  }
  const patch = {};
  for (const key of linkPrefillKeys) {
    // A key that follows the link (Inspections row 9: the discipline) is replaced; the others are only filled.
    if (!keys.has(key) || !given[key] || (text(values?.[key]) && !follow.includes(key))) continue;
    // An activity belongs to a discipline: it is copied only with, or into, the same discipline.
    if (key === "activity") {
      const discipline = patch.discipline || text(values?.discipline);
      if (!discipline || (given.discipline && discipline !== given.discipline)) continue;
    }
    patch[key] = given[key];
  }
  return patch;
}

/** Materials Delivery row 5: the fields a purchase order of the register fills (and locks) on the delivery. */
export const purchaseOrderKeys = ["supplier", "material_group", "material_category", "material_specification", "ordered_quantity", "unit"];

const amount = (value) => {
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * What a purchase order of the project register gives a delivery that links to it (Materials Delivery rows 4, 7-10
 * and 12). Row 10: the ordered quantity is what remains of the order, so deliveries already recorded against it
 * are subtracted (cancelled ones are not).
 * @param {{ id: string, details?: { spec?: Record<string, unknown> } | null }} order
 * @param {Array<{ id: string, register_type?: string, status?: string, details?: { spec?: Record<string, unknown> } | null }>} entries
 * @param {string} [exceptId] a delivery that is being edited, so its own quantity is not subtracted
 */
export function purchaseOrderLinkSpec(order, entries, exceptId = "") {
  const spec = order?.details?.spec ?? {};
  /** @type {Record<string, string>} */
  const out = {};
  for (const key of ["supplier", "supplier_ref", "material_group", "material_category", "material_specification", "unit"]) {
    if (text(spec[key])) out[key] = text(spec[key]);
  }
  const ordered = amount(spec.ordered_quantity);
  const delivered = (entries ?? [])
    .filter((entry) => entry.register_type === "delivery" && entry.id !== exceptId && entry.status !== "cancelled" && entry.details?.spec?.purchase_order_ref === `register:${order.id}`)
    .reduce((sum, entry) => sum + amount(entry.details?.spec?.delivered_quantity), 0);
  if (text(spec.ordered_quantity)) out.ordered_quantity = String(Math.max(0, Math.round((ordered - delivered) * 1000) / 1000));
  return out;
}
