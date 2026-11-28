/**
 * Rapportsjablonen v1.2 second-round integration tests on the isolated stack (needs REPORT_SEED and the converter):
 * - O-10 photos and a drawing stored in (local fake) Vercel Blob reach the report through the reader the API uses;
 * - O-2  the drawing excerpt with the pin is in the Word file and the PDF;
 * - O-3  the Document Register reads the project's documents and current revisions;
 * - O-5  an edited Word file is attached to an issue with its own provenance, the frozen files unchanged;
 * - O-12 a client portal user sees the published report (PDF + Word) and, by B3, no names in a published incident report;
 *        an internal user without the share and the other project's member do not get its files.
 *
 *   REPORT_SEED=<seed.json> node --test tests/report-v12-storage-portal.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import JSZip from "jszip";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { startFakeBlob } from "./e2e/fake-blob/server.mjs";
import * as fixture from "./fixtures/report-v12/fixture.mjs";
import { buildServerReport, renderServerReport, reportKey } from "../lib/reports/v12/server.mjs";
import { storedFileReader } from "../lib/reports/v12/files.mjs";

const seedPath = process.env.REPORT_SEED;
const skip = !seedPath ? "REPORT_SEED not set (needs the local stack)" : false;
const seed = seedPath ? JSON.parse(readFileSync(seedPath, "utf8")) : null;
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
const converterEnv = { REPORT_CONVERTER_URL: process.env.REPORT_CONVERTER_URL ?? env.REPORT_CONVERTER_URL };
const now = new Date("2026-11-23T12:00:00Z");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const psql = (sql) => execFileSync("docker", ["exec", "-i", env.REPORT_DB_CONTAINER ?? "supabase_db_CodeCoNV-rapportsjablonen", "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: sql }).toString().trim();
const q = (value) => (value === null ? "null" : `'${String(value).replace(/'/g, "''")}'`);
async function signIn(key) {
  const client = createClient(seed.url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email: seed.users[key].email, password: seed.password });
  if (result.error) throw result.error;
  return client;
}
async function pdfText(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  let text = "";
  for (let page = 1; page <= document.numPages; page++) text += ` ${(await (await document.getPage(page)).getTextContent()).items.map((item) => item.str).join(" ")}`;
  return text.replace(/\s+/g, " ");
}

let blob = null;
const run = randomUUID().slice(0, 6).toUpperCase();
test.before(async () => {
  if (skip) return;
  const port = 3415;
  blob = await startFakeBlob(port);
  process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${port}`;
  process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_fakestore0001_localonlynotarealsecret";
  createRequire(import.meta.url)("./e2e/fake-blob/preload.cjs");
});
test.after(() => new Promise((resolve) => (blob?.server ? blob.server.close(() => resolve()) : resolve())));

/** Stores bytes in the (fake) Blob store and registers them as an available project file, like an upload does. */
async function storeBlobFile(name, mime, bytes, category) {
  const { put } = await import("@vercel/blob");
  const pathname = `projects/${seed.projectA}/${category}/${randomUUID()}-${name}`;
  await put(pathname, bytes, { access: "private", contentType: mime, addRandomSuffix: false, token: process.env.BLOB_READ_WRITE_TOKEN });
  const id = randomUUID();
  psql(`insert into public.files (id, organization_id, project_id, storage_object_key, original_name, mime_type, size_bytes, sha256, status, category, created_by, storage_provider, document_code)
    values (${q(id)}, ${q(seed.organizationId)}, ${q(seed.projectA)}, ${q(pathname)}, ${q(name)}, ${q(mime)}, ${bytes.byteLength}, ${q(sha(bytes))}, 'available', ${q(category)}, ${q(seed.users.supervisor.id)}, 'vercel_blob', ${category === "drawing" ? q(`S-201-${run}`) : "null"});`);
  return id;
}

test("O-10 / O-2 photos and the drawing in Blob storage reach the Word and PDF report through the API's reader", { skip, timeout: 300_000 }, async () => {
  const blockA = psql(`select id from public.buildings where project_id = ${q(seed.projectA)} and name = 'Block A' limit 1;`);
  const wo = psql(`select entry_number from public.project_register_entries where project_id = ${q(seed.projectA)} and entry_number = 'CDC-2026-014-WO-2026-0004';`);
  for (let index = 1; index <= 3; index++) {
    const photo = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 40 * index, g: 120, b: 160 } } }).jpeg({ quality: 90 }).toBuffer();
    const fileId = await storeBlobFile(`site-${index}.jpg`, "image/jpeg", photo, "photo");
    psql(`set session_replication_role = replica; insert into public.visual_captures (organization_id, project_id, building_id, file_id, capture_type, title, description, location_label, captured_at, status, created_by, capture_number, spec)
      values (${q(seed.organizationId)}, ${q(seed.projectA)}, ${q(blockA)}, ${q(fileId)}, 'photo', 'Blob photo ${index}', 'Stored in Blob ${run} ${index}', 'Level 1', '2026-11-18T1${index}:00:00Z', 'active', ${q(seed.users.supervisor.id)}, 'PH-${run}-${index}', '{"photo_category":"Progress","source_record_id":"${wo}"}'::jsonb);`);
  }
  const drawingId = await storeBlobFile("S-201.pdf", "application/pdf", fixture.drawingBytes(), "drawing");
  const ncrId = psql(`select id from public.findings where project_id = ${q(seed.projectA)} and finding_number = 'CDC-2026-014-NCR-2026-0001';`);
  psql(`set session_replication_role = replica; insert into public.drawing_pins (organization_id, project_id, building_id, drawing_file_id, page_number, x_ratio, y_ratio, linked_record_type, linked_record_id, linked_record_number, linked_record_title, note, status, idempotency_key, created_by)
    values (${q(seed.organizationId)}, ${q(seed.projectA)}, ${q(blockA)}, ${q(drawingId)}, 1, 0.46, 0.42, 'observation', ${q(ncrId)}, 'CDC-2026-014-NCR-2026-0001', 'Rebar cover too small', 'slab edge grid C2', 'active', 'pin-${randomUUID()}', ${q(seed.users.supervisor.id)});`);

  const supervisor = await signIn("supervisor");
  const daily = await buildServerReport(supervisor, { projectId: seed.projectA, type: "daily", period: { start: "2026-11-18", end: "2026-11-18" }, now });
  const rendered = await renderServerReport(daily, { readFileBytes: storedFileReader(supervisor), env: converterEnv });
  const ours = daily.model.sections.flatMap((section) => section.blocks).filter((block) => block.kind === "photos").flatMap((block) => block.photos).filter((photo) => photo.caption.includes(run));
  assert.ok(ours.length >= 1, "this run's Blob photos are selected for the day");
  for (const photo of ours) {
    const prepared = rendered.assets.photos.get(photo.id);
    assert.ok(prepared, `photo ${photo.caption} was read from Blob with the supervisor's rights`);
    assert.ok(Math.max(prepared.width, prepared.height) <= 1600, "resized to 1600 px");
  }
  const media = Object.keys((await JSZip.loadAsync(rendered.docx)).files).filter((name) => /^word\/media\/.+\.(jpe?g)$/i.test(name));
  assert.ok(media.length >= 3);
  assert.match(await pdfText(rendered.pdf), new RegExp(`Stored in Blob ${run}`));

  const ncr = await buildServerReport(supervisor, { projectId: seed.projectA, type: "ncr", recordId: "CDC-2026-014-NCR-2026-0001", now });
  const pin = ncr.model.sections.flatMap((section) => section.blocks).find((block) => block.kind === "drawing_pin");
  assert.ok(pin, "the pin of the NCR is in the model");
  const ncrRendered = await renderServerReport(ncr, { readFileBytes: storedFileReader(supervisor), env: converterEnv });
  const excerpt = ncrRendered.assets.drawings.get(pin.id);
  assert.ok(excerpt && excerpt.width === 1400, "the drawing excerpt was rendered from the PDF drawing in Blob");
  assert.match(await pdfText(ncrRendered.pdf), new RegExp(`Location on drawing: S-201-${run}`));
});

test("O-3 the Document Register reads the project's documents and their current revision", { skip, timeout: 120_000 }, async () => {
  const fileId = await storeBlobFile("A-101.pdf", "application/pdf", fixture.drawingBytes(), "document");
  for (const [number, title, status] of [[`A-101-${run}`, "Ground floor plan", "under_review"], [`S-201-${run}`, "Slab reinforcement", "approved"]]) {
    const docId = randomUUID();
    const revId = randomUUID();
    psql(`set session_replication_role = replica;
      insert into public.project_documents (id, organization_id, project_id, document_number, title, folder_code, discipline, created_by) values (${q(docId)}, ${q(seed.organizationId)}, ${q(seed.projectA)}, ${q(number)}, ${q(title)}, 'DRW', 'Architectural', ${q(seed.users.supervisor.id)});
      insert into public.project_document_revisions (id, organization_id, project_id, document_id, revision, file_id, review_status, uploaded_by, uploaded_at) values (${q(revId)}, ${q(seed.organizationId)}, ${q(seed.projectA)}, ${q(docId)}, 'B', ${q(fileId)}, ${q(status)}, ${q(seed.users.supervisor.id)}, '2026-11-17T10:00:00Z');
      update public.project_documents set current_revision_id = ${q(revId)} where id = ${q(docId)};`);
  }
  const supervisor = await signIn("supervisor");
  const built = await buildServerReport(supervisor, { projectId: seed.projectA, type: "documents", period: { start: "2026-11-16", end: "2026-11-22" }, now });
  const blocks = built.model.sections.find((section) => section.id === "documents").blocks;
  const mine = (rows) => rows.map((row) => row[0]).filter((number) => number.endsWith(run)).sort();
  assert.deepEqual(mine(blocks[0].rows), [`A-101-${run}`, `S-201-${run}`]);
  assert.deepEqual(mine(blocks[2].rows), [`A-101-${run}`], "outstanding = not yet approved");
});

test("O-12 / O-5 / B3: a published incident report is anonymised for the client, the client user reads its files, others do not; an edited Word attaches with provenance", { skip, timeout: 300_000 }, async () => {
  const owner = await signIn("owner");
  const supervisor = await signIn("supervisor");
  // The client portal account of the client party.
  const provisioned = await owner.rpc("provision_internal_user", { p_organization_id: seed.organizationId, p_user_id: seed.users.client.id, p_display_name: "C. Client", p_role_code: "client_viewer", p_project_id: seed.projectA });
  if (provisioned.error && !/already/i.test(provisioned.error.message)) throw provisioned.error;
  const linked = await owner.rpc("set_project_member_portal_party", { p_project_id: seed.projectA, p_user_id: seed.users.client.id, p_party_id: seed.clientParty });
  assert.ifError(linked.error);

  const published = await buildServerReport(supervisor, { projectId: seed.projectA, type: "hse_incident", recordId: "CDC-2026-014-INC-2026-0001", now, publishing: true });
  assert.equal(published.anonymized, true, "B3: anonymised by default when published to the Client Portal");
  const rendered = await renderServerReport(published, { readFileBytes: storedFileReader(supervisor), env: converterEnv });
  const text = await pdfText(rendered.pdf);
  assert.ok(!text.includes("J. Pinas") && !text.includes("R. Sabajo"), "no person names of the incident in the published report");
  // G04: persons are numbered once for the whole report (the same person keeps one number in every section).
  assert.match(text, /People involved Person \d+/);
  assert.match(text, /Alpha Bouw N\.V\./, "company names stay");
  const issue = await supervisor.rpc("issue_report_version", {
    p_project_id: seed.projectA, p_report_type: "hse_incident", p_report_key: reportKey(published.model), p_period_start: published.model.meta.period.start, p_period_end: published.model.meta.period.end,
    p_record_id: published.model.meta.record.id, p_record_code: published.model.meta.record.recordId, p_title: "HSE Incident Report INC-2026-0001", p_settings: {}, p_sentence_choices: {}, p_library_version: 0, p_own_text: {}, p_scope: { anonymized: true, audience: "client" },
    p_docx_name: published.model.meta.fileName("docx"), p_docx_base64: Buffer.from(rendered.docx).toString("base64"), p_pdf_name: published.model.meta.fileName("pdf"), p_pdf_base64: Buffer.from(rendered.pdf).toString("base64"),
    p_client_party_id: seed.clientParty, p_publication_type: "hse",
  });
  assert.ifError(issue.error);
  assert.ok(issue.data.portal_share_id);

  const client = await signIn("client");
  const shares = (await client.from("portal_shares").select("id,record_type,status,title,publication_version").eq("project_id", seed.projectA)).data ?? [];
  assert.ok(shares.some((share) => share.id === issue.data.portal_share_id && share.status === "published"), "the client sees the publication in Reports & Publications");
  const pdf = await storedFileReader(client)({ id: issue.data.pdf_file_id, storage_provider: "database" });
  const word = await storedFileReader(client)({ id: issue.data.docx_file_id, storage_provider: "database" });
  assert.equal(sha(pdf), issue.data.pdf_sha256, "the client reads exactly the frozen PDF");
  assert.equal(sha(word), issue.data.docx_sha256, "and the Word file of the same issue");
  const other = await signIn("other");
  assert.equal(await storedFileReader(other)({ id: issue.data.pdf_file_id, storage_provider: "database" }), null, "a member of another project gets nothing");

  const edited = await supervisor.rpc("attach_edited_word", { p_issue_id: issue.data.issue_id, p_file_name: "INC-edited.docx", p_docx_base64: Buffer.from(rendered.docx).toString("base64"), p_note: "layout tweaks in Word" });
  assert.ifError(edited.error);
  assert.equal(edited.data.official, false);
  const row = (await supervisor.from("report_issues").select("pdf_sha256,docx_sha256,edited_word_file_id,edited_word").eq("id", issue.data.issue_id).single()).data;
  assert.deepEqual([row.pdf_sha256, row.docx_sha256], [issue.data.pdf_sha256, issue.data.docx_sha256], "the official issue files are untouched");
  assert.equal(row.edited_word.original_name, "INC-edited.docx");
  const refused = await client.rpc("attach_edited_word", { p_issue_id: issue.data.issue_id, p_file_name: "x.docx", p_docx_base64: Buffer.from(rendered.docx).toString("base64"), p_note: null });
  assert.ok(refused.error, "a client cannot attach files to an issue");
});
