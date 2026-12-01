import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openModule } from "./section-nav";

/**
 * V5-05 · Excel Materials Delivery rows 4-12 (v5.0), mockup 08: the purchase order is picked first. An order from the
 * project register (Management → Project information → Purchase orders) fills Supplier, Material group and category,
 * Description, the remaining Ordered quantity and Unit, which then follow the order read-only; a PO that is not in the
 * register is typed and those fields stay editable.
 *
 * Runs against the local fixture stack (tests/e2e/seed-local-fixtures.mjs); the supplier is synthetic.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const supplierName = "E2E Concrete Supply N.V.";

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key)) {
  throw new Error("CODECO_E2E_EMAIL, CODECO_E2E_PASSWORD and the local Supabase keys are required for the release gate.");
}
test.skip(!email || !password || !url || !key, "The fixture account and the local Supabase keys are required.");

test.beforeAll(async ({ }, testInfo) => {
  if ((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS)) return;
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const project = await client.from("projects").select("id,organization_id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const existing = await client.from("parties").select("id").eq("project_id", project.data.id).eq("name", supplierName);
  if (existing.error) throw existing.error;
  if (!existing.data.length) {
    const created = await client.from("parties").insert({ organization_id: project.data.organization_id, project_id: project.data.id, code: "E2ESUP", name: supplierName, party_type: "supplier", created_by: signedIn.data.user!.id });
    if (created.error) throw created.error;
  }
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

test("a delivery takes supplier, material and the remaining quantity from a register purchase order", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The flow is the same on every viewport.");
  test.setTimeout(180_000);
  const poNumber = `PO-E2E-${Date.now().toString(36).toUpperCase()}`;
  await signIn(page);

  // Management → Project information → Purchase orders.
  await openModule(page, "Management");
  const informationTab = page.getByRole("tab", { name: "Project information" }).first();
  if (!(await informationTab.isVisible().catch(() => false))) await page.locator(".section-nav__trigger").first().click();
  await informationTab.click();
  const register = page.locator(".purchase-order-register");
  await expect(register).toBeVisible();
  await register.getByLabel("PO number").fill(poNumber);
  await register.getByLabel("Supplier").selectOption({ label: supplierName });
  await register.getByLabel("Material group").selectOption("Concrete & Precast");
  await register.getByLabel("Material category").selectOption("Ready-mix concrete");
  await register.getByLabel("Material description / specification").fill("C25/30 ready-mix · slump 100 mm");
  await register.getByLabel("Ordered quantity").fill("24");
  await register.getByLabel("Unit").selectOption("m³");
  await register.getByRole("button", { name: "Add purchase order" }).click();
  await expect(register.locator("tr", { hasText: poNumber })).toContainText("24 m³");

  // Workspace → Materials Delivery: pick the order first.
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='materials-delivery']").click();
  const form = page.locator("[data-sheet-form='delivery']");
  await expect(form).toBeVisible();
  const po = form.locator("[data-spec-field='purchase_order']");
  const option = po.locator("select option", { hasText: poNumber });
  await expect(option).toHaveCount(1);
  await po.locator("select").selectOption(await option.getAttribute("value") ?? "");
  await expect(po.locator(".spec-record-chip")).toContainText(poNumber);
  const locked = (field: string) => form.locator(`.spec-locked[data-spec-field='${field}']`);
  await expect(locked("supplier")).toContainText(supplierName);
  await expect(locked("material_group")).toContainText("Concrete & Precast");
  await expect(locked("material_category")).toContainText("Ready-mix concrete");
  await expect(locked("material_specification")).toContainText("C25/30 ready-mix");
  await expect(locked("ordered_quantity")).toContainText("24");
  await expect(locked("unit")).toContainText("m³");
  await expect(locked("unit")).toContainText("From the purchase order");
  // Delivered quantity stays the receiver's own entry.
  await expect(form.locator("[data-spec-field='delivered_quantity'] input")).toBeEditable();
  // Ready-mix concrete opens the delivery ticket fields of row 9.3, as for a typed category.
  await expect(form.locator("[data-spec-field='ticket_number']")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("08-delivery-po-linked.png"), fullPage: true });

  // Unlinking makes the fields editable again; a PO that is not in the register is typed.
  await po.getByRole("button", { name: `Remove the link to ${poNumber}` }).click();
  await expect(form.locator(".spec-locked")).toHaveCount(0);
  await po.locator("select").selectOption("__typed");
  await po.getByRole("textbox", { name: /Purchase order/ }).fill("PO-HANDWRITTEN-7");
  await expect(form.locator("[data-spec-field='material_group'] select")).toBeEnabled();
  await expect(po.getByRole("textbox", { name: /Purchase order/ })).toHaveValue("PO-HANDWRITTEN-7");
  await po.getByRole("button", { name: "Choose from the register" }).click();
  await expect(po.locator(".spec-record-search select")).toBeVisible();
});
