#!/usr/bin/env node
/**
 * Rapportsjablonen v1.2 integration fixture: loads the synthetic test set (fixture.mjs) into an isolated local Supabase
 * stack with real accounts, roles and RLS. Never run against a hosted project: it refuses any URL that is not local.
 *
 *   node tests/fixtures/report-v12/seed-db.mjs        (reads apps/web/.env.local)
 *
 * Accounts (synthetic, test-only passwords generated per run and written to the scratch file named in the output):
 * admin (organisation admin), supervisor, pm, viewer (role without hse.manage), other (member of the other project only),
 * client (client portal user of the client party).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import * as fixture from "./fixture.mjs";

const env = Object.fromEntries(readFileSync(new URL("../../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
const url = env.NEXT_PUBLIC_SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error(`Refusing to seed a non-local Supabase (${url}).`);
const admin = createClient(url, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const run = randomBytes(3).toString("hex");
const password = `Rapport-${randomBytes(9).toString("hex")}-Aa9`;
const must = (result, what) => { if (result.error) throw new Error(`${what}: ${result.error.message}`); return result.data; };

// Direct reads/writes of the fixture setup run in the local database container (the service role has no table grants).
const dbContainer = env.REPORT_DB_CONTAINER ?? "supabase_db_CodeCoNV-rapportsjablonen";
const sqlJson = (query) => {
  const out = execFileSync("docker", ["exec", "-i", dbContainer, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: `with result as (${query}) select coalesce(json_agg(row_to_json(result)), '[]') from result;` }).toString().trim();
  return JSON.parse(out.split(/\r?\n/).pop());
};
const q = (value) => `'${String(value).replace(/'/g, "''")}'`;

async function user(key, name) {
  const email = `report-v12-${key}-${run}@example.test`;
  const created = must(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name } }), `user ${key}`);
  const client = createClient(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  must(await client.auth.signInWithPassword({ email, password }), `sign in ${key}`);
  return { id: created.user.id, email, name, client };
}

const owner = await user("admin", "Admin Test");
const organizationId = must(await owner.client.rpc("bootstrap_organization", { p_name: `CODECO Report Test ${run}`, p_slug: `codeco-report-${run}`, p_display_name: "Admin Test" }), "organisation");
const orgId = typeof organizationId === "object" ? organizationId.id ?? organizationId.organization_id : organizationId;
const workspace = async (code, name) => must(await owner.client.rpc("create_project_workspace", { p_organization_id: orgId, p_code: code, p_name: name, p_location: "Paramaribo", p_client_name: "Ministry of Health", p_building_code: "A", p_building_name: "Block A", p_contractor_name: "Alpha Bouw N.V." }), `project ${code}`);
const projectA = await workspace(`CDC-${run}`, "Paramaribo Health Centre");
const projectB = await workspace(`OTH-${run}`, "Other Project");
const idOf = (value) => (typeof value === "object" ? value.project_id ?? value.id : value);
const A = idOf(projectA);
const B = idOf(projectB);
sqlJson(`update public.projects set start_date = '2026-06-01' where id = ${q(A)} returning id`);

const people = { supervisor: await user("supervisor", "S. Supervisor"), pm: await user("pm", "P. Manager"), viewer: await user("viewer", "V. Viewer"), other: await user("other", "O. Other"), client: await user("client", "C. Client") };
const roles = sqlJson(`select id, code from public.roles where organization_id = ${q(orgId)}`);
const roleCode = (preferred) => preferred.find((code) => roles.some((role) => role.code === code));
for (const [key, role, project] of [["supervisor", roleCode(["supervisor"]), A], ["pm", roleCode(["project_manager", "supervisor"]), A], ["viewer", roleCode(["viewer", "read_only", "client_viewer"]) ?? roleCode(["supervisor"]), A], ["other", roleCode(["supervisor"]), B]]) {
  must(await owner.client.rpc("provision_internal_user", { p_organization_id: orgId, p_user_id: people[key].id, p_display_name: people[key].name, p_role_code: role, p_project_id: project }), `provision ${key}`);
}

// Parties and buildings of the fixture, mapped onto project A.
const parties = sqlJson(`select id, name, party_type from public.parties where project_id = ${q(A)}`);
const partyA = parties.find((party) => party.name === "Alpha Bouw N.V.")?.id;
const partyB = sqlJson(`insert into public.parties (organization_id, project_id, code, name, party_type, created_by) values (${q(orgId)}, ${q(A)}, 'BETA', 'Beta Installatie N.V.', 'contractor', ${q(owner.id)}) returning id`)[0].id;
const clientParty = parties.find((party) => party.party_type === "client")?.id ?? sqlJson(`insert into public.parties (organization_id, project_id, code, name, party_type, created_by) values (${q(orgId)}, ${q(A)}, 'MOH', 'Ministry of Health', 'client', ${q(owner.id)}) returning id`)[0].id;
const buildings = sqlJson(`select id, name from public.buildings where project_id = ${q(A)}`);
const blockA = buildings[0].id;
const blockB = sqlJson(`insert into public.buildings (organization_id, project_id, code, name, created_by) values (${q(orgId)}, ${q(A)}, 'B', 'Block B', ${q(owner.id)}) returning id`)[0].id;
const map = { [fixture.ids.A]: partyA, [fixture.ids.B]: partyB, [fixture.ids.BLOCK_A]: blockA, [fixture.ids.BLOCK_B]: blockB };
const remap = (row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === "string" && map[value] ? map[value] : value]));

console.log(JSON.stringify({ run, organizationId: orgId, projectA: A, projectB: B, users: Object.fromEntries(Object.entries({ owner, ...people }).map(([key, value]) => [key, value.email])), roles: roles.map((role) => role.code) }, null, 2));
const credentials = { url, run, password, projectA: A, projectB: B, organizationId: orgId, clientParty, users: Object.fromEntries(Object.entries({ owner, ...people }).map(([key, value]) => [key, { id: value.id, email: value.email }])), map };
writeFileSync(process.env.REPORT_SEED_OUT ?? "report-v12-seed.json", JSON.stringify(credentials, null, 2));
export { credentials, remap };

// ---------------------------------------------------------------- records (fixture.mjs), as the supervisor of project A
const supervisorId = people.supervisor.id;
map[fixture.SUPERVISOR_USER] = supervisorId;
let key = 0;
const base = (row, project = A) => {
  const other = row.project_id === fixture.OTHER_PROJECT;
  return { ...remap(row), organization_id: orgId, project_id: other ? B : project, ...(other ? { building_id: null } : {}), created_by: supervisorId, idempotency_key: `report-v12-${run}-${++key}` };
};
const snapshot = fixture.snapshot();
// Rows go in through psql in the local database container as already-submitted records. The entry workflows' triggers
// (numbering, reviewer checks of a live form) are not replayed here (session_replication_role = replica, this
// transaction only): the fixture states the end state of records that went through those workflows. RLS, the snapshot
// functions and every read the reports make run normally afterwards.
const container = env.REPORT_DB_CONTAINER ?? "supabase_db_CodeCoNV-rapportsjablonen";
const insert = async (table, rows) => {
  if (!rows.length) return;
  const json = JSON.stringify(rows).split("$json$").join("");
  const known = execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-At", "-c", `select string_agg(column_name, ',') from information_schema.columns where table_schema='public' and table_name='${table}'`]).toString().trim().split(",");
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((column) => known.includes(column)).map((column) => `"${column}"`).join(",");
  const claims = JSON.stringify({ sub: supervisorId, role: "authenticated" });
  const sql = `begin; set local session_replication_role = replica; select set_config('request.jwt.claims', '${claims}', true);\ninsert into public.${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::public.${table}, $json$${json}$json$::jsonb); commit;`;
  try { execFileSync("docker", ["exec", "-i", container, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q"], { input: sql, stdio: ["pipe", "pipe", "pipe"] }); }
  catch (error) { throw new Error(`${table}: ${String(error.stderr ?? error.message).slice(0, 600)}`); }
};
const dayReports = snapshot.day_reports.map((row) => ({ id: row.id, organization_id: orgId, project_id: A, report_date: row.report_date, report_number: `DR-${run}-${row.report_date}`, workforce_number: row.workforce_number, created_by: supervisorId, idempotency_key: `report-v12-${run}-day-${row.report_date}` }));
await insert("day_reports", dayReports);
await insert("attendance_entries", snapshot.attendance.map((row) => { const { project_id, ...rest } = base(row); return { ...rest, project_id, building_id: blockA, shift_start: "07:00", shift_end: "16:00" }; }));
await insert("project_register_entries", snapshot.register_entries.map((row) => ({ ...base(row), occurred_at: row.occurred_at ?? row.created_at })));
await insert("findings", snapshot.findings.map((row) => base(row)));
await insert("hse_events", snapshot.hse_events.map((row) => base(row)));
const template = sqlJson(`select id from public.checklist_templates where project_id = ${q(A)} or project_id is null limit 1`)[0]?.id;
await insert("inspections", snapshot.inspections.map((row) => ({ ...base(row), template_id: template })));
await insert("actions", snapshot.open_actions.map((row) => ({ ...base(row), owner_party_id: map[row.owner_party_id] })));
const kindOf = new Map([...snapshot.findings.map((row) => [row.id, ["finding", row.finding_type === "ncr" ? "NCR-CORRECTIVE" : "ISSUE-CLOSEOUT"]]), ...snapshot.hse_events.map((row) => [row.id, ["hse_event", "HSE-OBSERVATION"]]), ...snapshot.inspections.map((row) => [row.id, ["inspection", "INSPECTION-WITNESS"]]), ...snapshot.register_entries.map((row) => [row.id, ["register_entry", row.register_type === "change_order" ? "CHANGE-APPROVAL" : "TECH-INSTRUCTION"]])]);
await insert("record_signoff_events", fixture.signoffEvents().map((event) => Object.fromEntries(Object.entries(event).filter(([column]) => column !== "id" && column !== "sequence_number"))).map((row) => ({ ...row, organization_id: orgId, project_id: A, record_kind: kindOf.get(row.record_id)[0], workflow_profile: kindOf.get(row.record_id)[1], round_number: 1, stage_number: 1, actor_user_id: supervisorId, attestation_method: "account" })));
console.log("records loaded");
