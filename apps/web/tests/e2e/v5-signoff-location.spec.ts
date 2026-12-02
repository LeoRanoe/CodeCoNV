import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";
import { openModule } from "./section-nav";

/**
 * Client documentation as the lead (round 4, 28-11-2026):
 *  - O1 · Form Steps & Location row 2 / L3, mockups 05-07 and 10-14: the Location card ends in "Exact location / grid /
 *    level" as text on Issue, HSE, TI, CO, NCR, HSE Incident and the Project Delay Report; no GPS map in the form.
 *  - O2 · Excel v5.0 Materials Delivery, Lessons Learned, Agreements Made: no location row and Project hidden, so no
 *    building picker; the record is filed under the whole project.
 *  - O3 · Mockup 15 and Sign-off Workflow AGREEMENT-ACK-SUPERVISION: Recording supervisor, Contractor and Client
 *    representative cards.
 *  - O4 · Word v2.0 "no reviewer": the incident form asks for no HSE reviewer.
 *  - PDR rows 11-12 F: "Duration is" starts as Estimated.
 *  - Word v2.0 §7.3 / §14 "Send to app": a contractor who is not on site signs the saved agreement in their own portal;
 *    the signature lands in the record's sign-off log.
 * Local fixtures only; the contractor account is created on the local stack by this spec.
 */
const supervisor = { email: process.env.CODECO_E2E_EMAIL, password: process.env.CODECO_E2E_PASSWORD };
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const secret = process.env.CODECO_E2E_SECRET_KEY;
// Derived from the local service key, never written in the repository (as inspection-notification.spec.ts does).
const contractor = { email: "contractor-rep-a@codeco.test", password: `Cx-${createHash("sha256").update(`${secret ?? ""}:contractor-rep-a`).digest("base64url").slice(0, 28)}!1`, name: "Carla Contractor" };

test.skip(!supervisor.email || !supervisor.password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

async function api(account: { email?: string; password?: string }): Promise<SupabaseClient> {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email: account.email!, password: account.password! });
  if (result.error) throw new Error(`sign in failed: ${result.error.message}`);
  return client;
}

async function signIn(page: Page, account: { email?: string; password?: string }, landing: "workspace" | "portal" = "workspace") {
  await page.goto("/supervisie");
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-contractor", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-client", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  await page.locator(".access-form, .project-selection-grid").first().waitFor({ state: "visible" });
  const form = page.locator(".access-form");
  if (await form.isVisible().catch(() => false)) {
    await form.locator("input[type='email']").fill(account.email!);
    await form.locator("input[type='password']").fill(account.password!);
    await form.locator("button[type='submit']").click();
  }
  const project = page.getByRole("button", { name: new RegExp(projectName) }).first();
  if (landing === "workspace") {
    await project.click();
    await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
  } else {
    await Promise.race([project.waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined), page.locator(".portal-main").waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined)]);
    if (await project.isVisible().catch(() => false)) await project.click();
    await expect(page.locator(".portal-main")).toBeVisible({ timeout: 30_000 });
  }
}

async function openTile(page: Page, id: string) {
  await openModule(page, "Workspace");
  await page.locator(`[data-workspace-destination='${id}']`).click();
}

/** Draws a signature in the open signing dialog and confirms it. */
async function drawAndConfirm(page: Page, name: string) {
  const dialog = page.locator(".signature-modal");
  await dialog.waitFor({ state: "visible" });
  const canvas = dialog.locator("canvas.signature-canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("The signature field has no size");
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3, { steps: 8 });
  await page.mouse.move(box.x + box.width - 30, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const field = dialog.getByRole("textbox").first();
  if (!(await field.inputValue())) await field.fill(name);
  await dialog.locator(".modal-actions .ui-button--primary").click();
  await dialog.waitFor({ state: "hidden" });
}

const locationForms = [
  { tile: "issues", form: "issue", map: true },
  { tile: "hse", form: "hse", map: true },
  { tile: "hse-incident", form: "hse_incident", map: true },
  { tile: "technical-instructions", form: "technical_instruction", map: false },
  { tile: "change-order", form: "change_order", map: false },
  { tile: "ncr", form: "ncr", map: false },
  { tile: "delay-report", form: "delay_report", map: false },
];

test("O1: the Location card ends in the exact location text on the seven forms, without a GPS map", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The fields are the same on every viewport; the captures cover the widths.");
  test.setTimeout(240_000);
  await signIn(page, supervisor);
  for (const item of locationForms) {
    await openTile(page, item.tile);
    const form = page.locator(`[data-sheet-form='${item.form}']`);
    await expect(form, item.form).toBeVisible();
    // Mockups: in the right column of the Location block, under Drawing, Building / area and Level / floor.
    const cell = form.locator("[data-location-block] .sheet-location [data-location-detail]");
    await expect(cell, `${item.form} asks for the exact location in the Location block`).toBeVisible();
    await expect(cell).toContainText("Exact location / grid / level");
    await expect(cell.locator("input")).toHaveAttribute("maxlength", "120");
    await expect(form.locator("[data-sheet-cell='exact_location']"), `${item.form}: not a row of its own`).toHaveCount(0);
    const [blockBox, cellBox] = await Promise.all([form.locator("[data-location-block]").boundingBox(), cell.boundingBox()]);
    // A phone or tablet stacks the two columns (mockup captures at 390 px); on a desktop the exact location is the right column.
    if ((page.viewportSize()?.width ?? 1280) > 1024) expect(cellBox!.x, `${item.form}: right column`).toBeGreaterThan(blockBox!.x + blockBox!.width / 2);
    else expect(cellBox!.y, `${item.form}: under the drawing`).toBeGreaterThan(blockBox!.y);
    await expect(form.locator(".record-location-map")).toHaveCount(0);
  }
  // HSE Incident: Word v2.0 has no reviewer, Excel v5.0 no reviewer row.
  await openTile(page, "hse-incident");
  await expect(page.locator("[data-sheet-form='hse_incident'] [data-spec-field='hse_reviewer']")).toHaveCount(0);
  // PDR rows 11-12 F: "Mark as estimated if not confirmed".
  await openTile(page, "delay-report");
  await expect(page.locator("[data-sheet-form='delay_report'] [data-spec-field='duration_basis']").getByRole("radio", { name: "Estimated", exact: true })).toBeChecked();
});

test("O2: Materials Delivery, Lessons Learned and Agreements Made do not ask for a building", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "Same form on every viewport.");
  test.setTimeout(120_000);
  await signIn(page, supervisor);
  for (const [tile, form] of [["materials-delivery", "delivery"], ["lessons-learned", "lessons_learned"], ["agreements-made", "agreement"]] as const) {
    await openTile(page, tile);
    await expect(page.locator(`[data-sheet-form='${form}']`)).toBeVisible();
    await expect(page.locator("main .record-form-field-buildings"), `${form} has no building picker`).toHaveCount(0);
  }
});

test.describe("O3 and Send to app", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!url || !key || !secret, "The local Supabase keys are required to create the contractor account.");

  let title = "";
  let shareParty = "";

  test("O3: the agreement ends with three cards; the contractor is asked to sign in the portal", async ({ page }, testInfo) => {
    test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One run is enough.");
    test.setTimeout(180_000);
    await signIn(page, supervisor);
    await openTile(page, "agreements-made");
    const form = page.locator("[data-sheet-form='agreement']");
    await expect(form).toBeVisible();
    const signatures = page.locator("main .record-signatures");
    await expect(signatures).toContainText("Recording supervisor");
    const contractorCard = signatures.locator("[data-signature-party='contractor']");
    const clientCard = signatures.locator("[data-signature-party='client']");
    await expect(contractorCard).toBeVisible();
    await expect(clientCard).toBeVisible();
    await expect(contractorCard.getByText("Not on site? Send to contractor app")).toBeVisible();
    await expect(clientCard.getByText("Not on site? Send to client app")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("agreement-signoff.png"), fullPage: true });

    title = `Night pours ${Date.now().toString(36)}`;
    await form.locator("[data-sheet-slot='title'] input").fill(title);
    const details = form.locator("[data-sheet-slot='description'] textarea");
    if (await details.count()) await details.fill("Night pours allowed on slab S2 with lighting and a banksman.");
    await fillSpecFields(page.locator("main"));
    await fillSpecFields(page.locator("main"));
    // Mockups 05-15: a link; once chosen it says the request goes out on submit.
    await contractorCard.getByRole("button", { name: "Not on site? Send to contractor app" }).click();
    await expect(contractorCard.getByRole("button", { name: /Sent to the contractor app on submit/ })).toHaveAttribute("aria-pressed", "true");
    await expect(contractorCard).toContainText("On this tablet");
    await expect(contractorCard).toContainText("Signs here, on site");
    await page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last().click();
    await finishSigning(page, { skip: false });
    await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".operation-alert.success")).not.toContainText("not sent");

    const supervisorApi = await api(supervisor);
    const entry = await supervisorApi.from("project_register_entries").select("id").eq("title", title).single();
    if (entry.error) throw entry.error;
    const share = await supervisorApi.from("portal_shares").select("party_id,requested_action,audience").eq("record_id", entry.data.id).single();
    if (share.error) throw share.error;
    expect(share.data.requested_action).toBe("sign");
    expect(share.data.audience).toBe("contractor");
    shareParty = share.data.party_id;
  });

  test("Send to app: the contractor signs the agreement in the portal; the sign-off log keeps it", async ({ page }, testInfo) => {
    test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One run is enough.");
    test.skip(!title || !shareParty, "Needs the agreement of the previous step.");
    test.setTimeout(180_000);
    // The contractor's representative: a local account linked to the company the request went to.
    const supervisorApi = await api(supervisor);
    const project = await supervisorApi.from("projects").select("id,organization_id").eq("name", projectName).single();
    if (project.error) throw project.error;
    const admin = createClient(url!, secret!, { auth: { persistSession: false, autoRefreshToken: false } });
    const listed = await admin.auth.admin.listUsers({ perPage: 200 });
    let id = listed.data.users.find((user) => user.email === contractor.email)?.id;
    if (!id) {
      const created = await admin.auth.admin.createUser({ email: contractor.email, password: contractor.password, email_confirm: true, user_metadata: { display_name: contractor.name } });
      if (created.error) throw created.error;
      id = created.data.user.id;
    } else {
      const updated = await admin.auth.admin.updateUserById(id, { password: contractor.password });
      if (updated.error) throw updated.error;
    }
    const provisioned = await supervisorApi.rpc("provision_internal_user", { p_organization_id: project.data.organization_id, p_user_id: id, p_display_name: contractor.name, p_role_code: "contractor_representative", p_project_id: project.data.id });
    if (provisioned.error && !/already/i.test(provisioned.error.message)) throw provisioned.error;
    const linked = await supervisorApi.rpc("set_project_member_portal_party", { p_project_id: project.data.id, p_user_id: id, p_party_id: shareParty });
    if (linked.error) throw linked.error;

    await signIn(page, contractor, "portal");
    const item = page.locator(".portal-main").getByText(title).first();
    await expect(item).toBeVisible({ timeout: 30_000 });
    await item.click();
    await page.getByRole("button", { name: "Sign", exact: true }).first().click();
    const form: Locator = page.locator(".portal-response-form");
    await form.getByRole("button", { name: "Sign now" }).click();
    await drawAndConfirm(page, contractor.name);
    await form.getByLabel("Position (optional)").fill("Site foreman");
    await form.locator(".portal-response-actions .ui-button--primary").click();
    await expect(page.locator(".portal-response-form")).toHaveCount(0, { timeout: 30_000 });
    await page.screenshot({ path: testInfo.outputPath("portal-signed.png"), fullPage: true });

    const entry = await supervisorApi.from("project_register_entries").select("id").eq("title", title).single();
    const events = await supervisorApi.from("record_signoff_events").select("action,actor_name,actor_role,workflow_profile,signature_image,details").eq("record_id", entry.data!.id).eq("action", "acknowledge");
    if (events.error) throw events.error;
    expect(events.data).toHaveLength(1);
    expect(events.data[0]).toMatchObject({ actor_name: contractor.name, actor_role: "Contractor representative", workflow_profile: "AGREEMENT-ACK" });
    expect(String(events.data[0].signature_image)).toMatch(/^data:image\//);
  });
});
