import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openModule } from "./section-nav";

/**
 * V5-03 · Excel `Form Steps & Location` row 5 and L1-L4: on an Issue the drawing is chosen first, Building and Level follow
 * the drawing, a tap places the pin, the pin is kept with the record and comes back when the record is opened again.
 * The drawing is registered in Project Documents with its level (Form Steps & Location L1/L3).
 *
 * Runs against the local fixture stack with the fake Blob store (document upload); every value is synthetic.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const uploads = Boolean(process.env.CODECO_E2E_FAKE_BLOB);

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key)) {
  throw new Error("The fixture account and the local Supabase keys are required for the release gate.");
}
test.skip(!email || !password || !url || !key, "The fixture account and the local Supabase keys are required.");
test.skip(!uploads, "Needs the fake Blob stack for the drawing upload.");

const stamp = Date.now().toString(36).toUpperCase();
const floorCode = `E2E-${stamp}`;
let floorId = "";
let buildingName = "";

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

// The fixture supervisor's own session (the local service key has no table grants).
async function api() {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (result.error) throw result.error;
  return client;
}

test.beforeAll(async ({ }, testInfo) => {
  if ((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS)) return;
  // A floor in the Location Register of the fixture project's first building (synthetic).
  const admin = await api();
  const project = await admin.from("projects").select("id,organization_id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const building = await admin.from("buildings").select("id,name").eq("project_id", project.data.id).order("name").limit(1).single();
  if (building.error) throw building.error;
  buildingName = building.data.name;
  const me = await admin.auth.getUser();
  const floor = await admin.from("location_nodes").insert({ organization_id: project.data.organization_id, project_id: project.data.id, building_id: building.data.id, node_type: "floor", code: floorCode, name: "Level 1", created_by: me.data.user!.id }).select("id").single();
  if (floor.error) throw floor.error;
  floorId = floor.data.id;
});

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

test("an Issue takes building and level from the drawing and keeps its pin", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The flow is the same on every viewport.");
  test.setTimeout(240_000);
  const drawingTitle = `Level 1 plan ${stamp}`;
  await signIn(page);

  // Project Documents: register the drawing with its building and level.
  await openModule(page, "Project Documents");
  const register = page.locator(".document-register");
  await expect(register).toBeVisible({ timeout: 30_000 });
  await register.getByRole("button", { name: "Register document" }).click();
  const dialog = page.getByRole("dialog", { name: "Register document" });
  await dialog.getByLabel("Document number").fill(`A-${stamp}`);
  await dialog.getByLabel("Title (required)").fill(drawingTitle);
  await dialog.getByLabel("Revision (as on the document)").fill("B");
  await dialog.getByLabel("Document type").selectOption("drawing");
  const status = dialog.getByLabel("Status");
  const issued = await status.locator("option[value='for_construction']").count();
  if (issued) await status.selectOption("for_construction");
  await dialog.getByLabel("Level / floor (drawing)").selectOption(floorId);
  await dialog.getByLabel("File").setInputFiles({ name: `A-${stamp}.pdf`, mimeType: "application/pdf", buffer: onePagePdf(`A-${stamp} Level 1`) });
  await dialog.getByRole("button", { name: "Register", exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 60_000 });
  // The fixture supervisor is also Project Manager, so it may issue the drawing For Construction (Word §4).
  expect(issued, "the fixture account may issue a drawing For Construction").toBe(1);

  // Workspace → Issues: the Location card starts with the drawing.
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='issues']").click();
  const form = page.locator("[data-sheet-form='issue']");
  await expect(form).toBeVisible();
  const block = form.locator("[data-location-block='issue']");
  await expect(block).toBeVisible();
  const drawingSelect = block.locator(".drawing-inline-select select");
  const option = drawingSelect.locator("option", { hasText: `A-${stamp} · ${drawingTitle} · Rev B` });
  await expect(option).toHaveCount(1);
  await drawingSelect.selectOption(await option.getAttribute("value") ?? "");
  // Mockup 06: Building / area and Level / floor are shown "From drawing", locked, as soon as the drawing is chosen.
  const fromDrawing = block.locator("[data-location-from-drawing]");
  await expect(fromDrawing).toBeVisible();
  await expect(fromDrawing.locator(".spec-locked")).toHaveCount(2);
  await expect(fromDrawing.locator(".spec-locked").nth(0)).not.toContainText("—");
  // Tap the spot.
  const surface = block.locator(".drawing-canvas-surface");
  await expect(surface).toBeVisible({ timeout: 30_000 });
  // The page renders first (pdf.js); a tap during rendering is ignored, so tap until the pin is there.
  await expect(async () => {
    await surface.click({ position: { x: 120, y: 160 } });
    await expect(block.locator(".sheet-drawing-location-summary")).toContainText(`A-${stamp}`, { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  // A pin is stored as a share of the surface, so the surface has the shape of the sheet on every screen. With bars around
  // the sheet, a pin placed on a phone showed on another spot on a laptop.
  const viewport = page.viewportSize()!;
  for (const size of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size);
    await expect(async () => {
      const [shown, sheet] = await surface.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const canvas = element.querySelector("canvas")!;
        return [box.width / box.height, canvas.width / canvas.height];
      });
      expect(Math.abs(shown / sheet - 1)).toBeLessThan(0.02);
    }).toPass({ timeout: 30_000 });
  }
  await page.setViewportSize(viewport);
  // "Change" opens the form's own pickers, which hold what the drawing gave: the level of the drawing.
  await block.getByRole("button", { name: "Change building or level" }).click();
  await expect(block.locator("#finding-location")).toHaveValue(floorId);
  await expect(block.getByText("Building and level are taken from the drawing; change them if needed.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("06-issue-location-block.png"), fullPage: true });

  // Complete and submit the Issue; the pin is saved with it.
  const title = `Location block ${stamp}`;
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await form.locator("[data-sheet-slot='description'] textarea").fill(`Issue placed on the drawing ${stamp}.`);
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

  // The pin is stored on the revision file and linked to the Issue.
  const admin = await api();
  const finding = await admin.from("findings").select("id,location_node_id").eq("title", title).single();
  if (finding.error) throw finding.error;
  expect(finding.data.location_node_id).toBe(floorId);
  const pins = await admin.from("drawing_pins").select("linked_record_type,status,page_number,drawing_file_id").eq("linked_record_id", finding.data.id);
  if (pins.error) throw pins.error;
  expect(pins.data).toHaveLength(1);
  expect(pins.data[0]).toMatchObject({ linked_record_type: "observation", status: "active", page_number: 1 });
  expect(buildingName).not.toBe("");
});
