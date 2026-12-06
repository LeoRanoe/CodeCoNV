import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { openModule, openSection } from "./section-nav";

/**
 * Review project (synthetic, local/test environment only): after seed-review-project.mjs this spec registers the
 * documents of the Rapid Verify review (a bestek with C30/37, a certificate with C25/30 and one with C30/37, work
 * evidence), creates two Materials Deliveries and one finished work item with their attachments, and signs ONE
 * example check ("Complies") so the history already shows how a signed check comes back. The check of the
 * C25/30 delivery ("Does not comply") is left for the reviewer.
 *
 * Runs only with CODECO_REVIEW=1 and the credentials file the seed wrote (outside the repository).
 * With CODECO_REVIEW_SHOTS=<dir> a second test writes the Dutch screenshots of the handleiding there.
 */
const credentialsFile = process.env.CODECO_REVIEW_CREDENTIALS ?? join(tmpdir(), "codeco-review-credentials.json");
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const shots = process.env.CODECO_REVIEW_SHOTS;
test.skip(process.env.CODECO_REVIEW !== "1", "Review project setup only runs with CODECO_REVIEW=1.");
test.skip(!process.env.CODECO_E2E_FAKE_BLOB, "Needs the fake Blob stack for document uploads.");

const credentials = () => JSON.parse(readFileSync(credentialsFile, "utf8")) as { project: string; accounts: Record<string, { email: string; password: string }> };

function textPdf(lines: string[]) {
  const stream = `BT /F1 12 Tf 50 780 Td 16 TL ${lines.map((line) => `(${line.replace(/[()\\]/g, "")}) Tj T*`).join(" ")} ET`;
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

async function signIn(page: Page, language: "en" | "nl") {
  const { project, accounts } = credentials();
  await page.goto("/supervisie");
  await page.evaluate((lang) => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    localStorage.setItem("codeco-language-choice", lang);
  }, language);
  await page.reload();
  await page.locator(".access-form, .project-selection-grid").first().waitFor({ state: "visible" });
  const form = page.locator(".access-form");
  if (await form.isVisible().catch(() => false)) {
    await form.locator("input[type='email']").fill(accounts.supervisor.email);
    await form.locator("input[type='password']").fill(accounts.supervisor.password);
    await form.locator("button[type='submit']").click();
  }
  await page.getByRole("button", { name: new RegExp(project.replace(/[()]/g, "\\$&")) }).first().click();
  await expect(page.locator(".sidebar, .mobile-bottom-nav").filter({ visible: true }).first()).toBeVisible();
}

test("the review project gets its documents, two deliveries, one work item and one signed example check", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "Setup runs once, on desktop.");
  test.setTimeout(420_000);
  const { accounts } = credentials();
  await signIn(page, "en");

  const supervisor = createClient(url!, key!, { auth: { persistSession: false } });
  const login = await supervisor.auth.signInWithPassword(accounts.supervisor);
  if (login.error) throw login.error;
  const project = await supervisor.from("projects").select("id").eq("code", "REVIEW-001").single();
  if (project.error) throw project.error;
  const known = async (number: string) => (await supervisor.from("files").select("id").eq("project_id", project.data.id).eq("original_name", `${number}.pdf`).maybeSingle()).data?.id as string | undefined;

  await openModule(page, "Project Documents");
  const register = page.locator(".document-register");
  await expect(register).toBeVisible({ timeout: 30_000 });
  const registerDocument = async (number: string, title: string, kind: string, lines: string[]) => {
    if (await known(number)) return;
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
  await registerDocument("RV-BESTEK-01", "Bestek betonwerk (voorbeeld)", "specification", ["Artikel 4.3 Beton", "Sterkteklasse beton minimaal C30/37", "Dekking wapening minimaal 40 mm"]);
  await registerDocument("RV-CERT-A", "Certificaat betonlevering A (voorbeeld)", "submittal", ["Certificaat betonlevering A", "Sterkteklasse C25/30", "Dekking wapening 45 mm"]);
  await registerDocument("RV-CERT-B", "Certificaat betonlevering B (voorbeeld)", "submittal", ["Certificaat betonlevering B", "Sterkteklasse C30/37", "Dekking wapening 45 mm"]);
  await registerDocument("RV-TEKENING-01", "Tekening funderingsbalken (voorbeeld)", "drawing", ["Tekening funderingsbalk as B-3", "Sterkteklasse beton C30/37", "Dekking wapening 40 mm"]);
  await registerDocument("RV-WERKBEWIJS", "Werkbewijs funderingsbalk as B-3 (voorbeeld)", "submittal", ["Werkbewijs funderingsbalk as B-3", "Gestort en afgewerkt, bekisting verwijderd"]);

  const fileId = async (number: string) => { const id = await known(number); if (!id) throw new Error(`${number} was not registered`); return id; };
  const entry = async (type: string, title: string, details: Record<string, unknown>, idem: string) => {
    const result = await supervisor.rpc("create_project_register_entry", {
      p_project_id: project.data.id, p_building_id: null, p_day_report_id: null, p_register_type: type, p_title: title,
      p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null, p_details: details, p_idempotency_key: idem,
    });
    if (result.error) throw result.error;
  };
  const group = "Concrete & Precast";
  await entry("delivery", "Betonlevering A (certificaat C25/30)", { spec: { material_group: group }, attachment_files: [{ file_id: await fileId("RV-CERT-A"), name: "RV-CERT-A.pdf", kind: "certificate" }] }, "review-delivery-a");
  await entry("delivery", "Betonlevering B (certificaat C30/37)", { spec: { material_group: group }, attachment_files: [{ file_id: await fileId("RV-CERT-B"), name: "RV-CERT-B.pdf", kind: "certificate" }] }, "review-delivery-b");
  await entry("works_completed", "Funderingsbalk gestort en afgewerkt", { spec: { exact_location: "Grid B-3" }, attachment_files: [{ file_id: await fileId("RV-WERKBEWIJS"), name: "RV-WERKBEWIJS.pdf", kind: "evidence" }] }, "review-work-1");
  await entry("works_completed", "Dekvloer begane grond afgewerkt (zonder locatie)", {}, "review-work-2");
  await page.reload();

  // One signed example check (delivery B complies) so the history shows a finished check.
  await openModule(page, "Rapid Verify");
  await page.locator(".rapid-entries").getByRole("button", { name: /Start spec compliance check/ }).click();
  const check = page.locator(".spec-compliance");
  await expect(check).toBeVisible();
  const done = check.locator(".spec-compliance-list li").filter({ hasText: "Betonlevering B" });
  if (await done.count()) return;
  await check.getByLabel("What is checked").selectOption("delivery");
  const choose = async (select: ReturnType<Page["locator"]>, text: string) => {
    const option = select.locator("option", { hasText: text });
    await expect(option).toHaveCount(1);
    await select.selectOption(await option.getAttribute("value") ?? "");
  };
  await choose(check.getByRole("combobox", { name: "Materials Delivery", exact: true }), "Betonlevering B");
  await choose(check.getByRole("combobox", { name: "Attachment of the record" }), "RV-CERT-B");
  await choose(check.getByLabel(/Source: bestek, drawing or BOQ/), "RV-BESTEK-01");
  await check.getByLabel("Section / clause").fill("Bestek artikel 4.3 Beton");
  const row = check.locator(".spec-compliance-row").first();
  await row.getByLabel("Parameter").fill("Sterkteklasse");
  await row.getByLabel("Required value").fill("C30/37");
  await row.getByLabel("Submitted value").fill("C30/37");
  await row.getByLabel("Result").selectOption("complies");
  await check.getByRole("button", { name: "Sign now" }).click();
  await finishSigning(page, { skip: false });
  await check.getByRole("button", { name: "Sign and store the check" }).click();
  await expect(check.locator(".spec-compliance-list li").first()).toContainText("Complies");
});

test("Dutch screenshots of the review route for the handleiding", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office" || !shots, "Only with CODECO_REVIEW_SHOTS on desktop.");
  test.setTimeout(240_000);
  mkdirSync(shots!, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, "nl");
  await openModule(page, "Rapid Verify");
  await expect(page.locator(".rapid-entries")).toBeVisible();
  await page.screenshot({ path: join(shots!, "01-rapid-verify-start.png") });
  await page.locator(".rapid-entries").getByRole("button", { name: /Te verifiëren werk/ }).click();
  await expect(page.locator(".verification-row").first()).toBeVisible();
  await page.screenshot({ path: join(shots!, "02-te-verifieren-werk.png") });
  await openSection(page, /Bestekcontrole starten/);
  const check = page.locator(".spec-compliance");
  await expect(check).toBeVisible();
  await check.getByLabel("Wat wordt gecontroleerd").selectOption("delivery");
  await check.getByRole("combobox", { name: "Materiaallevering", exact: true }).selectOption({ label: (await check.getByRole("combobox", { name: "Materiaallevering", exact: true }).locator("option", { hasText: "Betonlevering A" }).textContent())! });
  await check.getByRole("combobox", { name: "Bijlage van de registratie" }).selectOption({ index: 1 });
  await check.getByLabel(/Bron: bestek, tekening of BOQ/).selectOption({ label: (await check.getByLabel(/Bron: bestek, tekening of BOQ/).locator("option", { hasText: "RV-BESTEK-01" }).textContent())! });
  await check.getByLabel("Artikel / paragraaf").fill("Bestek artikel 4.3 Beton");
  await expect(page.locator(".compliance-viewer canvas")).toHaveCount(2, { timeout: 30_000 });
  await check.locator("#cs-1").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(shots!, "03-stap-1-inzending-en-bron.png") });
  const row = check.locator(".spec-compliance-row").first();
  await row.getByLabel("Parameter").fill("Sterkteklasse");
  await row.getByLabel("Vereiste waarde").fill("C30/37");
  await row.getByLabel("Aangeboden waarde").fill("C25/30");
  await row.getByLabel("Resultaat").selectOption("does_not_comply");
  await check.locator("#cs-2").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(shots!, "04-stap-2-vergelijken.png") });
  await check.locator("#cs-3").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(shots!, "05-stap-3-beoordelen-en-ondertekenen.png") });
  await check.locator(".spec-compliance-list").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(shots!, "06-bewaarde-controles.png") });
});
