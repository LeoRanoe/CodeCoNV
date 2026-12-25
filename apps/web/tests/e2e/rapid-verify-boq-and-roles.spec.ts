import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { openModule } from "./section-nav";

/**
 * Rapid Verify, Word 10.1: a BOQ item is a source of a compliance check (stored with source, status and clause per row),
 * the two entries of the first screen open the right lists in both languages on every width, and an account that may not
 * verify cannot sign a check.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const clientEmail = process.env.CODECO_E2E_CLIENT_EMAIL;
const clientPassword = process.env.CODECO_E2E_CLIENT_PASSWORD;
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

async function signIn(page: Page, who: { email: string; password: string }, language: "en" | "nl") {
  await page.goto("/supervisie");
  await page.evaluate((lang) => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", lang); }, language);
  await page.reload();
  await page.locator(".access-form, .project-selection-grid").first().waitFor({ state: "visible" });
  const form = page.locator(".access-form");
  if (await form.isVisible().catch(() => false)) {
    await form.locator("input[type='email']").fill(who.email);
    await form.locator("input[type='password']").fill(who.password);
    await form.locator("button[type='submit']").click();
  }
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.locator(".sidebar, .mobile-bottom-nav").filter({ visible: true }).first()).toBeVisible();
}

for (const language of ["en", "nl"] as const) {
  test(`the first screen of Rapid Verify has two clear entries (${language})`, async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, { email: email!, password: password! }, language);
    await openModule(page, "Rapid Verify");
    const entries = page.locator(".rapid-entries");
    await expect(entries).toBeVisible();
    const work = language === "en" ? /Work to verify/ : /Te verifiëren werk/;
    const spec = language === "en" ? /Start spec compliance check/ : /Bestekcontrole starten/;
    await expect(entries.getByRole("button", { name: work })).toBeVisible();
    await expect(entries.getByRole("button", { name: spec })).toBeVisible();
    await expect(page.getByRole("button", { name: language === "en" ? "Search project documents" : "Zoeken in projectdocumenten" }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "no sideways scroll").toBeLessThanOrEqual(1);
    await entries.getByRole("button", { name: spec }).click();
    await expect(page.locator(".spec-compliance")).toBeVisible();
    for (const id of ["cs-1", "cs-2", "cs-3"]) await expect(page.locator(`#${id}`)).toBeAttached();
  });
}

test("a BOQ item is a source of a check and is stored with source, status and clause per row", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office" || !process.env.CODECO_E2E_FAKE_BLOB, "Needs the fake Blob stack; one viewport.");
  test.setTimeout(240_000);
  const stamp = Date.now().toString(36).toUpperCase();
  await signIn(page, { email: email!, password: password! }, "en");
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const login = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (login.error) throw login.error;
  const project = await client.from("projects").select("id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const boq = await client.rpc("create_project_register_entry", {
    p_project_id: project.data.id, p_building_id: null, p_day_report_id: null, p_register_type: "boq", p_title: `Beton C30/37 ${stamp}`,
    p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null, p_details: { description: "Constructiebeton sterkteklasse C30/37", unit: "m3" }, p_idempotency_key: `boq-${stamp}`,
  });
  if (boq.error) throw boq.error;
  await openModule(page, "Project Documents");
  const register = page.locator(".document-register");
  await expect(register).toBeVisible({ timeout: 30_000 });
  await register.getByRole("button", { name: "Register document" }).click();
  const dialog = page.getByRole("dialog", { name: "Register document" });
  await dialog.getByLabel("Document number").fill(`BQ-${stamp}`);
  await dialog.getByLabel("Title (required)").fill(`Datasheet ${stamp}`);
  await dialog.getByLabel("Revision (as on the document)").fill("A");
  await dialog.getByLabel("Document type").selectOption("submittal");
  await dialog.getByLabel("File").setInputFiles({ name: `BQ-${stamp}.pdf`, mimeType: "application/pdf", buffer: textPdf(["Sterkteklasse C25/30"]) });
  await dialog.getByRole("button", { name: "Register", exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 60_000 });
  await page.reload();

  await openModule(page, "Rapid Verify");
  await page.locator(".rapid-entries").getByRole("button", { name: /Start spec compliance check/ }).click();
  const check = page.locator(".spec-compliance");
  const pick = async (select: ReturnType<Page["locator"]>, text: string) => {
    const option = select.locator("option", { hasText: text });
    await expect(option).toHaveCount(1);
    await select.selectOption(await option.getAttribute("value") ?? "");
  };
  await pick(check.getByLabel("Submittal / datasheet to check"), `BQ-${stamp}`);
  await check.getByLabel("Kind of source").selectOption("boq");
  await pick(check.getByRole("combobox", { name: "BOQ item", exact: true }), `Beton C30/37 ${stamp}`);
  await check.getByLabel("Section / clause").fill("BOQ post 03.10");
  await expect(check.locator(".compliance-pane-boq")).toContainText("C30/37");
  const row = check.locator(".spec-compliance-row").first();
  await row.getByLabel("Parameter").fill("Strength class");
  await row.getByLabel("Required value").fill("C30/37");
  await row.getByLabel("Submitted value").fill("C25/30");
  await row.getByLabel("Result").selectOption("does_not_comply");
  await check.getByRole("button", { name: "Sign now" }).click();
  await finishSigning(page, { skip: false });
  await check.getByRole("button", { name: "Sign and store the check" }).click();
  const stored = check.locator(".spec-compliance-list li").first();
  await expect(stored).toContainText("Does not comply");
  await expect(stored).toContainText(`BOQ`);
  const saved = await client.from("spec_compliance_checks").select("requirement_file_id,requirement_label,clause,rows").eq("project_id", project.data.id).ilike("requirement_label", `%${stamp}%`).single();
  expect(saved.error).toBeNull();
  expect(saved.data!.requirement_file_id).toBeNull();
  expect(saved.data!.clause).toBe("BOQ post 03.10");
  expect((saved.data!.rows as Array<{ source: string; reference: string; source_status: string }>)[0]).toMatchObject({ reference: "BOQ post 03.10", source_status: "boq" });
  expect((saved.data!.rows as Array<{ source: string }>)[0].source).toContain("BOQ");
});

test("an account that may not verify is not offered Rapid Verify and the server refuses its check", async ({ page }, testInfo) => {
  test.skip(!clientEmail || !clientPassword, "Needs the client fixture account.");
  test.setTimeout(120_000);
  await signIn(page, { email: clientEmail!, password: clientPassword! }, "en");
  if (testInfo.project.name === "desktop-office") await expect(page.locator(".sidebar").getByRole("button", { name: "Rapid Verify", exact: true })).toHaveCount(0);
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const login = await client.auth.signInWithPassword({ email: clientEmail!, password: clientPassword! });
  if (login.error) throw login.error;
  const project = await client.from("projects").select("id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const refused = await client.rpc("record_spec_compliance_check", {
    p_project_id: project.data.id, p_subject_kind: "document", p_subject_file_id: null, p_subject_record_id: null, p_subject_label: "Not allowed",
    p_requirement_file_id: null, p_requirement_label: "Not allowed", p_clause: "1", p_material_group: null,
    p_rows: [{ parameter: "x", required: "", submitted: "", result: "complies", comment: "", page: "" }], p_comments: null,
    p_proposed_by_assistant: false, p_signed_by: "Client", p_signature_image: "data:image/png;base64,AA==", p_idempotency_key: `refused-${Date.now()}`,
  });
  expect(refused.error?.code).toBe("42501");
});
