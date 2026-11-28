import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import JSZip from "jszip";

/**
 * V5-09 · Word §11.1/§14/§17.5: a due schedule makes the real report and delivers it. The cron endpoint is called the way
 * the scheduler calls it; the local transport writes the e-mail and its attachment to an outbox directory, so nothing
 * leaves the machine. A second call for the same moment sends nothing again.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const cronSecret = process.env.CODECO_E2E_CRON_SECRET;
const outbox = process.env.CODECO_E2E_REPORT_OUTBOX;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key && cronSecret && outbox)) {
  throw new Error("The fixture account, the local keys, CODECO_E2E_CRON_SECRET and CODECO_E2E_REPORT_OUTBOX are required.");
}
test.skip(!email || !password || !url || !key || !cronSecret || !outbox, "The fixture account, the cron secret and a local outbox are required.");

test("a due schedule delivers its report once, built for the recipient", async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "No browser needed; run once.");
  test.setTimeout(120_000);
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const me = signedIn.data.user!;
  const project = await client.from("projects").select("id,code").eq("name", projectName).single();
  if (project.error) throw project.error;
  const name = `E2E schedule ${Date.now().toString(36)}`;
  // Every working day at 00:00 Paramaribo time, so it is due now on a working day.
  const now = new Date();
  const localDay = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Paramaribo", weekday: "short" }).format(now);
  test.skip(localDay === "Sat" || localDay === "Sun", "Working-day schedules are not due at the weekend.");
  const created = await client.from("report_schedules").insert({ project_id: project.data.id, name, frequency: "workdays", run_time: "00:00", recipient_user_ids: [me.id], publish_to_client: false }).select("id").single();
  if (created.error) throw created.error;

  const call = () => request.get("/api/cron/reports", { headers: { authorization: `Bearer ${cronSecret}` } });
  const unauthorized = await request.get("/api/cron/reports", { headers: { authorization: "Bearer wrong-secret-0000000" } });
  expect(unauthorized.status()).toBe(401);
  const first = await call();
  expect(first.status()).toBe(200);
  const firstBody = await first.json();
  expect(firstBody.reportsSent).toBeGreaterThanOrEqual(1);

  // The recipient sees the delivery as sent, with the file it carried.
  const delivery = await client.from("report_schedule_deliveries").select("id,status,attempts,file_name,file_sha256,run_id,report_schedule_runs!inner(schedule_id)").eq("recipient_user_id", me.id).eq("report_schedule_runs.schedule_id", created.data.id).single();
  if (delivery.error) throw delivery.error;
  expect(delivery.data).toMatchObject({ status: "sent", attempts: 1 });
  expect(delivery.data.file_name).toContain(name);

  // The e-mail with the real report is in the local outbox.
  const files = await readdir(outbox!);
  const mail = JSON.parse(await readFile(join(outbox!, files.find((file) => file.startsWith(delivery.data.id))!), "utf8"));
  expect(mail.to).toBe(email);
  expect(mail.subject).toContain(name);
  const zip = await JSZip.loadAsync(Buffer.from(mail.attachment.base64, "base64"));
  const workbook = (await Promise.all(Object.keys(zip.files).filter((file) => /^xl\/(worksheets\/sheet\d+|sharedStrings)\.xml$/.test(file)).map((file) => zip.file(file)!.async("string")))).join("\n");
  expect(workbook).toContain(name);

  // A second call for the same moment sends nothing again.
  const second = await call();
  expect((await second.json()).reportsSent).toBe(0);
  const count = await client.from("report_schedule_deliveries").select("id", { count: "exact", head: true }).eq("recipient_user_id", me.id).eq("run_id", delivery.data.run_id);
  expect(count.count).toBe(1);
  await client.from("report_schedules").update({ active: false }).eq("id", created.data.id);
});
