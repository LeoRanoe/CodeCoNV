import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openModule, openSavedRecords } from "./section-nav";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";

/** Audit 2026-12-23, items 27-29, 37, 38 and 46. Runs against the local fixture stack (seed-local-fixtures.mjs). */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

test.skip(!email || !password || !url || !key, "A local fixture account is required (tests/e2e/seed-local-fixtures.mjs).");
test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "desktop-office", "The behaviour is the same at every size."); test.setTimeout(240_000); });

async function api() {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const session = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (session.error) throw session.error;
  return client;
}

async function signIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en");
  });
  await page.goto("/supervisie");
  await page.locator(".access-form input[type='email']").fill(email!);
  await page.locator(".access-form input[type='password']").fill(password!);
  await page.locator(".access-form button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

async function openTile(page: Page, destination: string) {
  await openModule(page, "Workspace");
  await page.locator(`[data-workspace-destination='${destination}']`).click();
}

async function fillRecord(page: Page, sheet: "issue" | "hse", title: string) {
  const form = page.locator(`[data-sheet-form='${sheet}']`);
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await form.locator("[data-sheet-slot='description'] textarea").fill("Written by an audit test; safe to ignore.");
  const responsible = form.locator("[data-sheet-slot='responsible'] input");
  if (await responsible.count()) await responsible.last().fill("E2E Contractor");
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
}

async function submit(page: Page) {
  await page.locator("main .record-form-actions .ui-button--primary").filter({ visible: true }).last().click();
  await finishSigning(page);
}

async function createRecord(page: Page, sheet: "issue" | "hse", title: string) {
  await openTile(page, sheet === "issue" ? "issues" : "hse");
  await fillRecord(page, sheet, title);
  await submit(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });
}

/** Opens the saved HSE record in the edit form and saves it without touching a field. */
async function reopenAndSave(page: Page, title: string) {
  await page.reload();
  await openTile(page, "hse");
  await openSavedRecords(page);
  const row = page.locator(".record-row, article").filter({ hasText: title }).last();
  await row.getByRole("button", { name: "More actions" }).click();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.locator("[data-sheet-form='hse'] [data-sheet-slot='title'] input")).toHaveValue(title);
  await submit(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });
}

async function hseRow(title: string) {
  const result = await (await api()).from("hse_events").select("title,issue_category,due_at").eq("title", title).single();
  if (result.error) throw result.error;
  return result.data;
}

test("audit 27: editing an HSE record keeps its title and category", async ({ page }) => {
  const title = `Audit 27 ${Date.now().toString(36)}`;
  await signIn(page);
  await createRecord(page, "hse", title);
  const before = await hseRow(title);
  await reopenAndSave(page, title);
  const after = await hseRow(title);
  expect(after.issue_category).toBe(before.issue_category);
});

test("audit 28: saving an edit does not move the deadline", async ({ page }) => {
  const title = `Audit 28 ${Date.now().toString(36)}`;
  await signIn(page);
  await createRecord(page, "hse", title);
  const before = await hseRow(title);
  expect(before.due_at).toBeTruthy();
  await reopenAndSave(page, title);
  expect((await hseRow(title)).due_at).toBe(before.due_at);
});

test("withdrawing a record asks for the reason in the app's own window", async ({ page }) => {
  const title = `Withdraw ${Date.now().toString(36)}`;
  await signIn(page);
  await createRecord(page, "hse", title);
  await page.reload();
  await openTile(page, "hse");
  await openSavedRecords(page);
  const row = page.locator(".record-row, article").filter({ hasText: title }).last();
  const status = async () => (await (await api()).from("hse_events").select("status").eq("title", title).single()).data?.status;
  const ask = async () => {
    const button = row.getByRole("button", { name: "Withdraw", exact: true });
    if (!(await button.isVisible())) await row.getByRole("button", { name: "More actions" }).click();
    await button.click();
  };
  const question = page.getByRole("dialog", { name: /^Withdraw .+\?$/ });
  await ask();
  await expect(question.getByRole("textbox")).toBeFocused();
  // The buttons once stuck to the edge of the window.
  const [frame, back] = await Promise.all([question.boundingBox(), question.getByRole("button", { name: "Cancel" }).boundingBox()]);
  expect(back!.x - frame!.x).toBeGreaterThan(12);
  await expect(question.getByRole("button", { name: "Withdraw", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  expect(await status()).not.toBe("cancelled");
  await ask();
  await question.getByRole("textbox").fill("Recorded twice.");
  await page.keyboard.press("Enter");
  await expect(question).toHaveCount(0);
  await expect.poll(status).toBe("cancelled");
});

function queuedUploads(page: Page) {
  return page.evaluate(() => new Promise<Array<{ recordLink?: { recordType: string } }>>((resolve, reject) => {
    const open = indexedDB.open("codeco-field-v1");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const all = open.result.transaction("uploads", "readonly").objectStore("uploads").getAll();
      all.onerror = () => reject(all.error);
      all.onsuccess = () => { open.result.close(); resolve(all.result); };
    };
  }));
}

test("audit 29: \"Save draft\" keeps the inspection photo with its own inspection", async ({ page }) => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  // Sending is blocked, so the photo stays readable in the queue.
  await page.route("**/api/storage/uploads**", (route) => route.abort());
  await signIn(page);
  await openTile(page, "inspections");
  const start = page.getByRole("button", { name: "Start checklist" });
  await fillSpecFields(page.locator(".inspection-form [data-sheet-section='1']").locator(".."));
  await start.click();
  await page.locator(".inspection-photo-capture input[type='file']").setInputFiles({ name: "evidence.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".inspection-photo-capture")).toContainText("1 photos ready");
  await page.locator(".checklist-sticky-actions").getByRole("button", { name: "Save draft" }).click();
  await expect.poll(async () => (await queuedUploads(page)).filter((upload) => upload.recordLink?.recordType === "inspection").length, { timeout: 30_000 }).toBe(1);
  // Saving closes the checklist; "New" starts the next one.
  await page.locator("main").getByRole("button", { name: "New", exact: true }).click();
  await fillSpecFields(page.locator(".inspection-form [data-sheet-section='1']").locator(".."));
  await start.click();
  await expect(page.locator(".inspection-photo-capture")).toContainText("Take or choose a photo");
});

test("audit 37: an item on the overview opens that record", async ({ page }) => {
  const title = `Audit 37 ${Date.now().toString(36)}`;
  await signIn(page);
  await createRecord(page, "issue", title);
  const finding = await (await api()).from("findings").select("id").eq("title", title).single();
  if (finding.error) throw finding.error;
  await page.reload();
  await openModule(page, "Overview");
  await page.locator(".overview-activity-panel").getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.locator(`#record-${finding.data.id}`)).toBeInViewport({ timeout: 30_000 });
});

test("audit 38: a refusal after submitting at the bottom is scrolled into view", async ({ page }) => {
  await signIn(page);
  await openTile(page, "issues");
  await fillRecord(page, "issue", `Audit 38 ${Date.now().toString(36)}`);
  await page.route("**/rest/v1/rpc/create_project_finding", (route) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "22023", message: "Refused by the audit test." }) }));
  await submit(page);
  await expect(page.locator(".operation-alert.error")).toBeInViewport({ timeout: 30_000 });
});

test("audit 46: a refused offline record can be removed from the device", async ({ page, context }) => {
  const title = `Audit 46 ${Date.now().toString(36)}`;
  await signIn(page);
  await openModule(page, "Actions");
  await expect(page.getByRole("button", { name: "New action" })).toBeVisible();
  await page.route("**/rest/v1/rpc/create_project_action", (route) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "22023", message: "Refused by the audit test." }) }));
  await context.setOffline(true);
  await page.getByRole("button", { name: "New action" }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByText("Different action", { exact: true }).click();
  await dialog.getByPlaceholder("What must demonstrably be completed?").fill(title);
  await dialog.getByLabel(/Context and acceptance criterion/).fill("Written by an audit test; safe to ignore.");
  const party = dialog.locator("select[name='ownerPartyId']");
  if (!(await party.inputValue())) await party.selectOption({ index: 1 });
  await dialog.getByRole("button", { name: "Save and assign" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The window is already open while the app sends in the background: it has to follow the refusal by itself.
  await page.locator("button.storage-state").click();
  await expect(page.getByRole("dialog").getByText(title)).toBeVisible();
  await context.setOffline(false);
  const remove = page.getByRole("button", { name: `Remove: ${title}` });
  await expect(remove).toBeVisible({ timeout: 60_000 });
  await remove.click();
  const question = page.getByRole("alertdialog", { name: `Remove "${title}" from this device?` });
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await question.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog").getByText(title)).toHaveCount(0);
});
