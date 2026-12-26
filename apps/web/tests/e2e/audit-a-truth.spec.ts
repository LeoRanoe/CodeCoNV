import { expect, type Page, test } from "@playwright/test";
import { api, dayReport, fixtureProject, ok, ownProject, type OwnProject, requireFixture, signIn, siteDay } from "./audit-a-helpers";
import { openModule, openSection } from "./section-nav";

/** Audit of 23 December 2026, items 2-24: yesterday's report, and screens that must not claim what is not so. */
requireFixture();

const broken = { status: 500, contentType: "application/json", body: JSON.stringify({ message: "audit: broken" }) };

test("audit 8: yesterday's day report can still be submitted", async ({ page }) => {
  const project = await ownProject();
  const report = await dayReport(project, siteDay(-1));
  await signIn(page, project.name);
  await openModule(page, "Reports");
  await openSection(page, /Versions & history/);
  const daily = page.locator(".report-archive-list article").filter({ has: page.locator(".report-type-badge.daily") }).first();
  await daily.locator("button").first().click();
  await daily.getByRole("button", { name: "Open this day report" }).click();
  // The server's own rules (project start, closeout) still refuse an empty day; the step itself must be offered and sent.
  const sent = page.waitForRequest((request) => request.url().includes("rpc/submit_day_report_for_review"));
  await page.getByRole("button", { name: "Submit for review" }).click();
  expect((await sent).postDataJSON()).toEqual({ p_day_report_id: report.id });
});

async function actionToVerify(project: OwnProject) {
  const action = ok(await project.client.rpc("create_project_action", {
    p_project_id: project.id, p_building_id: project.buildings[0].id, p_owner_party_id: project.contractorId, p_owner_user_id: null,
    p_title: "Verify the repaired edge", p_description: "Recorded by the audit test.", p_due_at: new Date(Date.now() + 86_400_000).toISOString(),
    p_priority: "normal", p_idempotency_key: `audit20:${project.id}`, p_location_node_id: null,
  })) as { id: string };
  for (const next of ["in_progress", "ready_for_verification"]) ok(await project.client.rpc("transition_project_action", { p_action_id: action.id, p_next_status: next, p_note: "Done for the audit test." }));
}

test("audit 20: evidence that failed to load is not shown as no evidence", async ({ page }) => {
  const project = await ownProject();
  await actionToVerify(project);
  await page.route("**/rest/v1/portal_shares*", (route) => route.fulfill(broken));
  await signIn(page, project.name);
  await openModule(page, "Rapid Verify");
  await openSection(page, /Action verification/);
  await page.locator(".verification-workspace").getByRole("button", { name: "Verify", exact: true }).first().click();
  const dialog = page.getByRole("dialog").last();
  await expect(dialog.getByRole("alert").filter({ hasText: "The evidence could not be loaded." })).toBeVisible({ timeout: 45_000 });
  await expect(dialog.getByText("No evidence attached.")).toHaveCount(0);

  // A pass is refused before it reaches the server.
  let recorded = 0;
  page.on("request", (request) => { if (request.url().includes("/rpc/record_verification")) recorded += 1; });
  await dialog.getByRole("radio", { name: "Pass", exact: true }).click();
  await dialog.getByRole("button", { name: "Record verification" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "The evidence has not been loaded yet." })).toBeVisible();
  expect(recorded).toBe(0);
});

async function uploadDocument(page: Page, name: string) {
  await openModule(page, "Project Documents");
  // From the register, uploading a file without a number stands under "More actions".
  await page.locator(".document-register").getByRole("button", { name: "More actions" }).click();
  await page.getByRole("button", { name: /Upload file/ }).first().click();
  const intake = page.locator("#project-document-upload");
  await intake.getByLabel("New folder name").fill("Audit folder");
  await intake.getByRole("button", { name: /Create and link/ }).click();
  const folder = intake.getByRole("combobox", { name: "Folder", exact: true });
  await expect(folder.locator("option", { hasText: "Audit folder" })).toHaveCount(1);
  await folder.selectOption({ label: "Audit folder" });
  await intake.locator("input[type='file']").setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from("Concrete strength class C30/37.") });
}

test("audit 21: a failed upload is not reported as saved", async ({ page }) => {
  const project = await ownProject();
  await page.route("**/api/storage/uploads**", (route) => route.fulfill(broken));
  await signIn(page, project.name);
  await uploadDocument(page, "audit-21.txt");
  await expect(page.getByRole("alert").filter({ hasText: "not sent yet" }).first()).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("Documents saved.")).toHaveCount(0);
});

test("audit 22: Rapid Verify does not call every project file approved", async ({ page }) => {
  test.skip(!process.env.CODECO_E2E_FAKE_BLOB, "Uploading needs the fake Blob stack.");
  const project = await ownProject();
  await signIn(page, project.name);
  await uploadDocument(page, "audit-22.txt");
  await expect(page.getByText("Documents saved.")).toBeVisible({ timeout: 45_000 });
  await openModule(page, "Rapid Verify");
  await page.locator(".rapid-entries").getByRole("button", { name: /Search project documents/ }).click();
  const library = page.locator(".rapid-project-library");
  await expect(library.locator(".rapid-index-all")).toContainText("whatever their status");
  await expect(library).not.toContainText(/Index approved/);
  await expect(library.getByRole("button", { name: /audit-22\.txt/ })).toContainText(/Not in the document register|rev /);
});

test("audit 23: an overview that could not load says so instead of showing nothing", async ({ page }) => {
  const project = await ownProject();
  // A table only the project records read: a broken workspace table would put up the "Workspace unavailable" screen instead.
  await page.route("**/rest/v1/hse_events*", (route) => route.fulfill(broken));
  await signIn(page, project.name);
  const overview = page.getByRole("region", { name: "Project command center" });
  await expect(overview.getByRole("alert").filter({ hasText: "Could not load." }).first()).toBeVisible({ timeout: 45_000 });
  await expect(overview.getByText("No activity today.")).toHaveCount(0);
});

test("audit 23: a verification history that could not load says so", async ({ page }) => {
  const project = await ownProject();
  await page.route("**/rest/v1/verifications*", (route) => route.fulfill(broken));
  await signIn(page, project.name);
  await openModule(page, "Rapid Verify");
  await openSection(page, /Verification history/);
  await expect(page.getByRole("alert").filter({ hasText: "The verification history could not be loaded." })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("No verifications recorded yet.")).toHaveCount(0);
});

test("an action given to someone else shows their name, in Actions and in Management", async ({ page }) => {
  const { client, userId } = await api();
  const project = ok(await client.from("projects").select("id,buildings(id)").eq("name", fixtureProject).limit(1).single()) as { id: string; buildings: Array<{ id: string }> };
  const people = ok(await client.rpc("list_project_people", { p_project_id: project.id })) as Array<{ user_id: string; display_name: string }>;
  const other = people.find((person) => person.display_name === "Contractor Site Manager")!;
  const party = ok(await client.from("parties").select("id").eq("project_id", project.id).eq("party_type", "contractor").limit(1).single()) as { id: string };
  const title = `Named owner ${Date.now().toString(36)}`;
  ok(await client.rpc("create_project_action", {
    p_project_id: project.id, p_building_id: project.buildings[0].id, p_owner_party_id: party.id, p_owner_user_id: userId,
    p_title: title, p_description: "Recorded by the audit test.", p_due_at: new Date(Date.now() + 86_400_000).toISOString(),
    p_priority: "normal", p_idempotency_key: `named-owner:${title}`, p_location_node_id: null,
  }));
  // The fixtures hold one company employee, so the server's answer hands the action to somebody else. The name itself is looked up for real.
  await page.route("**/rest/v1/actions?*", async (route) => {
    const response = await route.fetch();
    const rows = await response.json();
    if (!Array.isArray(rows)) return route.fulfill({ response });
    return route.fulfill({ response, json: rows.map((row) => row.title === title ? { ...row, owner_user_id: other.user_id, owner_party_id: null } : row) });
  });
  await signIn(page);
  await openModule(page, "Actions");
  await openSection(page, /All project work/);
  await page.getByPlaceholder("Search reference, title or person").fill(title);
  const row = page.locator("main").getByRole("button").filter({ hasText: title }).first();
  await expect(row).toContainText(other.display_name);
  await expect(row).toContainText("due tomorrow");

  await openModule(page, "Management");
  // Management shows the first eight tasks by deadline; the rest is one tap away.
  const heading = page.getByRole("heading", { name: "Assign and redistribute project tasks" });
  await expect(heading).toBeVisible();
  const all = page.locator(".company-task-assignment").getByRole("button", { name: /^Show all \d+$/ });
  if (await all.isVisible()) await all.click();
  await expect(page.locator("main article, main li, main div").filter({ hasText: title }).filter({ hasText: `Current: ${other.display_name}` }).first()).toBeVisible();
});
