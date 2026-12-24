import { createClient } from "@supabase/supabase-js";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { openSavedRecords, openModule } from "./section-nav";

/**
 * Gecombineerde audit 28-11-2026 · G02 / G03 (Excel `Form Steps & Location` L3, Photos row 9): on a drawing with a grid
 * (set in Project Documents) an Issue's location is drawn as an area; the area's grid cell fills the exact location;
 * the area is stored with the record (centre + polygon) and comes back when the record is opened again. A drawing
 * without a grid says so and leaves the exact location to be typed.
 *
 * Runs against the local fixture stack with the fake Blob store (document upload); every value is synthetic.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const uploads = Boolean(process.env.CODECO_E2E_FAKE_BLOB);
if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key)) throw new Error("The fixture account and the local Supabase keys are required for the release gate.");
test.skip(!email || !password || !url || !key, "The fixture account and the local Supabase keys are required.");
test.skip(!uploads, "Needs the fake Blob stack for the drawing upload.");

const stamp = Date.now().toString(36).toUpperCase();

function onePagePdf(text: string) {
  const stream = `BT /F1 18 Tf 60 760 Td (${text}) Tj ET 0.5 w 60 60 m 535 60 l 535 700 l 60 700 l h S`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => { offsets.push(body.length); body += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

async function signIn(page: Page) {
  await page.goto("/supervisie");
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en");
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

async function registerDrawing(page: Page, number: string, title: string) {
  const register = page.locator(".document-register");
  await register.getByRole("button", { name: "Register document" }).click();
  const dialog = page.getByRole("dialog", { name: "Register document" });
  await dialog.getByLabel("Document number").fill(number);
  await dialog.getByLabel("Title (required)").fill(title);
  await dialog.getByLabel("Revision (as on the document)").fill("A");
  await dialog.getByLabel("Document type").selectOption("drawing");
  await dialog.getByLabel("Status").selectOption("for_construction");
  await dialog.getByLabel("File").setInputFiles({ name: `${number}.pdf`, mimeType: "application/pdf", buffer: onePagePdf(`${number} ${title}`) });
  await dialog.getByRole("button", { name: "Register", exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 60_000 });
}

async function chooseDrawing(block: Locator, label: string) {
  const select = block.locator(".drawing-inline-select select");
  const option = select.locator("option", { hasText: label });
  await expect(option).toHaveCount(1);
  await select.selectOption(await option.getAttribute("value") ?? "");
  const surface = block.locator(".drawing-canvas-surface");
  await expect(surface).toBeVisible({ timeout: 30_000 });
  // pdf.js draws the page first; wait for the drawn canvas before tapping.
  await expect(block.locator(".drawing-canvas-surface canvas, .drawing-canvas-surface img").first()).toBeVisible({ timeout: 30_000 });
  return surface;
}

/** The buttons and the help under the drawing are as wide as the drawing, not squeezed into one grid column. */
async function expectDrawingWidth(block: Locator, ...parts: string[]) {
  const drawing = (await block.locator(".drawing-canvas-frame").first().boundingBox())!.width;
  for (const part of parts) expect((await block.locator(part).boundingBox())!.width, part).toBeGreaterThan(drawing / 2);
}

test("G02/G03 an area on a drawing with a grid fills the exact location and comes back; a drawing without a grid says so", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The flow is the same on every viewport.");
  test.setTimeout(300_000);
  const gridNumber = `G-${stamp}`;
  const plainNumber = `P-${stamp}`;
  await signIn(page);

  // Project Documents: two drawings; one gets a grid A-H / 1-12 over the whole page.
  await openModule(page, "Project Documents");
  await expect(page.locator(".document-register")).toBeVisible({ timeout: 30_000 });
  await registerDrawing(page, gridNumber, `Grid plan ${stamp}`);
  await registerDrawing(page, plainNumber, `Plain plan ${stamp}`);
  await page.locator(".document-register").getByRole("button", { name: `Grid plan ${stamp}` }).click();
  await page.locator(".document-detail, [role='dialog']").getByRole("button", { name: "More actions" }).first().click();
  await page.getByRole("button", { name: "Drawing grid" }).click();
  const gridEdit = page.locator("[data-document-grid-edit]");
  await gridEdit.getByLabel("Column labels (left to right)").fill("A-H");
  await gridEdit.getByLabel("Row labels (top to bottom)").fill("1-12");
  await gridEdit.getByRole("button", { name: "Save grid" }).click();
  await expect(page.locator("[data-document-grid] dd")).toHaveText("A-H / 1-12", { timeout: 30_000 });
  await page.screenshot({ path: testInfo.outputPath("01-document-grid.png") });
  await page.keyboard.press("Escape");
  await expect(page.locator(".modal-backdrop")).toHaveCount(0);

  // Issue: the drawing with the grid, an area of four corners.
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='issues']").click();
  const form = page.locator("[data-sheet-form='issue']");
  const block = form.locator("[data-location-block='issue']");
  const surface = await chooseDrawing(block, `${gridNumber} · Grid plan ${stamp} · Rev A`);
  await block.getByRole("group", { name: "Pin or area" }).getByRole("button", { name: "Area" }).click();
  const box = (await surface.boundingBox())!;
  // A rectangle around 40-55 % of the width and 30-40 % of the height: grid column D/E, rows 4-5.
  const corners: Array<[number, number]> = [[0.40, 0.30], [0.55, 0.30], [0.55, 0.40], [0.40, 0.40]];
  // Each tap is waited for: the drawn page may still be settling when the first one lands.
  for (const [index, [x, y]] of corners.entries()) {
    await expect(async () => {
      await surface.click({ position: { x: box.width * x, y: box.height * y } });
      await expect(block.locator(`svg[data-drawing-area='${index + 1}']`)).toBeAttached({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  }
  await expect(block.locator("svg[data-drawing-area='4']")).toBeVisible();
  await expect(block.getByText("Area of 4 points")).toBeVisible();
  await expect(block.locator("[data-location-grid]")).toContainText(/Grids? [A-H]/);
  await expect(block.getByRole("textbox", { name: /Exact location/ })).toHaveValue(/Grids? [A-H](-[A-H])? \/ \d/);
  await expect(block.getByRole("button", { name: "Remove the area" })).toBeVisible();
  await expectDrawingWidth(block, ".drawing-location-mode", "[data-location-grid]");
  await page.screenshot({ path: testInfo.outputPath("02-issue-area.png"), fullPage: true });

  const title = `Area issue ${stamp}`;
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await form.locator("[data-sheet-slot='description'] textarea").fill(`Issue drawn as an area ${stamp}.`);
  const { fillSpecFields } = await import("./spec-fill");
  const { finishSigning } = await import("./sign-popup");
  const responsible = form.locator("[data-sheet-slot='responsible']");
  if (await responsible.count()) await responsible.locator("input").last().fill("E2E Contractor");
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  await page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last().click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".operation-alert.success")).not.toContainText("could not be placed");

  // Stored: one pin with the polygon; its x/y is the centre of the area.
  const api = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await api.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const finding = await api.from("findings").select("id").eq("title", title).single();
  if (finding.error) throw finding.error;
  const pins = await api.from("drawing_pins").select("x_ratio,y_ratio,area_points,status").eq("linked_record_id", finding.data.id);
  if (pins.error) throw pins.error;
  expect(pins.data).toHaveLength(1);
  const pin = pins.data[0] as { x_ratio: number; y_ratio: number; area_points: Array<[number, number]> };
  expect(pin.area_points).toHaveLength(4);
  // x/y relative to the page is the centre of the polygon.
  const mean = (axis: 0 | 1) => pin.area_points.reduce((sum, point) => sum + point[axis], 0) / pin.area_points.length;
  expect(Number(pin.x_ratio)).toBeCloseTo(mean(0), 2);
  expect(Number(pin.y_ratio)).toBeCloseTo(mean(1), 2);

  // Opened again: the record's location shows the same area.
  await page.goto(`/supervisie?project=${(await api.from("projects").select("id").eq("name", projectName).single()).data!.id}&nav=project&tab=findings`);
  await openSavedRecords(page);
  const row = page.locator(".record-row, article").filter({ hasText: title }).first();
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.getByRole("button", { name: "More actions" }).click();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const reopened = page.locator("[data-location-block='issue']");
  await expect(reopened.locator("svg[data-drawing-area='4']")).toBeVisible({ timeout: 30_000 });
  await expect(reopened.locator(".sheet-drawing-location-summary")).toContainText(gridNumber);
  await page.screenshot({ path: testInfo.outputPath("03-issue-reopened.png"), fullPage: true });

  // A drawing without a grid: the exact location is to be typed.
  await page.goto(`/supervisie?project=${(await api.from("projects").select("id").eq("name", projectName).single()).data!.id}&nav=project&tab=findings`);
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='issues']").click();
  const plainBlock = page.locator("[data-sheet-form='issue'] [data-location-block='issue']");
  const plainSurface = await chooseDrawing(plainBlock, `${plainNumber} · Plain plan ${stamp} · Rev A`);
  await expect(async () => {
    await plainSurface.click({ position: { x: 120, y: 160 } });
    await expect(plainBlock.locator(".sheet-drawing-location-summary")).toContainText(plainNumber, { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await expect(plainBlock.locator("[data-location-no-grid]")).toBeVisible();
  await expect(plainBlock.locator("[data-location-grid]")).toHaveCount(0);
  await expectDrawingWidth(plainBlock, "[data-location-no-grid]");
  await page.screenshot({ path: testInfo.outputPath("04-no-grid.png"), fullPage: true });

  // Two fingers zoom the drawing without placing a pin; a tap on the zoomed drawing lands under the finger.
  await plainSurface.scrollIntoViewIfNeeded();
  const sheet = plainBlock.locator(".drawing-viewport-content");
  const pinAt = () => plainBlock.locator(".drawing-pin-anchor").evaluate((element) => { const { left, top } = element.getBoundingClientRect(); return { left, top }; });
  const placed = await plainBlock.locator(".drawing-pin-anchor").getAttribute("style");
  const frame = (await plainSurface.boundingBox())!;
  const middle = { x: frame.x + frame.width / 2, y: Math.max(frame.y, 0) + 120 };
  const touch = await page.context().newCDPSession(page);
  const fingers = (spread: number) => [{ x: middle.x - spread, y: middle.y, id: 0 }, { x: middle.x + spread, y: middle.y, id: 1 }];
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(30) });
  for (const spread of [40, 50, 60, 75, 90]) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(spread) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => sheet.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a)).toBeGreaterThan(2);
  expect((await plainBlock.locator(".drawing-pin-anchor").getAttribute("style"))!.match(/left: [\d.]+/)![0]).toBe(placed!.match(/left: [\d.]+/)![0]);
  await page.mouse.click(middle.x + 40, middle.y + 20);
  await expect.poll(async () => Math.round((await pinAt()).left - middle.x)).toBe(40);
  expect(Math.round((await pinAt()).top - middle.y)).toBe(20);
  await page.screenshot({ path: testInfo.outputPath("05-zoomed.png") });
});
