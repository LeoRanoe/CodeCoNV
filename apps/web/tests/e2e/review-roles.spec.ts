import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Browser, type Page, test } from "@playwright/test";
import { openModule } from "./section-nav";

/**
 * Role acceptance on the review project (synthetic, local only): every role signs in for real in its own browser
 * session, and the account's own token (taken from that session) is used for the actions the role may or may not do.
 * Needs seed-review-project.mjs and review-project-documents.spec.ts first. Runs only with CODECO_REVIEW_ROLES=1.
 * The outcome per role is written to CODECO_REVIEW_ROLE_RESULTS (a JSON file outside the repository).
 */
const credentialsFile = process.env.CODECO_REVIEW_CREDENTIALS ?? join(tmpdir(), "codeco-review-credentials.json");
const resultsFile = process.env.CODECO_REVIEW_ROLE_RESULTS ?? join(tmpdir(), "codeco-review-role-results.json");
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
test.skip(process.env.CODECO_REVIEW_ROLES !== "1", "Role acceptance only runs with CODECO_REVIEW_ROLES=1.");

type Account = { email: string; password: string };
const credentials = () => JSON.parse(readFileSync(credentialsFile, "utf8")) as { project: string; accounts: Record<string, Account> };
const results: Record<string, Array<{ action: string; expected: "allowed" | "refused"; outcome: "allowed" | "refused"; detail: string }>> = {};
const record = (role: string, action: string, expected: "allowed" | "refused", outcome: "allowed" | "refused", detail = "") => {
  (results[role] ??= []).push({ action, expected, outcome, detail });
  writeFileSync(resultsFile, JSON.stringify(results, null, 2));
};

async function signInRole(browser: Browser, role: string, language: "nl" | "en" = "nl") {
  const { project, accounts } = credentials();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, baseURL: process.env.CODECO_E2E_BASE_URL });
  const page = await context.newPage();
  await page.goto("/supervisie");
  await page.evaluate((lang) => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    localStorage.setItem("codeco-language-choice", lang);
    for (const side of ["contractor", "client"]) localStorage.setItem(`codeco-portal-guide-seen-v1-${side}`, "yes");
  }, language);
  await page.reload();
  const form = page.locator(".access-form");
  await form.waitFor({ state: "visible" });
  await form.locator("input[type='email']").fill(accounts[role].email);
  await form.locator("input[type='password']").fill(accounts[role].password);
  await form.locator("button[type='submit']").click();
  const list = page.locator(".project-selection-grid");
  await list.waitFor({ state: "visible", timeout: 30_000 });
  const projectButton = page.getByRole("button", { name: new RegExp(project.replace(/[()]/g, "\\$&")) });
  const token = await page.evaluate(() => {
    const name = Object.keys(localStorage).find((item) => /^sb-.*-auth-token$/.test(item));
    return name ? (JSON.parse(localStorage.getItem(name)!).access_token as string) : "";
  });
  const api = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  return { context, page, api, projectButton, list };
}

const probe = async (role: string, action: string, expected: "allowed" | "refused", run: () => PromiseLike<{ error: { code?: string; message?: string } | null }>) => {
  const result = await run();
  const outcome = result.error ? "refused" : "allowed";
  record(role, action, expected, outcome, result.error ? `${result.error.code ?? ""} ${result.error.message ?? ""}`.trim() : "");
  expect(outcome, `${role}: ${action}`).toBe(expected);
};

const sign = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const check = (project: string, label: string) => ({
  p_project_id: project, p_subject_kind: "document", p_subject_file_id: null, p_subject_record_id: null, p_subject_label: label,
  p_requirement_file_id: null, p_requirement_label: label, p_clause: "1", p_material_group: null,
  p_rows: [{ parameter: "x", required: "", submitted: "", result: "complies", comment: "", page: "" }], p_comments: null,
  p_proposed_by_assistant: false, p_signed_by: "Roltest", p_signature_image: sign, p_idempotency_key: `roltest-${label}-${Date.now()}-${Math.random()}`,
});

const run = Date.now().toString(36);
const T = { work: `ROLTEST werk om te verifiëren ${run}`, contractor: `ROLTEST actie voor de aannemer ${run}`, client: `ROLTEST goedkeuring opdrachtgever ${run}` };

test.describe.serial("role acceptance on REVIEW-001", () => {
  test.setTimeout(300_000);
  let projectId = "";
  let otherProjectId = "";
  let fileId = "";
  let contractorShare = "";
  let clientShare = "";
  let workItem = "";
  let lead: SupabaseClient;

  test("setup: the supervisor prepares the role-test records", async ({ browser }) => {
    const { accounts } = credentials();
    lead = createClient(url!, key!, { auth: { persistSession: false } });
    const login = await lead.auth.signInWithPassword(accounts.supervisor);
    if (login.error) throw login.error;
    const project = await lead.from("projects").select("id").eq("code", "REVIEW-001").single();
    projectId = project.data!.id;
    otherProjectId = ((await lead.from("projects").select("id").eq("code", "REVIEW-002").maybeSingle()).data as { id: string } | null)?.id ?? "";
    fileId = ((await lead.from("files").select("id").eq("project_id", projectId).limit(1).single()).data as { id: string }).id;
    const party = async (type: string) => (await lead.from("parties").select("id").eq("project_id", projectId).eq("party_type", type).limit(1).single()).data!.id as string;
    const contractorParty = await party("contractor");
    const clientParty = await party("client");
    const building = (await lead.from("buildings").select("id").eq("project_id", projectId).limit(1).single()).data!.id as string;
    const due = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const action = async (title: string, tag: string) => {
      const created = await lead.rpc("create_project_action", {
        p_project_id: projectId, p_building_id: building, p_owner_party_id: contractorParty, p_owner_user_id: null, p_title: title, p_description: "Roltest (synthetisch)",
        p_due_at: due, p_priority: "normal", p_idempotency_key: `roltest-action-${tag}-${run}`, p_location_node_id: null,
      });
      if (created.error) throw created.error;
      return (created.data as { id: string }).id;
    };
    const a1 = await action(T.contractor, "1");
    const shared1 = await lead.rpc("share_to_portal", {
      p_project_id: projectId, p_audience: "contractor", p_party_id: contractorParty, p_record_type: "action", p_record_id: a1, p_title: T.contractor,
      p_summary: "Lever bewijs aan.", p_requested_action: "implement", p_priority: "normal", p_due_at: due, p_file_ids: [], p_contact_user_id: null,
    });
    if (shared1.error) throw shared1.error;
    contractorShare = typeof shared1.data === "string" ? shared1.data : (shared1.data as { id: string }).id;
    const a2 = await action(T.client, "2");
    const shared2 = await lead.rpc("share_to_portal", {
      p_project_id: projectId, p_audience: "client", p_party_id: clientParty, p_record_type: "action", p_record_id: a2, p_title: T.client,
      p_summary: "Graag goedkeuren.", p_requested_action: "approve", p_priority: "normal", p_due_at: due, p_file_ids: [], p_contact_user_id: null,
    });
    if (shared2.error) throw shared2.error;
    clientShare = typeof shared2.data === "string" ? shared2.data : (shared2.data as { id: string }).id;
    const work = await lead.rpc("create_project_register_entry", {
      p_project_id: projectId, p_building_id: building, p_day_report_id: null, p_register_type: "works_completed", p_title: T.work,
      p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: contractorParty, p_details: { spec: { exact_location: "Grid ROL-1" } }, p_idempotency_key: `roltest-work-${run}`,
    });
    if (work.error) throw work.error;
    workItem = (work.data as { id: string }).id;
    expect(browser).toBeTruthy();
  });

  test("supervisor (hoofdtoezichthouder): sees Rapid Verify, verifies work, signs a check", async ({ browser }) => {
    const s = await signInRole(browser, "supervisor");
    await s.projectButton.first().click();
    await expect(s.page.locator(".sidebar")).toBeVisible();
    await expect(s.page.locator(".sidebar").getByRole("button", { name: "Rapid Verify", exact: true })).toBeVisible();
    record("supervisor", "sidebar shows Rapid Verify", "allowed", "allowed");
    await openModule(s.page, "Rapid Verify");
    await s.page.locator(".rapid-entries").getByRole("button", { name: /Te verifiëren werk/ }).click();
    const row = s.page.locator(".verification-row").filter({ hasText: T.work });
    await expect(row.locator(".ui-list-row__meta")).toContainText("Grid ROL-1");
    await row.getByRole("button", { name: "Verifiëren" }).click();
    const dialog = s.page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Akkoord" }).click();
    await dialog.getByRole("button", { name: "Verificatie vastleggen" }).click();
    await expect(dialog).toHaveCount(0, { timeout: 30_000 });
    await expect(row).toHaveCount(0);
    record("supervisor", "verify a work item (UI: Akkoord)", "allowed", "allowed");
    await s.page.evaluate(() => localStorage.setItem("codeco-language-choice", "en"));
    await s.page.reload();
    await openModule(s.page, "Rapid Verify");
    await expect(s.page.locator(".rapid-entries").getByRole("button", { name: /Work to verify/ })).toBeVisible({ timeout: 30_000 });
    await expect(s.page.locator(".rapid-entries").getByRole("button", { name: /Start spec compliance check/ })).toBeVisible();
    record("supervisor", "both Rapid Verify entries are offered (EN)", "allowed", "allowed");
    await probe("supervisor", "sign a spec compliance check", "allowed", () => s.api.rpc("record_spec_compliance_check", check(projectId, "supervisor")));
    await probe("supervisor", "see the other project REVIEW-002", "refused", async () => ({ error: (await s.api.from("projects").select("id").eq("id", otherProjectId)).data?.length ? null : { message: "not visible" } }));
    await s.context.close();
  });

  test("contractor (aannemer): portal only, submits evidence, cannot verify or create records", async ({ browser }) => {
    for (const role of ["contractor", "contractorRep"]) {
      const s = await signInRole(browser, role);
      await s.projectButton.first().click();
      await expect(s.page.locator(".portal-shell")).toBeVisible({ timeout: 30_000 });
      await expect(s.page.locator(".sidebar")).toHaveCount(0);
      record(role, "lands in the contractor portal, no supervisor workspace", "allowed", "allowed");
      if (role === "contractor") {
        await probe(role, "submit evidence on the shared action", "allowed", () => s.api.rpc("respond_in_portal", { p_share_id: contractorShare, p_action: "submit_evidence", p_comment: "Gereed, foto volgt.", p_payload: {}, p_file_ids: [] }));
      }
      await probe(role, "record a verification", "refused", () => s.api.rpc("record_verification", { p_project_id: projectId, p_record_type: "register_entry", p_record_id: workItem, p_result: "pass", p_comment: "", p_file_ids: [], p_latitude: null, p_longitude: null, p_location_label: "", p_follow_up: null }));
      await probe(role, "sign a spec compliance check", "refused", () => s.api.rpc("record_spec_compliance_check", check(projectId, role)));
      // The legacy `contractor` role still holds records.create (open point F10 of the role inventory); only the portal roles are closed for it.
      if (role === "contractor") record(role, "create a register entry (legacy role, not tested: it keeps records.create, see F10)", "allowed", "allowed", "documented, not a refusal");
      else await probe(role, "create a register entry", "refused", () => s.api.rpc("create_project_register_entry", { p_project_id: projectId, p_building_id: null, p_day_report_id: null, p_register_type: "rfi", p_title: "ROLTEST", p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null, p_details: {}, p_idempotency_key: `roltest-${role}-rfi` }));
      await probe(role, "approve the client item", "refused", () => s.api.rpc("respond_in_portal", { p_share_id: clientShare, p_action: "approve", p_comment: "", p_payload: {}, p_file_ids: [] }));
      await s.context.close();
    }
  });

  test("supervisor sends the evidence back, the contractor resubmits, the supervisor verifies", async ({ browser }) => {
    const s = await signInRole(browser, "supervisor");
    await s.projectButton.first().click();
    await openModule(s.page, "Rapid Verify");
    await s.page.locator(".rapid-entries").getByRole("button", { name: /Te verifiëren werk/ }).click();
    const row = s.page.locator(".verification-row").filter({ hasText: T.contractor });
    await expect(row.first()).toBeVisible({ timeout: 30_000 });
    await row.first().getByRole("button", { name: "Verifiëren" }).click();
    const dialog = s.page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Afgekeurd" }).click();
    await dialog.getByLabel(/Wat is niet in orde/).fill("Foto ontbreekt, lever opnieuw aan.");
    await dialog.getByRole("button", { name: "Verificatie vastleggen" }).click();
    await expect(dialog).toHaveCount(0, { timeout: 30_000 });
    record("supervisor", "reject contractor evidence with a reason (UI: Afgekeurd)", "allowed", "allowed");
    await s.context.close();
    const c = await signInRole(browser, "contractor");
    await probe("contractor", "resubmit after the rejection", "allowed", () => c.api.rpc("respond_in_portal", { p_share_id: contractorShare, p_action: "submit_evidence", p_comment: "Foto toegevoegd, opnieuw ingediend.", p_payload: {}, p_file_ids: [] }));
    await c.context.close();
  });

  test("client (opdrachtgever): sees only shared content, a viewer cannot approve, the approver can", async ({ browser }) => {
    const viewer = await signInRole(browser, "client");
    await viewer.projectButton.first().click();
    await expect(viewer.page.locator(".sidebar .nav-button, .portal-shell").first()).toBeVisible({ timeout: 30_000 });
    // The menu is drawn before the rights are read; a legacy client is then left without Rapid Verify.
    await expect(viewer.page.locator(".sidebar").getByRole("button", { name: "Rapid Verify", exact: true })).toHaveCount(0, { timeout: 30_000 });
    record("client", "Rapid Verify is not offered", "refused", "refused");
    await probe("client", "record a verification", "refused", () => viewer.api.rpc("record_verification", { p_project_id: projectId, p_record_type: "register_entry", p_record_id: workItem, p_result: "pass", p_comment: "", p_file_ids: [], p_latitude: null, p_longitude: null, p_location_label: "", p_follow_up: null }));
    await probe("client", "approve the item routed for approval", "refused", () => viewer.api.rpc("respond_in_portal", { p_share_id: clientShare, p_action: "approve", p_comment: "", p_payload: {}, p_file_ids: [] }));
    await viewer.context.close();
    const approver = await signInRole(browser, "clientApprover");
    await approver.projectButton.first().click();
    await expect(approver.page.locator(".portal-shell")).toBeVisible({ timeout: 30_000 });
    await probe("clientApprover", "approve the item routed for approval", "allowed", () => approver.api.rpc("respond_in_portal", { p_share_id: clientShare, p_action: "approve", p_comment: "Akkoord.", p_payload: {}, p_file_ids: [] }));
    await probe("clientApprover", "record a verification", "refused", () => approver.api.rpc("record_verification", { p_project_id: projectId, p_record_type: "register_entry", p_record_id: workItem, p_result: "pass", p_comment: "", p_file_ids: [], p_latitude: null, p_longitude: null, p_location_label: "", p_follow_up: null }));
    await approver.context.close();
  });

  for (const [role, label, canSign] of [["projectManager", "Project Manager (projectleider)", true], ["hse", "HSE-functionaris", true], ["inspector", "inspecteur", false]] as const) {
    test(`${label}: workspace, own tasks and refused actions`, async ({ browser }) => {
      const s = await signInRole(browser, role);
      await s.projectButton.first().click();
      await expect(s.page.locator(".sidebar")).toBeVisible({ timeout: 30_000 });
      const modules = await s.page.locator(".sidebar .nav-button").evaluateAll((buttons) => buttons.map((button) => (button.textContent ?? "").replace(/\d+$/, "").trim()));
      record(role, "modules in the sidebar", "allowed", "allowed", modules.join(" · "));
      await openModule(s.page, "Rapid Verify");
      const entries = s.page.locator(".rapid-entries");
      await expect(entries.getByRole("button", { name: /Te verifiëren werk/ })).toBeVisible();
      await expect(entries.getByRole("button", { name: /Bestekcontrole starten/ })).toBeVisible();
      record(role, "both Rapid Verify entries are offered (NL)", "allowed", "allowed");
      await probe(role, "sign a spec compliance check", canSign ? "allowed" : "refused", () => s.api.rpc("record_spec_compliance_check", check(projectId, role)));
      await probe(role, "see the other project REVIEW-002", "refused", async () => ({ error: (await s.api.from("projects").select("id").eq("id", otherProjectId)).data?.length ? null : { message: "not visible" } }));
      await probe(role, "respond as a contractor in the portal", "refused", () => s.api.rpc("respond_in_portal", { p_share_id: contractorShare, p_action: "comment", p_comment: "nee", p_payload: {}, p_file_ids: [] }));
      await s.context.close();
    });
  }

  test("project administrator: management and member administration", async ({ browser }) => {
    const s = await signInRole(browser, "admin");
    await s.projectButton.first().click();
    await expect(s.page.locator(".sidebar")).toBeVisible({ timeout: 30_000 });
    const modules = await s.page.locator(".sidebar .nav-button").evaluateAll((buttons) => buttons.map((button) => (button.textContent ?? "").replace(/\d+$/, "").trim()));
    record("admin", "modules in the sidebar", "allowed", "allowed", modules.join(" · "));
    expect(modules).toContain("Beheer");
    await probe("admin", "list internal access of the organisation", "allowed", async () => {
      const org = await s.api.from("organizations").select("id").eq("slug", "codeco-review").single();
      return s.api.rpc("list_internal_access", { p_organization_id: org.data!.id });
    });
    await s.context.close();
  });

  test("outsider: signed in, but REVIEW-001 is shut for them, also by direct link, file and report", async ({ browser }) => {
    const s = await signInRole(browser, "outsider");
    await expect(s.projectButton).toHaveCount(0);
    record("outsider", "REVIEW-001 is not in the project list", "refused", "refused");
    await s.page.goto(`/supervisie?project=${projectId}`);
    await s.page.waitForLoadState("networkidle").catch(() => undefined);
    await expect(s.page.locator(".sidebar .nav-button")).toHaveCount(0);
    expect(await s.page.getByText("ROLTEST").count()).toBe(0);
    record("outsider", "direct record link with project id shows nothing", "refused", "refused");
    await probe("outsider", "read register entries of REVIEW-001", "refused", async () => ({ error: (await s.api.from("project_register_entries").select("id").eq("project_id", projectId)).data?.length ? null : { message: "0 rows" } }));
    await probe("outsider", "read files of REVIEW-001", "refused", async () => ({ error: (await s.api.from("files").select("id").eq("project_id", projectId)).data?.length ? null : { message: "0 rows" } }));
    const download = await s.page.request.get(`/api/storage/files/${fileId}`);
    record("outsider", "download a REVIEW-001 file by direct link", "refused", download.ok() ? "allowed" : "refused", `HTTP ${download.status()}`);
    expect(download.ok()).toBe(false);
    await probe("outsider", "create a register entry in REVIEW-001", "refused", () => s.api.rpc("create_project_register_entry", { p_project_id: projectId, p_building_id: null, p_day_report_id: null, p_register_type: "rfi", p_title: "ROLTEST", p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: null, p_details: {}, p_idempotency_key: "roltest-outsider" }));
    await probe("outsider", "sign a compliance check in REVIEW-001", "refused", () => s.api.rpc("record_spec_compliance_check", check(projectId, "outsider")));
    await s.context.close();
  });
});

export type { Page };
