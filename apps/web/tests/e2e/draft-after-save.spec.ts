import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";
import { openModule, openSavedRecords } from "./section-nav";

/**
 * A new form starts empty after a record was submitted or an edit was left: what stood in it must never come back as
 * the draft of a new record, because sending that makes the record twice. Runs against the local fixture stack.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
test.skip(!email || !password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

const drafts = (page: Page) => page.evaluate(async () => {
  const names = (await indexedDB.databases()).map((item) => item.name!).filter(Boolean);
  const found: string[] = [];
  for (const name of names) {
    const database = await new Promise<IDBDatabase>((resolve, reject) => { const open = indexedDB.open(name); open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
    if (database.objectStoreNames.contains("drafts")) {
      const rows = await new Promise<Array<{ id: string }>>((resolve) => { const all = database.transaction("drafts").objectStore("drafts").getAll(); all.onsuccess = () => resolve(all.result); });
      found.push(...rows.map((row) => row.id));
    }
    database.close();
  }
  return found.filter((id) => id.includes("form:issue"));
});

test("a new issue starts empty after submitting one and after leaving an edit", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "Drafts are the same at every size.");
  test.setTimeout(180_000);
  await page.addInitScript(() => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en"); });
  await page.goto("/supervisie");
  await page.locator(".access-form input[type='email']").fill(email!);
  await page.locator(".access-form input[type='password']").fill(password!);
  await page.locator(".access-form button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  const open = async () => { await openModule(page, "Workspace"); await page.locator("[data-workspace-destination='issues']").click(); await expect(form).toBeVisible(); };
  const form = page.locator("[data-sheet-form='issue']");
  const title = form.locator("[data-sheet-slot='title'] input");
  const name = `Draft check ${Date.now().toString(36)}`;

  await open();
  // A new form suggests its own title from the building and the date.
  await expect(title).not.toHaveValue("");
  const fresh = await title.inputValue();
  const description = form.locator("[data-sheet-slot='description'] textarea");
  await expect(description).toHaveValue("");
  await title.fill(name);
  await description.fill("Submitted once.");
  const responsible = form.locator("[data-sheet-slot='responsible']");
  if (await responsible.count()) await responsible.locator("input").last().fill("E2E Contractor");
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  await page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last().click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1_000);
  expect.soft(await drafts(page), "after submitting").toEqual([]);

  await open();
  await expect.soft(title, "after submitting").toHaveValue(fresh);
  await expect.soft(description, "after submitting").toHaveValue("");
  await openSavedRecords(page);
  const row = page.locator(".record-row, article").filter({ hasText: name }).first();
  await row.getByRole("button", { name: "More actions" }).click();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(title).toHaveValue(name);
  await description.fill("Changed, then left.");
  await page.waitForTimeout(1_000);
  expect.soft(await drafts(page), "while editing").toEqual([]);
  // The approved form shows this button; an edit is no draft, so it stands there switched off.
  await expect.soft(page.locator("main").getByRole("button", { name: "Save draft" }).last()).toBeDisabled();
  await page.reload();
  await open();
  await page.waitForTimeout(1_000);
  await expect.soft(title, "after leaving the edit").toHaveValue(fresh);
  await expect.soft(description, "after leaving the edit").toHaveValue("");
  expect.soft(await drafts(page), "after leaving the edit").toEqual([]);
});

test("Save draft in Workforce says that the draft was saved", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "Drafts are the same at every size.");
  await page.addInitScript(() => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en"); });
  await page.goto("/supervisie");
  await page.locator(".access-form input[type='email']").fill(email!);
  await page.locator(".access-form input[type='password']").fill(password!);
  await page.locator(".access-form button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='workforce']").click();
  const bar = page.locator(".workforce-form .record-form-actions");
  await expect(bar).not.toContainText("Draft saved");
  await bar.getByRole("button", { name: "Save draft" }).click();
  await expect(bar).toContainText(/Draft saved on this device \d\d:\d\d/);
});
