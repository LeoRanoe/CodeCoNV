import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openModule, openSection, openReportChoices } from "./section-nav";

/** Audit 2026-12-23, items 32, 33, 36, 42, 44 and the hidden HSE buttons. Local fixture stack only. */
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const secretKey = process.env.CODECO_E2E_SECRET_KEY;
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const options = { auth: { persistSession: false, autoRefreshToken: false } };

test.skip(!url || !key || !email || !password, "A local fixture account is required (tests/e2e/seed-local-fixtures.mjs).");
test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "desktop-office", "Checked at laptop size."); test.setTimeout(180_000); });

async function lead() {
  const client = createClient(url!, key!, options);
  const session = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (session.error) throw session.error;
  const project = await client.from("projects").select("id,organization_id").eq("name", projectName).single();
  if (project.error) throw project.error;
  return { client, project: project.data };
}

/** A new supervisor account of its own, so a test never changes the fixture accounts. Never against a shared database. */
async function newSupervisor(tag: string, role = "supervisor") {
  if (!["127.0.0.1", "localhost"].includes(new URL(url!).hostname)) throw new Error("Accounts are only made on a local stack.");
  const admin = await lead();
  const account = { email: `${tag}-${Date.now().toString(36)}@codeco.test`, password: `E2e-${crypto.randomUUID()}`, name: `Audit ${tag} ${Date.now().toString(36)}` };
  const created = await createClient(url!, secretKey!, options).auth.admin.createUser({ email: account.email, password: account.password, email_confirm: true });
  if (created.error) throw created.error;
  const provisioned = await admin.client.rpc("provision_internal_user", {
    p_organization_id: admin.project.organization_id, p_user_id: created.data.user.id, p_display_name: account.name, p_role_code: role, p_project_id: admin.project.id,
  });
  if (provisioned.error) throw provisioned.error;
  return account;
}

async function signIn(page: Page, account = { email: email!, password: password! }) {
  await page.addInitScript(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en");
  });
  await page.goto("/supervisie");
  await page.locator(".access-form input[type='email']").fill(account.email);
  await page.locator(".access-form input[type='password']").fill(account.password);
  await page.locator(".access-form button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

async function openTile(page: Page, destination: string) {
  await openModule(page, "Workspace");
  await page.locator(`[data-workspace-destination='${destination}']`).click();
}

test("audit 32: a report type card sets what the report contains", async ({ page }) => {
  await signIn(page);
  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
  const card = page.locator(".period-report-card");
  const include = (name: string) => card.getByRole("checkbox", { name, exact: true });
  await card.getByRole("radio", { name: /Management report/ }).click();
  await expect(include("Actions")).toBeChecked();
  await expect(include("Photos")).not.toBeChecked();
  await card.getByRole("radio", { name: /Visual progress report/ }).click();
  await expect(include("Photos")).toBeChecked();
  await expect(include("Actions")).not.toBeChecked();
});

test("audit 33: changing someone's access reports that, not an invitation", async ({ page }) => {
  test.skip(!secretKey, "The secret key of the local stack is required.");
  const member = await newSupervisor("access");
  await signIn(page);
  await openModule(page, "Management");
  await page.getByRole("button", { name: "Manage team" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: /Current access/ }).click();
  const card = dialog.locator(".member-access-card").filter({ hasText: member.name });
  await card.getByRole("button", { name: "Edit rights" }).click();
  const editor = card.locator(".role-editor");
  const role = editor.locator("select");
  const current = await role.inputValue();
  const other = await role.locator("option").evaluateAll((list, value) => list.map((option) => (option as HTMLOptionElement).value).find((entry) => entry && entry !== value)!, current);
  await role.selectOption(other);
  await editor.locator("textarea").fill("Audit test of the access notice");
  await editor.getByRole("button", { name: "Save role" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Rights changed." })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Invitation is on its way")).toHaveCount(0);
});

test("audit 36: Start, Day log and Report show their words", async ({ page }) => {
  await signIn(page);
  const shows = (name: string, word: string) => expect(page.getByRole("button", { name, exact: true }).first().getByText(word, { exact: true })).toBeVisible();
  await page.locator(".overview-day-menu").getByRole("button", { name: "More actions" }).click();
  await shows("Day log", "Day log");
  await shows("Check report", "Check report");
  await page.keyboard.press("Escape");
  // "Start" stands there only until the day is started, which another test may have done.
  if (!(await page.getByText("Day started", { exact: true }).isVisible())) await shows("Start today", "Start today");
});

test("audit 42: a lead supervisor is not offered to add a building, which the server refuses", async ({ page }) => {
  test.skip(!secretKey, "The secret key of the local stack is required.");
  // A lead supervisor may make actions but not configure the project; a plain supervisor gets no "New action" at all.
  await signIn(page, await newSupervisor("rights", "lead_supervisor"));
  await openModule(page, "Actions");
  await page.getByRole("button", { name: "New action" }).click();
  const dialog = page.getByRole("dialog").last();
  await expect(dialog.getByRole("heading", { name: "Create central action" })).toBeVisible();
  await expect(dialog.getByText("Add a new building", { exact: true })).toHaveCount(0);
});

test("audit 44: a document list longer than 12 says so and shows the rest", async ({ page }) => {
  const { client, project } = await lead();
  const stamp = Date.now().toString(36);
  for (let index = 0; index < 13; index += 1) {
    const created = await client.rpc("create_project_register_entry", {
      p_project_id: project.id, p_building_id: null, p_day_report_id: null, p_register_type: "contract", p_title: `Audit 44 ${stamp} ${index}`,
      p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null, p_details: {}, p_idempotency_key: `audit-44-${stamp}-${index}`,
    });
    if (created.error) throw created.error;
  }
  await signIn(page);
  await openModule(page, "Project Documents");
  await openSection(page, /^All documents/);
  const rows = page.locator(".project-document-list > button");
  await expect(rows).toHaveCount(12, { timeout: 30_000 });
  await page.getByRole("button", { name: /^Show more \(\d+\)/ }).click();
  await expect.poll(() => rows.count()).toBeGreaterThan(12);
});

// Not numbered in the audit: the "New" row in january-progress.md.
test("audit New: the HSE form on a laptop has no invisible buttons a keyboard can reach", async ({ page }) => {
  await signIn(page);
  await openTile(page, "hse");
  await expect(page.locator("[data-sheet-form='hse']")).toBeVisible();
  const heading = page.locator(".record-form-shell .record-form-heading");
  // Both are in the page, so "hidden" is not passed by a button that is simply gone.
  for (const selector of [".record-back-button", ".record-heading-draft"]) {
    await expect(heading.locator(selector)).toHaveCount(1);
    await expect(heading.locator(selector)).toBeHidden();
  }
});
