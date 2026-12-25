import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openModule, openSection, openReportChoices } from "./section-nav";

/**
 * Gecombineerde audit 28-11-2026 · G06 (Rapportsjablonen v1.2 §3 Offline): a report asked for without a connection waits
 * on the device, survives a failed attempt and a reload, is made under the same account and project once the connection
 * is back, is followed to the real file, and is one background job however often it is tried.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Health Centre";
if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key)) throw new Error("The fixture account and the local keys are required.");
test.skip(!email || !password || !url || !key, "The fixture account (tests/fixtures/report-v12/seed-db.mjs) is required.");

async function signIn(page: Page) {
  await page.goto("/supervisie");
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  const form = page.locator(".access-form");
  await form.waitFor({ state: "visible" });
  await form.locator("input[type='email']").fill(email!);
  await form.locator("input[type='password']").fill(password!);
  await form.locator("button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

async function openPanel(page: Page) {
  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
  const panel = page.locator("[data-report-templates-v12]");
  await expect(panel).toBeVisible();
  return panel;
}

test("G06 an offline report request survives a failure and a reload and is made once", async ({ page, context }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS) && testInfo.project.name !== "tablet-field", "Desktop and tablet.");
  test.setTimeout(240_000);
  await signIn(page);
  let panel = await openPanel(page);
  await panel.locator("[data-report-type]").selectOption("weekly");
  await panel.getByLabel("From").fill("2026-11-16");
  await panel.getByLabel("Through").fill("2026-11-22");

  // Offline: the request waits on the device.
  await context.setOffline(true);
  await panel.locator("[data-report-pdf]").click();
  await expect(panel.getByText("The report is made as soon as there is a connection").first()).toBeVisible();
  await expect(panel.locator("[data-report-queue]")).toHaveAttribute("data-report-queue", "1");
  const queued = await page.evaluate(() => Object.entries(localStorage).filter(([name]) => name.startsWith("codeco.report-v12.queue.v2:")).map(([name, value]) => ({ name, items: JSON.parse(value) })));
  expect(queued).toHaveLength(1);
  const idempotencyKey: string = queued[0].items[0].body.idempotencyKey;
  expect(queued[0].items[0].body.background).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("01-queued-offline.png") });

  // Back online, but the report endpoint fails: the request stays, with the reason.
  await page.route("**/api/reports/v12", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "The PDF service is not available right now; try again in a moment." }) }));
  await context.setOffline(false);
  await expect(panel.locator("[data-report-queued] small")).toContainText("not available", { timeout: 30_000 });

  // A reload keeps the request (same account and project).
  await page.reload();
  await expect(page.locator(".sidebar, .mobile-bottom-nav").filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
  panel = await openPanel(page);
  await expect(panel.locator("[data-report-queue]")).toHaveAttribute("data-report-queue", "1", { timeout: 30_000 });

  // The service is back: "Try again now" makes the job and hands over the real file.
  await page.unroute("**/api/reports/v12");
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), panel.locator("[data-report-queue-retry]").click()]);
  expect(download.suggestedFilename()).toMatch(/Weekly-Progress_2026-W47.*\.pdf$/);
  await expect(panel.locator("[data-report-queue]")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("02-queue-done.png") });

  // One job for the request, done, under this account.
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const jobs = await client.from("report_generation_jobs").select("id,status,user_id").eq("idempotency_key", idempotencyKey);
  if (jobs.error) throw jobs.error;
  expect(jobs.data).toHaveLength(1);
  expect(jobs.data[0]).toMatchObject({ status: "done", user_id: signedIn.data.user!.id });
  // A reload afterwards does not run it again.
  await page.reload();
  await expect(page.locator("[data-report-queue]")).toHaveCount(0);
  const again = await client.from("report_generation_jobs").select("id", { count: "exact", head: true }).eq("idempotency_key", idempotencyKey);
  expect(again.count).toBe(1);
});
