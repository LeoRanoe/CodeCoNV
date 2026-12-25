import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { openModule } from "./section-nav";

/**
 * Rapid Verify, review round of 7 December 2026, on phone, tablet and desktop:
 *  1. the worklist ("Work to verify") shows the exact location stored on the source record, finds it by that text
 *     when the title does not carry it, falls back to the building, and survives a reload;
 *  2. a drawing is a source of a compliance check, a BOQ item is a source of a second check, and when the drawing
 *     gets an approved new revision while the check is still open the old source is shown as superseded and the
 *     stored check keeps the revision that was really used.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
test.skip(!email || !password || !url || !key, "The fixture account and the local Supabase keys are required.");

function textPdf(lines: string[]) {
  const stream = `BT /F1 12 Tf 50 780 Td 16 TL ${lines.map((line) => `(${line.replace(/[()\\]/g, "")}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n"; const offsets: number[] = [];
  objects.forEach((object, index) => { offsets.push(body.length); body += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

async function signIn(page: Page, language: "en" | "nl") {
  await page.goto("/supervisie");
  await page.evaluate((lang) => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", lang); }, language);
  await page.reload();
  await page.locator(".access-form, .project-selection-grid").first().waitFor({ state: "visible" });
  const form = page.locator(".access-form");
  if (await form.isVisible().catch(() => false)) {
    await form.locator("input[type='email']").fill(email!);
    await form.locator("input[type='password']").fill(password!);
    await form.locator("button[type='submit']").click();
  }
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.locator(".sidebar, .mobile-bottom-nav").filter({ visible: true }).first()).toBeVisible();
}

async function api() {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const login = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (login.error) throw login.error;
  const project = await client.from("projects").select("id").eq("name", projectName).single();
  if (project.error) throw project.error;
  return { client, projectId: project.data.id as string };
}

test("the worklist shows the exact location of the source record and finds it by that text", async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const stamp = `${testInfo.project.name.slice(0, 3)}${Date.now().toString(36)}`.toUpperCase();
  const { client, projectId } = await api();
  const building = await client.from("buildings").select("id,name").eq("project_id", projectId).order("created_at").limit(1).single();
  if (building.error) throw building.error;
  const entry = async (title: string, buildingId: string | null, details: Record<string, unknown>, tag: string) => {
    const result = await client.rpc("create_project_register_entry", {
      p_project_id: projectId, p_building_id: buildingId, p_day_report_id: null, p_register_type: "works_completed", p_title: title,
      p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null, p_details: details, p_idempotency_key: `loc-${tag}-${stamp}`,
    });
    if (result.error) throw result.error;
  };
  await entry(`Balk ${stamp}`, building.data.id, { spec: { exact_location: `Grid B-3 ${stamp}` } }, "a");
  await entry(`Vloer ${stamp}`, building.data.id, {}, "b");
  await entry(`Dak ${stamp}`, null, {}, "c");

  await signIn(page, "nl");
  const search = async (needle: string) => {
    await openModule(page, "Rapid Verify");
    await page.locator(".rapid-entries").getByRole("button", { name: /Te verifiëren werk/ }).click();
    await page.getByRole("textbox", { name: "Zoeken" }).fill(needle);
  };
  for (const pass of ["first load", "after reload"]) {
    await search(`B-3 ${stamp}`);
    const rows = page.locator(".verification-row");
    await expect(rows, `${pass}: the title does not carry the location, the exact location does`).toHaveCount(1);
    await expect(rows.first()).toContainText(`Balk ${stamp}`);
    await expect(rows.first().locator(".ui-list-row__meta")).toContainText(`Grid B-3 ${stamp}`);
    await page.getByRole("textbox", { name: "Zoeken" }).fill(`Vloer ${stamp}`);
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator(".ui-list-row__meta"), "no exact location: the building").toContainText(building.data.name);
    await page.getByRole("textbox", { name: "Zoeken" }).fill(`Dak ${stamp}`);
    await expect(rows).toHaveCount(1);
    const meta = await rows.first().locator(".ui-list-row__meta").innerText();
    expect(meta, "an empty location is left out, never printed as undefined or null").not.toMatch(/undefined|null|\bGrid\b/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "no sideways scroll").toBeLessThanOrEqual(1);
    if (pass === "first load") await page.reload();
  }
  // The verify dialog starts from the same place.
  await page.getByRole("textbox", { name: "Zoeken" }).fill(`B-3 ${stamp}`);
  await page.locator(".verification-row").first().getByRole("button", { name: "Verifiëren" }).click();
  await expect(page.getByRole("dialog").getByLabel("Locatie op de bouwplaats")).toHaveValue(`Grid B-3 ${stamp}`);
});

test("a drawing and a BOQ item are sources of a check, and a new revision during the check shows the old source as superseded", async ({ page, browser }, testInfo) => {
  test.skip(!process.env.CODECO_E2E_FAKE_BLOB, "Needs the fake Blob stack.");
  test.setTimeout(420_000);
  const stamp = `${testInfo.project.name.slice(0, 3)}${Date.now().toString(36)}`.toUpperCase();
  const { client, projectId } = await api();
  const boq = await client.rpc("create_project_register_entry", {
    p_project_id: projectId, p_building_id: null, p_day_report_id: null, p_register_type: "boq", p_title: `Beton C30/37 ${stamp}`,
    p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null, p_details: { description: "Constructiebeton sterkteklasse C30/37", unit: "m3" }, p_idempotency_key: `boq-${stamp}`,
  });
  if (boq.error) throw boq.error;

  await signIn(page, "en");
  await openModule(page, "Project Documents");
  const register = page.locator(".document-register");
  await expect(register).toBeVisible({ timeout: 30_000 });
  const registerDocument = async (number: string, title: string, kind: string, lines: string[]) => {
    await register.getByRole("button", { name: "Register document" }).click();
    const dialog = page.getByRole("dialog", { name: "Register document" });
    await dialog.getByLabel("Document number").fill(number);
    await dialog.getByLabel("Title (required)").fill(title);
    await dialog.getByLabel("Revision (as on the document)").fill("A");
    await dialog.getByLabel("Document type").selectOption(kind);
    await dialog.getByLabel("File").setInputFiles({ name: `${number}.pdf`, mimeType: "application/pdf", buffer: textPdf(lines) });
    await dialog.getByRole("button", { name: "Register", exact: true }).click();
    await expect(dialog).toHaveCount(0, { timeout: 60_000 });
  };
  await registerDocument(`DR-${stamp}`, `Drawing ${stamp}`, "drawing", ["Foundation beam detail", "Concrete class C30/37", "Cover 40 mm"]);
  await registerDocument(`SB-${stamp}`, `Datasheet ${stamp}`, "submittal", ["Datasheet concrete", "Concrete class C25/30", "Cover 45 mm"]);
  // The app still writes its own address right after the dialog closes; a reload in that same instant is cancelled by it.
  await expect(register.getByText(`Datasheet ${stamp}`).first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();

  const pick = async (select: ReturnType<Page["locator"]>, text: string) => {
    const option = select.locator("option", { hasText: text });
    await expect(option).toHaveCount(1);
    await select.selectOption(await option.getAttribute("value") ?? "");
  };
  const fillRow = async (check: ReturnType<Page["locator"]>, submitted: string, result: string) => {
    const row = check.locator(".spec-compliance-row").first();
    await row.getByLabel("Parameter").fill("Strength class");
    await row.getByLabel("Required value").fill("C30/37");
    await row.getByLabel("Submitted value").fill(submitted);
    await row.getByLabel("Result").selectOption(result);
  };
  const sign = async (check: ReturnType<Page["locator"]>) => {
    await check.getByRole("button", { name: "Sign now" }).click();
    await finishSigning(page, { skip: false });
    await check.getByRole("button", { name: "Sign and store the check" }).click();
  };

  // Check 1: the drawing is the source. It stays open (unsigned) while the drawing gets a new revision.
  await openModule(page, "Rapid Verify");
  await page.locator(".rapid-entries").getByRole("button", { name: /Start spec compliance check/ }).click();
  const check = page.locator(".spec-compliance");
  await pick(check.getByLabel("Submittal / datasheet to check"), `SB-${stamp}`);
  await check.getByLabel("Kind of source").selectOption("document");
  await pick(check.getByLabel(/Source: bestek, drawing or BOQ/), `DR-${stamp}`);
  await check.getByLabel("Section / clause").fill("Drawing detail 1");
  await fillRow(check, "C25/30", "does_not_comply");
  await expect(check.locator("select option", { hasText: `DR-${stamp}` }).first()).toContainText("rev A");
  await expect(page.locator(".field-warning").filter({ hasText: /superseded/ })).toHaveCount(0);

  // Another session uploads revision B and a reviewer approves it, while check 1 is open.
  const second = await (await browser.newContext({ viewport: page.viewportSize() ?? undefined, baseURL: testInfo.project.use.baseURL })).newPage();
  await signIn(second, "en");
  await openModule(second, "Project Documents");
  const secondRegister = second.locator(".document-register");
  await expect(secondRegister).toBeVisible({ timeout: 30_000 });
  await secondRegister.getByRole("button", { name: `Drawing ${stamp}` }).first().click();
  const detail = second.locator(".document-detail, [role='dialog']").filter({ has: second.getByRole("button", { name: "Upload new revision" }) }).first();
  await detail.getByRole("button", { name: "Upload new revision" }).click();
  await detail.getByLabel("Revision mark").fill("B");
  await detail.locator("input[type='file']").setInputFiles({ name: `DR-${stamp}-B.pdf`, mimeType: "application/pdf", buffer: textPdf(["Foundation beam detail", "Concrete class C35/45", "Cover 50 mm"]) });
  await detail.getByRole("button", { name: "Upload revision B" }).click();
  await expect(detail.getByText("B · current")).toBeVisible({ timeout: 60_000 });
  await detail.getByRole("button", { name: "Review status" }).click();
  await detail.getByLabel(/New status for revision/).selectOption("approved");
  await detail.getByRole("button", { name: "Save status" }).click();
  await expect(detail.getByText("B · current")).toBeVisible({ timeout: 30_000 });
  await second.context().close();

  // Back in the open check: the drawing is now shown as superseded.
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange"))); // what returning to the tab does
  await expect(page.locator(".field-warning").filter({ hasText: /superseded/ })).toBeVisible({ timeout: 30_000 });
  await expect(check.locator("select option", { hasText: `DR-${stamp}` }).first()).toContainText("superseded");
  await sign(check);
  const stored = check.locator(".spec-compliance-list li").filter({ hasText: `SB-${stamp}` }).first();
  await expect(stored).toContainText("Does not comply");
  await expect(stored).toContainText(`DR-${stamp}`);
  await expect(stored).toContainText("rev A");
  await expect(stored.locator(".spec-compliance-superseded")).toBeVisible();

  // Check 2: a BOQ item is the source.
  await pick(check.getByLabel("Submittal / datasheet to check"), `SB-${stamp}`);
  await check.getByLabel("Kind of source").selectOption("boq");
  await pick(check.getByRole("combobox", { name: "BOQ item", exact: true }), `Beton C30/37 ${stamp}`);
  await check.getByLabel("Section / clause").fill("BOQ post 03.10");
  await expect(check.locator(".compliance-pane-boq")).toContainText("C30/37");
  await fillRow(check, "C25/30", "does_not_comply");
  await sign(check);
  await expect(check.locator(".spec-compliance-list li").filter({ hasText: "BOQ" }).first()).toContainText("Does not comply");

  // The stored check keeps the revision that was really used, and the new revision exists beside it.
  const saved = await client.from("spec_compliance_checks").select("requirement_file_id,requirement_label,subject_label,rows,signed_by,signature_image").eq("project_id", projectId).ilike("requirement_label", `%DR-${stamp}%`).single();
  expect(saved.error).toBeNull();
  expect(saved.data!.requirement_label).toContain("rev A");
  expect(saved.data!.subject_label).toContain("rev A");
  expect(saved.data!.signed_by).toBeTruthy();
  const revisions = await client.from("project_document_revisions").select("file_id,revision,superseded_at").eq("project_id", projectId).in("revision", ["A", "B"]);
  const usedRevision = (revisions.data ?? []).find((row) => row.file_id === saved.data!.requirement_file_id);
  expect(usedRevision?.revision, "the stored check points at revision A, not the newer B").toBe("A");
  expect(usedRevision?.superseded_at).not.toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "no sideways scroll").toBeLessThanOrEqual(1);
});
