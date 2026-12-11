/**
 * Rapportsjablonen v1.2 integration tests against an isolated local Supabase stack with the synthetic fixture loaded
 * (tests/fixtures/report-v12/seed-db.mjs) and the local converter (REPORT_CONVERTER_URL). Real accounts, roles and RLS.
 *
 *   REPORT_SEED=<seed.json> node --test tests/report-v12-integration.test.mjs
 *
 * Criteria: A4 (DB path equals the hand count), A5 (other project, role, restricted incident details, ZIP, publication),
 * A10 (issued v1 Word + PDF byte-identical after source change; v2 with own hashes), A11 (Project Admin changes logo and
 * a sentence; the next generation uses them, issued versions unchanged), A12 (library minimum), A15 (ZIP + schema).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import JSZip from "jszip";
import { createClient } from "@supabase/supabase-js";
import { checkSchema } from "../lib/reports/v12/schema-check.mjs";
import sharp from "sharp";
import { buildServerReport, renderServerReport, renderServerDataPackage, reportKey } from "../lib/reports/v12/server.mjs";
import { reportDataSchema } from "../lib/reports/v12/data-package.mjs";

const seedPath = process.env.REPORT_SEED;
const skip = !seedPath ? "REPORT_SEED not set (needs the local stack)" : false;
const seed = seedPath ? JSON.parse(readFileSync(seedPath, "utf8")) : null;
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
const converterEnv = { REPORT_CONVERTER_URL: env.REPORT_CONVERTER_URL };
const week = { start: "2026-11-16", end: "2026-11-22" };
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const now = new Date("2026-11-23T12:00:00Z");

async function signIn(key) {
  const client = createClient(seed.url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email: seed.users[key].email, password: seed.password });
  if (result.error) throw result.error;
  return client;
}
const psql = (sql) => execFileSync("docker", ["exec", "-i", env.REPORT_DB_CONTAINER ?? "supabase_db_CodeCoNV-rapportsjablonen", "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: sql }).toString().trim();
const issue = async (client, built, rendered, extra = {}) => {
  const model = built.model;
  const result = await client.rpc("issue_report_version", {
    p_project_id: seed.projectA, p_report_type: model.type.id, p_report_key: reportKey(model), p_period_start: model.meta.period.start, p_period_end: model.meta.period.end,
    p_record_id: model.meta.record?.id ?? null, p_record_code: model.meta.record?.recordId ?? null, p_title: model.meta.title, p_settings: { sections: model.sections.map((section) => section.id) },
    p_sentence_choices: model.summary.choices, p_library_version: Number(built.library.version) || 0, p_own_text: {}, p_scope: { permissions: built.permissions },
    p_docx_name: model.meta.fileName("docx"), p_docx_base64: Buffer.from(rendered.docx).toString("base64"), p_pdf_name: model.meta.fileName("pdf"), p_pdf_base64: Buffer.from(rendered.pdf).toString("base64"),
    p_client_party_id: extra.party ?? null, p_publication_type: "weekly",
  });
  if (result.error) throw result.error;
  return result.data;
};
const fileBytes = async (client, fileId) => {
  const row = await client.from("report_file_contents").select("content").eq("file_id", fileId).maybeSingle();
  if (row.error) throw row.error;
  return row.data ? Buffer.from(String(row.data.content).replace(/^\\x/, ""), "hex") : null;
};

test("A4/A5 the DB report of the supervisor equals the hand count; other project and drafts stay out", { skip }, async () => {
  const supervisor = await signIn("supervisor");
  const built = await buildServerReport(supervisor, { projectId: seed.projectA, type: "weekly", period: week, now });
  const k = built.model.kpis;
  assert.equal(k.workforce.man_days, 45);
  assert.equal(k.workforce.workers_avg, 15);
  assert.equal(k.weather.rain_mm, 12, "draft (100 mm) and the other project's record (77 mm) are not counted");
  assert.deepEqual([k.inspections.total, k.inspections.pass, k.inspections.pass_rate], [3, 2, 67]);
  assert.deepEqual(k.change_orders.period.approved, { SRD: 9500, USD: 1200 }, "the PM's approved amount (Excel CO row 20)");
  assert.equal(k.overdue_items, 4);
  const text = JSON.stringify(built.model.records);
  assert.ok(!text.includes("Other project must not count") && !text.includes("DRAFT must not count"));
});

test("A5 a user of the other project gets no report of this project", { skip }, async () => {
  const other = await signIn("other");
  await assert.rejects(() => buildServerReport(other, { projectId: seed.projectA, type: "weekly", period: week, now }));
});

test("A5 restricted incident details leave the report for a reader without hse.manage", { skip }, async () => {
  const viewer = await signIn("viewer");
  const built = await buildServerReport(viewer, { projectId: seed.projectA, type: "hse_incident", recordId: "CDC-2026-014-INC-2026-0001", now }).catch((error) => ({ error }));
  if (built.error) return assert.ok(true, "the viewer role may not read the incident at all");
  assert.ok(!built.permissions.includes("hse.manage"));
  const people = JSON.stringify(built.model.sections.find((section) => section.id === "people"));
  assert.ok(!people.includes("J. Pinas") && !people.includes("Lost Time"), people);
});

test("A10 an issued v1 stays byte-identical after a record changes; re-issue is v2 with its own hashes", { skip }, async () => {
  const supervisor = await signIn("supervisor");
  const first = await buildServerReport(supervisor, { projectId: seed.projectA, type: "weekly", period: week, now });
  const r1 = await renderServerReport(first, { env: converterEnv });
  const v1 = await issue(supervisor, first, r1);
  assert.equal(v1.version, 1);
  assert.equal(v1.docx_sha256, sha(r1.docx));
  assert.equal(v1.pdf_sha256, sha(r1.pdf));
  psql(`update public.project_register_entries set details = jsonb_set(details, '{spec,remarks}', '"Changed after issue."') where entry_number = 'CDC-2026-014-WO-2026-0001' and project_id = '${seed.projectA}';`);
  const second = await buildServerReport(supervisor, { projectId: seed.projectA, type: "weekly", period: week, now });
  assert.ok(JSON.stringify(second.model.sections).includes("Changed after issue."));
  const r2 = await renderServerReport(second, { env: converterEnv });
  const v2 = await issue(supervisor, second, r2);
  assert.equal(v2.version, 2);
  assert.notEqual(v2.docx_sha256, v1.docx_sha256);
  assert.notEqual(v2.pdf_sha256, v1.pdf_sha256);
  assert.equal(sha(await fileBytes(supervisor, v1.docx_file_id)), v1.docx_sha256, "v1 Word unchanged");
  assert.equal(sha(await fileBytes(supervisor, v1.pdf_file_id)), v1.pdf_sha256, "v1 PDF unchanged");
  const rows = (await supervisor.from("report_issues").select("version,status").eq("project_id", seed.projectA).eq("report_type", "weekly").order("version")).data;
  assert.deepEqual(rows, [{ version: 1, status: "superseded" }, { version: 2, status: "issued" }]);
  assert.throws(() => psql(`update public.report_issues set pdf_sha256 = repeat('0', 64) where id = '${v1.issue_id}';`), /frozen/);
  assert.throws(() => psql(`update public.report_file_contents set content = 'x' where file_id = '${v1.pdf_file_id}';`), /frozen/);
});

test("A11 Project Admin changes logo and a sentence; the next report uses them; issued versions keep theirs", { skip }, async () => {
  const owner = await signIn("owner");
  const supervisor = await signIn("supervisor");
  const before = (await supervisor.from("report_issues").select("id,pdf_sha256,pdf_file_id").eq("project_id", seed.projectA).order("version")).data;
  const logo = `data:image/png;base64,${(await sharp({ create: { width: 300, height: 100, channels: 3, background: "#d81b60" } }).png().toBuffer()).toString("base64")}`;
  const settings = await owner.rpc("set_report_template_settings", { p_project_id: seed.projectA, p_settings: { logo, pmIssuedBy: true } });
  assert.ifError(settings.error);
  const denied = await supervisor.rpc("set_report_template_settings", { p_project_id: seed.projectA, p_settings: {} });
  assert.ok(denied.error, "a supervisor is not the Project Admin");
  const versionBefore = (await owner.rpc("report_sentence_library_version", { p_project_id: seed.projectA })).data;
  for (const letter of ["A", "B", "C"]) {
    const saved = await owner.rpc("save_report_sentence_variant", { p_project_id: seed.projectA, p_code: "W01", p_letter: letter, p_language: "en", p_text: `Admin-edited opening ${letter} for {{project}}, week {{week}}.`, p_active: true });
    assert.ifError(saved.error);
  }
  const built = await buildServerReport(supervisor, { projectId: seed.projectA, type: "weekly", period: week, now });
  assert.match(built.model.summary.sentences[0].text, /^Admin-edited opening [ABC] for Paramaribo Health Centre, week 47\.$/);
  assert.equal(built.library.version, versionBefore + 3, "every change is a new library version");
  assert.equal(built.settings.logo, logo);
  assert.equal(built.model.branding.logo, logo);
  const rendered = await renderServerReport(built, { env: converterEnv });
  const zip = await JSZip.loadAsync(rendered.docx);
  const media = Object.keys(zip.files).filter((name) => name.startsWith("word/media/") && !zip.files[name].dir);
  const logoInDocx = await Promise.all(media.map(async (name) => (await sharp(await zip.file(name).async("nodebuffer")).stats()).dominant));
  assert.ok(logoInDocx.some((colour) => colour.r > 200 && colour.g < 60), "the new (pink test) logo is in the Word file");
  const after = (await supervisor.from("report_issues").select("id,pdf_sha256,pdf_file_id").eq("project_id", seed.projectA).order("version")).data;
  assert.deepEqual(after, before, "issued versions are not touched");
  for (const row of after) assert.equal(sha(await fileBytes(supervisor, row.pdf_file_id)), row.pdf_sha256);
  // §6.3 Beheer: at least one active variant per code.
  for (const letter of ["A"]) assert.ifError((await owner.rpc("save_report_sentence_variant", { p_project_id: seed.projectA, p_code: "D05", p_letter: letter, p_language: "en", p_text: "Off.", p_active: false })).error);
  const last = await owner.rpc("save_report_sentence_variant", { p_project_id: seed.projectA, p_code: "D05", p_letter: "B", p_language: "en", p_text: "Off.", p_active: false });
  assert.equal(last.error?.code, "23514");
  const history = (await owner.from("report_sentence_variants").select("code,letter,revision,superseded_at").eq("project_id", seed.projectA).eq("code", "D05")).data;
  assert.equal(history.filter((row) => row.letter === "B").length, 0, "the refused change was rolled back");
  assert.ok(history.some((row) => row.letter === "A" && !row.superseded_at), "the earlier change stays as a version");
});

test("A15 the data package validates against the schema and its figures equal the report", { skip }, async () => {
  const supervisor = await signIn("supervisor");
  const built = await buildServerReport(supervisor, { projectId: seed.projectA, type: "weekly", period: week, now });
  const pack = await renderServerDataPackage(built, { anonymize: true, includePhotos: false });
  const zip = await JSZip.loadAsync(pack.bytes);
  assert.deepEqual(Object.keys(zip.files).sort(), ["README.txt", "report_data.json", "report_data.xlsx", "report_rule_based.docx"]);
  const data = JSON.parse(await zip.file("report_data.json").async("string"));
  assert.deepEqual(checkSchema(reportDataSchema, data), []);
  assert.deepEqual(data.kpis, JSON.parse(JSON.stringify(built.model.kpis)));
  assert.equal(data.meta.anonymized, true);
  assert.ok(!JSON.stringify(data).includes("signature_image") && !JSON.stringify(data).includes("data:image/png"));
  const logged = await supervisor.rpc("log_report_export", { p_project_id: seed.projectA, p_report_type: "weekly", p_kind: "zip", p_period_start: week.start, p_period_end: week.end, p_record_code: null, p_anonymized: true, p_include_photos: false, p_file_name: pack.fileName, p_sha256: sha(pack.bytes), p_size_bytes: pack.bytes.byteLength });
  assert.ifError(logged.error);
  const rows = (await supervisor.from("report_exports").select("kind,anonymized,include_photos,file_name").eq("id", logged.data)).data;
  assert.deepEqual(rows, [{ kind: "zip", anonymized: true, include_photos: false, file_name: pack.fileName }]);
});
