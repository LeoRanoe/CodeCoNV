import { timingSafeEqual } from "node:crypto";
import { logEvent, requestIdFrom } from "@/lib/observability/log";
import { sendPendingNotificationEmails } from "@/lib/notifications/email";
import { createStorageAdminClient } from "@/lib/storage/server";
import { sendReportMail } from "@/lib/notifications/report-transport.mjs";
import { processReportDeliveries } from "@/lib/reports/v12/scheduled-run.mjs";
import { storedFileReader } from "@/lib/reports/v12/files.mjs";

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

/**
 * Word 11.1: scheduled reports. Runs at 08:00 and 18:00 project time (see vercel.json). Every schedule that has come
 * due makes its report and delivers it to the recipients who still have access (V5-09) as PDF and Word (v1.2 §2);
 * deliveries that failed earlier are tried again, and deliveries wait while the conversion service is not configured.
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
  // G05 · v1.2 §2: PDF and Word from the saved template; without the conversion service the deliveries wait.
  const deliveries = await processReportDeliveries(admin, {
    send: (message: Parameters<typeof sendReportMail>[0]) => sendReportMail(message),
    readFileBytes: storedFileReader(admin),
    onError: (event: string, error: unknown) => logEvent("error", "cron", event, { requestId, error }),
  });
  // A1: whoever opened the day hears in the app what is still missing after the shift.
  const reminders = await admin.rpc("remind_unfinished_days");
  if (reminders.error) logEvent("error", "cron", "day_reminder_failed", { requestId, error: reminders.error });
  let email: unknown = null;
  try {
    email = await sendPendingNotificationEmails(admin);
  } catch (error) {
    logEvent("error", "cron", "report_schedule_email_failed", { requestId, error });
  }
  return json({ schedulesRun: due.data ?? 0, ...deliveries, dayReminders: reminders.data ?? 0, email });
}
