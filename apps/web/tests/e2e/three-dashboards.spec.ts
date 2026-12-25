import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { draw, ok, type OwnProject, ownProject, requireFixture, signIn } from "./audit-a-helpers";
import { makePinAccount, signInWithPin } from "./pin-helpers";
import { openModule, openSection } from "./section-nav";

/**
 * Four matters that go round between CODECO, the contractor and the client, each on its own screen. At every
 * hand-over the next party has a notification, a tap opens that very item, and the item says whose turn it is.
 * The spec makes its own project, organisations and accounts, and each of the three people signs in once.
 * requireFixture skips everything unless the database is on this computer.
 */
requireFixture();
const secretKey = process.env.CODECO_E2E_SECRET_KEY;
test.skip(!secretKey, "The local secret key is required to make the second CODECO account and to place a report file.");
test.describe.configure({ mode: "serial" });

/** The "whose turn" line of an item, in the words of lib/portal/portal-model.mjs. */
const turn = { you: /Waiting for you\b/, codeco: /Waiting for CODECO\b/, finished: /\bFinished\b/ };
/** The requested and the approved amount of the change order: the contractor may never read either. */
const requestedAmount = "81234";
const approvedAmount = "76543";
const amounts = /\b(?:81[.,\s]?234|76[.,\s]?543)\b/;

const run = Date.now().toString(36).toUpperCase();
const service = () => createClient(process.env.CODECO_E2E_SUPABASE_URL!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } });

let project: OwnProject;
let clientPartyId: string;
let codeco: Page;
let contractor: Page;
let client: Page;
const contexts: BrowserContext[] = [];

const literal = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const item = (page: Page, title: string) => page.getByRole("dialog", { name: title, exact: true });
/** A step button and the button that sends it carry the same name; the sending one stands last. */
const send = (detail: Locator, step: string) => detail.getByRole("button", { name: step, exact: true }).last().click();
const closeItem = async (detail: Locator) => {
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await expect(detail).toHaveCount(0);
};

async function answer(detail: Locator, step: string, comment: string) {
  await detail.getByRole("button", { name: step, exact: true }).first().click();
  await detail.getByRole("textbox", { name: /^Comment/ }).fill(comment);
  await send(detail, step);
  await expect(detail.getByText("Sent to CODECO.")).toBeVisible();
}

/** Lists refresh once a minute; loading the page again shows what the other party just did. */
async function reopenCodeco() {
  await codeco.goto(`/supervisie?project=${project.id}`);
  await expect(codeco.getByRole("region", { name: "Project command center" })).toBeVisible({ timeout: 60_000 });
}

async function codecoNotifications(title: RegExp) {
  await reopenCodeco();
  await codeco.getByRole("button", { name: /^Notifications/ }).first().click();
  return codeco.getByRole("dialog", { name: "Notifications", exact: true }).getByRole("button").filter({ hasText: title });
}

/** CODECO has one unread notification with this title; a tap opens the item it is about. */
async function codecoOpens(notification: RegExp, title: string) {
  const unread = (await codecoNotifications(notification)).filter({ has: codeco.getByLabel("Unread", { exact: true }) });
  await expect(unread).toHaveCount(1);
  await unread.click();
  const detail = item(codeco, title);
  await expect(detail).toBeVisible({ timeout: 30_000 });
  return detail;
}

/** The contractor or client has an unread notification about this record; a tap opens the item. */
async function partyOpens(page: Page, about: string, title: string) {
  await page.reload();
  await page.getByRole("button", { name: /^Notifications/ }).click({ timeout: 60_000 });
  const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Notifications", exact: true }) });
  const unread = panel.getByRole("button").filter({ hasText: about }).filter({ has: page.getByText("New", { exact: true }) });
  await expect(unread).toHaveCount(1);
  await unread.click();
  const detail = item(page, title);
  await expect(detail).toBeVisible();
  return detail;
}

async function verify(title: string, code: string, reported: string, result: "Pass" | "Fail", comment: string) {
  await openModule(codeco, "Rapid Verify");
  const row = codeco.locator(".verification-row").filter({ hasText: title });
  await row.getByRole("button", { name: "Verify", exact: true }).click();
  const dialog = codeco.getByRole("dialog", { name: `Verify ${code}`, exact: true });
  // What the contractor wrote this round stands with the evidence; a pass is refused before it has loaded.
  await expect(dialog.getByText(reported)).toBeVisible();
  await dialog.getByRole("radio", { name: result, exact: true }).click();
  await dialog.getByRole("textbox", { name: result === "Pass" ? "Comment" : /^What is not in order/ }).fill(comment);
  await dialog.getByRole("button", { name: "Record verification" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row).toHaveCount(0);
}

async function share(input: {
  audience: "contractor" | "client"; type: string; id: string; title: string; summary: string; requested: string; publication?: string; day?: string;
}) {
  const id = ok(await project.client.rpc("share_to_portal", {
    p_project_id: project.id, p_audience: input.audience, p_party_id: input.audience === "client" ? clientPartyId : project.contractorId,
    p_record_type: input.type, p_record_id: input.id, p_title: input.title, p_summary: input.summary, p_requested_action: input.requested,
    p_priority: "normal", p_due_at: null, p_file_ids: [], p_contact_user_id: null,
    ...(input.publication ? { p_publication_type: input.publication, p_period_start: input.day, p_period_end: input.day } : {}),
  })) as string;
  return ok(await project.client.from("portal_shares").select("id,record_code").eq("id", id).single()) as { id: string; record_code: string | null };
}

test.beforeAll(async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "One journey; the screens are covered per viewport elsewhere.");
  test.setTimeout(240_000);
  project = await ownProject();
  clientPartyId = (ok(await project.client.from("parties").select("id").eq("project_id", project.id).eq("party_type", "client").single()) as { id: string }).id;
  await makePinAccount(request, project, project.contractorId, "contractor_representative", `Contractor ${run}`, "4821");
  await makePinAccount(request, project, clientPartyId, "client_approver", `Client ${run}`, "4821");
  const open = async () => {
    const context = await browser.newContext({ baseURL: process.env.CODECO_E2E_BASE_URL ?? "http://127.0.0.1:3000" });
    contexts.push(context);
    return context.newPage();
  };
  codeco = await open();
  contractor = await open();
  client = await open();
  await signIn(codeco, project.name);
  await signInWithPin(contractor, `Contractor ${run}`, "4821");
  await signInWithPin(client, `Client ${run}`, "4821");
});

test.afterAll(async () => { for (const context of contexts) await context.close(); });

test("an NCR goes to the contractor, comes back from a failed check, and leaves the open list after a pass", async () => {
  const title = `Honeycombing at column ${run}`;
  const ncr = ok(await project.client.rpc("create_project_finding", {
    p_project_id: project.id, p_building_id: project.buildings[0].id, p_day_report_id: null, p_inspection_id: null, p_inspection_response_id: null,
    p_finding_type: "ncr", p_title: title, p_description: "Honeycombing at the base of the column.", p_severity: "high",
    p_responsible_party_id: project.contractorId, p_assigned_user_id: null, p_idempotency_key: `three-dashboards-ncr-${run}`, p_issue_management: {},
  })) as { finding_number: string };
  const code = ncr.finding_number;
  const reported = new RegExp(`Portal, reported complete: ${literal(code)}`);
  const failed = "The base of the column is still open on the north side.";
  const row = contractor.locator(".portal-main").getByRole("button", { name: new RegExp(title) });

  // To the contractor: told, and listed under "Assigned to me".
  let detail = await partyOpens(contractor, code, title);
  await expect(detail.getByText(turn.you).first()).toBeVisible();
  await closeItem(detail);
  await openSection(contractor, /^Assigned to me/);
  await row.click();
  await answer(detail, "Report complete", "Recast with vibration.");
  await expect(detail.getByText("Submitted for verification").first()).toBeVisible();
  await expect(detail.getByText(turn.codeco).first()).toBeVisible();

  // To CODECO: told, and the check fails with a comment.
  detail = await codecoOpens(reported, title);
  await expect(detail.getByText("Submitted for verification").first()).toBeVisible();
  await reopenCodeco();
  await verify(title, code, "Recast with vibration.", "Fail", failed);

  // Back to the contractor, with the reason.
  detail = await partyOpens(contractor, code, title);
  await expect(detail.getByText("Returned for correction").first()).toBeVisible();
  await expect(detail.getByText(failed).first()).toBeVisible();
  await expect(detail.getByText(turn.you).first()).toBeVisible();
  await answer(detail, "Report complete", "North side closed and cured.");
  await expect(detail.getByText(turn.codeco).first()).toBeVisible();

  // To CODECO again, which passes it.
  detail = await codecoOpens(reported, title);
  await expect(detail.getByText("Submitted for verification").first()).toBeVisible();
  await reopenCodeco();
  await verify(title, code, "North side closed and cured.", "Pass", "Checked on site.");

  // It was the contractor's only item, so the open list says it is empty; the item stands under History.
  await contractor.reload();
  await openSection(contractor, /^Assigned to me/);
  await expect(contractor.getByText("No assigned records.")).toBeVisible();
  await expect(row).toHaveCount(0);
  await openSection(contractor, /^History/);
  await row.click();
  await expect(item(contractor, title).getByText(turn.finished).first()).toBeVisible();
});

test("a change order is approved by the client and the project manager, and the contractor hears the decision without the amount", async () => {
  // Somebody else submits it: a project manager does not approve an own change order.
  const login = { email: `three-dashboards-${run.toLowerCase()}@codeco.test`, password: `Aa1-${randomUUID()}` };
  const made = await service().auth.admin.createUser({ ...login, email_confirm: true });
  if (made.error) throw made.error;
  const provisioned = await project.client.rpc("provision_internal_user", {
    p_organization_id: project.organizationId, p_user_id: made.data.user.id, p_display_name: `Supervisor ${run}`, p_role_code: "supervisor", p_project_id: project.id,
  });
  expect(provisioned.error).toBeNull();
  const supervisor = createClient(process.env.CODECO_E2E_SUPABASE_URL!, process.env.CODECO_E2E_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  expect((await supervisor.auth.signInWithPassword(login)).error).toBeNull();
  const today = new Date().toISOString().slice(0, 10);
  const subject = `Extra drainage ${run}`;
  const order = ok(await supervisor.rpc("create_project_register_entry", {
    p_project_id: project.id, p_building_id: null, p_day_report_id: null, p_register_type: "change_order", p_title: subject,
    p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null,
    p_details: {
      schema: "codeco.controlled-document.v1", document_type: "change_order", project_name: project.name, project_number: "E2E", subject,
      description: "Additional drainage line.", issue_date: today, requested_to: "Project Manager", response: {},
      spec: {
        request_date: today, exact_location: "Level 1, grids B-C / 2-3", change_type: "Scope Change", change_category: "Addition of Work", change_reason: "Client Request",
        originator: "Site supervisor", cost_currency: "SRD", cost_impact: requestedAmount, time_impact: "2", time_impact_unit: "Working Days", instruction_to_proceed: "Not Issued",
      },
    },
    p_idempotency_key: `three-dashboards-co-${run}`,
  })) as { id: string; entry_number: string };
  const signOff = { p_project_id: project.id, p_record_kind: "register_entry", p_record_id: order.id, p_workflow_profile: "CHANGE-APPROVAL" };
  ok(await supervisor.rpc("record_signoff_action", { ...signOff, p_stage_number: 1, p_action: "submit", p_actor_role: "Supervision" }));
  const code = order.entry_number;
  const clientTitle = `${subject}, for your decision`;
  const contractorTitle = `${subject}, for information`;
  await share({ audience: "client", type: "register_entry", id: order.id, title: clientTitle, summary: `Extra drainage line, SRD ${requestedAmount}.`, requested: "approve" });
  const toContractor = await share({ audience: "contractor", type: "register_entry", id: order.id, title: contractorTitle, summary: "A change to the drainage is being decided.", requested: "information" });

  // Both are told; only the client reads the amount.
  let detail = await partyOpens(contractor, code, contractorTitle);
  await expect(detail.getByText(turn.you).first()).toBeVisible();
  await expect(detail).not.toContainText(amounts);
  await closeItem(detail);
  detail = await partyOpens(client, code, clientTitle);
  await expect(detail).toContainText(amounts);
  await expect(detail.getByText(turn.you).first()).toBeVisible();
  await closeItem(detail);

  // The client approves from the dashboard.
  await openSection(client, /^Client dashboard/);
  await expect(client.getByRole("heading", { name: "Waiting for you", exact: true })).toBeVisible();
  await client.locator(".portal-main").getByRole("button", { name: new RegExp(literal(clientTitle)) }).click();
  await answer(detail, "Approve", "Agreed, please proceed.");
  // Deciding is all the client had to do, so the item is finished for the client while CODECO goes on with it.
  await expect(detail.getByText("Approved").first()).toBeVisible();
  await expect(detail.getByText(turn.finished).first()).toBeVisible();

  // CODECO is told, and the project manager decides.
  detail = await codecoOpens(new RegExp(`Portal, approved: ${literal(code)}`), clientTitle);
  await expect(detail.getByText("Agreed, please proceed.")).toBeVisible();
  ok(await project.client.rpc("record_signoff_action", {
    ...signOff, p_stage_number: 3, p_action: "approve", p_actor_role: "Project Manager", p_details: { approved_amount: approvedAmount, approved_days: "2" },
  }));

  // The contractor is told the decision, and nothing that reaches the contractor holds an amount.
  detail = await partyOpens(contractor, code, contractorTitle);
  await expect(detail.getByText(/approved/i).first()).toBeVisible();
  await expect(detail).not.toContainText(amounts);
  const told = ok(await service().from("notifications").select("title,body").eq("source_id", toContractor.id));
  const events = ok(await project.client.from("portal_events").select("action,comment,payload").eq("share_id", toContractor.id));
  expect(told.length).toBeGreaterThan(1);
  expect(JSON.stringify([told, events])).not.toMatch(amounts);
});

test("the client answers a question twice, CODECO hears both, and the client is told CODECO's answer", async () => {
  const title = `Choice of floor tile ${run}`;
  const action = ok(await project.client.rpc("create_project_action", {
    p_project_id: project.id, p_building_id: project.buildings[0].id, p_owner_party_id: null, p_owner_user_id: null, p_title: title, p_description: "The client chooses the tile.",
    p_due_at: new Date(Date.now() + 10 * 86_400_000).toISOString(), p_priority: "normal", p_idempotency_key: `three-dashboards-question-${run}`, p_location_node_id: null,
  })) as { id: string; action_number: string };
  const code = action.action_number;
  await share({ audience: "client", type: "action", id: action.id, title, summary: "Which tile do you want in the hall?", requested: "comment" });
  const commented = new RegExp(`Portal, comment: ${literal(code)}`);

  const question = await partyOpens(client, code, title);
  await expect(question.getByText(turn.you).first()).toBeVisible();
  await answer(question, "Comment", "The grey one.");
  await expect(question.getByText(turn.codeco).first()).toBeVisible();

  // The Overview of CODECO names it. The row opens the oldest answer; the others stand in the list behind it.
  await reopenCodeco();
  await codeco.getByRole("button", { name: /Answers? from the client/i }).click();
  const asked = item(codeco, title);
  const listed = codeco.getByRole("button", { name: new RegExp(`${literal(code)}.*${literal(title)}`) });
  const oldest = codeco.getByRole("dialog");
  await expect(oldest).toBeVisible({ timeout: 30_000 });
  if (!(await asked.isVisible())) {
    await closeItem(oldest);
    await listed.click();
  }
  await expect(asked.getByText("The grey one.")).toBeVisible();

  // A second comment is a second notification, not a silent one.
  await answer(question, "Comment", "And a matte finish.");
  await expect(question.getByText(turn.codeco).first()).toBeVisible();
  const rows = await codecoNotifications(commented);
  await expect(rows).toHaveCount(2);
  await rows.first().click();
  await expect(asked.getByText("The grey one.")).toBeVisible({ timeout: 30_000 });
  await expect(asked.getByText("And a matte finish.")).toBeVisible();

  // CODECO answers on the item, and the client is told.
  await asked.getByRole("button", { name: "Comment", exact: true }).click();
  await asked.getByRole("textbox", { name: /comment \(required/i }).fill("Grey and matte is ordered.");
  await send(asked, "Comment");
  await expect(asked.getByText(/^Saved\./)).toBeVisible();
  const answered = await partyOpens(client, code, title);
  await expect(answered.getByText("Grey and matte is ordered.").first()).toBeVisible();
  await expect(answered.getByText(turn.codeco)).toHaveCount(0);
});

test("a published report is opened and acknowledged by the client, and CODECO is told", async () => {
  const title = `Weekly progress report ${run}`;
  const file = ok(await service().from("files").insert({
    organization_id: project.organizationId, project_id: project.id, building_id: project.buildings[0].id, original_name: `weekly-${run}.pdf`, mime_type: "application/pdf",
    size_bytes: 10, status: "available", category: "document", storage_object_key: `test/${project.id}/weekly-${run}.pdf`, sha256: "a".repeat(64), created_by: project.userId,
  }).select("id").single()) as { id: string };
  const published = await share({ audience: "client", type: "publication", id: file.id, title, summary: "Progress of this week.", requested: "acknowledge", publication: "weekly", day: new Date().toISOString().slice(0, 10) });

  // A report file may have no record code; every earlier notification of the client has been opened by now.
  const report = await partyOpens(client, "Client portal: new item", title);
  await expect(report.getByText(`weekly-${run}.pdf`)).toBeVisible();
  await report.getByRole("button", { name: "Acknowledge receipt", exact: true }).click();
  await send(report, "Acknowledge receipt");
  await expect(report.getByText("Sent to CODECO.")).toBeVisible();
  await expect(report.getByText(turn.finished).first()).toBeVisible();
  await expect(report.getByText(turn.you)).toHaveCount(0);

  const detail = await codecoOpens(new RegExp(`Portal, acknowledged: ${literal(published.record_code ?? title)}`), title);
  await expect(detail.getByText("Receipt acknowledged").first()).toBeVisible();
});

/** An action for the contractor to carry out, shared with the contractor. */
async function contractorAction(label: string) {
  const title = `${label} ${run}`;
  const action = ok(await project.client.rpc("create_project_action", {
    p_project_id: project.id, p_building_id: project.buildings[0].id, p_owner_party_id: project.contractorId, p_owner_user_id: null, p_title: title, p_description: "Close the joint.",
    p_due_at: new Date(Date.now() + 10 * 86_400_000).toISOString(), p_priority: "normal", p_idempotency_key: `three-dashboards-${label}-${run}`, p_location_node_id: null,
  })) as { id: string; action_number: string };
  // An action for a contractor may already stand in its portal; sharing it again would make a second item.
  const present = ok(await project.client.from("portal_shares").select("id").eq("record_id", action.id)) as Array<{ id: string }>;
  if (!present.length) await share({ audience: "contractor", type: "action", id: action.id, title, summary: "Close the joint.", requested: "implement" });
  return { title, id: action.id, code: action.action_number };
}

test("on a phone: an action goes back with its reason, and an approval in the portal item settles the action itself", async () => {
  await contractor.setViewportSize({ width: 390, height: 844 });
  const { title, id, code } = await contractorAction("Joint at the north wall");
  const status = async () => (ok(await project.client.from("actions").select("status").eq("id", id).single()) as { status: string }).status;
  const reported = new RegExp(`Portal, reported complete: ${literal(code)}`);
  let detail = await partyOpens(contractor, code, title);
  await answer(detail, "Report complete", "Joint closed.");
  await expect(detail.getByText(turn.codeco).first()).toBeVisible();

  // CODECO sends it back in the portal item: one notification, with the reason on the item.
  detail = await codecoOpens(reported, title);
  await detail.getByRole("button", { name: "Return for correction", exact: true }).click();
  await detail.getByRole("textbox", { name: /comment \(required/i }).fill("The corner is still open.");
  await send(detail, "Return for correction");
  await expect(detail.getByText(/^Saved\./)).toBeVisible();
  detail = await partyOpens(contractor, code, title);
  await expect(detail.getByText("The corner is still open.").first()).toBeVisible();
  await expect(detail.getByText(turn.you).first()).toBeVisible();
  await answer(detail, "Report complete", "Corner closed as well.");

  // Approved in the portal item: the contractor reads "Finished", and the action no longer waits at CODECO.
  detail = await codecoOpens(reported, title);
  await detail.getByRole("button", { name: "Verify", exact: true }).click();
  await send(detail, "Verify");
  await expect(detail.getByText(/^Saved\./)).toBeVisible();
  expect(await status()).toBe("verified");
  detail = await partyOpens(contractor, code, title);
  await expect(detail.getByText(turn.finished).first()).toBeVisible();
  await expect(detail.getByText(turn.codeco)).toHaveCount(0);
});

test("on a phone: the contractor signs, and CODECO is told", async () => {
  const title = `Site agreement ${run}`;
  const entry = ok(await project.client.rpc("create_project_register_entry", {
    p_project_id: project.id, p_building_id: null, p_day_report_id: null, p_register_type: "agreement", p_title: title, p_occurred_at: new Date().toISOString(),
    p_due_at: null, p_responsible_party_id: project.contractorId, p_details: {}, p_idempotency_key: `three-dashboards-agreement-${run}`,
  })) as { id: string; entry_number: string };
  await share({ audience: "contractor", type: "register_entry", id: entry.id, title, summary: "Working hours on site.", requested: "sign" });
  const detail = await partyOpens(contractor, entry.entry_number, title);
  await detail.getByRole("button", { name: "Sign", exact: true }).first().click();
  await detail.getByRole("button", { name: "Sign now" }).first().click();
  await draw(contractor);
  await send(detail, "Sign");
  await expect(detail.getByText("Sent to CODECO.")).toBeVisible();
  await expect(detail.getByText(turn.you)).toHaveCount(0);
  await expect(await codecoNotifications(new RegExp(`Portal, signed: ${literal(title)}`))).toHaveCount(1);
});

test("a message of the client becomes an action without typing it again, with its location and priority", async () => {
  await client.setViewportSize({ width: 390, height: 844 });
  const title = `Crack above the door ${run}`;
  const location = ok(await project.client.from("location_nodes").insert({
    organization_id: project.organizationId, project_id: project.id, building_id: project.buildings[0].id, name: `Floor ${run}`, code: `F${run}`, node_type: "floor", created_by: project.userId,
  }).select("id,name").single()) as { id: string; name: string };
  const finding = ok(await project.client.rpc("create_project_finding", {
    p_project_id: project.id, p_building_id: project.buildings[0].id, p_day_report_id: null, p_inspection_id: null, p_inspection_response_id: null,
    p_finding_type: "deficiency", p_title: title, p_description: "A crack above the door.", p_severity: "medium",
    p_responsible_party_id: null, p_assigned_user_id: null, p_idempotency_key: `three-dashboards-crack-${run}`, p_issue_management: {},
  })) as { id: string; finding_number: string };
  await share({ audience: "client", type: "finding", id: finding.id, title, summary: "Do you see this as well?", requested: "comment" });
  // What CODECO asks stands on the dashboard of the client, not only in the bell.
  await client.reload();
  await expect(client.locator(".portal-main").getByRole("button", { name: new RegExp(literal(title)) }).first()).toBeVisible({ timeout: 60_000 });
  const question = await partyOpens(client, finding.finding_number, title);
  await answer(question, "Comment", "Yes, it grows every week.");

  const detail = await codecoOpens(new RegExp(`Portal, comment: ${literal(finding.finding_number)}`), title);
  await detail.getByRole("button", { name: "Create action", exact: true }).click();
  const form = codeco.getByRole("dialog", { name: "Create central action", exact: true });
  await expect(form.getByRole("textbox", { name: /^Action \*/ })).toHaveValue(title);
  await expect(form.getByRole("textbox", { name: /^Context and acceptance criterion/ })).toHaveValue("Yes, it grows every week.");
  await form.locator("#action-location").selectOption({ value: location.id });
  await form.getByRole("combobox", { name: "Priority" }).selectOption("high");
  await form.getByRole("button", { name: /^Save/ }).click();
  await expect(form).toHaveCount(0, { timeout: 30_000 });
  const made = ok(await project.client.from("actions").select("title,priority,location_node_id,source_type,source_id").eq("project_id", project.id).eq("title", title)) as unknown[];
  expect(made).toEqual([{ title, priority: "high", location_node_id: location.id, source_type: "finding", source_id: finding.id }]);
});
