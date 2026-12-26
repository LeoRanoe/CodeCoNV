/**
 * G05 · Rapportsjablonen v1.2 §2: one pass of the scheduler over the open deliveries. A scheduled report is mailed as PDF
 * and Word, made from the saved template exactly as by hand. Without the conversion service it is not sent as something
 * else: the open deliveries wait ('waiting', with the reason, no attempt used) and are sent on the first pass after the
 * service is configured again. A failed delivery keeps its reason; when both runs of a day failed, the next run tries it
 * one last time (claim_report_deliveries), and it can always be sent again from the schedule (retry_report_delivery).
 */
import { buildScheduledReportV12, scheduledHistoryStart } from "./scheduled.mjs";
import { converterUrl } from "./convert.mjs";
import { projectDayOf } from "./format.mjs";
import { projectReportSettings } from "./server.mjs";

export const waitingForConverter = "Waiting for the document conversion service (PDF and Word); the report is sent as soon as it is available.";

/** The mail around the report, in the language of the report itself. */
export function scheduledMail(language, title, fileNames) {
  const files = fileNames.join(", ");
  return {
    subject: `CODECO | ${title}`,
    text: language === "nl"
      ? `${title}\n\nHet geplande rapport zit als PDF en Word in de bijlage (${files}). Het bevat wat je rol op het project mag zien, voor de getoonde periode.`
      : `${title}\n\nThe scheduled report is attached as PDF and Word (${files}). It contains what your role on the project may see, for the period shown.`,
  };
}

/**
 * @param {any} admin  service-role Supabase client
 * @param {{ id: string, recipient_email: string | null }} delivery
 * @param {{ send: (message: any) => Promise<unknown>, readFileBytes?: (file: any) => Promise<Uint8Array | null>, env?: Record<string, string | undefined>, now?: Date }} io
 */
export async function deliverScheduledReport(admin, delivery, { send, readFileBytes, env = process.env, now = new Date() }) {
  /** @type {Record<string, unknown> | null} The file of a mail that went out. */
  let mailed = null;
  try {
    if (!delivery.recipient_email) throw new Error("The recipient has no e-mail address.");
    const head = await admin.from("report_schedule_deliveries").select("run_id, report_schedule_runs(period_start, period_end, project_id, projects(start_date, project_settings(report_template_settings, report_header, report_footer)))").eq("id", delivery.id).maybeSingle();
    const run = head.data?.report_schedule_runs;
    const payload = await admin.rpc("scheduled_report_snapshot_v12", { p_delivery_id: delivery.id, p_history_start: scheduledHistoryStart(run?.period_start ?? projectDayOf(now.toISOString()), run?.projects?.start_date ?? "", run?.period_end ?? run?.period_start ?? projectDayOf(now.toISOString())) });
    if (payload.error) throw new Error(payload.error.message);
    const settingsRow = [run?.projects?.project_settings ?? []].flat()[0];
    if (settingsRow && payload.data?.project) payload.data.project.report_settings = projectReportSettings(settingsRow);
    const report = await buildScheduledReportV12(payload.data, { env, now, readFileBytes });
    await send({
      to: delivery.recipient_email,
      ...scheduledMail(report.model.meta.language, report.title, report.files.map((file) => file.fileName)),
      attachments: report.files,
      idempotencyKey: delivery.id,
    });
    const pdf = report.files[0];
    mailed = { p_file_name: pdf.fileName, p_file_sha256: pdf.sha256, p_file_bytes: pdf.bytes.byteLength };
    await admin.rpc("record_report_delivery_files", { p_delivery_id: delivery.id, p_files: report.files.map((file) => ({ fileName: file.fileName, sha256: file.sha256, bytes: file.bytes.byteLength, contentType: file.contentType, version: report.model.meta.version, libraryVersion: report.model.summary.libraryVersion, choices: report.model.summary.choices })) });
    const finished = await admin.rpc("finish_report_delivery", { p_delivery_id: delivery.id, p_sent: true, ...mailed });
    if (finished.error) throw new Error(finished.error.message);
    return true;
  } catch (error) {
    // Once the mail is out the delivery is never marked as failed: a later run would send the same period again.
    await admin.rpc("finish_report_delivery", mailed
      ? { p_delivery_id: delivery.id, p_sent: true, ...mailed }
      : { p_delivery_id: delivery.id, p_sent: false, p_failure: error instanceof Error ? error.message : String(error) });
    return Boolean(mailed);
  }
}

/**
 * @param {any} admin
 * @param {{ send: (message: any) => Promise<unknown>, readFileBytes?: (file: any) => Promise<Uint8Array | null>, env?: Record<string, string | undefined>, now?: Date, limit?: number, retryAfter?: number, onError?: (event: string, error: unknown) => void }} io
 * @returns {Promise<{ reportsSent: number, reportsFailed: number, reportsWaiting: number }>}
 */
export async function processReportDeliveries(admin, { send, readFileBytes, env = process.env, now = new Date(), limit = 20, retryAfter = 5_000, onError = () => {} }) {
  if (!converterUrl(env)) {
    const held = await admin.rpc("hold_report_deliveries", { p_reason: waitingForConverter });
    if (held.error) onError("report_delivery_hold_failed", held.error);
    return { reportsSent: 0, reportsFailed: 0, reportsWaiting: Number(held.data ?? 0) };
  }
  // A short fault at the mail or conversion service is tried once more in the same run; the next run is ten hours later.
  // Not when the first round already took half of the time a run gets.
  const started = Date.now();
  const outcome = new Map();
  for (let round = 0; round < 2; round += 1) {
    if (round) {
      if (![...outcome.values()].includes(false) || Date.now() - started > 55_000) break;
      await new Promise((resolve) => { setTimeout(resolve, retryAfter); });
    }
    const claimed = await admin.rpc("claim_report_deliveries", { p_limit: limit });
    if (claimed.error) onError("report_delivery_claim_failed", claimed.error);
    for (const delivery of claimed.data ?? []) outcome.set(delivery.id, await deliverScheduledReport(admin, delivery, { send, readFileBytes, env, now }));
  }
  const reportsSent = [...outcome.values()].filter(Boolean).length;
  const reportsFailed = outcome.size - reportsSent;
  return { reportsSent, reportsFailed, reportsWaiting: 0 };
}
