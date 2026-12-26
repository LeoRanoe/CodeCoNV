import { expect, test } from "@playwright/test";
import { email, ownProject, password, signIn } from "./audit-a-helpers";
import { openModule } from "./section-nav";

/**
 * Client feedback of 30-10-2026 13:31-13:32: "Works ongoing" is one input box plus ticking where
 * it takes place - only point 1, and from it only "What is in progress, and where?". The form
 * must not ask for the rest of the day (weather, work completed, plan for tomorrow, QC, HSE,
 * workforce, delay, photos, signature), also not on the first entry of the day.
 */
test.skip(!email || !password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

test("Works ongoing is one text box and the buildings it happens in", async ({ page }, testInfo) => {
  // The sidebar route is the desktop one; the form is the same on every width.
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "desktop route");
  // A project of its own: an approved day may not be changed, and another spec approves today in the shared project.
  const project = await ownProject(2);
  await signIn(page, project.name);
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='works-ongoing']").click();
  // The tile opens the workbook activity record (20-11-2026); the day log is one tap away.
  await page.getByRole("button", { name: "Day log for the whole day" }).click();

  const form = page.locator(".daily-log-form");
  await expect(form.getByLabel("What is in progress, and where?")).toBeVisible();
  // The one section holds the box and the buildings; nothing else of the day log.
  await expect(form.locator(".record-form-section")).toHaveCount(1);
  for (const absent of ["Work completed today", "Plan for tomorrow", "Advice recorded for the contractor", "Delay cause"]) {
    await expect(form.getByLabel(absent)).toHaveCount(0);
  }
  await expect(form.getByRole("button", { name: "Start the workday" })).toHaveCount(0);
  await expect(form.getByText("Sign this day")).toHaveCount(0);

  // Ticking where it happens, writing what happens, saving: nothing else is asked for.
  await form.getByLabel("All buildings").check();
  await form.getByLabel("What is in progress, and where?").fill("Columns of block B");
  await form.getByRole("button", { name: "Save daily log" }).click();
  await expect(page.getByText(/Saved in today's day log/)).toBeVisible();
  await expect(form.locator(".record-form-validation")).toHaveCount(0);
});
