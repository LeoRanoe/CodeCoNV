import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";
import { openModule } from "./section-nav";

/**
 * A photo that cannot be stored on the device (storage full) must not cost a second record: the first save already made
 * the record, so saving again adds the photo to it. Runs against the local fixture stack.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
test.skip(!email || !password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");
test.describe.configure({ mode: "parallel" });

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function signIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    localStorage.setItem("codeco-language-choice", "en");
    // The first photo that is written to the device fails, as it does on a full phone.
    const put = IDBObjectStore.prototype.put;
    let failed = false;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
      if (this.name === "uploads" && !failed) { failed = true; throw new DOMException("The device is full.", "QuotaExceededError"); }
      return put.apply(this, args);
    } as typeof put;
  });
  await page.goto("/supervisie");
  await page.locator(".access-form input[type='email']").fill(email!);
  await page.locator(".access-form input[type='password']").fill(password!);
  await page.locator(".access-form button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

for (const { tile, form: sheet } of [{ tile: "issues", form: "issue" }, { tile: "hse", form: "hse" }, { tile: "works-ongoing", form: "works_ongoing" }]) {
  test(`${sheet}: a photo that could not be stored does not make a second record`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-office", "Saving is the same at every size.");
    await signIn(page);
    await openModule(page, "Workspace");
    await page.locator(`[data-workspace-destination='${tile}']`).click();
    const form = page.locator(`[data-sheet-form='${sheet}']`);
    await expect(form).toBeVisible();
    const title = form.locator("[data-sheet-slot='title'] input");
    if (await title.count()) await title.fill(`Photo failure ${sheet.replaceAll("_", " ")} ${Date.now().toString(36)}`);
    const description = form.locator("[data-sheet-slot='description'] textarea");
    if (await description.count()) await description.fill("The photo cannot be stored on the device.");
    const responsible = form.locator("[data-sheet-slot='responsible']");
    if (await responsible.count()) await responsible.locator("input").last().fill("E2E Contractor");
    await fillSpecFields(page.locator("main"));
    await fillSpecFields(page.locator("main"));
    await page.locator("main input[type='file'][accept*='image']").first().setInputFiles({ name: "site.png", mimeType: "image/png", buffer: png });

    const created: string[] = [];
    page.on("response", (response) => { const call = /rpc\/(create_project_(?:finding|hse_event|register_entry))/.exec(response.url()); if (call && response.ok()) created.push(call[1]); });
    const save = page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last();
    await save.click();
    await finishSigning(page);
    await expect(page.locator(".operation-alert.error")).toContainText("The record is saved, its photos are not");
    expect(created).toHaveLength(1);

    await page.locator("main").getByRole("button", { name: /^(Sign, submit & notify|Save changes|Save)$/ }).last().click();
    // The message of the first try is still there, so wait for the signing window itself.
    await page.locator(".signature-modal").waitFor({ timeout: 6_000 }).catch(() => undefined);
    await finishSigning(page);
    await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });
    expect(created, "the second save goes to the record that is already there").toHaveLength(1);
  });
}
