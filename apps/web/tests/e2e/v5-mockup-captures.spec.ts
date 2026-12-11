import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { fillSpecFields } from "./spec-fill";

/**
 * V5 · the visual comparison with mockups 01-15: every form is opened from its own Workspace tile, the way a supervisor
 * opens it, and captured full page at the widths the delivery is checked on, empty and filled, in English and Dutch.
 * The captures are compared side by side with the client's PNGs (docs/operations/client-spec-audit/V5-MOCKUP-VERGELIJKING.md).
 * Each capture also checks what a picture alone does not prove: one auto bar, numbered sections 1..n ending in the
 * sign-off, and no sideways scroll. Nothing is submitted: the filled state is a draft on screen.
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
  { mockup: "01-photos", tile: "photos", selector: "[data-sheet-form='photo'], .photo-record-form" },
  { mockup: "02-works-ongoing", tile: "works-ongoing", selector: "[data-sheet-form='works_ongoing']" },
  { mockup: "03-works-completed", tile: "works-completed", selector: "[data-sheet-form='works_completed']" },
  { mockup: "04-workforce", tile: "workforce", selector: ".workforce-form" },
  { mockup: "05-project-delay-report", tile: "delay-report", selector: "[data-sheet-form='delay_report']" },
  { mockup: "06-issues", tile: "issues", selector: "[data-sheet-form='issue']" },
  { mockup: "07-hse", tile: "hse", selector: "[data-sheet-form='hse']" },
  { mockup: "08-materials-delivery", tile: "materials-delivery", selector: "[data-sheet-form='delivery']" },
  { mockup: "09-inspections", tile: "inspections", selector: ".inspection-sheet, .inspection-form" },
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
  { name: "820x1180", width: 820, height: 1180 },
  { name: "844x390", width: 844, height: 390 },
  { name: "390x844", width: 390, height: 844 },
];

async function signIn(page: Page, language: "en" | "nl") {
  await page.goto("/supervisie");
  await page.evaluate((choice) => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-contractor", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-client", "yes");
    localStorage.setItem("codeco-language-choice", choice);
  }, language);
  await page.reload();
  await page.locator(".access-form, .project-selection-grid, .sidebar").first().waitFor({ state: "visible" });
  const form = page.locator(".access-form");
  if (await form.isVisible().catch(() => false)) {
    await form.locator("input[type='email']").fill(email!);
    await form.locator("input[type='password']").fill(password!);
    await form.locator("button[type='submit']").click();
  }
  await page.locator(".project-selection-grid, .sidebar").first().waitFor({ state: "visible", timeout: 30_000 });
  const pick = page.locator(".project-selection-grid").getByRole("button", { name: new RegExp(projectName) }).first();
  if (await pick.isVisible().catch(() => false)) await pick.click();
  await expect(page.locator(".sidebar")).toBeVisible({ timeout: 30_000 });
}

/** Opens the form from its Workspace tile at desktop width; the form stays open when the window is resized. */
async function openForm(page: Page, form: (typeof forms)[number]) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator(".sidebar").getByRole("button", { name: /^(Workspace|Werkruimte)$/ }).click();
  await page.locator(`[data-workspace-destination='${form.tile}']`).click();
  await expect(page.locator(form.selector).first(), `${form.mockup} opens from its tile`).toBeVisible({ timeout: 30_000 });
}

/** For the full-page picture only: the sticky footer is drawn where it ends, not over the middle of the page. */
async function capture(page: Page, path: string) {
  const style = await page.addStyleTag({ content: ".record-form-actions, .checklist-sticky-actions, .sheet-action-bar, .record-form-footer, .sidebar, .topbar { position: static !important; } .skip-link { display: none !important; }" });
  await page.waitForTimeout(250);
  await page.screenshot({ path, fullPage: true });
  await style.evaluate((node) => (node as HTMLElement).remove());
}

async function facts(page: Page) {
  return page.evaluate(() => {
    const sections = Array.from(document.querySelectorAll("main .sheet-section-title")).map((node) => ({ n: node.getAttribute("data-sheet-section"), t: node.querySelector(".sheet-section-name")?.textContent?.trim() ?? node.textContent?.trim() ?? "" }));
    const autoBars = document.querySelectorAll("main [data-form-auto-bar]").length;
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return { sections, autoBars, overflow };
  });
}

test("every form opened from Workspace, captured empty and filled at the delivery widths, English and Dutch", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "Sets the widths itself.");
  test.setTimeout(1_500_000);
  page.setDefaultTimeout(30_000);
  const dir = process.env.CODECO_E2E_CAPTURE_DIR || testInfo.outputPath("mockup-captures");
  mkdirSync(dir, { recursive: true });
  const report: string[] = [];
  const problems: string[] = [];

  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "en");
  for (const form of forms) {
    await openForm(page, form);
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(400);
      const seen = await facts(page);
      report.push(`${form.mockup} empty ${size.name}: autoBars=${seen.autoBars} overflow=${seen.overflow} sections=${seen.sections.map((section) => `${section.n}.${section.t}`).join(" | ")}`);
      if (seen.overflow > 1) problems.push(`${form.mockup} ${size.name} scrolls sideways (${seen.overflow}px)`);
      if (seen.autoBars !== 1) problems.push(`${form.mockup} ${size.name} has ${seen.autoBars} auto bars`);
      if (seen.sections.length) {
        if (seen.sections.some((section, index) => section.n !== String(index + 1))) problems.push(`${form.mockup} ${size.name} sections are not numbered 1..n`);
        // Inspections (decision D-40): the start screen asks the classification; Result and Sign-off follow once the
        // checklist starts, which is captured below.
        if (form.mockup !== "09-inspections" && !/Sign-off/.test(seen.sections.at(-1)!.t)) problems.push(`${form.mockup} ${size.name} does not end with the sign-off`);
      }
      await capture(page, `${dir}/${form.mockup}-empty-${size.name}.png`);
    }
    // The filled state of the mockup: every visible field gets a valid value (a draft on screen, not submitted).
    await page.setViewportSize({ width: 1440, height: 900 });
    await fillSpecFields(page.locator("main")).catch((error) => problems.push(`${form.mockup} fill: ${String(error).slice(0, 160)}`));
    for (const size of [sizes[1], sizes[3], sizes[5]]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(400);
      await capture(page, `${dir}/${form.mockup}-filled-${size.name}.png`);
    }
    if (form.mockup === "09-inspections") {
      // Mockup 09 shows the inspection under way: checklist, Result and Sign-off (a local fixture inspection).
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole("button", { name: /^Start checklist$/ }).click();
      await expect(page.locator("main .sheet-section-title").last()).toContainText("Sign-off", { timeout: 30_000 });
      const started = await facts(page);
      report.push(`${form.mockup} started 1366x768: sections=${started.sections.map((section) => `${section.n}.${section.t}`).join(" | ")}`);
      for (const size of [sizes[1], sizes[3], sizes[5]]) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.waitForTimeout(400);
        await capture(page, `${dir}/${form.mockup}-started-${size.name}.png`);
      }
    }
  }

  // Dutch: the same forms, empty, at 1366x768.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => localStorage.setItem("codeco-language-choice", "nl"));
  await page.reload();
  await page.locator(".project-selection-grid, .sidebar").first().waitFor({ state: "visible", timeout: 30_000 });
  const again = page.locator(".project-selection-grid").getByRole("button", { name: new RegExp(projectName) }).first();
  if (await again.isVisible().catch(() => false)) await again.click();
  await expect(page.locator(".sidebar")).toBeVisible({ timeout: 30_000 });
  for (const form of forms) {
    await openForm(page, form);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(400);
    const seen = await facts(page);
    if (seen.overflow > 1) problems.push(`${form.mockup} nl 1366x768 scrolls sideways (${seen.overflow}px)`);
    await capture(page, `${dir}/${form.mockup}-nl-empty-1366x768.png`);
  }
  await page.evaluate(() => localStorage.setItem("codeco-language-choice", "en"));

  writeFileSync(`${dir}/captures-report.txt`, `${report.join("\n")}\n\nPROBLEMS\n${problems.join("\n") || "none"}\n`);
  console.log(`MOCKUP-CAPTURES problems: ${problems.length}`);
  expect(problems, "structural checks of the captures").toEqual([]);
});
