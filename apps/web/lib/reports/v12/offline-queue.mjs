/**
 * G06 · Rapportsjablonen v1.2 §3 Offline: "Rapport wordt gemaakt zodra er verbinding is". A report asked for without a
 * connection waits on the device and is made when the device is online again, also after a reload.
 *
 * - The queue is per user and per project (key), so a request is resumed only under the account and project it was made
 *   in; a request of another account on a shared tablet stays where it is.
 * - Every queued request is a background job with an idempotency key fixed when it was queued: a retry, a second tab or
 *   a reload during the request never makes a second job (claim_report_generation_job returns the same job).
 * - An item leaves the queue only when its job is done and its files were handed over; after a failure it stays with
 *   the reason and its attempt count, and is tried again on the next flush or by "Try again".
 *
 * @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void, removeItem?(key: string): void }} QueueStorage
 * @typedef {{ id: string, label: string, body: Record<string, any>, userId: string, projectId: string, queuedAt: string, attempts: number, jobId: string | null, lastError: string | null }} QueuedReport
 */

export const queuedOutputs = ["pdf", "docx", "xlsx", "zip", "issue"];

/** @param {string} userId @param {string} projectId */
export const queueKey = (userId, projectId) => `codeco.report-v12.queue.v2:${userId}:${projectId}`;

/** @param {QueueStorage} storage @param {string} key @returns {QueuedReport[]} */
export function readQueue(storage, key) {
  try {
    const items = JSON.parse(storage.getItem(key) ?? "[]");
    return Array.isArray(items) ? items.filter((item) => item && typeof item.id === "string" && item.body) : [];
  } catch {
    return [];
  }
}

/** @param {QueueStorage} storage @param {string} key @param {QueuedReport[]} items */
function writeQueue(storage, key, items) {
  if (items.length) storage.setItem(key, JSON.stringify(items));
  else if (storage.removeItem) storage.removeItem(key);
  else storage.setItem(key, "[]");
}

/**
 * @param {QueueStorage} storage
 * @param {{ userId: string, projectId: string, label: string, body: Record<string, any>, id?: string, now?: Date }} request
 * @returns {QueuedReport}
 */
export function enqueueReport(storage, { userId, projectId, label, body, id, now = new Date() }) {
  if (!queuedOutputs.includes(body.output)) throw new Error(`A ${body.output} report is not queued; it needs a connection.`);
  const key = queueKey(userId, projectId);
  const idempotencyKey = String(body.idempotencyKey ?? id ?? globalThis.crypto.randomUUID());
  /** @type {QueuedReport} */
  const item = { id: idempotencyKey, label, body: { ...body, projectId, idempotencyKey, background: true }, userId, projectId, queuedAt: now.toISOString(), attempts: 0, jobId: null, lastError: null };
  const items = readQueue(storage, key).filter((existing) => existing.id !== item.id);
  writeQueue(storage, key, [...items, item]);
  return item;
}

/** @param {QueueStorage} storage @param {string} key @param {string} id @param {Partial<QueuedReport> | null} patch null removes */
export function updateQueued(storage, key, id, patch) {
  const items = readQueue(storage, key);
  writeQueue(storage, key, patch === null ? items.filter((item) => item.id !== id) : items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
}

const running = new Set();

/**
 * Works through the queue of one user and project, one request at a time.
 * @param {{
 *   storage: QueueStorage, userId: string, projectId: string,
 *   submit: (body: Record<string, any>) => Promise<{ jobId: string }>,
 *   followJob: (jobId: string, item: QueuedReport) => Promise<{ status: "done" | "failed", error?: string }>,
 *   onChange?: (items: QueuedReport[]) => void,
 * }} io
 * @returns {Promise<{ done: number, failed: number, skipped: boolean }>}
 */
export async function flushReportQueue({ storage, userId, projectId, submit, followJob, onChange = () => {} }) {
  const key = queueKey(userId, projectId);
  if (!userId || !projectId || running.has(key)) return { done: 0, failed: 0, skipped: true };
  running.add(key);
  let done = 0;
  let failed = 0;
  try {
    for (const item of readQueue(storage, key)) {
      if (item.userId !== userId || item.projectId !== projectId || item.body.projectId !== projectId) continue;
      try {
        let jobId = item.jobId;
        if (!jobId) {
          ({ jobId } = await submit(item.body));
          updateQueued(storage, key, item.id, { jobId, attempts: item.attempts + 1, lastError: null });
          onChange(readQueue(storage, key));
        }
        const outcome = await followJob(jobId, item);
        if (outcome.status === "done") {
          updateQueued(storage, key, item.id, null);
          done += 1;
        } else {
          // The job failed: the request stays; the next attempt claims the same job again with the same key.
          updateQueued(storage, key, item.id, { jobId: null, lastError: outcome.error ?? "The report failed." });
          failed += 1;
        }
      } catch (error) {
        updateQueued(storage, key, item.id, { attempts: item.attempts + 1, lastError: error instanceof Error ? error.message : String(error) });
        failed += 1;
      }
      onChange(readQueue(storage, key));
    }
  } finally {
    running.delete(key);
  }
  return { done, failed, skipped: false };
}
