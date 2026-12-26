import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { api, fixtureProject, ok, requireFixture } from "./audit-a-helpers";
import { openSection } from "./section-nav";

/**
 * Every kind of account from sign-in to sign-out: it signs in on the screen, opens every module or portal section it is
 * offered, meets no error, and signs out. Password recovery follows the mail in the local mailbox.
 */
requireFixture();
const url = process.env.CODECO_E2E_SUPABASE_URL!;
const service = () => createClient(url, process.env.CODECO_E2E_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const newPassword = () => `Aa1-${randomUUID()}`;

/** Collects what a user would call broken: a failed server call or an error on the page. */
function faults(page: Page) {
  const found: string[] = [];
  page.on("pageerror", (error) => found.push(`page: ${error.message}`));
  // Without a backup store (the CI job "Critical browser flows") the app answers this one call with 503 on purpose.
  const noBackupStore = (response: { status(): number; url(): string }) => process.env.CODECO_E2E_FAKE_BLOB !== "1" && response.status() === 503 && response.url().endsWith("/api/backups/ensure-daily");
  page.on("response", (response) => { if (noBackupStore(response)) return; if (response.status() >= 500 || (response.url().startsWith(url) && [400, 404].includes(response.status()))) found.push(`${response.status()} ${new URL(response.url()).pathname}`); });
  return found;
}

async function account(roleCode: string) {
  const { client } = await api();
  const project = ok(await client.from("projects").select("id,organization_id").eq("name", fixtureProject).single()) as { id: string; organization_id: string };
  const login = { email: `journey-${roleCode.replaceAll("_", "-")}-${Date.now().toString(36)}@codeco.test`, password: newPassword() };
  const made = await service().auth.admin.createUser({ ...login, email_confirm: true });
  if (made.error) throw made.error;
  ok({ data: true, error: (await client.rpc("provision_internal_user", { p_organization_id: project.organization_id, p_user_id: made.data.user.id, p_display_name: `Journey ${roleCode}`, p_role_code: roleCode, ...(roleCode === "organization_admin" ? {} : { p_project_id: project.id }) })).error });
  return login;
}

async function openSignIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("codeco-language-choice", "en"); localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    for (const side of ["contractor", "client"]) localStorage.setItem(`codeco-portal-guide-seen-v1-${side}`, "yes");
  });
  await page.goto("/supervisie");
}

async function enterWithEmail(page: Page, login: { email: string; password: string }) {
  await page.getByLabel("Email address").fill(login.email);
  await page.getByLabel("Password", { exact: true }).fill(login.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page.locator(".access-form")).toHaveCount(0);
}

async function openProject(page: Page) {
  const inside = page.locator(".project-overview, .portal-shell").first();
  const project = page.getByRole("button", { name: new RegExp(fixtureProject) }).first();
  await expect(inside.or(project).first()).toBeVisible({ timeout: 30_000 });
  if (!(await inside.isVisible())) await project.click();
  await expect(inside).toBeVisible({ timeout: 30_000 });
}

async function noErrorShown(page: Page, where: string) {
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
  await expect(page.locator("main").getByRole("heading").first(), where).toBeVisible();
  await expect(page.locator(".error-screen, .operation-alert.error, .access-message.error"), where).toHaveCount(0);
}

async function signOut(page: Page, method: "email" | "PIN" = "email") {
  // The device remembers how somebody signs in: a PIN account comes back to the PIN form.
  const back = async () => {
    await expect(page.getByRole("tab", { name: method === "PIN" ? "With PIN" : "With email" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: method === "PIN" ? "Sign in" : "Sign in securely", exact: true })).toBeVisible();
  };
  // The app reloads itself once the session is gone.
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: /Sign out/ }).first().click()]);
  await back();
  await page.reload();
  await back();
}

const own = { email: process.env.CODECO_E2E_EMAIL!, password: process.env.CODECO_E2E_PASSWORD! };
const staff = [["organisation admin", "organization_admin"], ["project manager", "project_manager"], ["supervisor", "supervisor"]] as const;
for (const [name, role] of staff) test(`${name}: signs in, opens every module and signs out`, async ({ page }) => {
  // An account of its own: signing out ends every session of that account, also that of a test running beside this one.
  const login = await account(role);
  const found = faults(page);
  await openSignIn(page);
  await enterWithEmail(page, login);
  await openProject(page);
  const modules = (await page.locator(".sidebar nav button").allInnerTexts()).map((label) => label.split("\n")[0].trim());
  expect(modules).toEqual(expect.arrayContaining(["Overview", "Workspace", "Actions", "Project Documents", "Records & Photos", "Reports"]));
  for (const label of modules) {
    await page.locator(".sidebar nav").getByRole("button", { name: label, exact: true }).click();
    await noErrorShown(page, label);
  }
  await signOut(page);
  expect(found).toEqual([]);
});

const portals = [
  ["contractor with email", "email", process.env.CODECO_E2E_CONTRACTOR_EMAIL, process.env.CODECO_E2E_CONTRACTOR_PASSWORD, ""],
  ["client with email", "email", process.env.CODECO_E2E_CLIENT_PORTAL_EMAIL, process.env.CODECO_E2E_CLIENT_PORTAL_PASSWORD, ""],
  ["contractor with PIN", "contractor", "", "", "contractor_representative"],
  ["client with PIN", "client", "", "", "client_approver"],
] as const;
for (const [name, kind, email, password, role] of portals) test(`${name}: signs in, opens every portal section and signs out`, async ({ page, request }) => {
  const found = faults(page);
  await openSignIn(page);
  if (kind === "email") await enterWithEmail(page, { email: email!, password: password! });
  else {
    const { client } = await api();
    const project = ok(await client.from("projects").select("id,organization_id").eq("name", fixtureProject).single()) as { id: string; organization_id: string };
    const party = ok(await client.from("parties").select("id").eq("project_id", project.id).eq("party_type", kind).eq("active", true).limit(1).single()) as { id: string };
    const loginName = `Journey ${kind} ${Date.now().toString(36)}`;
    const made = await request.post("/api/admin/pin-accounts", {
      headers: { authorization: `Bearer ${(await client.auth.signInWithPassword(own)).data.session!.access_token}` },
      data: { organizationId: project.organization_id, projectId: project.id, partyId: party.id, roleCode: role, loginName, pin: "4821" },
    });
    expect(made.ok(), await made.text()).toBe(true);
    await page.getByRole("tab", { name: "With PIN" }).click();
    await page.getByLabel("Name", { exact: true }).fill(loginName);
    await page.getByLabel("PIN", { exact: true }).fill("4821");
    await page.locator(".access-form button[type='submit']").click();
  }
  await openProject(page);
  await expect(page.locator(".portal-shell")).toBeVisible();
  await expect(page.locator(".sidebar").getByRole("button", { name: "Workspace", exact: true })).toHaveCount(0);
  // In view as tabs, or folded in the section menu when the list is long.
  await page.locator(".portal-shell .section-nav").first().waitFor();
  const sections = await page.locator(".portal-shell .section-nav").first().getByRole("tab", { includeHidden: true }).evaluateAll((tabs) => tabs.map((tab) => tab.textContent!.replace(/\d+$/, "").trim()));
  expect(sections.length).toBeGreaterThan(2);
  for (const section of sections) {
    await openSection(page, new RegExp(`^${section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    await noErrorShown(page, section);
  }
  await signOut(page, kind === "email" ? "email" : "PIN");
  expect(found).toEqual([]);
});

test("password recovery: the mailed link sets a new password, and only the new one works", async ({ page }) => {
  const login = await account("supervisor");
  const mailbox = process.env.CODECO_E2E_MAILBOX_URL ?? `http://127.0.0.1:${Number(new URL(url).port) + 3}`;
  await openSignIn(page);
  await page.getByLabel("Email address").fill(login.email);
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await expect(page.getByText("If the account exists, a recovery link was sent.")).toBeVisible();
  let link = "";
  await expect.poll(async () => {
    const list = await (await fetch(`${mailbox}/api/v1/search?query=${encodeURIComponent(`to:${login.email}`)}`)).json() as { messages: Array<{ ID: string }> };
    if (!list.messages[0]) return "";
    const mail = await (await fetch(`${mailbox}/api/v1/message/${list.messages[0].ID}`)).json() as { HTML: string };
    return link = (mail.HTML.match(/href="([^"]*verify[^"]*)"/)?.[1] ?? "").replaceAll("&amp;", "&");
  }).toContain("type=recovery");
  // The link returns to the live address; the answer is read here and opened on the app under test instead.
  const local = new URL(link);
  expect(local.hostname).toBe(new URL(url).hostname);
  const answer = await fetch(local, { redirect: "manual" });
  await page.goto("about:blank");
  await page.goto(`/supervisie${new URL(answer.headers.get("location")!).hash}`);
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  const changed = newPassword();
  await page.getByLabel("New password").fill(changed);
  await page.getByLabel("Repeat password").fill(changed);
  await page.getByRole("button", { name: "Save password" }).click();
  await openProject(page);
  await signOut(page);
  await page.getByLabel("Email address").fill(login.email);
  await page.getByLabel("Password", { exact: true }).fill(login.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The email address or password is incorrect." })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(changed);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await openProject(page);
  // A used link says so instead of opening a form that cannot save.
  const again = await fetch(local, { redirect: "manual" });
  expect(new URL(again.headers.get("location")!).hash).toContain("error");
});
