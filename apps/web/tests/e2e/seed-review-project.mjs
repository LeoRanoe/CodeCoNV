// Seeds the synthetic review project "CODECO Reviewproject (synthetisch)" with the three existing roles
// (supervisor, client, contractor), a BOQ item, so a reviewer can try both Rapid Verify entries at once.
// The documents (bestek, certificates, work evidence) and the deliveries / work item that use them are added by tests/e2e/review-project-documents.spec.ts.
//
// LOCAL / TEST ENVIRONMENT ONLY. Refuses any host that is not local, so synthetic data never reaches a customer
// production project. Passwords are generated per run and written to a file OUTSIDE the repository
// (CODECO_REVIEW_CREDENTIALS, default <tmpdir>/codeco-review-credentials.json); share them through the agreed secure channel.
//
//   CODECO_E2E_SUPABASE_URL / CODECO_E2E_PUBLISHABLE_KEY / CODECO_E2E_SECRET_KEY  (`supabase status -o env`)

import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.env.CODECO_E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
const publishableKey = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const secretKey = process.env.CODECO_E2E_SECRET_KEY;
const host = new URL(url).hostname;
// The one non-local exception: an explicitly named non-production review project (CODECO_REVIEW_STAGING_HOST, never a production host).
if (!["127.0.0.1", "localhost", "[::1]"].includes(host) && !host.endsWith(".localhost") && host !== process.env.CODECO_REVIEW_STAGING_HOST) {
  console.error(`Refusing to seed review data into a non-local Supabase project (${host}).`);
  process.exit(2);
}
if (!publishableKey || !secretKey) { console.error("CODECO_E2E_PUBLISHABLE_KEY and CODECO_E2E_SECRET_KEY are required."); process.exit(2); }

const options = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, secretKey, options);
const check = (step, error) => { if (error) { console.error(`${step}: ${error.message ?? error}`); process.exit(1); } };
const password = () => `Rv-${randomBytes(9).toString("base64url")}-26!`;

const accounts = {
  supervisor: { email: "review-supervisor@codeco.test", name: "Review Supervisor", role: "supervisor", code: "lead_supervisor", password: password() },
  client: { email: "review-client@codeco.test", name: "Review Opdrachtgever", role: "client", password: password() },
  contractor: { email: "review-contractor@codeco.test", name: "Review Aannemer", role: "contractor", password: password() },
  // Further official roles of the app, each on REVIEW-001 (code = the role code in public.roles).
  inspector: { email: "review-inspecteur@codeco.test", name: "Review Inspecteur", role: "inspector", code: "supervisor", password: password() },
  projectManager: { email: "review-pm@codeco.test", name: "Review Projectleider", role: "projectManager", code: "project_manager", password: password() },
  hse: { email: "review-hse@codeco.test", name: "Review HSE", role: "hse", code: "quality_hse_manager", password: password() },
  clientApprover: { email: "review-client-goedkeurder@codeco.test", name: "Review Opdrachtgever Goedkeurder", role: "clientApprover", code: "client_approver", password: password() },
  contractorRep: { email: "review-aannemer-vertegenwoordiger@codeco.test", name: "Review Aannemer Vertegenwoordiger", role: "contractorRep", code: "contractor_representative", password: password() },
  admin: { email: "review-beheer@codeco.test", name: "Review Projectbeheerder", role: "admin", code: "organization_admin", password: password() },
  // No membership on REVIEW-001: it is a lead supervisor of REVIEW-002 only, to prove the project boundary.
  outsider: { email: "review-buitenstaander@codeco.test", name: "Review Buitenstaander", role: "outsider", code: "lead_supervisor", password: password() },
};
const project = { code: "REVIEW-001", name: "CODECO Reviewproject (synthetisch)" };

const listed = await admin.auth.admin.listUsers({ perPage: 1000 });
check("list users", listed.error);
const ids = {};
for (const account of Object.values(accounts)) {
  const existing = listed.data.users.find((user) => user.email === account.email);
  if (existing) {
    check(`reset ${account.email}`, (await admin.auth.admin.updateUserById(existing.id, { password: account.password })).error);
    ids[account.role] = existing.id;
  } else {
    const created = await admin.auth.admin.createUser({ email: account.email, password: account.password, email_confirm: true, user_metadata: { display_name: account.name } });
    check(`create ${account.email}`, created.error);
    ids[account.role] = created.data.user.id;
  }
}

// CODECO_REVIEW_CREATE_OWNER=1 (empty environments): a separate owner creates the organisation, so the review supervisor stays project-scoped like in a live setup.
const ownerMode = process.env.CODECO_REVIEW_CREATE_OWNER === "1";
const owner = { email: "review-eigenaar@codeco.test", password: password() };
if (ownerMode) {
  const existingOwner = listed.data.users.find((user) => user.email === owner.email);
  if (existingOwner) check("reset owner", (await admin.auth.admin.updateUserById(existingOwner.id, { password: owner.password })).error);
  else check("create owner", (await admin.auth.admin.createUser({ email: owner.email, password: owner.password, email_confirm: true, user_metadata: { display_name: "Review Eigenaar" } })).error);
  process.env.CODECO_REVIEW_ADMIN_EMAIL = owner.email;
  process.env.CODECO_REVIEW_ADMIN_PASSWORD = owner.password;
}
const supervisor = createClient(url, publishableKey, options);
check("sign in", (await supervisor.auth.signInWithPassword({ email: accounts.supervisor.email, password: accounts.supervisor.password })).error);
let org = (await supervisor.from("organizations").select("id").eq("slug", "codeco-review").maybeSingle()).data;
let creator = supervisor;
const adminEmail0 = process.env.CODECO_REVIEW_ADMIN_EMAIL ?? process.env.CODECO_E2E_EMAIL;
const adminPassword0 = process.env.CODECO_REVIEW_ADMIN_PASSWORD ?? process.env.CODECO_E2E_PASSWORD;
if (org && adminEmail0 && adminPassword0 && adminEmail0 !== accounts.supervisor.email) {
  creator = createClient(url, publishableKey, options);
  check("admin sign in", (await creator.auth.signInWithPassword({ email: adminEmail0, password: adminPassword0 })).error);
}
if (!org) {
  const first = ownerMode ? { error: new Error("owner creates the organisation") } : await supervisor.rpc("bootstrap_organization", { p_name: "CODECO Review", p_slug: "codeco-review", p_display_name: accounts.supervisor.name });
  if (first.error) {
    // An environment that already has an organization: an existing administrator (CODECO_REVIEW_ADMIN_EMAIL / _PASSWORD) creates it
    // and adds the review supervisor to it.
    const adminEmail = process.env.CODECO_REVIEW_ADMIN_EMAIL ?? process.env.CODECO_E2E_EMAIL;
    const adminPassword = process.env.CODECO_REVIEW_ADMIN_PASSWORD ?? process.env.CODECO_E2E_PASSWORD;
    if (!adminEmail || !adminPassword) check("bootstrap organization (set CODECO_REVIEW_ADMIN_EMAIL and CODECO_REVIEW_ADMIN_PASSWORD)", first.error);
    creator = createClient(url, publishableKey, options);
    check("admin sign in", (await creator.auth.signInWithPassword({ email: adminEmail, password: adminPassword })).error);
    check("create organization", (await creator.rpc("bootstrap_organization", { p_name: "CODECO Review", p_slug: "codeco-review", p_display_name: "Review Beheer" })).error);
  }
  org = (await creator.from("organizations").select("id").eq("slug", "codeco-review").single()).data;
}
let projectRow = (await creator.from("projects").select("id").eq("organization_id", org.id).eq("code", project.code).maybeSingle()).data;
if (!projectRow) {
  check("create project", (await creator.rpc("create_project_workspace", {
    p_organization_id: org.id, p_code: project.code, p_name: project.name, p_location: "Paramaribo (fictief)", p_client_name: "Opdrachtgever Review",
    p_building_code: "HOOFD", p_building_name: "Hoofdgebouw", p_contractor_name: "Aannemer Review",
  })).error);
  projectRow = (await creator.from("projects").select("id").eq("organization_id", org.id).eq("code", project.code).single()).data;
}
if (creator !== supervisor) check("provision supervisor", (await creator.rpc("provision_internal_user", { p_organization_id: org.id, p_user_id: ids.supervisor, p_display_name: accounts.supervisor.name, p_role_code: "lead_supervisor", p_project_id: projectRow.id })).error);
const building = (await supervisor.from("buildings").select("id").eq("project_id", projectRow.id).eq("code", "HOOFD").single()).data;
const parties = (await supervisor.from("parties").select("id, party_type").eq("project_id", projectRow.id)).data ?? [];
const contractorParty = parties.find((party) => party.party_type === "contractor") ?? parties[0];
const clientParty = parties.find((party) => party.party_type === "client");

for (const [role, code] of [["client", "client"], ["contractor", "contractor"], ["inspector", "supervisor"], ["projectManager", "project_manager"], ["hse", "quality_hse_manager"], ["clientApprover", "client_approver"], ["contractorRep", "contractor_representative"]]) {
  check(`provision ${role}`, (await creator.rpc("provision_internal_user", { p_organization_id: org.id, p_user_id: ids[role], p_display_name: accounts[role].name, p_role_code: code, p_project_id: projectRow.id })).error);
}
check("provision admin", (await creator.rpc("provision_internal_user", { p_organization_id: org.id, p_user_id: ids.admin, p_display_name: accounts.admin.name, p_role_code: "organization_admin", p_project_id: null })).error);
// A second project for the account that must not see REVIEW-001.
let otherRow = (await creator.from("projects").select("id").eq("organization_id", org.id).eq("code", "REVIEW-002").maybeSingle()).data;
if (!otherRow) {
  check("create project 2", (await creator.rpc("create_project_workspace", {
    p_organization_id: org.id, p_code: "REVIEW-002", p_name: "CODECO Reviewproject 2 (synthetisch, afscherming)", p_location: "Paramaribo (fictief)", p_client_name: "Opdrachtgever Review 2",
    p_building_code: "HOOFD", p_building_name: "Hoofdgebouw", p_contractor_name: "Aannemer Review 2",
  })).error);
  otherRow = (await creator.from("projects").select("id").eq("organization_id", org.id).eq("code", "REVIEW-002").single()).data;
}
check("provision outsider", (await creator.rpc("provision_internal_user", { p_organization_id: org.id, p_user_id: ids.outsider, p_display_name: accounts.outsider.name, p_role_code: "lead_supervisor", p_project_id: otherRow.id })).error);
if (contractorParty) {
  for (const role of ["contractorRep"]) check(`link ${role}`, (await creator.rpc("set_project_member_portal_party", { p_project_id: projectRow.id, p_user_id: ids[role], p_party_id: contractorParty.id })).error);
}
if (clientParty) await creator.rpc("set_project_member_portal_party", { p_project_id: projectRow.id, p_user_id: ids.clientApprover, p_party_id: clientParty.id });
if (contractorParty) check("link contractor", (await creator.rpc("set_project_member_portal_party", { p_project_id: projectRow.id, p_user_id: ids.contractor, p_party_id: contractorParty.id })).error);
if (clientParty) await creator.rpc("set_project_member_portal_party", { p_project_id: projectRow.id, p_user_id: ids.client, p_party_id: clientParty.id });

const entry = async (type, title, details, key) => {
  const result = await supervisor.rpc("create_project_register_entry", {
    p_project_id: projectRow.id, p_building_id: building.id, p_day_report_id: null, p_register_type: type, p_title: title,
    p_occurred_at: new Date().toISOString(), p_due_at: null, p_responsible_party_id: contractorParty?.id ?? null, p_details: details, p_idempotency_key: key,
  });
  check(`register ${type}`, result.error);
};
await entry("boq", "Constructiebeton funderingsbalken C30/37", { description: "Constructiebeton sterkteklasse C30/37, funderingsbalken", unit: "m3", quantity: 42 }, "review-boq-1");

const file = process.env.CODECO_REVIEW_CREDENTIALS ?? join(tmpdir(), "codeco-review-credentials.json");
writeFileSync(file, JSON.stringify({ project: project.name, accounts: Object.fromEntries(Object.entries(accounts).map(([role, account]) => [role, { email: account.email, password: account.password }])), ...(ownerMode ? { owner } : {}) }, null, 2));
console.log(`Review project ${projectRow.id} ready. Credentials written to ${file} (outside the repository).`);
