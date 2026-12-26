import { createClient } from "@supabase/supabase-js";
import { expect, type Download, type Page, test } from "@playwright/test";
import JSZip from "jszip";
import { openSection, openModule, openReportChoices } from "./section-nav";

/**
 * Gecombineerde audit 28-11-2026 · G08 (Rapportsjablonen v1.2 §7.8 and §12.2): a Photos record (PH) and a Workforce
 * record (WF) are Single records like every other form: chosen in Reports, and exported from the record itself. Word,
 * PDF and the data package carry the record's title and Record ID. Runs after camera-capture, which files the photos.
 */
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT;
if (process.env.CODECO_E2E_REQUIRED === "1" && !(url && key && email && password && projectName)) throw new Error("The fixture account and the local keys are required.");
test.skip(!url || !key || !email || !password || !projectName, "The fixture account (seed-local-fixtures) is required.");

async function signIn(page: Page, path = "/supervisie") {
  await page.goto(path);
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  const form = page.locator(".access-form");
  await form.waitFor({ state: "visible" });
  await form.locator("input[type='email']").fill(email!);
  await form.locator("input[type='password']").fill(password!);
  await form.locator("button[type='submit']").click();
}

const bytes = async (download: Download) => {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};
const documentText = async (docx: Buffer) => (await (await JSZip.loadAsync(docx)).file("word/document.xml")!.async("string")).replace(/<[^>]+>/g, "");

test("G08 Photos and Workforce records as Single record, in Reports and from the record", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One desktop run: the downloads are the same on every viewport.");
  test.setTimeout(420_000);
  const api = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await api.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const project = (await api.from("projects").select("id,organization_id,name").eq("name", projectName!).limit(1).single()).data!;
  const capture = (await api.from("visual_captures").select("id,capture_number,title").eq("project_id", project.id).not("capture_number", "is", null).order("created_at").limit(1).maybeSingle()).data;
  if (!capture) throw new Error("No photo record in the fixture project: run camera-capture first.");

  // A workforce record: one day report's headcount, written the way the Workforce form writes it.
  const building = (await api.from("buildings").select("id").eq("project_id", project.id).order("created_at").limit(1).single()).data!;
  const party = (await api.from("parties").select("id").eq("project_id", project.id).order("created_at").limit(1).single()).data!;
  const day = "2026-11-20";
  const made = await api.rpc("create_day_report", { p_project_id: project.id, p_report_date: day, p_idempotency_key: `g08:${project.id}:${day}` });
  if (made.error) throw made.error;
  const reportId = String((made.data as { id?: string })?.id ?? made.data);
  const existing = await api.from("attendance_entries").select("id").eq("day_report_id", reportId).limit(1);
  if (!existing.data?.length) {
    const inserted = await api.from("attendance_entries").insert({
      organization_id: project.organization_id, project_id: project.id, building_id: building.id, day_report_id: reportId, party_id: party.id,
      discipline: "Masonry", shift_start: "07:00", shift_end: "16:00", headcount: 7, entry_type: "workforce", idempotency_key: `g08:attendance:${reportId}`, created_by: signedIn.data.user!.id,
    });
    if (inserted.error) throw inserted.error;
  }
  // The first workforce row gives the day report its Record ID.
  const report = (await api.from("day_reports").select("id,workforce_number").eq("id", reportId).single()).data!;
  expect(report.workforce_number).toMatch(/-WF-2026-\d{4}$/);

  await signIn(page);
  await page.getByRole("button", { name: new RegExp(projectName!) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
  const panel = page.locator("[data-report-templates-v12]");
  await expect(panel).toBeVisible();
  await panel.locator("[data-report-type]").selectOption("single_record");

  for (const [recordId, title] of [[capture.capture_number!, capture.title], [report.workforce_number!, "Workforce"]] as const) {
    const option = panel.locator("[data-report-record] option", { hasText: recordId }).first();
    await expect(option, `${recordId} is in the record list`).toHaveCount(1);
    await panel.locator("[data-report-record]").selectOption((await option.getAttribute("value"))!);
    const [word] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), panel.locator("[data-report-word]").click()]);
    expect(word.suggestedFilename()).toContain(recordId.split("-").slice(-3).join("-"));
    const text = await documentText(await bytes(word));
    expect(text).toContain(`Single record ${recordId}`);
    if (title) expect(text).toContain(title);
    if (recordId === report.workforce_number) { expect(text).toContain("Masonry"); expect(text).toContain("Total"); }
    const [pdf] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), panel.locator("[data-report-pdf]").click()]);
    expect((await bytes(pdf)).subarray(0, 5).toString()).toBe("%PDF-");
    const [zip] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), panel.locator("[data-report-zip]").click()]);
    const data = await (await JSZip.loadAsync(await bytes(zip))).file("report_data.json")!.async("string");
    expect(data).toContain(recordId);
  }
  await panel.screenshot({ path: testInfo.outputPath("01-reports-single-record.png") });

  // From the photo record itself (opened through its own address).
  await page.goto(`/supervisie?project=${project.id}&nav=project&tab=files&record=${capture.id}`);
  const photoExport = page.locator("[data-record-report-export='photo']");
  await expect(photoExport).toBeVisible({ timeout: 60_000 });
  const photoFiles: string[] = [];
  page.on("download", (download) => photoFiles.push(download.suggestedFilename()));
  await photoExport.getByRole("button", { name: "Export", exact: true }).click();
  await expect.poll(() => photoFiles.length, { timeout: 180_000 }).toBe(2);
  expect(photoFiles.map((name) => name.split(".").pop()).sort()).toEqual(["docx", "pdf"]);
  await page.screenshot({ path: testInfo.outputPath("02-photo-record-export.png") });
  page.removeAllListeners("download");

  // From the Workforce list.
  await page.goto(`/supervisie?project=${project.id}&nav=project&tab=workforce`);
  const workforceRow = page.locator(".record-row", { hasText: report.workforce_number! });
  await expect(workforceRow).toBeVisible({ timeout: 60_000 });
  await workforceRow.getByRole("button", { name: "More actions" }).click();
  const [workforceData] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), workforceRow.locator("[data-record-report-export='workforce']").getByRole("button", { name: "Export data" }).click()]);
  expect(await (await JSZip.loadAsync(await bytes(workforceData))).file("report_data.json")!.async("string")).toContain(report.workforce_number!);
  await page.screenshot({ path: testInfo.outputPath("03-workforce-record-export.png") });
});
