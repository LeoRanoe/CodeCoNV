import { openModule } from "./section-nav";
import { expect, test } from "@playwright/test";

/**
 * QA L1. The native time input shows "05:16 PM" in a browser set to a 12-hour clock, beside a
 * report that reads 17:16. A visitor's arrival is picked on a 24-hour clock and the pick is
 * kept: the lists carry no AM or PM and 17:05 is what the row holds after choosing it.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password)) {
  throw new Error("CODECO_E2E_EMAIL and CODECO_E2E_PASSWORD are required for the release gate.");
}
test.skip(!email || !password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

test.use({ locale: "en-US" });

test("a shift time is picked on a 24-hour clock whatever the browser language", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One width is enough; the lists are the same everywhere.");
  await page.setViewportSize({ width: 1280, height: 900 });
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
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='workforce']").click();
  // v5.0 removed the shift of a worker line; a visitor's arrival and departure are still picked on the 24-hour clock.
  // Visitors are not on the Excel sheet: they are folded under the table (mockup 04).
  const visitors = page.locator(".workforce-visitors");
  // V5 round 4: the visitor fold is no longer offered on a new workforce record (no client source); only older rows show it.
  test.skip(!(await visitors.count()), "No visitor rows on this fixture: the fold is not offered for new records.");
  if (!(await visitors.evaluate((element) => (element as HTMLDetailsElement).open))) await visitors.locator("summary").click();
  await page.getByPlaceholder("Who visited the site?").fill("Clock check visitor");
  await page.getByRole("button", { name: "Add visitor" }).click();

  const row = page.locator(".workforce-visitor-row", { hasText: "Clock check visitor" });
  await expect(row.locator(".workforce-shift")).toBeVisible();
  expect(await row.locator("input[type='time']").count(), "no native time input is left").toBe(0);
  const hours = row.locator(".workforce-shift select").nth(2);
  const minutes = row.locator(".workforce-shift select").nth(3);
  await hours.selectOption("17");
  await minutes.selectOption("05");
  await expect(hours).toHaveValue("17");
  await expect(minutes).toHaveValue("05");
  const shiftText = await row.locator(".workforce-shift").innerText();
  expect(shiftText).not.toMatch(/\b(AM|PM)\b/i);
  const options = await hours.locator("option").allInnerTexts();
  expect(options).toContain("23");
  expect(options.join(" ")).not.toMatch(/AM|PM/i);
});
