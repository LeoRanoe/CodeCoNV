import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { openSavedRecords, openModule } from "./section-nav";

/**
 * V5-07 · Excel `Change Order` rows 14, 16 and 20, `Sign-off Workflow` CHANGE-APPROVAL-SUPERVISION, Word §3.1: the form
 * offers only Calendar Days / Working Days and shows the approval status as set by the workflow; a supervisor submits
 * (Pending PM Approval); another Project Manager approves in the Approve dialog, where the approved amount and days start
 * at the requested impact; the record is then Approved with who and when, and the requested values stay apart.
 * Runs on the fixture's second project, where the second account is a supervisor and the first a Project Manager.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const secondEmail = process.env.CODECO_E2E_SECOND_EMAIL;
const secondPassword = process.env.CODECO_E2E_SECOND_PASSWORD;
const secondProject = process.env.CODECO_E2E_SECOND_PROJECT ?? "Other Organisation Project";
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && secondEmail && secondPassword && url && key)) {
  throw new Error("Both fixture accounts and the local Supabase keys are required for the release gate.");
}
test.skip(!email || !password || !secondEmail || !secondPassword || !url || !key, "Both fixture accounts and the local keys are required.");

async function signIn(page: Page, project: string) {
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
  await page.getByRole("button", { name: new RegExp(project) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

test("a supervisor submits a Change Order and another Project Manager approves it", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough for the workflow.");
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36).toUpperCase();
  const title = `Extra drainage ${stamp}`;

  // The supervisor of the second project records and submits the Change Order.
  const supervisor = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await supervisor.auth.signInWithPassword({ email: secondEmail!, password: secondPassword! });
  if (signedIn.error) throw signedIn.error;
  const project = await supervisor.from("projects").select("id").eq("name", secondProject).single();
  if (project.error) throw project.error;
  const created = await supervisor.rpc("create_project_register_entry", {
    p_project_id: project.data.id, p_building_id: null, p_day_report_id: null, p_register_type: "change_order", p_title: title,
    p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null,
    // The controlled-document fields the app sends with every Change Order, then the sheet's own fields.
    p_details: { schema: "codeco.controlled-document.v1", document_type: "change_order", project_name: secondProject, project_number: "E2E-OTHER", subject: title, description: `Additional drainage line ${stamp}`, issue_date: new Date().toISOString().slice(0, 10), requested_to: "Project Manager", response: {}, spec: { request_date: new Date().toISOString().slice(0, 10), exact_location: "Level 1, grids B-C / 2-3", change_type: "Scope Change", change_category: "Addition of Work", change_reason: "Client Request", originator: "Site supervisor", cost_currency: "SRD", cost_impact: "800", time_impact: "2", time_impact_unit: "Working Days", instruction_to_proceed: "Not Issued" } },
    p_idempotency_key: `co-approval-${stamp}`,
  });
  if (created.error) throw created.error;
  const id = (created.data as { id: string }).id;
  const submitted = await supervisor.rpc("record_signoff_action", { p_project_id: project.data.id, p_record_kind: "register_entry", p_record_id: id, p_workflow_profile: "CHANGE-APPROVAL", p_stage_number: 1, p_action: "submit", p_actor_role: "Supervision" });
  if (submitted.error) throw submitted.error;
  const pending = await supervisor.from("project_register_entries").select("details").eq("id", id).single();
  expect((pending.data?.details as { spec: Record<string, string> }).spec.approval_status).toBe("Pending PM Approval");

  // The Project Manager opens it in the app.
  await signIn(page, secondProject);
  await openModule(page, "Workspace");
  await page.locator("[data-workspace-destination='change-order']").click();
  // Row 14: only the two time units; row 16: the approval status is shown, not chosen.
  const form = page.locator("[data-sheet-form='change_order']");
  await expect(form).toBeVisible();
  const unit = form.locator("[data-spec-field='time_impact_unit']");
  await expect(unit.locator(".choice-tile")).toHaveText(["Calendar Days", "Working Days"]);
  // Mockup 11: "Approval status · AUTO" in the auto bar, "Prepared by" beside it.
  await expect(page.locator("main [data-auto-bar-item='status']")).toContainText("Approval status");
  await expect(page.locator("main [data-auto-bar-item='status']")).toContainText("Draft");
  await expect(form.locator("[data-spec-readonly='approval_status']")).toHaveCount(0);
  await openSavedRecords(page);
  // A Change Order is a formal client document: its card opens the record with its history and sign-off.
  const card = page.locator("article", { hasText: title });
  await card.getByRole("button", { name: "More actions" }).click();
  await card.getByRole("button", { name: "Sign-off & approval" }).click();
  const dialog = page.getByRole("dialog", { name: "Record details" });
  const panel = dialog.getByRole("region", { name: "Sign-off and review" });
  await expect(panel).toBeVisible();
  const action = panel.getByLabel("Action");
  // The actions follow the sign-off history, which loads after the dialog opens.
  await expect.poll(async () => (await action.locator("option").allTextContents()).some((label) => /^approve/i.test(label.trim())), { timeout: 20_000 }).toBe(true);
  const options = await action.locator("option").allTextContents();
  const approve = options.find((label) => /^approve/i.test(label.trim()));
  expect(approve, `the Project Manager can approve: ${options.join(", ")}`).toBeTruthy();
  await action.selectOption({ label: approve! });
  // Row 20: the approved amount and days start at the requested impact and can be changed.
  const amount = panel.getByRole("textbox", { name: /Approved amount/ });
  const days = panel.getByRole("textbox", { name: /Approved days/ });
  await expect(amount).toHaveValue("800");
  await expect(days).toHaveValue("2");
  await amount.fill("750");
  await panel.locator(".record-form-actions button").click();
  await expect(panel.locator(".signoff-outcome-log").last()).toContainText("750");

  const approved = await supervisor.from("project_register_entries").select("details").eq("id", id).single();
  const spec = (approved.data?.details as { spec: Record<string, string> }).spec;
  expect(spec).toMatchObject({ approval_status: "Approved", approved_amount: "750", approved_days: "2", cost_impact: "800" });
  expect(spec.approved_by).toBeTruthy();
});
