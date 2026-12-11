import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";
import { openModule } from "./section-nav";

/**
 * V5-02 · Excel `Workforce` rows 3, 4-8.1 and START HERE row 29, mockup 04: the day's count is a table of discipline,
 * contractor and number; the total adds the rows; after submitting, the auto bar shows the day's WF Record ID.
 * V5-08 · Excel `HSE Incident Registration` row 21 and `Risk & Severity Scales` rows 21-26, mockup 14: the severity is the
 * incident's own Level 1-5 scale, suggested from the injury classification until the user corrects it; the record is
 * numbered INC.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key)) {
  throw new Error("The fixture account and the local Supabase keys are required for the release gate.");
}
test.skip(!email || !password || !url || !key, "The fixture account and the local Supabase keys are required.");

async function signIn(page: Page) {
  await page.goto("/supervisie");
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-contractor", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-client", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  await page.locator(".access-form, .project-selection-grid").first().waitFor({ state: "visible" });
  const form = page.locator(".access-form");
  if (await form.isVisible().catch(() => false)) {
    await form.locator("input[type='email']").fill(email!);
    await form.locator("input[type='password']").fill(password!);
    await form.locator("button[type='submit']").click();
  }
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

const openTile = async (page: Page, tile: string) => {
  await openModule(page, "Workspace");
  await page.locator(`[data-workspace-destination='${tile}']`).click();
};

const firstOption = async (select: ReturnType<Page["locator"]>) => {
  const values = await select.locator("option").evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value).filter(Boolean));
  await select.selectOption(values[0]);
};

test("Workforce: discipline, contractor and number rows, a total, and the WF Record ID after submitting", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough for the counting rule.");
  test.setTimeout(180_000);
  await signIn(page);
  await openTile(page, "workforce");
  const workforce = page.locator(".workforce-form");
  await expect(workforce).toBeVisible();
  await expect(workforce.locator("[data-auto-bar-item='record-id']")).toContainText("Record ID");
  const rows = workforce.locator(".workforce-table .workforce-row");
  const before = await rows.count();
  for (const count of ["3", "4"]) {
    await workforce.getByRole("button", { name: "Add row", exact: true }).click();
    const row = rows.last();
    await firstOption(row.locator("select").first());
    await firstOption(row.locator("select").nth(1));
    await row.locator("input[type='number']").fill(count);
  }
  await expect(rows).toHaveCount(before + 2);
  const counted = await rows.locator("input[type='number']").evaluateAll((inputs) => inputs.reduce((sum, input) => sum + (Number((input as HTMLInputElement).value) || 0), 0));
  // Row 8.1: the total is the sum of the rows (of every building).
  const total = Number(await workforce.locator(".workforce-total strong").textContent());
  expect(total).toBeGreaterThanOrEqual(counted);
  await workforce.getByRole("button", { name: /Sign, submit & notify/ }).click();
  await finishSigning(page, { skip: false });
  // START HERE row 29: the day's Workforce record has <PROJECT>-WF-<YYYY>-<NNNN>.
  await expect(workforce.locator("[data-auto-bar-item='record-id']")).toContainText(/-WF-\d{4}-\d{4}/, { timeout: 30_000 });
  await page.screenshot({ path: testInfo.outputPath("04-workforce-submitted.png"), fullPage: true });
});

test("HSE Incident: Level 1-5 suggested from the injury and kept when corrected; numbered INC", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough for the rule.");
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36).toUpperCase();
  await signIn(page);
  // An HSE observation in progress (its draft is autosaved) does not take over the HSE Incident tile.
  await openTile(page, "hse");
  const observation = page.locator("[data-sheet-form='hse']");
  await expect(observation).toBeVisible();
  await observation.locator("[data-sheet-slot='title'] input").fill(`Observation draft ${stamp}`);
  await page.waitForTimeout(1500);
  await openTile(page, "hse-incident");
  const form = page.locator("[data-sheet-form='hse_incident']");
  await expect(form).toBeVisible();
  await expect(form.locator("[data-sheet-slot='title'] input")).not.toHaveValue(`Observation draft ${stamp}`);
  // And the observation keeps its own draft.
  await openTile(page, "hse");
  await expect(page.locator("[data-sheet-form='hse'] [data-sheet-slot='title'] input")).toHaveValue(`Observation draft ${stamp}`);
  await openTile(page, "hse-incident");
  await expect(form).toBeVisible();
  const title = `Incident ${stamp}`;
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await form.locator("[data-sheet-slot='description'] textarea").fill(`Worker slipped on wet formwork ${stamp}.`);
  await form.locator("[data-spec-field='incident_type'] .choice-tile", { hasText: "Injury / Illness" }).click();
  const severity = form.locator("[data-spec-field='incident_severity']");
  // Risk & Severity Scales rows 22-26: the incident's own scale, not the observation's.
  await expect(severity.locator(".choice-tile")).toHaveText(["Level 1 - Minor", "Level 2 - Moderate", "Level 3 - Serious", "Level 4 - Major", "Level 5 - Critical"]);
  const injury = form.locator("[data-spec-field='injury_classification']");
  await injury.locator(".choice-tile", { hasText: "Lost Time" }).click();
  await expect(severity.locator(".choice-tile.is-chosen")).toHaveText("Level 3 - Serious");
  // The user corrects it; a later change of the classification keeps the correction.
  await severity.locator(".choice-tile", { hasText: "Level 4 - Major" }).click();
  await injury.locator(".choice-tile", { hasText: "Medical Treatment" }).click();
  await expect(severity.locator(".choice-tile.is-chosen")).toHaveText("Level 4 - Major");
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  await expect(severity.locator(".choice-tile.is-chosen")).toHaveText("Level 4 - Major");
  await page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last().click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });

  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const stored = await client.from("hse_events").select("event_number,spec").eq("title", title).single();
  if (stored.error) throw stored.error;
  expect(stored.data.event_number).toMatch(/-INC-\d{4}-\d{4}$/);
  expect((stored.data.spec as Record<string, string>).incident_severity).toBe("Level 4 - Major");
});
