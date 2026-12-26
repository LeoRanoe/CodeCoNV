import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { localApi, ok, openTile, ownProject, requireFixture, signIn } from "./audit-a-helpers";
import { openSection } from "./section-nav";
import { fillSpecFields } from "./spec-fill";

/** Review of 24 December 2026: what is typed or signed stays, and what is switched on does something. */
requireFixture();

const url = process.env.CODECO_E2E_SUPABASE_URL!;
const secretKey = process.env.CODECO_E2E_SECRET_KEY;
const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("a note comes back after a reload, and correcting an agreement keeps its signatures", async ({ page }) => {
  const project = await ownProject();
  const stored = {
    text: "The gate is moved to the north side.", agreement_date: "2026-12-20", agreement_time: "09:30", agreement_status: "agreed",
    agreed_between: ["CODECO N.V.", "Aannemer Een"], signed_by_first: "Ina Inspector", signed_at_first: "2026-12-20T12:30:00Z", signature_first_image: image,
    signed_by_second: "Carlos Contractor", signed_at_second: "2026-12-20T12:31:00Z", signature_second_image: image, meeting_place: "Site office",
  };
  ok(await project.client.rpc("create_project_register_entry", {
    p_project_id: project.id, p_building_id: project.buildings[0].id, p_day_report_id: null, p_register_type: "agreement", p_title: "Gate moved",
    p_occurred_at: "2026-12-20T12:30:00Z", p_due_at: null, p_responsible_party_id: null, p_details: stored, p_idempotency_key: `kept:${project.id}`,
  }));
  await signIn(page, project.name);
  await page.goto(`/supervisie?project=${project.id}&nav=project&tab=tools`);
  const card = page.locator(".note-tool-card");
  const title = card.getByLabel(/^Title|Subject/i).first();
  await title.fill("Rebar delivery at gate 2");
  await card.locator("textarea").first().fill("Truck waited for an hour.");
  await expect(card.getByText(/saved on this device/i)).toBeVisible();
  await page.reload();
  await expect(title).toHaveValue("Rebar delivery at gate 2");

  await page.locator(".saved-notes-card article", { hasText: "Gate moved" }).getByRole("button").first().click();
  await expect(title).toHaveValue("Gate moved");
  await card.locator("textarea").last().fill("The gate is moved to the north side, from Monday.");
  await card.locator(".button-row .ui-button--primary").click();
  const details = async () => (ok(await project.client.from("project_register_entries").select("details").eq("project_id", project.id).single()) as { details: Record<string, unknown> }).details;
  await expect.poll(async () => (await details()).text).toBe("The gate is moved to the north side, from Monday.");
  expect(await details()).toMatchObject({ signature_first_image: image, signature_second_image: image, signed_by_second: "Carlos Contractor", meeting_place: "Site office" });
  // The note that was being typed is still there once the correction is done.
  await expect(title).toHaveValue("Rebar delivery at gate 2");
});

test("answers on an open checklist survive a reload", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await openTile(page, "inspections");
  await fillSpecFields(page.locator(".inspection-form [data-sheet-section='1']").locator(".."));
  await page.getByRole("button", { name: "Start checklist" }).click();
  const first = page.locator(".checklist-question").first();
  // The supplied questions are stored in Dutch and read in English here.
  await expect(first.locator("legend")).toHaveText(/[a-z]/);
  await expect(first.locator("legend")).not.toHaveText(/\b(het|de|een|is er|zijn|wordt|volgens)\b/i);
  await first.getByRole("radio").first().check({ force: true });
  await expect(page.getByText(/saved on this device/i).first()).toBeVisible();
  const inspection = ok(await project.client.from("inspections").select("id").eq("project_id", project.id).single()) as { id: string };
  expect(ok(await project.client.from("inspection_responses").select("id").eq("inspection_id", inspection.id))).toHaveLength(0);

  await page.goto(`/supervisie?project=${project.id}&nav=project&tab=inspections&record=${inspection.id}`);
  await page.locator(".checklist-question").first().or(page.getByRole("button", { name: "Edit in form" })).first().waitFor();
  const resume = page.getByRole("button", { name: "Edit in form" }).first();
  if (await resume.isVisible()) await resume.click();
  await expect(first.getByRole("radio").first()).toBeChecked();
});

test("a loose file can be removed from the library, a file on a record cannot", async ({ page }) => {
  test.skip(!secretKey || !localApi, "The local secret key is required to place a stored file.");
  const project = await ownProject();
  const admin = createClient(url, secretKey!, { auth: { persistSession: false } });
  const place = async (name: string) => (ok(await admin.from("files").insert({
    organization_id: project.organizationId, project_id: project.id, building_id: project.buildings[0].id, original_name: name, mime_type: "application/pdf",
    size_bytes: 10, status: "available", category: "document", storage_object_key: `test/${project.id}/${name}`, sha256: "a".repeat(64), created_by: project.userId,
  }).select("id").single()) as { id: string }).id;
  const loose = await place("loose.pdf");
  const used = await place("used.pdf");
  ok(await project.client.from("file_links").insert({ organization_id: project.organizationId, project_id: project.id, file_id: used, record_type: "finding", record_id: project.id, relationship: "evidence", created_by: project.userId }).select("id"));

  await signIn(page, project.name);
  await page.goto(`/supervisie?project=${project.id}&nav=project&tab=assets`);
  const remove = async (name: string) => {
    await page.getByRole("button", { name: `Open the details of ${name}` }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).last().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove", exact: true }).click();
  };
  const status = async (id: string) => (ok(await admin.from("files").select("status").eq("id", id).single()) as { status: string }).status;
  await remove("used.pdf");
  await expect(page.getByText("A file that belongs to a record cannot be removed").first()).toBeVisible();
  expect(await status(used)).toBe("available");
  await remove("loose.pdf");
  await expect.poll(() => status(loose)).toBe("deleted");
  await expect(page.getByRole("button", { name: "Open the details of loose.pdf" })).toHaveCount(0);
  // It has no stored content, so an offline copy made by a later test would rightly report a file it cannot fetch.
  ok(await admin.from("files").update({ status: "deleted", deleted_at: new Date().toISOString(), deleted_by: project.userId }).eq("id", used).select("id").single());
});

test("a photo that never arrived says so inside its own window when a problem is marked on it", async ({ page }) => {
  test.skip(!secretKey || !localApi, "The local secret key is required to place a stored file.");
  const project = await ownProject();
  const admin = createClient(url, secretKey!, { auth: { persistSession: false } });
  const { id } = ok(await admin.from("files").insert({
    organization_id: project.organizationId, project_id: project.id, building_id: project.buildings[0].id, original_name: "half-sent.jpg", mime_type: "image/jpeg",
    size_bytes: 10, status: "pending", category: "photo", storage_object_key: `test/${project.id}/half-sent.jpg`, sha256: "a".repeat(64), created_by: project.userId,
  }).select("id").single()) as { id: string };

  await signIn(page, project.name);
  await page.goto(`/supervisie?project=${project.id}&nav=project&tab=assets`);
  await page.getByRole("button", { name: "Open the details of half-sent.jpg" }).click();
  const details = page.getByRole("dialog").filter({ hasText: "half-sent" });
  await details.getByRole("button", { name: "Mark a problem on this photo" }).click();
  const refusal = details.getByRole("alert").filter({ hasText: "JPEG, PNG or WebP project image" });
  await expect(refusal).toBeInViewport();
  ok(await admin.from("files").update({ status: "deleted", deleted_at: new Date().toISOString(), deleted_by: project.userId }).eq("id", id).select("id").single());
});

/** The code an authenticator app shows for this secret (RFC 6238). */
function totp(secret: string) {
  const bits = [...secret.replace(/=+$/, "")].map((letter) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  return String((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

test("with two-step verification on, the password alone does not open the app", async ({ page }) => {
  test.skip(!secretKey || !localApi, "The local secret key is required to make an account of the test's own.");
  const admin = createClient(url, secretKey!, { auth: { persistSession: false } });
  const account = { email: `two-step-${Date.now()}@example.test`, password: `Two-step-${Date.now()}!` };
  const created = await admin.auth.admin.createUser({ ...account, email_confirm: true });
  expect(created.error).toBeNull();
  try {
    const client = createClient(url, process.env.CODECO_E2E_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    expect((await client.auth.signInWithPassword(account)).error).toBeNull();
    const factor = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "CODECO Supervisie" });
    if (factor.error || factor.data.type !== "totp") throw factor.error ?? new Error("No authenticator was made");
    const secret = factor.data.totp.secret;
    expect((await client.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: totp(secret) })).error).toBeNull();

    await page.addInitScript(() => localStorage.setItem("codeco-language-choice", "en"));
    await page.goto("/supervisie");
    const form = page.locator(".access-form");
    await form.locator("input[type='email']").fill(account.email);
    await form.locator("input[type='password']").fill(account.password);
    await form.locator("button[type='submit']").click();
    await expect(page.getByRole("heading", { name: "Two-step verification" })).toBeVisible();
    const code = page.getByLabel("Code from your authenticator app");
    await code.fill(totp(secret) === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Sign in securely" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "That code is not right" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Two-step verification" })).toBeVisible();
    await code.fill(totp(secret));
    await page.getByRole("button", { name: "Sign in securely" }).click();
    await expect(page.getByRole("heading", { name: "No project access yet" })).toBeVisible();
  } finally {
    await admin.auth.admin.deleteUser(created.data.user!.id);
  }
});

test("a backup on request is downloaded and ends as verified", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await page.goto(`/supervisie?project=${project.id}&nav=meer`);
  await openSection(page, /Backup & continuity/);
  const button = page.getByRole("button", { name: "Download verified backup" });
  await expect(button).toBeEnabled();
  const download = page.waitForEvent("download");
  await button.click();
  expect((await download).suggestedFilename()).toMatch(/^codeco-project-backup-.*\.json$/);
  await expect(page.locator(".backup-result", { hasText: "Downloaded backup" })).toBeVisible();
  const run = ok(await project.client.from("backup_runs").select("status,sha256").eq("project_id", project.id).single()) as { status: string; sha256: string };
  expect(run.status).toBe("verified");
  expect(run.sha256).toMatch(/^[a-f0-9]{64}$/);
});

test("the main menu asks before typed settings are lost", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await page.goto(`/supervisie?project=${project.id}&nav=meer`);
  await openSection(page, /^Team & rules/);
  const hours = page.getByLabel("Reminder before deadline (hours)");
  await hours.fill("48");
  const overview = page.locator(".nav-button, .mobile-nav-button").filter({ visible: true }).first();
  const question = page.getByRole("alertdialog", { name: "Leave without saving?" });
  await overview.click();
  await question.getByRole("button", { name: "Close" }).click();
  await expect(hours).toHaveValue("48");
  await page.getByRole("button", { name: "Save all project parameters" }).click();
  await expect(page.getByText("Project rules saved.")).toBeVisible();
  const saved = ok(await project.client.from("project_settings").select("notification_lead_hours").eq("project_id", project.id).single()) as { notification_lead_hours: number };
  expect(saved.notification_lead_hours).toBe(48);

  await hours.fill("12");
  await overview.click();
  await question.getByRole("button", { name: "Leave" }).click();
  await expect(hours).toHaveCount(0);
});
