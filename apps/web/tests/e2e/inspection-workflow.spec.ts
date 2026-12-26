import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";
import { openModule, openSavedRecords } from "./section-nav";

/**
 * An inspection from start to signed completion, the way a supervisor really works it:
 * a failed point is recorded, "Approve section" never overwrites that exception, leaving for the
 * NCR form keeps the answers, the checklist is resumed, signed under the account's own name and
 * completed, and the signature is still there after a reload.
 *
 * Runs against the local fixture stack (tests/e2e/seed-local-fixtures.mjs).
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password)) {
  throw new Error("CODECO_E2E_EMAIL and CODECO_E2E_PASSWORD are required for the release gate.");
}
test.skip(!email || !password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

async function signIn(page: Page) {
  await page.goto("/supervisie");
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-contractor", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-client", "yes");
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

async function openInspections(page: Page) {
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination=inspections]").click();
}

test("inspection: failed point, approve section, NCR detour, resume, sign and complete", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The workflow is the same on every viewport.");
  test.setTimeout(240_000);
  await signIn(page);
  await openInspections(page);
  // Mockup 09: type, category and discipline are asked before the checklist starts (Excel Inspections 7-9).
  const start = page.getByRole("button", { name: "Start checklist" });
  await expect(start).toBeDisabled();
  await fillSpecFields(page.locator(".inspection-form [data-sheet-section='1']").locator(".."));
  await expect(start).toBeEnabled();
  await start.click();
  const questions = page.locator(".checklist-question");
  await expect(questions.first()).toBeVisible();
  const code = (await page.locator(".inspection-form").first().innerText()).match(/\S+-INS-\d{4}-\d{4}/)![0];
  const total = await questions.count();

  // The generic per-point instruction is gone.
  await expect(page.getByText(/Choose Yes, No or N\/A/)).toHaveCount(0);

  // A failed point is an exception; "Approve section" must leave it alone.
  const failedPrompt = (await questions.first().locator("legend").innerText()).replace(/\s*\*$/, "");
  await questions.first().getByLabel("No", { exact: true }).check();
  await questions.first().locator(".checklist-remark").fill("Two operators without a helmet.");
  await page.locator(".checklist-section").first().getByRole("button", { name: "Approve section" }).click();
  await expect(questions.first().getByLabel("No", { exact: true })).toBeChecked();
  await expect(questions.nth(1).getByLabel("Yes", { exact: true })).toBeChecked();
  // Nothing left to approve in that section.
  await expect(page.locator(".checklist-section").first().getByRole("button", { name: "Approve section" })).toHaveCount(0);

  // Not complete: unanswered points and no signature.
  const complete = page.getByRole("button", { name: "Sign, submit & notify" });
  await expect(complete).toBeDisabled();

  // Raising an NCR keeps the answers: the NCR form opens with the failed point in it.
  await page.getByRole("button", { name: /Raise an NCR/ }).click();
  await expect(page.getByRole("heading", { name: "Non-conformance report" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("textarea").filter({ hasText: failedPrompt }).first()).toBeVisible();

  // Back to the inspection: the same checklist is resumed with the answers still there.
  await openInspections(page);
  await openSavedRecords(page);
  await page.locator(".record-row").filter({ hasText: code }).getByRole("button", { name: /Fill in checklist/ }).click();
  await expect(questions.first()).toBeVisible();
  await expect(questions.first().getByLabel("No", { exact: true })).toBeChecked();
  await expect(questions.first().locator(".checklist-remark")).toHaveValue("Two operators without a helmet.");
  await expect(questions.nth(1).getByLabel("Yes", { exact: true })).toBeChecked();

  // Answer the rest, sign under the account's own name, complete.
  for (const section of await page.locator(".checklist-section").all()) {
    const approve = section.getByRole("button", { name: "Approve section" });
    if (await approve.count()) await approve.click();
  }
  await expect(page.locator(".checklist-progress")).toContainText(`${total} / ${total}`);
  // Mockup 09 card 4: a Fail suggests "Re-inspection Required", which asks for the findings first.
  await expect(page.locator("[data-spec-field='inspection_result'] input[value='Re-inspection Required']")).toBeChecked();
  await expect(complete).toBeDisabled();
  await fillSpecFields(page.locator(".inspection-findings"));
  // Row 8 / mockup 09: the exact location ends the Location block and is required when the checklist completes.
  await page.locator("[data-location-block='active-inspection'] [data-spec-field='exact_location'] input").fill("Level 1, grid B / 2");
  // v5: nothing is signed in the form; completing opens the signing popup and the signature cannot be skipped.
  await expect(complete).toBeEnabled();
  // QA L25: completing sends the answers in one request, not one per checklist point.
  const answerRequests: string[] = [];
  page.on("request", (request) => {
    const match = request.url().match(/\/rpc\/(save_inspection_responses?)$/);
    if (match) answerRequests.push(match[1]);
  });
  await complete.click();
  await expect(page.locator(".signature-modal")).toBeVisible();
  await expect(page.locator(".signature-modal").getByRole("button", { name: "Submit without signature" })).toHaveCount(0);
  await expect(page.locator(".signature-modal input").first()).toHaveAttribute("readonly", "");
  await finishSigning(page, { skip: false });
  await expect(page.getByText("Inspection completed and signed.")).toBeVisible({ timeout: 30_000 });
  expect(answerRequests).toEqual(["save_inspection_responses"]);

  // After a reload the inspection is completed and carries the signature.
  await page.reload();
  await openInspections(page);
  await openSavedRecords(page);
  const row = page.locator("main").getByText(/signed by Supervisor Alpha/).first();
  await expect(row).toBeVisible({ timeout: 30_000 });

  // A finished inspection can still be corrected; its answers are fixed.
  await page.locator(".record-row").filter({ hasText: code }).getByRole("button", { name: "More actions" }).click();
  await page.locator(".record-row").filter({ hasText: code }).locator(".record-row-edit").click();
  // Its own status, not "In progress".
  await expect(page.locator(".inspection-form .form-auto-bar")).toContainText("Failed");
  await expect(questions.first().getByLabel("No", { exact: true })).toBeChecked();
  await expect(questions.first().getByLabel("Yes", { exact: true })).toBeDisabled();
  await complete.click();
  await expect(page.getByText("Inspection updated.")).toBeVisible({ timeout: 30_000 });
  expect(answerRequests).toEqual(["save_inspection_responses"]);

  // A2: the rejected inspection offers a re-inspection with its checklist, location and classification filled in.
  await page.locator(".record-row").filter({ hasText: /signed by Supervisor Alpha/ }).first().getByRole("button", { name: "Start re-inspection" }).click();
  await expect(start).toBeEnabled();
  await expect(page.locator("[data-spec-field='exact_location'] input").first()).toHaveValue("Level 1, grid B / 2");
  await start.click();
  await expect(questions).toHaveCount(total);
  await expect(page.locator(".checklist-progress")).not.toContainText(`${total} / ${total}`);
});
