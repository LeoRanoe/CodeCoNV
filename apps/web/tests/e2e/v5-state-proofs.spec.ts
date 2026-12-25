import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";
import { openModule, openReportChoices } from "./section-nav";

/**
 * Browser proof of three checklist points that were only proven in unit and database tests:
 *  - WC-VIS09: Works Completed in each Completion / inspection status of Excel v5.0 (Awaiting Inspection, Accepted,
 *    Rejected, Not Applicable): what each state asks (reference, linked NCR, outstanding work) and a sign-off by
 *    Supervision only.
 *  - LL-VIS09: a Lesson Learned submitted by its author appears in the Lessons Learned Form Log and in a report filtered
 *    to Lessons Learned.
 *  - INC-VIS09: injury data of an HSE Incident is seen by an authorised Supervision user, and not by a project reader
 *    without HSE management: not when reopening, not in the Form Log, not in its CSV export.
 * Local fixtures only; the reader account is created on the local stack by this spec.
 */
const supervisor = { email: process.env.CODECO_E2E_EMAIL, password: process.env.CODECO_E2E_PASSWORD };
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const secret = process.env.CODECO_E2E_SECRET_KEY;
const captureDir = process.env.CODECO_E2E_CAPTURE_DIR;
// Derived from the local service key, never written in the repository.
const reader = { email: "project-reader-a@codeco.test", password: `Rx-${createHash("sha256").update(`${secret ?? ""}:project-reader-a`).digest("base64url").slice(0, 28)}!1`, name: "Rita Reader" };

test.skip(!supervisor.email || !supervisor.password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

async function api(account: { email?: string; password?: string }): Promise<SupabaseClient> {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email: account.email!, password: account.password! });
  if (result.error) throw new Error(`sign in failed: ${result.error.message}`);
  return client;
}

async function signIn(page: Page, account: { email?: string; password?: string }) {
  await page.goto("/supervisie");
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-contractor", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-client", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  await page.locator(".access-form, .project-selection-grid").first().waitFor({ state: "visible" });
  const form = page.locator(".access-form");
  if (await form.isVisible().catch(() => false)) {
    await form.locator("input[type='email']").fill(account.email!);
    await form.locator("input[type='password']").fill(account.password!);
    await form.locator("button[type='submit']").click();
  }
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

async function openTile(page: Page, id: string) {
  await openModule(page, "Workspace");
  await page.locator(`[data-workspace-destination='${id}']`).click();
}

/** A section of a screen: a tab, or behind the section menu button on a narrow screen. */
async function openSection(page: Page, name: RegExp) {
  await page.locator("#main-content").locator("[role='tablist'], button[aria-haspopup='true']").first().waitFor({ timeout: 60_000 });
  const tab = page.getByRole("tab", { name }).first();
  if (!(await tab.isVisible().catch(() => false))) await page.locator("#main-content button[aria-haspopup='true']").first().click();
  await page.getByRole("tab", { name }).first().click();
}

async function openFormLog(page: Page, tab: RegExp) {
  await openModule(page, "Records & Photos");
  await openSection(page, /^Form Logs$/);
  const tabs = page.locator("[data-form-logs] .form-log-types");
  await expect(tabs).toBeVisible({ timeout: 30_000 });
  // Forms without records stand behind one button.
  const showAll = page.locator("[data-form-logs-show-all]");
  if (await showAll.count()) await showAll.click();
  await tabs.getByRole("tab", { name: tab }).first().click();
  return page.locator("[data-form-logs]");
}

async function capture(page: Page, name: string, testInfo: { outputPath: (name: string) => string }) {
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
  if (captureDir) await page.screenshot({ path: path.join(captureDir, `${name}.png`), fullPage: true });
}

test("WC-VIS09: Works Completed asks what each inspection status needs and is signed by Supervision only", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough; the captures cover the widths.");
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await signIn(page, supervisor);
  await openTile(page, "works-completed");
  const form = page.locator("[data-sheet-form='works_completed']");
  await expect(form).toBeVisible();
  const status = form.locator("[data-spec-field='inspection_status']");
  const shown = (key: string) => form.locator(`[data-spec-field='${key}']`);
  const states: Array<{ value: string; file: string; reference: boolean; ncr: boolean; outstanding: boolean }> = [
    { value: "Completed - Awaiting Inspection", file: "03-works-completed-awaiting-1366x768", reference: false, ncr: false, outstanding: true },
    { value: "Inspected - Accepted", file: "03-works-completed-accepted-1366x768", reference: true, ncr: false, outstanding: false },
    { value: "Inspected - Rejected", file: "03-works-completed-rejected-1366x768", reference: true, ncr: true, outstanding: true },
    { value: "Not Applicable", file: "03-works-completed-not-applicable-1366x768", reference: false, ncr: false, outstanding: true },
  ];
  for (const state of states) {
    await status.getByRole("radio", { name: state.value, exact: true }).check();
    await expect(status.getByRole("radio", { name: state.value, exact: true })).toBeChecked();
    await expect(shown("inspection_reference"), `${state.value}: inspection reference`).toHaveCount(state.reference ? 1 : 0);
    await expect(shown("ncr_reference"), `${state.value}: linked NCR`).toHaveCount(state.ncr ? 1 : 0);
    await expect(shown("outstanding"), `${state.value}: outstanding work`).toHaveCount(state.outstanding ? 1 : 0);
    // Rejected work names its NCR / issue (required); completed is not the same as accepted.
    if (state.ncr) await expect(shown("ncr_reference")).toContainText("*");
    await status.scrollIntoViewIfNeeded();
    await capture(page, state.file, testInfo);
  }
  // Key decision 2 of the package: no contractor signature on Works Completed.
  const signatures = page.locator("main .record-signatures");
  await expect(signatures).toContainText("Recording supervisor");
  await expect(signatures.locator("[data-signature-party]")).toHaveCount(0);
});

test("LL-VIS09: a submitted Lesson Learned is in the Lessons Learned Form Log and in a report filtered to it", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough.");
  test.setTimeout(240_000);
  await signIn(page, supervisor);
  await openTile(page, "lessons-learned");
  const form = page.locator("[data-sheet-form='lessons_learned']");
  await expect(form).toBeVisible();
  const title = `Lesson ${Date.now().toString(36)}`;
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  await page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last().click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });

  // Final on submission by its author (LESSON-REVIEW-SUPERVISION): no review step waits.
  const supervisorApi = await api(supervisor);
  const entry = await supervisorApi.from("project_register_entries").select("id,entry_number").eq("title", title).single();
  if (entry.error) throw entry.error;
  expect(entry.data.entry_number).toMatch(/-LL-\d{4}-\d{4}$/);

  const log = await openFormLog(page, /Lessons Learned/);
  await expect(log.locator(".form-log-table")).toContainText(title, { timeout: 30_000 });
  await capture(page, "13-lessons-learned-form-log-1366x768", testInfo);

  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
  const card = page.locator(".period-report-card");
  await expect(card).toBeVisible();
  for (const box of await card.getByRole("checkbox").all()) if (await box.isChecked()) await box.uncheck();
  await card.getByRole("checkbox", { name: "Lessons learned", exact: true }).check();
  await page.locator("[data-report-preview]").getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("region", { name: "Report preview" });
  await expect(preview).toContainText(title, { timeout: 30_000 });
  await capture(page, "13-lessons-learned-report-filter-1366x768", testInfo);
});

test("INC-VIS09: injury data is seen by HSE management only, also when reopened, in the Form Log and its export", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough.");
  test.skip(!url || !key || !secret, "The local Supabase keys are required to create the reader account.");
  test.setTimeout(300_000);
  const stamp = Date.now().toString(36).toUpperCase();
  const title = `Incident restricted ${stamp}`;
  await signIn(page, supervisor);
  await openTile(page, "hse-incident");
  const form = page.locator("[data-sheet-form='hse_incident']");
  await expect(form).toBeVisible();
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await form.locator("[data-sheet-slot='description'] textarea").fill(`Worker cut his hand on rebar ${stamp}.`);
  await form.locator("[data-spec-field='incident_type'] .choice-tile", { hasText: "Injury / Illness" }).click();
  await form.locator("[data-spec-field='injury_classification'] .choice-tile", { hasText: "Lost Time" }).click();
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  await page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last().click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });

  // The authorised Supervision user reopens it with the injury.
  const supervisorApi = await api(supervisor);
  const stored = await supervisorApi.from("hse_events").select("id,event_number").eq("title", title).single();
  if (stored.error) throw stored.error;
  const sensitive = await supervisorApi.from("hse_event_sensitive").select("data").eq("event_id", stored.data.id).single();
  if (sensitive.error) throw sensitive.error;
  expect(JSON.stringify(sensitive.data.data)).toContain("Lost Time");
  let log = await openFormLog(page, /HSE Incident/);
  const row = log.locator(".form-log-table tr", { hasText: stored.data.event_number });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await row.locator("button.text-link").first().click();
  // The record opens in its record view, with the restricted injury facts for HSE management.
  const reopened = page.getByRole("dialog").last();
  await expect(reopened).toContainText(stored.data.event_number, { timeout: 30_000 });
  await expect(reopened).toContainText("Injury classification");
  await expect(reopened).toContainText("Lost Time");
  await expect(reopened).toContainText("People involved / affected");
  await capture(page, "14-hse-incident-reopened-hse-manager-1366x768", testInfo);
  await page.keyboard.press("Escape");

  // A project reader without HSE management (the internal Client role: hse.read, not hse.manage).
  const project = await supervisorApi.from("projects").select("id,organization_id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const admin = createClient(url!, secret!, { auth: { persistSession: false, autoRefreshToken: false } });
  const listed = await admin.auth.admin.listUsers({ perPage: 200 });
  let id = listed.data.users.find((user) => user.email === reader.email)?.id;
  if (!id) {
    const created = await admin.auth.admin.createUser({ email: reader.email, password: reader.password, email_confirm: true, user_metadata: { display_name: reader.name } });
    if (created.error) throw created.error;
    id = created.data.user.id;
  } else {
    const updated = await admin.auth.admin.updateUserById(id, { password: reader.password });
    if (updated.error) throw updated.error;
  }
  const provisioned = await supervisorApi.rpc("provision_internal_user", { p_organization_id: project.data.organization_id, p_user_id: id, p_display_name: reader.name, p_role_code: "client", p_project_id: project.data.id });
  if (provisioned.error && !/already/i.test(provisioned.error.message)) throw provisioned.error;
  const readerApi = await api(reader);
  const hidden = await readerApi.from("hse_event_sensitive").select("event_id").eq("event_id", stored.data.id);
  expect(hidden.data ?? []).toHaveLength(0);

  await page.context().clearCookies();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await signIn(page, reader);
  log = await openFormLog(page, /HSE Incident/);
  const readerRow = log.locator(".form-log-table tr", { hasText: stored.data.event_number });
  await expect(readerRow).toBeVisible({ timeout: 30_000 });
  await expect(log.locator(".form-log-table")).not.toContainText("Lost Time");
  // The downloads of a log stand under "More actions" since release 9.
  await log.getByRole("button", { name: "More actions" }).click();
  const [csv] = await Promise.all([page.waitForEvent("download"), log.getByRole("button", { name: "CSV", exact: true }).click()]);
  const exported = await readFile((await csv.path())!, "utf8");
  expect(exported).toContain(stored.data.event_number);
  expect(exported).not.toContain("Lost Time");
  await capture(page, "14-hse-incident-form-log-reader-1366x768", testInfo);
  await readerRow.locator("button.text-link").first().click();
  const readerView = page.getByRole("dialog").last();
  await expect(readerView).toContainText(stored.data.event_number, { timeout: 30_000 });
  await expect(readerView).toContainText("Incident type");
  await expect(readerView).not.toContainText("Injury classification");
  await expect(readerView).not.toContainText("People involved / affected");
  await expect(readerView).not.toContainText("Witnesses");
  await expect(readerView).not.toContainText("Lost Time");
  await capture(page, "14-hse-incident-reopened-reader-1366x768", testInfo);
});

test("EIND-03: every form's Form Log opens, lists the saved records of its form and exports them", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough.");
  test.setTimeout(240_000);
  await signIn(page, supervisor);
  const log = await openFormLog(page, /^Photos/);
  const tabs = log.locator(".form-log-types [role='tab']");
  // Word §3 / Excel "Form Logs": one log per form, 15 in all.
  await expect(tabs).toHaveCount(15);
  const names = (await tabs.allInnerTexts()).map((name) => name.replace(/\d+\s*$/, "").trim());
  for (const [index, name] of names.entries()) {
    await tabs.nth(index).click();
    await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true");
    const count = Number((await tabs.nth(index).locator("span").innerText()).trim() || "0");
    const rows = log.locator(".form-log-table tbody tr");
    const more = log.getByRole("button", { name: "More actions" });
    if (await more.getAttribute("aria-expanded") !== "true") await more.click();
    const csvButton = log.getByRole("button", { name: "CSV", exact: true });
    if (count === 0) {
      await expect(csvButton, `${name}: nothing to export`).toBeDisabled();
      continue;
    }
    await expect(rows.first(), `${name}: lists its records`).toBeVisible();
    const first = (await rows.first().locator("td").first().innerText()).trim();
    const [csv] = await Promise.all([page.waitForEvent("download"), csvButton.click()]);
    const exported = await readFile((await csv.path())!, "utf8");
    expect(exported.split(/\r?\n/).filter(Boolean).length, `${name}: header and rows`).toBeGreaterThan(1);
    expect(exported, `${name}: the export holds the listed record`).toContain(first.split("\n")[0]);
  }
  // At least one log held records and was exported (in the delivery gate this runs after the specs that save every form).
  const filled = await Promise.all(names.map(async (_, index) => Number((await tabs.nth(index).locator("span").innerText()).trim() || "0")));
  testInfo.annotations.push({ type: "logs with records", description: String(filled.filter((count) => count > 0).length) });
  expect(filled.filter((count) => count > 0).length).toBeGreaterThanOrEqual(1);
  await capture(page, "form-logs-1366x768", testInfo);
});
