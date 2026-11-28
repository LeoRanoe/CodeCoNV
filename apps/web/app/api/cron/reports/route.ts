import { timingSafeEqual } from "node:crypto";
import { logEvent, requestIdFrom } from "@/lib/observability/log";
import { sendPendingNotificationEmails } from "@/lib/notifications/email";
import { createStorageAdminClient } from "@/lib/storage/server";
import { buildScheduledReport } from "@/lib/reports/scheduled-report.mjs";
import { sendReportMail } from "@/lib/notifications/report-transport.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const minimumCronSecretLength = 16;

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

function configuredCronSecret() {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  return secret.length >= minimumCronSecretLength ? secret : "";
}

function authorized(request: Request) {
  const secret = configuredCronSecret();
  const header = request.headers.get("authorization") ?? "";
  const supplied = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!secret || !supplied) return false;
  const expected = Buffer.from(secret);
  const given = Buffer.from(supplied);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

type Delivery = { id: string; recipient_email: string | null };

/**
 * V5-09: one delivery: the report is built with the recipient's own rights (scheduled_report_snapshot), made into the
 * builder's Excel workbook and sent; the outcome of the attempt is recorded either way.
 */
async function deliver(admin: ReturnType<typeof createStorageAdminClient>, delivery: Delivery) {
  try {
    const payload = await admin.rpc("scheduled_report_snapshot", { p_delivery_id: delivery.id });
    if (payload.error) throw new Error(payload.error.message);
    const report = await buildScheduledReport(payload.data);
    if (!delivery.recipient_email) throw new Error("The recipient has no e-mail address.");
    await sendReportMail({
      to: delivery.recipient_email,
      subject: `CODECO | ${report.title}`,
      text: `${report.title}

The scheduled report is attached (${report.fileName}). It contains what your role on the project may see, for the period shown.`,
      attachment: { fileName: report.fileName, bytes: report.bytes, contentType: report.contentType },
      idempotencyKey: delivery.id,
    });
    const finished = await admin.rpc("finish_report_delivery", { p_delivery_id: delivery.id, p_sent: true, p_file_name: report.fileName, p_file_sha256: report.sha256, p_file_bytes: report.bytes.byteLength });
    if (finished.error) throw new Error(finished.error.message);
    return true;
  } catch (error) {
    await admin.rpc("finish_report_delivery", { p_delivery_id: delivery.id, p_sent: false, p_failure: error instanceof Error ? error.message : String(error) });
    return false;
  }
}

/**
 * Word 11.1: scheduled reports. Runs at 08:00 and 18:00 project time (see vercel.json). Every schedule that has come
 * due makes its report and delivers it to the recipients who still have access (V5-09); deliveries that failed earlier
 * are tried again.
 */
export async function GET(request: Request) {
  if (!configuredCronSecret()) return json({ error: "De geplande taak is niet geconfigureerd." }, 503);
  if (!authorized(request)) {
    logEvent("warn", "cron", "unauthorized_request", { requestId: requestIdFrom(request) });
    return json({ error: "Ongeldige geplande taak." }, 401);
  }
  const requestId = requestIdFrom(request);
  const admin = createStorageAdminClient();
  const due = await admin.rpc("run_due_report_schedules");
  if (due.error) {
    logEvent("error", "cron", "report_schedules_failed", { requestId, error: due.error });
    return json({ error: "De geplande rapporten konden niet worden verwerkt." }, 503);
  }
  let sent = 0;
  let failed = 0;
  const claimed = await admin.rpc("claim_report_deliveries", { p_limit: 20 });
  if (claimed.error) logEvent("error", "cron", "report_delivery_claim_failed", { requestId, error: claimed.error });
  for (const delivery of (claimed.data ?? []) as Delivery[]) {
    if (await deliver(admin, delivery)) sent += 1;
    else failed += 1;
  }
  let email: unknown = null;
  try {
    email = await sendPendingNotificationEmails(admin);
  } catch (error) {
    logEvent("error", "cron", "report_schedule_email_failed", { requestId, error });
  }
  return json({ schedulesRun: due.data ?? 0, reportsSent: sent, reportsFailed: failed, email });
}
