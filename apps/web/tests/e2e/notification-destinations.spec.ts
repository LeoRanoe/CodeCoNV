import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { notificationPath, notificationRecordScreen } from "../../lib/notifications/record-link.mjs";
import { emptyScreen } from "../../lib/navigation/screen-url.mjs";

/**
 * A delivery link names a notification, not a record. After sign-in the app reads the notification as the
 * signed-in recipient and opens what it points at: the screen for its type with that record in the address.
 * Every notification type the fixtures hold for each role is opened this way (inspections have their own spec).
 */
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const accounts = [
  { role: "supervisor", email: process.env.CODECO_E2E_EMAIL, password: process.env.CODECO_E2E_PASSWORD, portal: false },
  { role: "contractor", email: process.env.CODECO_E2E_CONTRACTOR_EMAIL, password: process.env.CODECO_E2E_CONTRACTOR_PASSWORD, portal: true },
  { role: "client portal", email: process.env.CODECO_E2E_CLIENT_PORTAL_EMAIL, password: process.env.CODECO_E2E_CLIENT_PORTAL_PASSWORD, portal: true },
  { role: "client", email: process.env.CODECO_E2E_CLIENT_EMAIL, password: process.env.CODECO_E2E_CLIENT_PASSWORD, portal: true },
];
test.skip(!url || !key || accounts.some((account) => !account.email || !account.password), "The fixture accounts and the local Supabase keys are required.");

/**
 * Every role must hold a notification, so none of the four journeys is skipped: as the supervisor, the fixture
 * shares an action to the contractor's portal and to the client's portal (the real share_to_portal path) and raises a
 * critical finding (the supervisor's notification). The client (owner) role is only notified when a record names it as
 * action holder (Agreements Made, HSE); until then its journey proves that another user's delivery link stays
 * unavailable to it. Idempotent: the same keys and titles on every run.
 */
let foreign: { project_id: string; id: string } | null = null;
test.beforeAll(async () => {
  if (!url || !key || accounts.some((account) => !account.email || !account.password)) return;
  const as = async (account: (typeof accounts)[number]) => {
    const client = createClient(url!, key!, { auth: { persistSession: false } });
    const result = await client.auth.signInWithPassword({ email: account.email!, password: account.password! });
    if (result.error) throw result.error;
    return { client, id: result.data.user!.id };
  };
  const lead = await as(accounts[0]);
  const contractor = await as(accounts[1]);
  const membership = (await contractor.client.from("project_memberships").select("project_id").eq("user_id", contractor.id).limit(1).single()).data!;
  const projectId = membership.project_id as string;
  const parties = (await lead.client.from("parties").select("id,party_type").eq("project_id", projectId)).data ?? [];
  const building = (await lead.client.from("buildings").select("id").eq("project_id", projectId).order("code").limit(1).single()).data!;
  const due = new Date(Date.now() + 3 * 86_400_000).toISOString();
  const action = async (title: string, owner: string | null, party: string | null) => {
    const existing = (await lead.client.from("actions").select("id").eq("project_id", projectId).eq("title", title).limit(1)).data?.[0];
    if (existing) return existing.id as string;
    const made = await lead.client.rpc("create_project_action", {
      p_project_id: projectId, p_building_id: building.id, p_owner_party_id: party, p_owner_user_id: owner, p_title: title, p_description: "Notification fixture",
      p_due_at: due, p_priority: "normal", p_idempotency_key: `e2e-notify-${title}`, p_location_node_id: null,
    });
    if (made.error) throw made.error;
    return (made.data as { id: string }).id;
  };
  for (const [audience, type] of [["contractor", "contractor"], ["client", "client"]] as const) {
    const party = parties.find((row) => row.party_type === type);
    if (!party) continue;
    const title = `Notification fixture for the ${audience} portal`;
    const record = await action(title, null, audience === "contractor" ? party.id : null);
    const shared = (await lead.client.from("portal_shares").select("id").eq("record_id", record).eq("party_id", party.id).limit(1)).data?.[0];
    if (shared) continue;
    const result = await lead.client.rpc("share_to_portal", {
      p_project_id: projectId, p_audience: audience, p_party_id: party.id, p_record_type: "action", p_record_id: record, p_title: title,
      p_summary: "Please look at this action.", p_requested_action: audience === "contractor" ? "implement" : "review", p_priority: "normal", p_due_at: due, p_file_ids: [], p_contact_user_id: null,
    });
    if (result.error) throw result.error;
  }
  // A critical finding notifies everyone who manages findings, the supervisor among them (create_project_finding).
  const finding = await lead.client.rpc("create_project_finding", {
    p_project_id: projectId, p_building_id: building.id, p_day_report_id: null, p_inspection_id: null, p_inspection_response_id: null,
    p_finding_type: "ncr", p_title: "Notification fixture: urgent finding", p_description: "Synthetic, for the delivery-link journeys.",
    p_severity: "critical", p_responsible_party_id: parties.find((row) => row.party_type === "contractor")?.id ?? null, p_assigned_user_id: null,
    p_idempotency_key: "e2e-notify-critical-finding", p_issue_management: { issue_type: "quality", disposition: "to_be_corrected" },
  });
  if (finding.error) throw finding.error;
  foreign = (await lead.client.from("notifications").select("id,project_id").eq("recipient_user_id", lead.id).eq("project_id", projectId).limit(1).single()).data;
});

for (const account of accounts) {
  test(`${account.role}: every kind of notification they hold opens its record from a delivery link`, async ({ page }, testInfo) => {
    test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "desktop route");
    test.setTimeout(240_000);
    const api = createClient(url!, key!, { auth: { persistSession: false } });
    const signedIn = await api.auth.signInWithPassword({ email: account.email!, password: account.password! });
    expect(signedIn.error).toBeNull();
    const held = (await api.from("notifications").select("id,project_id,source_type,source_id,notification_type").not("source_id", "is", null).order("created_at", { ascending: false }).limit(200)).data ?? [];
    // One notification of every source type this account holds.
    const byType = new Map<string, (typeof held)[number]>();
    for (const row of held) if (row.source_type && !byType.has(row.source_type) && row.source_type !== "inspection") byType.set(row.source_type, row);
    if (account.role === "client" && byType.size === 0) {
      // Not named as action holder yet: a link of the supervisor's notification is unavailable to the client.
      expect(foreign, "the supervisor holds a notification").toBeTruthy();
      await page.goto(notificationPath(foreign!.project_id, foreign!.id));
      await page.evaluate(() => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en"); });
      await page.reload();
      const form = page.locator(".access-form");
      // The sign-in form appears after the session check; looking once, too early, skips the sign-in.
      await expect(form.or(page.locator("h1:not(.loading-shell h1)")).first()).toBeVisible({ timeout: 30_000 });
      if (await form.isVisible()) {
        await form.locator("input[type='email']").fill(account.email!);
        await form.locator("input[type='password']").fill(account.password!);
        await form.locator("button[type='submit']").click();
      }
      await expect(page.getByText("This notification is unavailable to this account.")).toBeVisible({ timeout: 60_000 });
      return;
    }
    expect(byType.size, `${account.role} holds a notification`).toBeGreaterThan(0);
    console.log(`${account.role}: ${[...byType.keys()].join(", ")}`);

    for (const [sourceType, row] of byType) {
      const expected = notificationRecordScreen(row.project_id, sourceType, row.source_id, account.portal);
      await page.goto(notificationPath(row.project_id, row.id));
      await page.evaluate(() => {
        localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-contractor", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-client", "yes");
        localStorage.setItem("codeco-language-choice", "en");
      });
      await page.reload();
      const form = page.locator(".access-form");
      // The sign-in form appears after the session check; looking once, too early, skips the sign-in.
      await expect(form.or(page.locator("h1:not(.loading-shell h1)")).first()).toBeVisible({ timeout: 30_000 });
      if (await form.isVisible()) {
        await form.locator("input[type='email']").fill(account.email!);
        await form.locator("input[type='password']").fill(account.password!);
        await form.locator("button[type='submit']").click();
      }
      await expect(page, `${account.role} ${sourceType}`).toHaveURL(new RegExp(`[?&]record=${row.source_id}`), { timeout: 60_000 });
      const opened = new URL(page.url()).searchParams;
      // The start screen is the default and is left out of the address.
      expect(opened.get("nav") ?? emptyScreen.nav, `${sourceType} destination`).toBe(expected.nav);
      await expect(page.getByText("This notification is unavailable to this account.")).toHaveCount(0);
      await expect(page.locator(".access-form")).toHaveCount(0);
      // The same record after a reload.
      await page.reload();
      await expect(page).toHaveURL(new RegExp(`[?&]record=${row.source_id}`));
      await expect(page.locator(".access-form")).toHaveCount(0);
      await page.screenshot({ path: testInfo.outputPath(`${account.role.replace(/ /g, "-")}-${sourceType}.png`) });
      // A fresh sign-in for the next link: this tab is already signed in, which is how a second e-mail link behaves too.
    }
  });
}
