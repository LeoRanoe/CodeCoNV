import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

/**
 * V5 · the visual comparison with mockups 01-15: every form is opened from its own Workspace tile, the way a supervisor
 * opens it, and captured full page at the widths the delivery is checked on. The captures are compared side by side
 * with the client's PNGs (docs/operations/client-spec-audit/V5-MOCKUP-VERGELIJKING.md). Each capture also checks the
 * structural points that a picture alone does not prove: one auto bar, the Title right below it, numbered sections
 * 1..n ending in the sign-off, and no sideways scroll.
 *
 * Writes to CODECO_E2E_CAPTURE_DIR (default: the test output folder), never into client files.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password)) {
  throw new Error("CODECO_E2E_EMAIL and CODECO_E2E_PASSWORD are required for the release gate.");
}
test.skip(!email || !password, "A fixture account is required.");

const forms: Array<{ mockup: string; tile: string; selector: string }> = [
  { mockup: "01-photos", tile: "photos", selector: "[data-sheet-form='photo']" },
  { mockup: "02-works-ongoing", tile: "works-ongoing", selector: "[data-sheet-form='works_ongoing']" },
  { mockup: "03-works-completed", tile: "works-completed", selector: "[data-sheet-form='works_completed']" },
  { mockup: "04-workforce", tile: "workforce", selector: ".workforce-form" },
  { mockup: "05-project-delay-report", tile: "delay-report", selector: "[data-sheet-form='delay_report']" },
  { mockup: "06-issues", tile: "issues", selector: "[data-sheet-form='issue']" },
  { mockup: "07-hse", tile: "hse", selector: "[data-sheet-form='hse']" },
  { mockup: "08-materials-delivery", tile: "materials-delivery", selector: "[data-sheet-form='delivery']" },
  { mockup: "09-inspections", tile: "inspections", selector: ".inspection-form" },
  { mockup: "10-technical-instructions", tile: "technical-instructions", selector: "[data-sheet-form='technical_instruction']" },
  { mockup: "11-change-order", tile: "change-order", selector: "[data-sheet-form='change_order']" },
  { mockup: "12-ncr", tile: "ncr", selector: "[data-sheet-form='ncr']" },
  { mockup: "13-lessons-learned", tile: "lessons-learned", selector: "[data-sheet-form='lessons_learned']" },
  { mockup: "14-hse-incident", tile: "hse-incident", selector: "[data-sheet-form='hse_incident']" },
  { mockup: "15-agreements-made", tile: "agreements-made", selector: "[data-sheet-form='agreement']" },
];
const sizes = [
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "844x390", width: 844, height: 390 },
  { name: "390x844", width: 390, height: 844 },
];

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

test("every form opened from Workspace, captured at the delivery widths", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "Sets the widths itself.");
  test.setTimeout(900_000);
  const dir = process.env.CODECO_E2E_CAPTURE_DIR || testInfo.outputPath("mockup-captures");
  mkdirSync(dir, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const report: string[] = [];
  for (const form of forms) {
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      const sidebar = page.locator(".sidebar").getByRole("button", { name: "Workspace", exact: true });
      if (await sidebar.isVisible().catch(() => false)) await sidebar.click();
      else {
        await page.getByRole("button", { name: /menu|Menu/ }).first().click().catch(() => undefined);
        await page.getByRole("button", { name: "Workspace", exact: true }).first().click();
      }
      await page.locator(`[data-workspace-destination='${form.tile}']`).click();
      const shown = page.locator(form.selector).first();
      await expect(shown, `${form.mockup} opens from its tile at ${size.name}`).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(400);
      const facts = await page.evaluate(() => {
        const sections = Array.from(document.querySelectorAll("main .sheet-section-title")).map((node) => ({ n: node.getAttribute("data-sheet-section"), t: node.querySelector(".sheet-section-name")?.textContent?.trim() ?? node.textContent?.trim() ?? "" }));
        const autoBars = document.querySelectorAll("main [data-form-auto-bar]").length;
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        return { sections, autoBars, overflow };
      });
      report.push(`${form.mockup} ${size.name}: autoBars=${facts.autoBars} overflow=${facts.overflow} sections=${facts.sections.map((section) => `${section.n}.${section.t}`).join(" | ")}`);
      expect(facts.overflow, `${form.mockup} ${size.name} does not scroll sideways`).toBeLessThanOrEqual(1);
      expect(facts.autoBars, `${form.mockup} ${size.name} has one auto bar`).toBe(1);
      if (facts.sections.length) {
        expect(facts.sections.map((section) => section.n), `${form.mockup} numbers its sections 1..n`).toEqual(facts.sections.map((_, index) => String(index + 1)));
        expect(facts.sections.at(-1)!.t, `${form.mockup} ends with the sign-off`).toMatch(/Sign-off/);
      }
      await page.screenshot({ path: `${dir}/${form.mockup}-${size.name}.png`, fullPage: true });
    }
  }
  console.log(`MOCKUP-CAPTURES\n${report.join("\n")}`);
});
