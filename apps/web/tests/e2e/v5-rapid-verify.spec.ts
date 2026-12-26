import { createClient } from "@supabase/supabase-js";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { finishSigning } from "./sign-popup";
import { openModule, openSection } from "./section-nav";

/**
 * V5-10 · Word §10.1: the spec compliance check of Rapid Verify. A Materials Delivery record with its certificate is
 * checked against the bestek; its requirements are saved as the list of the material group and loaded again; a failed
 * check creates an Issue; a check with comments is resolved with a note; a failed check of a submittal returns it to
 * the contractor (the revision goes to Revise & resubmit). Synthetic documents on the local stack with the fake Blob.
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
test.skip(!uploads, "Needs the fake Blob stack for document uploads.");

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

async function api() {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (result.error) throw result.error;
  return client;
}

async function openCompliance(page: Page) {
  await openModule(page, "Rapid Verify");
  const check = page.locator(".spec-compliance");
  // The large button stands on the first screen; after a check the section is still open, so a next one starts there.
  if (!(await check.isVisible())) await page.locator(".rapid-entries").getByRole("button", { name: /Start spec compliance check/ }).click();
  await expect(check).toBeVisible();
  return check;
}

const pick = async (select: Locator, text: string) => {
  const option = select.locator("option", { hasText: text });
  await expect(option).toHaveCount(1);
  await select.selectOption(await option.getAttribute("value") ?? "");
};

async function fillRow(check: Locator, values: { parameter: string; required: string; submitted: string; result: string }) {
  const row = check.locator(".spec-compliance-row").last();
  await row.getByLabel("Parameter").fill(values.parameter);
  await row.getByLabel("Required value").fill(values.required);
  await row.getByLabel("Submitted value").fill(values.submitted);
  await row.getByLabel("Result").selectOption(values.result);
}

async function signAndStore(page: Page, check: Locator) {
  await check.getByRole("button", { name: "Sign now" }).click();
  await finishSigning(page, { skip: false });
  await check.getByRole("button", { name: "Sign and store the check" }).click();
}

test("Rapid Verify checks a delivery's certificate, keeps requirement lists and follows up", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough for the workflow.");
  test.setTimeout(300_000);
  const stamp = Date.now().toString(36).toUpperCase();
  // A material group from the Excel list (Materials Delivery row 7); its requirement list gets a new version per save.
  const group = "Concrete & Precast";
  await signIn(page);

  // Project Documents: a submittal (the certificate of the delivery) and the bestek.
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
  await registerDocument(`CERT-${stamp}`, `Mill certificate ${stamp}`, "submittal", ["Concrete strength class C25/30"]);
  await registerDocument(`SUB-${stamp}`, `Datasheet ${stamp}`, "submittal", ["Concrete strength class C25/30", "Cover 45 mm"]);
  await registerDocument(`BEST-${stamp}`, `Bestek ${stamp}`, "specification", ["Clause 4.3 Concrete", "Strength class minimum C30/37"]);

  // A Materials Delivery with the certificate attached (synthetic, through the register function of the app).
  const client = await api();
  const project = await client.from("projects").select("id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const certificate = await client.from("files").select("id").eq("project_id", project.data.id).eq("original_name", `CERT-${stamp}.pdf`).single();
  if (certificate.error) throw certificate.error;
  const delivery = await client.rpc("create_project_register_entry", {
    p_project_id: project.data.id, p_building_id: null, p_day_report_id: null, p_register_type: "delivery", p_title: `Ready-mix ${stamp}`,
    p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null,
    p_details: { spec: { material_group: group }, attachment_files: [{ file_id: certificate.data.id, name: `CERT-${stamp}.pdf`, kind: "certificate" }] },
    p_idempotency_key: `rv-delivery-${stamp}`,
  });
  if (delivery.error) throw delivery.error;
  await page.reload();
  await expect(page.locator(".sidebar, .mobile-bottom-nav").filter({ visible: true }).first()).toBeVisible();

  // 1. A delivery record with its certificate against the bestek clause; the group comes from the delivery.
  let check = await openCompliance(page);
  await check.getByLabel("What is checked").selectOption("delivery");
  await pick(check.getByRole("combobox", { name: "Materials Delivery", exact: true }), `Ready-mix ${stamp}`);
  await pick(check.getByRole("combobox", { name: "Attachment of the record" }), `CERT-${stamp}`);
  await pick(check.getByLabel(/Source: bestek, drawing or BOQ/), `BEST-${stamp}`);
  await expect(check.getByLabel("Material group (optional)")).toHaveValue(group);
  await check.getByLabel("Section / clause").fill("Bestek § 4.3 Beton");
  await expect(page.locator(".compliance-viewer canvas")).toHaveCount(2, { timeout: 30_000 });
  await fillRow(check, { parameter: "Strength class", required: "C30/37", submitted: "C25/30", result: "does_not_comply" });
  // The requirements become the list of the material group, loaded again on the next check.
  await check.getByRole("button", { name: "Save these requirements as the list for this material group" }).click();
  await expect(check.locator("[data-requirement-list]")).toContainText(/version \d+, 1 rows/);
  await signAndStore(page, check);
  const stored = check.locator(".spec-compliance-list li").first();
  await expect(stored).toContainText("Does not comply");
  // A record is not a submittal revision: NCR or Issue, no return.
  await expect(stored.getByRole("button", { name: "Return to contractor" })).toHaveCount(0);
  await stored.getByRole("button", { name: "Create issue" }).click();
  await expect(stored).toContainText("Issue created");
  await page.screenshot({ path: testInfo.outputPath("rapid-verify-delivery-check.png"), fullPage: true });

  // 2. A submittal with a requirement that is not stated: complies with comments, resolved with a note.
  check = await openCompliance(page);
  await check.getByLabel("What is checked").selectOption("document");
  await pick(check.getByLabel("Submittal / datasheet to check"), `SUB-${stamp}`);
  await pick(check.getByLabel(/Source: bestek, drawing or BOQ/), `BEST-${stamp}`);
  await check.getByLabel("Material group (optional)").fill(group);
  await check.locator("[data-requirement-list]").click();
  await expect(check.locator(".spec-compliance-row").first().getByLabel("Parameter")).toHaveValue("Strength class");
  await check.locator(".spec-compliance-row").first().getByLabel("Submitted value").fill("C30/37");
  await check.locator(".spec-compliance-row").first().getByLabel("Result").selectOption("complies");
  await check.getByRole("button", { name: "Add row" }).click();
  await fillRow(check, { parameter: "Cover", required: "40 mm", submitted: "", result: "not_stated" });
  await check.getByLabel("Section / clause").fill("Bestek § 4.3 Beton");
  await signAndStore(page, check);
  const withComments = check.locator(".spec-compliance-list li").first();
  await expect(withComments).toContainText("Complies with comments");
  await withComments.getByPlaceholder("How were the comments resolved?").fill("Cover confirmed on shop drawing rev B");
  await withComments.getByRole("button", { name: "Mark resolved" }).click();
  await expect(withComments).toContainText("Resolved: Cover confirmed on shop drawing rev B");

  // 3. The same submittal fails: it is returned to the contractor, whose revision goes to Revise & resubmit.
  check = await openCompliance(page);
  await check.getByLabel("What is checked").selectOption("document");
  await pick(check.getByLabel("Submittal / datasheet to check"), `SUB-${stamp}`);
  await pick(check.getByLabel(/Source: bestek, drawing or BOQ/), `BEST-${stamp}`);
  await check.getByLabel("Section / clause").fill("Bestek § 4.3 Beton");
  await fillRow(check, { parameter: "Strength class", required: "C30/37", submitted: "C25/30", result: "does_not_comply" });
  await signAndStore(page, check);
  const failed = check.locator(".spec-compliance-list li").first();
  await failed.getByPlaceholder("Reason for the contractor").fill("Strength class C25/30 is below C30/37");
  // A refusal is said at the check itself, not only in the form far above the list.
  await page.route("**/rest/v1/rpc/return_spec_check_submittal", (route) => route.fulfill({
    status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify({ code: "22023", message: "The checked file is not a revision of the Project Documents register", details: null, hint: null }),
  }), { times: 1 });
  await failed.getByRole("button", { name: "Return to contractor" }).click();
  await expect(failed.getByRole("alert")).toContainText("not a revision of the Project Documents register");
  await failed.getByRole("button", { name: "Return to contractor" }).click();
  await expect(failed).toContainText("Returned to the contractor");
  const submittal = await client.from("files").select("id").eq("project_id", project.data.id).eq("original_name", `SUB-${stamp}.pdf`).single();
  const revision = await client.from("project_document_revisions").select("review_status,review_comment").eq("file_id", submittal.data!.id).single();
  expect(revision.data).toMatchObject({ review_status: "revise_resubmit", review_comment: "Strength class C25/30 is below C30/37" });

  // 4. After a reload the stored checks keep their result and follow-up; Actions holds only the returned check.
  await page.reload();
  check = await openCompliance(page);
  const ours = check.locator(".spec-compliance-list li").filter({ hasText: stamp });
  await expect(ours.filter({ hasText: "Returned to the contractor" })).toHaveCount(1);
  await expect(ours.filter({ hasText: "Resolved: Cover confirmed on shop drawing rev B" })).toHaveCount(1);
  await expect(ours.filter({ hasText: "Issue created" })).toHaveCount(1);
  await openModule(page, "Actions");
  await openSection(page, /Follow-up per form/);
  const followUps = page.locator("[data-auto-actions]");
  await expect(followUps).toBeVisible();
  // The Issue created from a check is listed under Issues; of the checks themselves only the returned submittal waits.
  const rows = followUps.locator("tbody tr").filter({ hasText: stamp }).filter({ hasText: "Spec compliance check" });
  await expect(rows, "only the returned submittal waits on the contractor").toHaveCount(1);
  await expect(rows.first()).toContainText("Does not comply");
  await page.screenshot({ path: testInfo.outputPath("rapid-verify-after-reload-actions.png"), fullPage: true });
});
