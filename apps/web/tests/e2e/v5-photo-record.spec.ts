import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openModule } from "./section-nav";

/**
 * V5-01 · Excel `Photos` rows 1-11, `Sign-off Workflow` row 14 (PHOTO-LOG-SUPERVISION), Word §2.1, mockup 01: the Photos
 * tile of the Workspace opens the Photos form. A photo is added, classified (purpose → category), located, confirmed by
 * the taker and saved; it becomes a PH record with its number, profile and original file, and the library is one tap
 * away. A file that is not a photo is refused with a message, and the draft (with the photo) survives a reload.
 *
 * Runs against the local fixture stack with the fake Blob store; the photo is a generated fixture.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const photo = process.env.CODECO_E2E_PHOTO_1;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const uploads = Boolean(process.env.CODECO_E2E_FAKE_BLOB);

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key && photo)) {
  throw new Error("The fixture account, the local Supabase keys and CODECO_E2E_PHOTO_1 are required for the release gate.");
}
test.skip(!email || !password || !url || !key || !photo, "The fixture account, local keys and a fixture photo are required.");
test.skip(!uploads, "Needs the fake Blob stack for the photo upload.");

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

async function openPhotos(page: Page) {
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='photos']").click();
  const form = page.locator("[data-sheet-form='photo']");
  await expect(form).toBeVisible();
  return form;
}

test("the Photos tile opens the Photos form; a saved photo is a PH record", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The flow is the same on every viewport.");
  test.setTimeout(240_000);
  const stamp = Date.now().toString(36).toUpperCase();
  await signIn(page);
  let form = await openPhotos(page);

  // Mockup 01: auto bar, Title, then the four numbered cards.
  await expect(form.locator("[data-auto-bar-item='record-id']")).toContainText("Record ID");
  await expect(form.locator("[data-auto-bar-item='event-at']")).toContainText("Photo date/time");
  await expect(form.locator("[data-auto-bar-item='by']")).toContainText("Taken by");
  const titles = await form.locator(".sheet-section-title").evaluateAll((nodes) => nodes.map((node) => node.querySelector(".sheet-section-name")?.textContent?.trim()));
  expect(titles).toEqual(["Photos", "Classification", "Location", "Sign-off / review workflow"]);
  const save = page.getByRole("button", { name: "Save photos" });
  await expect(save).toBeDisabled();

  // A file that is not a photo is refused with its reason.
  const fileInput = form.locator("[data-spec-field='photo_upload'] input[type='file']:not([capture])");
  await fileInput.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a photo") });
  await expect(form.getByRole("alert")).toContainText("notes.txt: choose a JPEG, PNG");

  // One photo, then the draft (with the photo) survives a reload.
  await fileInput.setInputFiles(photo!);
  await expect(form.locator(".photo-record-thumb")).toHaveCount(1);
  await form.locator("[data-spec-field='caption'] input").fill(`Column C4 shuttering ${stamp}`);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("draft saved on this device")).toBeVisible();
  await page.reload();
  // The session and the open project survive the reload.
  await expect(page.getByRole("region", { name: "Project command center" }).or(page.locator(".sidebar, .mobile-bottom-nav").filter({ visible: true }).first())).toBeVisible();
  form = await openPhotos(page);
  await expect(page.getByText("Draft restored")).toBeVisible();
  await expect(form.locator(".photo-record-thumb")).toHaveCount(1);
  await expect(form.locator("[data-spec-field='caption'] input")).toHaveValue(`Column C4 shuttering ${stamp}`);

  // Row 3 → 4: the purpose filters the category, which is cleared when the purpose changes.
  const purpose = form.locator("[data-spec-field='photo_purpose']");
  await purpose.locator(".choice-tile", { hasText: "Site Conditions" }).click();
  const category = form.locator("[data-spec-field='photo_category']");
  // A short list is click buttons, a longer one a dropdown (START HERE); the category list follows the purpose.
  const choose = async (value: string) => (await category.locator("select").count())
    ? category.locator("select").selectOption(value)
    : category.locator(".choice-tile", { hasText: value }).click();
  await choose("Access / logistics");
  await purpose.locator(".choice-tile", { hasText: "Progress Documentation" }).click();
  if (await category.locator("select").count()) await expect(category.locator("select")).toHaveValue("");
  else await expect(category.locator(".choice-tile input:checked")).toHaveCount(0);
  await expect(category.getByText("Access / logistics")).toHaveCount(0);
  await choose("Work in progress");
  const title = `Photos ${stamp}`;
  await form.locator("[data-sheet-title] input").fill(title);
  // G03 / D-59: the exact location is required (typed here: the record has no drawing with a grid).
  await form.locator("[data-spec-field='location_detail'] input").fill("Level 1, grid C/4");

  // Sign-off (mockup 01): the taker signs by hand and confirms; then it can be saved.
  await expect(save).toBeDisabled();
  await form.locator(".photo-record-signoff").getByRole("button", { name: "Sign now" }).click();
  const pad = page.locator(".signature-modal");
  const canvas = pad.locator("canvas.signature-canvas");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3, { steps: 8 });
  await page.mouse.move(box.x + box.width - 30, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const name = pad.getByRole("textbox").first();
  if (!(await name.inputValue())) await name.fill("E2E Supervisor");
  await pad.getByRole("button", { name: /Sign/ }).last().click();
  await expect(pad).toBeHidden();
  await expect(save).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("01-photos-filled.png"), fullPage: true });
  await save.click();
  await expect(page.locator(".operation-alert.success")).toContainText("1 photo saved as photo records", { timeout: 60_000 });

  // The photo is a PH record: number from the database, the profile, the taker, and the original kept.
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  await expect(async () => {
    const capture = await client.from("visual_captures").select("capture_number,title,description,spec,file_id").eq("title", title).single();
    if (capture.error) throw capture.error;
    expect(capture.data.capture_number).toMatch(/^[A-Z0-9-]+-PH-\d{4}-\d{4}$/);
    expect(capture.data.description).toBe(`Column C4 shuttering ${stamp}`);
    expect(capture.data.spec).toMatchObject({ photo_purpose: "Progress Documentation", photo_category: "Work in progress", workflow_profile: "PHOTO-LOG-SUPERVISION", attestation: "handwritten" });
    expect(String((capture.data.spec as Record<string, unknown>).signature_image ?? "")).toMatch(/^data:image\//);
    expect(String((capture.data.spec as Record<string, unknown>).signed_by ?? "")).not.toBe("");
  }).toPass({ timeout: 60_000 });

  // The library is one tap away from the form.
  form = await openPhotos(page);
  // Reached by keyboard as well: focus the header button and press Enter.
  const library = page.getByRole("button", { name: "Photo library" });
  await library.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "New photo record" })).toBeVisible();
});

test("correcting the photo date keeps the form as wide as a phone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "The width is set by the test.");
  await signIn(page);
  const form = await openPhotos(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await form.getByRole("button", { name: /tap to correct/ }).click();
  const date = form.getByLabel("Photo date/time");
  await expect(date).toBeFocused();
  const box = await date.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
