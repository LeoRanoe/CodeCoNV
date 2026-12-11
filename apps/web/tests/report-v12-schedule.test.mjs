/**
 * Rapportsjablonen v1.2 §2 scheduled reports (V5-09 extended) on the isolated local stack and the running app:
 * workday 18:00 and Monday 08:00 in project time on a synthetic calendar, PDF + Word per authorised recipient through
 * the local outbox, a revoked / non-member recipient skipped, idempotent runs (no double delivery), a retry after the
 * converter was down, delivery file metadata, and (A17) the server's outbound connections during the cron run.
 *
 *   REPORT_SEED=<seed.json> REPORT_APP_URL=http://localhost:3511 node --test tests/report-v12-schedule.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seedPath = process.env.REPORT_SEED;
const appUrl = process.env.REPORT_APP_URL;
const skip = !seedPath || !appUrl ? "REPORT_SEED and REPORT_APP_URL are required (local stack + running app)" : false;
const seed = seedPath ? JSON.parse(readFileSync(seedPath, "utf8")) : null;
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
const psql = (sql) => execFileSync("docker", ["exec", "-i", env.REPORT_DB_CONTAINER ?? "supabase_db_CodeCoNV-rapportsjablonen", "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: sql }).toString().trim();
const cron = async () => (await fetch(`${appUrl}/api/cron/reports`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })).json();
// The app server's own outbox when the gate names it; otherwise the one in .env.local.
const outbox = process.env.REPORT_OUTBOX_DIR ?? env.REPORT_OUTBOX_DIR;
const converterContainer = process.env.REPORT_CONVERTER_CONTAINER ?? "codeco-rapport-gotenberg";
const auditLog = process.env.NET_AUDIT_LOG ?? join(tmpdir(), "codeco-net-audit.jsonl");

test("§2 schedules: workday 18:00 and Monday 08:00, PDF + Word per recipient, idempotent, retry, no external service", { skip, timeout: 600_000 }, async () => {
  const { supervisor, viewer, other } = seed.users;
  const org = seed.organizationId;
  const project = seed.projectA;
  const templates = JSON.parse(psql(`with rows as (
    insert into public.report_templates (organization_id, project_id, name, settings, created_by) values
      ('${org}', '${project}', 'Daily v1.2 test', '{"reportChoice":"daily","forms":[],"filter":{}}', '${supervisor.id}'),
      ('${org}', '${project}', 'Weekly v1.2 test', '{"reportChoice":"weekly","forms":[],"filter":{}}', '${supervisor.id}')
    returning id, name) select json_agg(rows) from rows;`));
  const daily = templates.find((row) => row.name.startsWith("Daily")).id;
  const weekly = templates.find((row) => row.name.startsWith("Weekly")).id;
  psql(`insert into public.report_schedules (organization_id, project_id, template_id, name, frequency, weekday, run_time, recipient_user_ids, active, created_by) values
    ('${org}', '${project}', '${daily}', 'Daily 18:00', 'workdays', null, '18:00', array['${supervisor.id}', '${viewer.id}', '${other.id}']::uuid[], true, '${supervisor.id}'),
    ('${org}', '${project}', '${weekly}', 'Weekly Monday 08:00', 'weekly', 1, '08:00', array['${supervisor.id}']::uuid[], true, '${supervisor.id}');`);

  // Wednesday 18-11-2026 18:00 SRT = 21:00 UTC; a second call at the same moment creates nothing new.
  const first = Number(psql(`set role service_role; select public.run_due_report_schedules('2026-11-18T21:00:00Z');`).split("\n").pop());
  const again = Number(psql(`set role service_role; select public.run_due_report_schedules('2026-11-18T21:00:00Z');`).split("\n").pop());
  assert.ok(first >= 1, "the workday 18:00 schedule ran");
  assert.equal(again, 0, "the same due moment never runs twice");
  // Monday 23-11-2026 08:00 SRT = 11:00 UTC.
  const monday = Number(psql(`set role service_role; select public.run_due_report_schedules('2026-11-23T11:00:00Z');`).split("\n").pop());
  assert.ok(monday >= 1, "the Monday 08:00 schedule ran");
  const runs = JSON.parse(psql(`select json_agg(json_build_object('name', s.name, 'start', r.period_start, 'end', r.period_end, 'due', r.due_at) order by r.due_at) from public.report_schedule_runs r join public.report_schedules s on s.id = r.schedule_id where s.project_id = '${project}' and r.due_at < '2026-11-24';`));
  assert.ok(runs.some((run) => run.name === "Daily 18:00" && run.start === "2026-11-18" && run.end === "2026-11-18"));
  assert.ok(runs.some((run) => run.name === "Weekly Monday 08:00" && run.start === "2026-11-16" && run.end === "2026-11-22"));

  // Converter down: the attempt fails with a clear reason and is retried later.
  const auditStart = existsSync(auditLog) ? readFileSync(auditLog, "utf8").length : 0;
  execFileSync("docker", ["stop", converterContainer]);
  const down = await cron();
  execFileSync("docker", ["start", converterContainer]);
  for (let index = 0; index < 30; index++) { try { if ((await fetch(`${env.REPORT_CONVERTER_URL}/health`)).ok) break; } catch { /* starting */ } await new Promise((resolve) => setTimeout(resolve, 1000)); }
  assert.ok(down.reportsFailed >= 1, JSON.stringify(down));
  const failed = JSON.parse(psql(`select json_agg(json_build_object('status', d.status, 'reason', d.failure_reason)) from public.report_schedule_deliveries d where d.project_id = '${project}' and d.status = 'failed';`)) ?? [];
  assert.ok(failed.length >= 1 && failed.every((row) => /converter/i.test(row.reason)), JSON.stringify(failed));

  const before = existsSync(outbox) ? readdirSync(outbox).length : 0;
  const retried = await cron();
  assert.ok(retried.reportsSent >= 2, JSON.stringify(retried));
  const after = await cron();
  assert.equal(after.reportsSent, 0, "nothing is sent twice");
  const deliveries = JSON.parse(psql(`select json_agg(json_build_object('recipient', d.recipient_user_id, 'status', d.status, 'attempts', d.attempts, 'files', d.files, 'reason', d.failure_reason, 'schedule', s.name)) from public.report_schedule_deliveries d join public.report_schedule_runs r on r.id = d.run_id join public.report_schedules s on s.id = r.schedule_id where d.project_id = '${project}';`));
  const forOther = deliveries.filter((row) => row.recipient === other.id);
  assert.ok(forOther.every((row) => row.status === "skipped"), "a recipient without access to the project gets nothing");
  const sent = deliveries.filter((row) => row.status === "sent");
  assert.ok(sent.length >= 2);
  for (const row of sent) {
    assert.deepEqual(row.files.map((file) => file.fileName.split(".").pop()).sort(), ["docx", "pdf"]);
    assert.ok(row.files.every((file) => /^[a-f0-9]{64}$/.test(file.sha256) && file.bytes > 1000));
  }
  const mails = readdirSync(outbox).slice(0).map((name) => JSON.parse(readFileSync(join(outbox, name), "utf8")));
  assert.ok(readdirSync(outbox).length - before >= 2);
  const weeklyMail = mails.find((mail) => /Weekly Progress Report/.test(mail.subject));
  assert.ok(weeklyMail, "the Monday schedule sent the Weekly Progress Report");
  assert.deepEqual(weeklyMail.attachments.map((item) => item.contentType).sort(), ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);

  const targets = readFileSync(auditLog, "utf8").slice(auditStart).split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((entry) => entry.kind === "connect");
  const converterPort = new URL(env.REPORT_CONVERTER_URL).port;
  const apiPort = new URL(env.NEXT_PUBLIC_SUPABASE_URL).port;
  const outside = targets.filter((entry) => !new RegExp(`^(127\\.0\\.0\\.1|localhost|::1):(${apiPort}|${converterPort})$`).test(entry.target));
  assert.ok(targets.some((entry) => entry.target.endsWith(`:${converterPort}`)), "the audit saw the converter");
  assert.deepEqual(outside, [], "A17: scheduled generation reaches no external service");
});
