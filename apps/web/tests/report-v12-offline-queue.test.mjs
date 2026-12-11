/**
 * Gecombineerde audit 28-11-2026 · G06: offline report requests survive a reload and a failed attempt, resume only under
 * the right user and project, follow the background job to the real file, and never make a second job on retry.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { enqueueReport, flushReportQueue, queueKey, readQueue } from "../lib/reports/v12/offline-queue.mjs";

/** localStorage as it survives a reload: only the strings are kept. */
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), dump: () => Object.fromEntries(data) };
}

/** The server: claim_report_generation_job keyed by the idempotency key; a failed job runs again under the same key. */
function fakeServer({ failFirst = false } = {}) {
  const jobs = new Map();
  let runs = 0;
  return {
    jobs,
    get runs() { return runs; },
    submit: async (body) => {
      assert.equal(body.background, true);
      const existing = jobs.get(body.idempotencyKey);
      if (existing && existing.status !== "failed") return { jobId: existing.id };
      runs += 1;
      const job = { id: existing?.id ?? `job-${jobs.size + 1}`, status: failFirst && runs === 1 ? "failed" : "done", file: `${body.type}.${body.output}` };
      jobs.set(body.idempotencyKey, job);
      return { jobId: job.id };
    },
    followJob: async (jobId) => {
      const job = [...jobs.values()].find((item) => item.id === jobId);
      return job.status === "done" ? { status: "done" } : { status: "failed", error: "The PDF service is not available right now" };
    },
  };
}

const body = (output = "pdf", projectId = "p1") => ({ projectId, type: "weekly", output, period: { start: "2026-11-16", end: "2026-11-22" }, options: {} });

test("G06 a queued request survives a reload and is made once, as a background job with its own key", async () => {
  const storage = memoryStorage();
  const item = enqueueReport(storage, { userId: "u1", projectId: "p1", label: "pdf", body: body() });
  assert.equal(item.body.background, true);
  assert.match(item.body.idempotencyKey, /.{8,}/);
  // Reload: a new page reads the same strings.
  const reloaded = memoryStorage(storage.dump());
  assert.equal(readQueue(reloaded, queueKey("u1", "p1")).length, 1);
  const server = fakeServer();
  const handed = [];
  const result = await flushReportQueue({ storage: reloaded, userId: "u1", projectId: "p1", submit: server.submit, followJob: async (jobId, queued) => { handed.push(queued.label); return server.followJob(jobId); } });
  assert.deepEqual(result, { done: 1, failed: 0, skipped: false });
  assert.deepEqual(handed, ["pdf"], "the job was followed to its file");
  assert.equal(readQueue(reloaded, queueKey("u1", "p1")).length, 0, "the request left the queue only after its file was handed over");
  assert.equal(server.runs, 1);
});

test("G06 after a failed attempt the request stays with its reason and is retried under the same key: no second job", async () => {
  const storage = memoryStorage();
  enqueueReport(storage, { userId: "u1", projectId: "p1", label: "docx", body: body("docx") });
  const server = fakeServer({ failFirst: true });
  const first = await flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: server.submit, followJob: server.followJob });
  assert.deepEqual(first, { done: 0, failed: 1, skipped: false });
  const [kept] = readQueue(storage, queueKey("u1", "p1"));
  assert.equal(kept.lastError, "The PDF service is not available right now");
  assert.equal(kept.attempts, 1);
  const second = await flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: server.submit, followJob: server.followJob });
  assert.deepEqual(second, { done: 1, failed: 0, skipped: false });
  assert.equal(server.jobs.size, 1, "one job for the request, run again under the same idempotency key");
});

test("G06 a network failure while sending keeps the request; a reload while the job runs follows the same job", async () => {
  const storage = memoryStorage();
  enqueueReport(storage, { userId: "u1", projectId: "p1", label: "zip", body: body("zip") });
  const offline = await flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: async () => { throw new TypeError("Failed to fetch"); }, followJob: async () => assert.fail("no job") });
  assert.equal(offline.failed, 1);
  assert.equal(readQueue(storage, queueKey("u1", "p1"))[0].lastError, "Failed to fetch");
  const server = fakeServer();
  // The job is made, then the page reloads before it is ready.
  await flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: server.submit, followJob: async () => { throw new Error("page closed"); } });
  const [pending] = readQueue(storage, queueKey("u1", "p1"));
  assert.ok(pending.jobId, "the job id is kept with the request");
  let submitted = 0;
  const resumed = await flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: async (request) => { submitted += 1; return server.submit(request); }, followJob: server.followJob });
  assert.equal(resumed.done, 1);
  assert.equal(submitted, 0, "after the reload the existing job is followed, not requested again");
  assert.equal(server.runs, 1);
});

test("G06 a request is only resumed under the account and project it was made in", async () => {
  const storage = memoryStorage();
  enqueueReport(storage, { userId: "u1", projectId: "p1", label: "pdf", body: body("pdf", "p1") });
  const server = fakeServer();
  const otherUser = await flushReportQueue({ storage, userId: "u2", projectId: "p1", submit: server.submit, followJob: server.followJob });
  const otherProject = await flushReportQueue({ storage, userId: "u1", projectId: "p2", submit: server.submit, followJob: server.followJob });
  assert.equal(otherUser.done + otherProject.done, 0);
  assert.equal(server.runs, 0);
  assert.equal(readQueue(storage, queueKey("u1", "p1")).length, 1, "it waits for its own account and project");
  // A body edited to another project is not sent under this key.
  const key = queueKey("u1", "p1");
  storage.setItem(key, JSON.stringify(readQueue(storage, key).map((item) => ({ ...item, body: { ...item.body, projectId: "p9" } }))));
  assert.equal((await flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: server.submit, followJob: server.followJob })).done, 0);
});

test("G06 two flushes at once (the online event and the page start) do not send a request twice", async () => {
  const storage = memoryStorage();
  enqueueReport(storage, { userId: "u1", projectId: "p1", label: "pdf", body: body() });
  const server = fakeServer();
  const slowFollow = async (jobId) => { await new Promise((resolve) => setTimeout(resolve, 20)); return server.followJob(jobId); };
  const [a, b] = await Promise.all([
    flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: server.submit, followJob: slowFollow }),
    flushReportQueue({ storage, userId: "u1", projectId: "p1", submit: server.submit, followJob: slowFollow }),
  ]);
  assert.equal(a.done + b.done, 1);
  assert.ok(a.skipped || b.skipped);
  assert.equal(server.runs, 1);
});

test("G06 a preview or summary is not queued: it needs a connection", () => {
  assert.throws(() => enqueueReport(memoryStorage(), { userId: "u1", projectId: "p1", label: "preview", body: body("preview") }), /needs a connection/);
});
