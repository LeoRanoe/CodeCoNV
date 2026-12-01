import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { recordScreenPath } from "../../lib/reports/v12/model.mjs";

/**
 * Gecombineerde audit 28-11-2026 · G09 (Rapportsjablonen v1.2 §4 "Links in Word/PDF open the record in the app"): the
 * address a report puts behind a Record ID (recordScreenPath) survives the sign-in, lands on the record's own screen
 * with the record highlighted, and survives a reload. An account of another organisation that follows the same link is
 * told the project is not available and sees nothing of the record.
 */
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const otherEmail = process.env.CODECO_E2E_SECOND_EMAIL;
const otherPassword = process.env.CODECO_E2E_SECOND_PASSWORD;
if (process.env.CODECO_E2E_REQUIRED === "1" && !(url && key && email && password && otherEmail && otherPassword)) throw new Error("The fixture accounts and the local keys are required.");
test.skip(!url || !key || !email || !password || !otherEmail || !otherPassword, "The fixture accounts (seed-local-fixtures) are required.");

async function followSignedOut(page: Page, path: string, account: { email: string; password: string }) {
  await page.goto(path);
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  const form = page.locator(".access-form");
  await form.waitFor({ state: "visible" });
  await form.locator("input[type='email']").fill(account.email);
  await form.locator("input[type='password']").fill(account.password);
  await form.locator("button[type='submit']").click();
}

test("G09 a report's record link survives the sign-in and opens that record; another organisation gets nothing", async ({ page, browser }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS) && testInfo.project.name !== "tablet-field", "Desktop and tablet.");
  test.setTimeout(240_000);
  const api = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await api.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const project = (await api.from("projects").select("id,name").order("created_at").limit(1).single()).data!;
  const building = (await api.from("buildings").select("id").eq("project_id", project.id).order("created_at").limit(1).single()).data!;
  const title = `G09 link finding ${testInfo.project.name} ${Date.now()}`;
  const created = await api.rpc("create_project_finding", {
    p_project_id: project.id, p_building_id: building.id, p_day_report_id: null, p_inspection_id: null,
    p_inspection_response_id: null, p_finding_type: "deficiency", p_title: title, p_description: "Synthetic record for the report link test.",
    p_severity: "medium", p_responsible_party_id: null, p_assigned_user_id: null,
    p_idempotency_key: `g09:${title}`, p_issue_management: { issue_type: "quality", disposition: "to_be_corrected" },
  });
  if (created.error) throw created.error;
  const findingId = String((created.data as { id?: string })?.id ?? created.data);
  const path = recordScreenPath(project.id, { id: findingId, form: "issue" });
  expect(path).toBe(`/supervisie?project=${project.id}&nav=project&tab=findings&record=${findingId}`);

  // Signed out: the sign-in comes first, then the record itself.
  await followSignedOut(page, path, { email: email!, password: password! });
  await expect(page).toHaveURL(new RegExp(`[?&]record=${findingId}`), { timeout: 60_000 });
  // The record itself opens: its detail with the title and its Record ID.
  const detail = page.getByRole("dialog").filter({ hasText: title });
  await expect(detail).toBeVisible({ timeout: 60_000 });
  await expect(detail).toContainText(/-ISS-2026-\d{4}/);
  await page.screenshot({ path: testInfo.outputPath("01-record-opened.png") });
  // A reload keeps the record.
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`[?&]record=${findingId}`));
  await expect(page.getByRole("dialog").filter({ hasText: title })).toBeVisible({ timeout: 60_000 });

  // Another organisation's account: the project is not available and the record is not shown.
  const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: testInfo.project.use.viewport ?? undefined });
  const otherPage = await other.newPage();
  await followSignedOut(otherPage, path, { email: otherEmail!, password: otherPassword! });
  await expect(otherPage.getByText("That project is not available to this account. Choose one from the list.")).toBeVisible({ timeout: 60_000 });
  await expect(otherPage.getByText(title)).toHaveCount(0);
  await otherPage.screenshot({ path: testInfo.outputPath("02-other-organisation.png") });
  await other.close();
});
