import { openModule } from "./section-nav";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";

/**
 * What the owner ran into on 24-12-2026: a figure that opened an empty form, a saved record that a
 * phone could not show, a "Save draft" without an answer and no sign that the connection was gone.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const supabaseUrl = process.env.CODECO_E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
const publishableKey = process.env.CODECO_E2E_PUBLISHABLE_KEY;

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password)) {
  throw new Error("CODECO_E2E_EMAIL and CODECO_E2E_PASSWORD are required for the release gate.");
}
test.skip(!email || !password || !publishableKey, "A fixture account and the local Supabase keys are required.");
test.skip(!["127.0.0.1", "localhost"].includes(new URL(supabaseUrl).hostname), "Seeds data: local Supabase only.");

async function createIssue(title: string) {
  const client = createClient(supabaseUrl, publishableKey!, { auth: { persistSession: false } });
  expect((await client.auth.signInWithPassword({ email: email!, password: password! })).error).toBeNull();
  const project = (await client.from("projects").select("id").eq("name", projectName).single()).data;
  const building = (await client.from("buildings").select("id").eq("project_id", project!.id).limit(1).single()).data;
  const created = await client.rpc("create_project_finding", {
    p_project_id: project!.id, p_building_id: building!.id, p_day_report_id: null, p_inspection_id: null,
    p_inspection_response_id: null, p_finding_type: "deficiency", p_title: title, p_description: "First tap fixture.",
    p_severity: "medium", p_responsible_party_id: null, p_assigned_user_id: null,
    p_idempotency_key: `finding:${title}`, p_issue_management: { issue_type: "quality", disposition: "to_be_corrected" },
  });
  expect(created.error).toBeNull();
}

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

test("a figure on the overview opens the records it counts", async ({ page }) => {
  // The "Still open" tile is only drawn when the project has follow-up.
  await createIssue(`Counted ${Date.now()}`);
  await signIn(page);
  await page.locator(".overview-metric", { hasText: "Quality issues" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Issues" })).toBeVisible();
  await expect(page.locator("main .operation-form")).toHaveCount(0);

  // The tile in the Workspace is for recording something: it still opens the form.
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='issues']").first().click();
  await expect(page.locator("main .operation-form").first()).toBeVisible();

  await openModule(page, "Overview");
  const card = page.locator(".overview-metric", { hasText: "Open follow-up" });
  await expect(card.locator("strong")).toHaveText(/^\d+$/, { timeout: 20_000 });
  const counted = await card.locator("strong").innerText();
  await card.click();
  await expect(page.locator(".action-center-summary button", { hasText: "Still open" }).locator("strong")).toHaveText(counted);
});

test("Save draft answers on the spot, and a lost connection is said in words", async ({ page, context }) => {
  await signIn(page);
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='issues']").first().click();
  await page.locator("main .operation-form textarea").first().fill("Crack beside the stair");
  const save = page.locator(".record-form-actions").getByRole("button", { name: "Save draft" });
  await save.click();
  const answer = page.getByText("Your draft is saved.");
  await expect(answer).toBeVisible();
  await expect(answer).toBeInViewport();

  await context.setOffline(true);
  await expect(page.locator(".storage-state.offline")).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) <= 1024) await expect(page.locator(".connection-strip")).toContainText("No connection");
  await context.setOffline(false);
  await expect(page.locator(".storage-state.offline")).toHaveCount(0);
  await expect(page.locator(".connection-strip")).toHaveCount(0);
});

test("a saved record fits the screen and its buttons stay in view", async ({ page }) => {
  const title = `First tap ${Date.now()}`;
  await createIssue(title);
  await signIn(page);
  await page.locator(".overview-metric", { hasText: "Quality issues" }).click();
  await page.locator("article", { hasText: title }).getByRole("button", { name: /^View/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Record details" });
  await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
  const widths = await dialog.evaluate((element) => ({ dialog: element.clientWidth, title: element.querySelector("h2")!.parentElement!.clientWidth, over: element.scrollWidth - element.clientWidth }));
  expect(widths.title).toBeGreaterThan(widths.dialog * 0.55);
  expect(widths.over).toBeLessThanOrEqual(0);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
});
