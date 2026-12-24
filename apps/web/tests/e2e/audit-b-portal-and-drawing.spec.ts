import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openModule } from "./section-nav";

/** Audit 2026-12-23, items 40 and 43. Local fixture stack only. */
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

test.skip(!url || !key || !email || !password, "A local fixture account is required (tests/e2e/seed-local-fixtures.mjs).");
test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "desktop-office", "Run once."); test.setTimeout(240_000); });

async function preferences(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("codeco-language-choice", "en"); localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    for (const side of ["contractor", "client"]) localStorage.setItem(`codeco-portal-guide-seen-v1-${side}`, "yes");
  });
}

function onePagePdf() {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>"];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => { const at = body.length; body += `${index + 1} 0 obj\n${object}\nendobj\n`; return at; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${body}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "latin1");
}

test("audit 40: two fingers enlarge the drawing in a form", async ({ page }) => {
  test.skip(!process.env.CODECO_E2E_FAKE_BLOB, "A drawing upload needs the fake Blob stack.");
  const number = `Z-${Date.now().toString(36).toUpperCase()}`;
  await preferences(page);
  await page.goto("/supervisie");
  await page.locator(".access-form input[type='email']").fill(email!);
  await page.locator(".access-form input[type='password']").fill(password!);
  await page.locator(".access-form button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();

  await openModule(page, "Project Documents");
  await page.locator(".document-register").getByRole("button", { name: "Register document" }).click();
  const dialog = page.getByRole("dialog", { name: "Register document" });
  await dialog.getByLabel("Document number").fill(number);
  await dialog.getByLabel("Title (required)").fill(`Zoom plan ${number}`);
  await dialog.getByLabel("Revision (as on the document)").fill("A");
  await dialog.getByLabel("Document type").selectOption("drawing");
  await dialog.getByLabel("Status").selectOption("for_construction");
  await dialog.getByLabel("File").setInputFiles({ name: `${number}.pdf`, mimeType: "application/pdf", buffer: onePagePdf() });
  await dialog.getByRole("button", { name: "Register", exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 60_000 });

  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='issues']").click();
  const block = page.locator("[data-location-block='issue']");
  const select = block.locator(".drawing-inline-select select");
  const option = select.locator("option", { hasText: number });
  await expect(option).toHaveCount(1);
  await select.selectOption(await option.getAttribute("value") ?? "");
  const surface = block.locator(".drawing-canvas-surface");
  await expect(surface.locator("canvas")).toBeVisible({ timeout: 30_000 });
  await expect(block.locator(".drawing-loading")).toHaveCount(0);

  const box = (await surface.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const finger = (type: string, pointerId: number, clientX: number) =>
    surface.dispatchEvent(type, { pointerId, pointerType: "touch", isPrimary: pointerId === 1, button: 0, bubbles: true, clientX, clientY: y });
  await finger("pointerdown", 1, x - 20);
  await finger("pointerdown", 2, x + 20);
  await finger("pointermove", 2, x + 120);
  await finger("pointerup", 2, x + 120);
  await finger("pointerup", 1, x - 20);
  await expect.poll(() => block.locator(".drawing-viewport-content").evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a)).toBeGreaterThan(1.5);
});

test("audit 43: a contractor's half-written answer is still there after closing", async ({ page, request }) => {
  if (!["127.0.0.1", "localhost"].includes(new URL(url!).hostname)) throw new Error("Accounts are only made on a local stack.");
  const lead = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
  const session = await lead.auth.signInWithPassword({ email: email!, password: password! });
  if (session.error) throw session.error;
  const project = await lead.from("projects").select("id,organization_id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const party = await lead.from("parties").select("id").eq("project_id", project.data.id).eq("party_type", "contractor").eq("active", true).limit(1).single();
  if (party.error) throw party.error;
  const building = await lead.from("buildings").select("id").eq("project_id", project.data.id).limit(1).single();
  if (building.error) throw building.error;
  const stamp = Date.now().toString(36);
  const name = `Pin draft ${stamp}`;
  const account = await request.post("/api/admin/pin-accounts", {
    headers: { authorization: `Bearer ${session.data.session!.access_token}` },
    data: { organizationId: project.data.organization_id, projectId: project.data.id, partyId: party.data.id, roleCode: "contractor_representative", loginName: name, pin: "4821" },
  });
  expect(account.ok(), await account.text()).toBe(true);
  const action = await lead.rpc("create_project_action", {
    p_project_id: project.data.id, p_building_id: building.data.id, p_location_node_id: null, p_title: `Audit 43 ${stamp}`, p_description: "Written by an audit test.",
    p_owner_party_id: party.data.id, p_owner_user_id: null, p_due_at: new Date(Date.now() + 86_400_000).toISOString(), p_priority: "normal", p_idempotency_key: `audit-43-${stamp}`,
  });
  if (action.error) throw action.error;
  // Making the action for the contractor party puts it in that portal by itself.
  await preferences(page);
  await page.goto("/supervisie");
  // A slow answer about the rights: the supervisor's screen must not be shown meanwhile.
  await page.route("**/rest/v1/rpc/my_project_permissions", async (route) => { await new Promise((done) => setTimeout(done, 2_500)); await route.continue(); });
  await page.getByRole("tab", { name: "With PIN" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("PIN", { exact: true }).fill("4821");
  await page.locator(".access-form button[type='submit']").click();
  const portal = page.locator(".portal-shell");
  // Someone with one project goes straight to it.
  const supervisorMenu = page.getByRole("complementary", { name: "Main navigation" });
  await expect(portal.or(supervisorMenu).first()).toBeVisible({ timeout: 30_000 });
  await expect(supervisorMenu).toHaveCount(0);
  const row = portal.locator(".portal-row").filter({ hasText: `Audit 43 ${stamp}` }).first();
  await row.click();
  const dialog = page.getByRole("dialog", { name: `Audit 43 ${stamp}` });
  await dialog.getByRole("group", { name: "Your step" }).getByRole("button", { name: "Comment" }).click();
  await dialog.locator(".portal-response-form textarea").first().fill("Half written answer");
  await expect(dialog.locator(".draft-notice")).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await row.click();
  await expect(dialog.locator(".portal-response-form textarea").first()).toHaveValue("Half written answer");
});
