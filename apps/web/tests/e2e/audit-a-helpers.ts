import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { fillSpecFields } from "./spec-fill";
import { openModule } from "./section-nav";

/** Shared by the audit-a specs. Runs against the local fixture stack only. */
export const email = process.env.CODECO_E2E_EMAIL;
export const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
export const fixtureProject = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
/** These specs write rows themselves, so anything but a local stack is skipped. */
export const localApi = Boolean(url && key && ["127.0.0.1", "localhost"].includes(new URL(url).hostname));

export function requireFixture() {
  test.skip(!email || !password || !localApi, "The fixture account and the local Supabase keys are required (tests/e2e/seed-local-fixtures.mjs).");
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-office", "The fault is the same at every size.");
    test.setTimeout(180_000);
  });
}

export function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

export async function api() {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  return { client, userId: signedIn.data.user.id };
}

export type OwnProject = {
  client: SupabaseClient; userId: string; name: string; id: string; organizationId: string;
  buildings: Array<{ id: string; name: string }>; contractorId: string;
};

/** A project of the test's own, so no other spec has started its day or filled its queue. */
export async function ownProject(buildingCount = 1): Promise<OwnProject> {
  const { client, userId } = await api();
  const seed = ok(await client.from("projects").select("organization_id").eq("name", fixtureProject).limit(1).single()) as { organization_id: string };
  const code = `AA${Date.now().toString(36)}${Math.floor(Math.random() * 100)}`.toUpperCase();
  const name = `Audit A ${code}`;
  ok(await client.rpc("create_project_workspace", {
    p_organization_id: seed.organization_id, p_code: code, p_name: name, p_location: "Paramaribo",
    p_client_name: "Opdrachtgever E2E", p_building_code: "A", p_building_name: "Blok A", p_contractor_name: "Aannemer Een",
  }));
  const project = ok(await client.from("projects").select("id").eq("code", code).single()) as { id: string };
  if (buildingCount > 1) ok(await client.rpc("create_building", { p_project_id: project.id, p_code: "B", p_name: "Blok B", p_description: null }));
  const buildings = ok(await client.from("buildings").select("id,name").eq("project_id", project.id).order("name")) as OwnProject["buildings"];
  const contractor = ok(await client.from("parties").select("id").eq("project_id", project.id).eq("name", "Aannemer Een").single()) as { id: string };
  return { client, userId, name, id: project.id, organizationId: seed.organization_id, buildings, contractorId: contractor.id };
}

export const siteDay = (offsetDays = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date(Date.now() + offsetDays * 86_400_000));

export async function dayReport(project: OwnProject, date = siteDay()) {
  const result = ok(await project.client.rpc("create_day_report", { p_project_id: project.id, p_report_date: date, p_idempotency_key: `report:${project.id}:${date}` })) as unknown;
  return (Array.isArray(result) ? result[0] : result) as { id: string; organization_id: string };
}

export async function enterProject(page: Page, name = fixtureProject) {
  const form = page.locator(".access-form");
  const dashboard = page.getByRole("region", { name: "Project command center" });
  const choice = page.getByRole("button", { name: new RegExp(name) }).first();
  await form.or(choice).or(dashboard).first().waitFor();
  if (await form.isVisible()) {
    await form.locator("input[type='email']").fill(email!);
    await form.locator("input[type='password']").fill(password!);
    await form.locator("button[type='submit']").click();
  }
  await choice.or(dashboard).first().waitFor();
  if (await choice.isVisible()) await choice.click();
}

export async function signIn(page: Page, name = fixtureProject) {
  await page.addInitScript(() => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en"); });
  await page.goto("/supervisie");
  await enterProject(page, name);
}

export async function openTile(page: Page, tile: string) {
  await openModule(page, "Workspace");
  await page.locator(`[data-workspace-destination='${tile}']`).click();
}

/** Draws in the signing window that is open and confirms it. */
export async function draw(page: Page) {
  const pad = page.locator(".signature-modal");
  const box = (await pad.locator("canvas.signature-canvas").boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3, { steps: 8 });
  await page.mouse.move(box.x + box.width - 30, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const name = pad.getByRole("textbox").first();
  if (!(await name.inputValue())) await name.fill("E2E Supervisor");
  await pad.getByRole("button", { name: /Sign/ }).last().click();
  await expect(pad).toBeHidden();
}

export async function fillIssue(page: Page, title: string) {
  const form = page.locator("[data-sheet-form='issue']");
  await form.locator("[data-sheet-slot='title'] input").fill(title);
  await form.locator("[data-sheet-slot='description'] textarea").fill("Recorded by the audit test.");
  const responsible = form.locator("[data-sheet-slot='responsible']");
  if (await responsible.count()) await responsible.locator("input").last().fill("E2E Contractor");
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  return form;
}

export const submitButton = (page: Page) => page.locator("main").getByRole("button", { name: /^Sign, submit & notify$/ }).last();
