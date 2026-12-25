import { expect, type Page, test } from "@playwright/test";
import { dayReport, draw, fillIssue, ok, openTile, ownProject, type OwnProject, requireFixture, signIn, siteDay, submitButton } from "./audit-a-helpers";
import { openModule, openSavedRecords } from "./section-nav";
import { finishSigning } from "./sign-popup";
import { fillSpecFields } from "./spec-fill";

/** Audit of 23 December 2026, items 2-24: what a form keeps, carries over and throws away. */
requireFixture();

const signatureImage = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** A saved day log of one building, as the day form stores it. */
async function savedCloseout(project: OwnProject, buildingId: string, workOngoing: string, extra: Record<string, unknown> = {}) {
  const report = await dayReport(project);
  ok(await project.client.from("day_closeouts").insert({
    organization_id: report.organization_id, project_id: project.id, building_id: buildingId, day_report_id: report.id,
    day_summary: "A normal working day on the audit project.", weather_summary: "Sunny, 30 degrees", work_ongoing: workOngoing,
    work_performed: "Formwork installed and checked.", progress_percent: 10, inspection_result: "none", quality_issues: false,
    hse_event: "none", variation_work_status: "none", delay_cause: "none", delay_hours: 0, tomorrow_plan: "Pour the concrete slab.",
    idempotency_key: `closeout:${report.id}:${buildingId}`, created_by: project.userId, ...extra,
  }).select("id"));
}

async function openDayLog(page: Page) {
  await page.locator(".overview-day-menu").getByRole("button", { name: "More actions" }).click();
  await page.getByRole("button", { name: "Day log", exact: true }).click();
  const form = page.locator(".daily-log-form");
  await expect(form).toBeVisible();
  return form;
}

test("audit 2: changing a crew to another trade does not count the people twice", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await openTile(page, "workforce");
  const form = page.locator(".workforce-form");
  await form.getByRole("button", { name: "Add row", exact: true }).click();
  const row = form.locator(".workforce-table .workforce-row").last();
  await row.locator("select").nth(0).selectOption({ label: "Carpenter / formwork" });
  await row.locator("select").nth(1).selectOption({ label: "Aannemer Een" });
  await row.locator("input[type='number']").fill("4");
  const submit = async () => { await form.getByRole("button", { name: /Sign, submit & notify/ }).click(); await finishSigning(page); };
  const stored = async () => (ok(await project.client.from("attendance_entries").select("headcount").eq("project_id", project.id)) as Array<{ headcount: number }>)
    .reduce((sum, entry) => sum + Number(entry.headcount), 0);
  await submit();
  await expect.poll(stored).toBe(4);
  const trades = async () => (ok(await project.client.from("attendance_entries").select("discipline").eq("project_id", project.id).gt("headcount", 0)) as Array<{ discipline: string }>)
    .map((entry) => entry.discipline);
  const [first] = await trades();
  await row.locator("select").nth(0).selectOption({ label: "Electrician" });
  await submit();
  await expect.poll(async () => { const now = await trades(); return now.length === 1 && now[0] !== first; }).toBe(true);
  expect(await stored()).toBe(4);
});

test("audit 3: a new inspection does not get the signature of the previous one", async ({ page }) => {
  await signIn(page);
  await openTile(page, "inspections");
  const start = page.getByRole("button", { name: "Start checklist" });
  const begin = async () => {
    await expect(start.or(page.locator(".workspace-module-create")).first()).toBeVisible();
    if (!(await start.isVisible())) await page.locator(".workspace-module-create").click();
    await fillSpecFields(page.locator(".inspection-form [data-sheet-section='1']").locator(".."));
    await start.click();
    await expect(page.locator(".checklist-question").first()).toBeVisible();
  };
  await begin();
  const signoff = page.locator(".sheet-signoff");
  await signoff.getByRole("button", { name: "Sign now" }).first().click();
  await draw(page);
  await expect(signoff.locator(".signature-field.signed")).toHaveCount(1);
  await page.locator("main").getByRole("button", { name: "Cancel", exact: true }).last().click();
  const leave = page.getByRole("alertdialog", { name: "Leave this inspection?" }).getByRole("button", { name: "Leave", exact: true });
  await leave.or(page.locator(".workspace-module-create, .inspection-form")).first().waitFor();
  if (await leave.isVisible()) await leave.click();
  await begin();
  await expect(signoff.locator(".signature-field").first()).toBeVisible();
  await expect(signoff.locator(".signature-field.signed")).toHaveCount(0);
});

test("audit 4: switching building in the day log opens that building's own text", async ({ page }) => {
  const project = await ownProject(2);
  const [a, b] = project.buildings;
  await savedCloseout(project, a.id, "Ongoing text of block A.");
  await savedCloseout(project, b.id, "Ongoing text of block B.");
  await signIn(page, project.name);
  const form = await openDayLog(page);
  const ongoing = form.getByLabel("What is in progress, and where?");
  await expect(ongoing).toHaveValue(/Ongoing text of block [AB]\./);
  const onA = (await ongoing.inputValue()).includes("block A");
  const [from, to] = onA ? [a, b] : [b, a];
  await form.getByLabel(to.name).check();
  await form.getByLabel(from.name).uncheck();
  await expect(ongoing).toHaveValue(`Ongoing text of block ${onA ? "B" : "A"}.`);
});

test("audit 6: a signature goes when the text under it changes", async ({ page }) => {
  const project = await ownProject();
  await savedCloseout(project, project.buildings[0].id, "Text that was signed.", { signed_by: "E2E Supervisor", signed_at: new Date().toISOString(), signature_image: signatureImage });
  await signIn(page, project.name);
  const form = await openDayLog(page);
  await expect(form.locator(".signature-field.signed")).toHaveCount(1);
  await form.getByLabel("What is in progress, and where?").fill("Changed after signing.");
  await expect(form.locator(".signature-field.signed")).toHaveCount(0);
});

test("audit 10: New after leaving an edit does not carry the old record", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await openTile(page, "issues");
  const form = await fillIssue(page, "Original issue");
  await submitButton(page).click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toBeVisible({ timeout: 30_000 });
  await openSavedRecords(page);
  const row = page.locator(".record-row, article").filter({ hasText: "Original issue" }).first();
  await row.getByRole("button", { name: "More actions" }).click();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const title = form.locator("[data-sheet-slot='title'] input");
  await expect(title).toHaveValue("Original issue");
  await page.locator(".workspace-module-create").click();
  await expect(title).not.toHaveValue("Original issue");
  await expect(form.locator("[data-sheet-slot='description'] textarea")).toHaveValue("");
  await fillIssue(page, "Second issue");
  await submitButton(page).click();
  await finishSigning(page);
  await expect.poll(async () => (ok(await project.client.from("findings").select("title").eq("project_id", project.id).order("title")) as Array<{ title: string }>).map((item) => item.title))
    .toEqual(["Original issue", "Second issue"]);
});

test("audit 13: the auto-saved draft keeps the specification fields", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await openTile(page, "issues");
  await fillIssue(page, "Draft with all fields");
  const values = () => page.locator("main [data-spec-form] [data-spec-field]").evaluateAll((fields) => fields.map((field) =>
    [field.getAttribute("data-spec-field"), ...[...field.querySelectorAll<HTMLInputElement>("input,select,textarea")].filter((input) => input.type !== "file" && input.type !== "search").map((input) => (input.type === "checkbox" || input.type === "radio" ? String(input.checked) : input.value))]));
  const filled = await values();
  expect(filled.filter((field) => field.slice(1).some((value) => value && value !== "false")).length).toBeGreaterThan(0);
  await expect(page.getByText(/Draft saved on this device/).first()).toBeVisible();
  await page.reload();
  await signIn(page, project.name);
  await openTile(page, "issues");
  await expect(page.locator("[data-sheet-form='issue'] [data-sheet-slot='title'] input")).toHaveValue("Draft with all fields");
  await expect.poll(values).toEqual(filled);
});

async function refusedStart(page: Page) {
  const project = await ownProject();
  await signIn(page, project.name);
  await page.route("**/rest/v1/day_start_checks*", (route) => route.request().method() === "GET"
    ? route.continue()
    : route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: "42501", message: "permission denied" }) }));
  await page.getByRole("button", { name: "Start today" }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("button", { name: "Install formwork" }).first().click();
  await dialog.getByLabel("Expected workforce").fill("12");
  await dialog.getByLabel("What is the weather?").selectOption("sunny");
  await dialog.getByLabel("Wind").selectOption("calm");
  await dialog.getByLabel("Temperature").fill("30");
  for (const question of ["Inspection planned?", "Concrete work planned?", "High-risk work?"]) await dialog.getByLabel(question).selectOption("no");
  for (const question of ["Work permit", "Approved working drawing"]) await dialog.getByLabel(question).selectOption("not_required");
  return dialog;
}

test("audit 14: a refused Start the workday keeps the answers", async ({ page }) => {
  const dialog = await refusedStart(page);
  await dialog.getByRole("button", { name: "Start daily report centrally" }).click();
  await expect(page.locator(".toast.error")).toBeVisible();
  await expect(dialog.getByLabel("Expected workforce")).toHaveValue("12");
  await expect(dialog.getByLabel("Temperature")).toHaveValue("30");
});

test("audit 24: a refusal is shown as an error and stays until it is closed", async ({ page }) => {
  const dialog = await refusedStart(page);
  await page.clock.install();
  await dialog.getByRole("button", { name: "Start daily report centrally" }).click();
  const toast = page.locator(".toast.error[role='alert']");
  await expect(toast).toBeVisible();
  await page.clock.fastForward(10_000);
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Close message" }).click();
  await expect(page.locator(".toast")).toHaveCount(0);
});

test("audit 12: with two contractors and none named, no signature request goes out", async ({ page }) => {
  const project = await ownProject();
  ok(await project.client.from("parties").insert({ organization_id: project.organizationId, project_id: project.id, code: "CB", name: "Aannemer Twee", party_type: "contractor", created_by: project.userId }).select("id"));
  await signIn(page, project.name);
  await openTile(page, "hse");
  const form = page.locator("[data-sheet-form='hse']");
  await expect(form).toBeVisible();
  const title = form.locator("[data-sheet-slot='title'] input");
  if (await title.count()) await title.fill("Signature request without a company");
  const description = form.locator("[data-sheet-slot='description'] textarea");
  if (await description.count()) await description.fill("Recorded by the audit test.");
  const responsible = form.locator("[data-sheet-slot='responsible']");
  if (await responsible.count()) await responsible.locator("input").last().fill("Somebody else");
  await fillSpecFields(page.locator("main"));
  await fillSpecFields(page.locator("main"));
  await page.locator("main").getByRole("button", { name: "Not on site? Send to contractor app" }).click();
  await submitButton(page).click();
  await finishSigning(page);
  await expect(page.locator(".operation-alert.success")).toContainText("The signature request was not sent: choose the contractor", { timeout: 30_000 });
  expect(ok(await project.client.from("portal_shares").select("id").eq("project_id", project.id))).toEqual([]);
  await openModule(page, "Overview");
});

test("a form opened from its address starts with today's date, like one opened from its tile", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='ncr']").click();
  const raised = page.locator(".ncr-record-form .form-auto-bar input[type='datetime-local']");
  await expect(raised).toHaveValue(new RegExp(`^${siteDay()}T`));
  await page.reload();
  await expect(raised).toHaveValue(new RegExp(`^${siteDay()}T`));
  // The date with its time stays inside its own cell with room to its edge, also on a tablet and a phone.
  for (const [width, height] of [[1366, 768], [1024, 768], [820, 1180], [744, 1133], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const over = await raised.evaluate((input) => input.getBoundingClientRect().right - input.closest(".form-auto-bar-item")!.getBoundingClientRect().right);
    expect(over, `date box past its cell at ${width} px`).toBeLessThanOrEqual(-8);
    expect(await raised.evaluate((input) => input.scrollWidth - input.clientWidth), `date cut off at ${width} px`).toBeLessThanOrEqual(1);
  }
});
