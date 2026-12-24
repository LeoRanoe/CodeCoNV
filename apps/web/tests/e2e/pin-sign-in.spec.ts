import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";

/**
 * Contractors and clients sign in with a name and a PIN. A PIN opens only the account that was made for it: it must
 * never open the account of someone with an own email address. Runs against the local fixture stack.
 */
const url = process.env.CODECO_E2E_SUPABASE_URL;
const publishableKey = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const secretKey = process.env.CODECO_E2E_SECRET_KEY;
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
test.skip(!url || !publishableKey || !secretKey || !email || !password, "The local fixture stack is required (tests/e2e/seed-local-fixtures.mjs).");

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** The fixture administrator, and the project with its contractor and client. */
async function administrator() {
  if (!["127.0.0.1", "localhost"].includes(new URL(url!).hostname)) throw new Error("PIN accounts are only made in the local fixture database.");
  const client = createClient(url!, publishableKey!, options);
  const session = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (session.error) throw session.error;
  const project = await client.from("projects").select("id,organization_id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const parties = await client.from("parties").select("id,party_type").eq("project_id", project.data.id).eq("active", true);
  if (parties.error) throw parties.error;
  const party = (type: string) => parties.data.find((item) => item.party_type === type)!.id as string;
  return { client, token: session.data.session!.access_token, userId: session.data.user!.id, project: project.data, party };
}

async function signInWithPin(page: Page, name: string, pin: string) {
  await page.addInitScript(() => {
    localStorage.setItem("codeco-language-choice", "en"); localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    for (const side of ["contractor", "client"]) localStorage.setItem(`codeco-portal-guide-seen-v1-${side}`, "yes");
  });
  await page.goto("/supervisie");
  await page.getByRole("tab", { name: "With PIN" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("PIN", { exact: true }).fill(pin);
  await page.locator(".access-form button[type='submit']").click();
}

test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "desktop-office", "Signing in is the same at every size."); });

for (const [side, roleCode] of [["contractor", "contractor_representative"], ["client", "client_approver"]] as const) {
  test(`a ${side} signs in with a name and a PIN, and a wrong PIN is refused`, async ({ page, request }) => {
    const admin = await administrator();
    const name = `Pin ${side} ${Date.now().toString(36)}`;
    const created = await request.post("/api/admin/pin-accounts", {
      headers: { authorization: `Bearer ${admin.token}` },
      data: { organizationId: admin.project.organization_id, projectId: admin.project.id, partyId: admin.party(side), roleCode, loginName: name, pin: "4821" },
    });
    expect(created.ok(), await created.text()).toBe(true);

    await signInWithPin(page, name, "1111");
    await expect(page.getByRole("alert").filter({ hasText: "The name or PIN is incorrect." })).toBeVisible();
    await page.getByLabel("PIN", { exact: true }).fill("4821");
    await page.locator(".access-form button[type='submit']").click();
    await expect(page.locator(".access-form")).toHaveCount(0);
    const project = page.getByRole("button", { name: new RegExp(projectName) }).first();
    await expect(project.or(page.locator(".portal-shell")).first()).toBeVisible({ timeout: 30_000 });
    // The app may open the only project by itself just before the press; the line below still demands the portal.
    if (!(await page.locator(".portal-shell").isVisible())) await project.click({ timeout: 5_000 }).catch(() => undefined);
    await expect(page.locator(".portal-shell")).toBeVisible({ timeout: 30_000 });
  });
}

test("a PIN never opens an account with an own email address", async ({ page, request }) => {
  const admin = await administrator();
  // Attaching a PIN to an existing user was the way in: sign in as that user with a PIN you chose yourself.
  const attached = await admin.client.rpc("create_pin_account", {
    p_organization_id: admin.project.organization_id, p_project_id: admin.project.id, p_user_id: admin.userId,
    p_login_name: `Takeover ${Date.now().toString(36)}`, p_pin: "4821", p_role_code: "client_viewer", p_party_id: admin.party("client"),
  });
  expect(attached.error?.code).toBe("22023");

  // A PIN that is already attached to such a user, from before the fix, no longer signs in.
  const name = `Pin own email ${Date.now().toString(36)}`;
  const created = await request.post("/api/admin/pin-accounts", {
    headers: { authorization: `Bearer ${admin.token}` },
    data: { organizationId: admin.project.organization_id, projectId: admin.project.id, partyId: admin.party("client"), roleCode: "client_viewer", loginName: name, pin: "4821" },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const accounts = await admin.client.rpc("list_pin_accounts", { p_organization_id: admin.project.organization_id });
  const userId = (accounts.data as Array<{ userId: string; loginName: string }>).find((account) => account.loginName === name)!.userId;
  const moved = await createClient(url!, secretKey!, options).auth.admin.updateUserById(userId, { email: `own-${userId}@codeco.test`, email_confirm: true });
  expect(moved.error).toBeNull();

  await signInWithPin(page, name, "4821");
  await expect(page.getByRole("alert").filter({ hasText: "This account has no access at the moment." })).toBeVisible();
  await expect(page.locator(".access-form")).toBeVisible();
});
