import { openSection, openModule } from "./section-nav";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { finishSigning } from "./sign-popup";

/**
 * One multi-building day, end to end, through the screens a supervisor uses: start the day
 * for both buildings, count the workforce per building on the Workforce page, write the day
 * log on its page for both buildings, check and submit the report, approve (which freezes the snapshot), sign by hand, and download
 * the formal PDF and Word document from the immutable version.
 *
 * Runs against the local fixture stack (tests/e2e/seed-local-fixtures.mjs). The downloaded
 * documents are kept under test-results/documents for visual inspection.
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

async function drawSignature(page: Page) {
  const canvas = page.locator(".signature-canvas");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + box.height * 0.7);
  await page.mouse.down();
  for (let step = 1; step <= 12; step += 1) {
    await page.mouse.move(box.x + 30 + step * 22, box.y + box.height * (0.7 - Math.sin(step / 2) * 0.3));
  }
  await page.mouse.up();
  await page.getByRole("button", { name: "Sign the document" }).click();
  await expect(page.locator(".signature-modal")).toHaveCount(0);
}

/** The text of every page of a PDF, as a reader would see it. */
async function pdfText(path: string) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const content = await (await document.getPage(number)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return pages.join(" ").replace(/\s+/g, " ");
}

function dialog(page: Page): Locator {
  return page.getByRole("dialog").last();
}

test("a two-building day is started, closed, submitted, approved, frozen, signed and exported", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The document workflow is the same on every viewport.");
  test.setTimeout(300_000);
  await signIn(page);

  // 1. Start the day for every building at once.
  await page.getByRole("button", { name: "Start today" }).click();
  await expect(dialog(page).getByRole("heading", { name: /Start the workday/ })).toBeVisible();
  await dialog(page).getByRole("button", { name: "Install formwork" }).first().click();
  // Nothing is filled in for the supervisor: the expected crew is entered, not assumed.
  await expect(dialog(page).getByLabel("Expected workforce")).toHaveValue("");
  await dialog(page).getByLabel("Expected workforce").fill("12");
  // The live weather may or may not answer; every other question waits for its answer.
  for (const [question, answer] of [["What is the weather?", "sunny"], ["Wind", "calm"]] as const) await dialog(page).getByLabel(question).selectOption(answer);
  await dialog(page).getByLabel("Temperature").fill("30");
  for (const question of ["Inspection planned?", "Concrete work planned?", "High-risk work?"]) {
    await expect(dialog(page).getByLabel(question)).toHaveValue("");
    await dialog(page).getByLabel(question).selectOption("no");
  }
  for (const question of ["Work permit", "Approved working drawing"]) await dialog(page).getByLabel(question).selectOption("not_required");
  await dialog(page).getByRole("button", { name: "Start daily report centrally" }).click();
  await expect(page.getByRole("button", { name: "Start today" })).toHaveCount(0);

  // 2. Workforce per building, on the Workforce page itself — not a pop-up.
  await openModule(page, "Workspace");
  await page.locator('[data-workspace-destination="workforce"]').click();
  await expect(page.getByRole("heading", { name: "Who is on site today?" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const workforce = page.locator(".workforce-form");
  // Mockup 04: one row per discipline (worker discipline, contractor, number).
  for (const [building, discipline, count] of [["Hoofdgebouw", "Carpenter / formwork", 4], ["Nieuwbouw Oost", "Electrician", 3]] as const) {
    await workforce.getByRole("tab", { name: new RegExp(`^${building}`) }).click();
    await workforce.getByRole("button", { name: "Add row", exact: true }).click();
    const line = workforce.locator(".workforce-table .workforce-row").last();
    await line.locator("select").nth(0).selectOption({ label: discipline });
    await line.locator("select").nth(1).selectOption({ label: "Hoofdaannemer E2E" });
    await line.locator("input[type='number']").fill(String(count));
  }
  // Fewer people than planned: the screen signals it and Remarks says why.
  await workforce.getByLabel("Remarks").fill("Concrete crew starts tomorrow; today only formwork and reinforcement.");
  await workforce.getByRole("button", { name: /Sign, submit & notify/ }).click();
  await finishSigning(page);
  await expect(page.getByText(/7 people recorded for today/)).toBeVisible();
  // The counted day is listed under the form, per building.
  await expect(page.locator(".record-row").filter({ hasText: "4 people on site" })).toBeVisible();
  await expect(page.locator(".record-row").filter({ hasText: "3 people on site" })).toBeVisible();

  // 3. The day log, for both buildings, on its own workspace page.
  await openModule(page, "Overview");
  await page.locator(".overview-day-menu").getByRole("button", { name: "More actions" }).click();
  await page.getByRole("button", { name: "Day log", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Today on site" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const dayLog = page.locator(".daily-log-form");
  await dayLog.getByLabel("All buildings").check();
  // The crew is read from the Workforce register, not counted a second time.
  await expect(dayLog.getByText("7 people recorded today")).toBeVisible();
  await dayLog.getByLabel("What is in progress, and where?").fill("Formwork and reinforcement for the ground floor slab in both buildings.");
  await dayLog.getByLabel("Work completed today").fill("Formwork of axis A to C installed and checked.");
  await dayLog.getByLabel("Plan for tomorrow").fill("Concrete pour of the ground floor slab.");
  await dayLog.getByRole("button", { name: "Save daily log" }).click();
  await finishSigning(page);
  await expect(page.getByText(/Day log saved/)).toBeVisible();
  await expect(page.locator(".record-row").filter({ hasText: "Formwork and reinforcement" }).first()).toBeVisible();
  await openModule(page, "Overview");

  // 4. Check and submit.
  await page.locator(".overview-day-menu").getByRole("button", { name: "More actions" }).click();
  await page.getByRole("button", { name: "Check report" }).click();
  await expect(dialog(page).getByText("All checks passed")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Ready for review" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // 5. Approve (freezes the snapshot) and sign.
  await openModule(page, "Reports");
  await openSection(page, /Review & sign/);
  await page.getByLabel("Review comment").fill("Workforce, day log and the start of both buildings match the site.");
  await page.getByRole("button", { name: /Approve and freeze/ }).click();
  await expect(page.getByText("Report approved. This version can no longer be changed.")).toBeVisible();
  await page.getByRole("button", { name: "Sign now" }).click();
  await drawSignature(page);
  await page.getByRole("button", { name: "Record signed declaration" }).click();
  await expect(page.getByText(/Signing declaration immutably linked/i)).toBeVisible();

  // 6. Formal PDF and Word straight from the immutable version.
  await openSection(page, /Versions & history/);
  const fixedVersion = page.locator(".history-version").first();
  await expect(fixedVersion).toHaveAttribute("title", /^SHA-256 [0-9a-f]{64}$/);
  await mkdir(testInfo.outputPath("documents"), { recursive: true });
  const [pdf] = await Promise.all([page.waitForEvent("download"), fixedVersion.getByRole("button", { name: /PDF/ }).click()]);
  await pdf.saveAs(testInfo.outputPath("documents", "formal-day-report.pdf"));
  const [docx] = await Promise.all([page.waitForEvent("download"), fixedVersion.getByRole("button", { name: /Word/ }).click()]);
  await docx.saveAs(testInfo.outputPath("documents", "formal-day-report.docx"));
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  expect(docx.suggestedFilename()).toMatch(/\.docx$/);

  // The PDF follows the client's 19-point form, with tables and a KPI block, from recorded data only.
  const text = await pdfText(testInfo.outputPath("documents", "formal-day-report.pdf"));
  for (const heading of ["1. Projectgegevens, weer en werktijden", "3. Aanwezigheid per organisatie en discipline", "4. Werkzaamheden", "6. Kwaliteitsbevindingen", "7. HSE", "12. Vertragingen", "14. Openstaande acties", "17. Foto's", "18. Bijlagen", "19. Controle, naam/functie en ondertekening"]) {
    expect(text, heading).toContain(heading);
  }
  for (const kpi of ["Voortgang", "Inspecties", "Afwijkingen", "Kritiek", "Incidenten", "Open acties", "Weervertraging", "Arbeiders", "Machines"]) expect(text, kpi).toContain(kpi);
  expect(text).toContain("Hoofdgebouw");
  expect(text).toContain("Nieuwbouw Oost");
  expect(text).toContain("7 personen");
  expect(text).toContain("24 personen"); // 12 expected per building
  // Progress was never entered for either building, so the report says so instead of showing a number.
  expect(text).toContain("Niet geregistreerd");
  expect(text).not.toMatch(/\b42 personen|Readi- ?ness|[a-z]+_[a-z]+/);
  expect(text).not.toMatch(/\b1 personen/);
});
