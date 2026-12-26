/**
 * The two decisions behind the offline record queue, without React or IndexedDB so they can
 * be tested on their own. Both are the kind of rule that is dangerous when it is subtly
 * wrong: one decides whether a registration is allowed to wait on the device, the other
 * decides whether a row in a list is central yet.
 */

const pendingPrefix = "pending:";

export function isPendingRecordId(id) {
  return typeof id === "string" && id.startsWith(pendingPrefix);
}

export function newPendingRecordId(uuid) {
  return `${pendingPrefix}${uuid}`;
}

/** The form boxes that say when it happened, with a time of day. */
const momentKeys = ["incident_at", "observed_at", "delivery_at", "agreement_at"];

/**
 * When a record that waited on the device happened: the date and time filled in on the form (site time),
 * otherwise the moment it was saved on the device. Never the moment it is sent.
 *
 * @param {Record<string, any>} input
 * @param {string} savedAt
 * @returns {string}
 */
export function recordMoment(input, savedAt) {
  const spec = input?.extra?.spec ?? input?.details?.spec ?? {};
  const entered = momentKeys.map((key) => spec[key]).find((value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value));
  const moment = entered ? new Date(`${entered.slice(0, 16)}:00-03:00`) : null;
  return moment && !Number.isNaN(moment.getTime()) ? moment.toISOString() : savedAt;
}

/**
 * A failure that means "no connection", not "the database refused this".
 *
 * Only the first kind may be queued. A registration the database rejects — a missing
 * building, a value outside its check constraint, a permission it does not have — has to be
 * corrected by the person who wrote it. Queueing it would retry it forever in the
 * background and tell the supervisor it is safe when it never will be.
 */
export function isConnectionFailure(error, online = true) {
  if (!online) return true;
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return error.name === "TypeError"
    || error.name === "AbortError"
    || message.includes("failed to fetch")
    || message.includes("networkerror")
    || message.includes("network request failed")
    || message.includes("load failed")
    || message.includes("fetch failed")
    // Safari on an iPhone. supabase-js passes these on as plain text, without the TypeError name.
    || message.includes("network connection was lost")
    || message.includes("internet connection appears to be offline");
}
