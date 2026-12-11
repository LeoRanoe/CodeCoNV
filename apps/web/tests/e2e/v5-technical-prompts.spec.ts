import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";
import { openModule } from "./section-nav";

/**
 * Excel v5.0 `Technical Prompts` (Works Ongoing field 16), mockup 02 "Technical details · Only shown for the selected
 * activity": the activity's own fields with their controls and units; the sheet's Yes rows are required; the Result of
 * Compaction & Testing is calculated ("Pass if achieved ≥ required") and stored with the record. An activity the sheet
 * does not list asks no technical field.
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

test("Works ongoing asks the activity's technical fields, calculates the Result and stores it", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough for the rule.");
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  await signIn(page);
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='works-ongoing']").click();
  const form = page.locator("[data-sheet-form='works_ongoing']");
  await expect(form).toBeVisible();
  await form.locator("[data-spec-field='discipline'] select").selectOption("Earthworks & Ground Improvement");

  // An activity the sheet does not list: no technical field, and none of the developer's guidance as a question.
  await form.locator("[data-spec-field='activity'] select").selectOption("Topsoil Stripping");
  await expect(form.locator("[data-spec-rows='activity_answers']")).toHaveCount(0);
  await expect(form.getByText("Do not force irrelevant technical fields")).toHaveCount(0);

  await form.locator("[data-spec-field='activity'] select").selectOption("Compaction & Testing");
  const answer = (label: string) => form.locator(`[data-spec-field='activity_answers.${label}']`);
  await expect(answer("Test type").locator("select")).toBeVisible();
  await expect(answer("Required compaction")).toContainText("% MDD");
  await expect(answer("Result")).toContainText("—");
  await answer("Test type").locator("select").selectOption("Sand cone");
  await answer("Required compaction").locator("input").fill("95");
  await answer("Achieved compaction").locator("input").fill("93");
  await expect(answer("Result").locator("strong")).toHaveText("Fail");
  await answer("Achieved compaction").locator("input").fill("97");
  await expect(answer("Result").locator("strong")).toHaveText("Pass");

  const title = `Compaction ${stamp}`;
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  await page.screenshot({ path: testInfo.outputPath("02-works-ongoing-technical.png"), fullPage: true });
  await page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last().click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });

  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const stored = await client.from("project_register_entries").select("details").eq("title", title).single();
  if (stored.error) throw stored.error;
  const answers = (stored.data.details as { spec: { activity_answers: Array<{ step: string; answer: string }> } }).spec.activity_answers;
  expect(answers).toEqual(expect.arrayContaining([
    { step: "Test type", answer: "Sand cone" },
    { step: "Required compaction", answer: "95" },
    { step: "Achieved compaction", answer: "97" },
    { step: "Result", answer: "Pass" },
  ]));
});
