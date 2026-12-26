import { expect, test } from "@playwright/test";
import { email, ownProject, password, signIn } from "./audit-a-helpers";
import { openModule } from "./section-nav";

/**
 * Client feedback of 01-11-2026 and 19-11-2026: "Works completed" is what was finished today.
 * The plan for tomorrow, what is still running, QC, advice, HSE, workforce, delay and the
 * signature are left out of this form, also on the first entry of the day.
 */
test.skip(!email || !password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

test("Works completed asks what was finished, nothing else", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "desktop route");
  // A project of its own: an approved day may not be changed, and another spec approves today in the shared project.
  const project = await ownProject(2);
  await signIn(page, project.name);
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='works-completed']").click();
  // The tile opens the workbook activity record (20-11-2026); the day log is one tap away.
  await page.getByRole("button", { name: "Day log for the whole day" }).click();

  const form = page.locator(".daily-log-form");
  await expect(form.getByLabel("Work completed today")).toBeVisible();
  for (const absent of ["What happens tomorrow", "What is in progress, and where?", "Advice recorded for the contractor", "Delay cause"]) {
    await expect(form.getByLabel(absent)).toHaveCount(0);
  }
  await expect(form.getByRole("button", { name: "Start the workday" })).toHaveCount(0);
  await expect(form.getByText("Sign this day")).toHaveCount(0);

  await form.getByLabel("All buildings").check();
  await form.getByLabel("Work completed today").fill("Formwork of axis A to C");
  await form.getByRole("button", { name: "Save daily log" }).click();
  await expect(page.getByText(/Saved in today's day log/)).toBeVisible();
  await expect(form.locator(".record-form-validation")).toHaveCount(0);
});
