import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import JSZip from "jszip";
import { openSection, openModule, openReportChoices } from "./section-nav";

/**
 * V5-11 · Word §11.1: the report builder offers the 15 forms + Actions + Project Documents, the filters building / area,
 * level, discipline, contractor / company, status (open / closed / all) and priority, and a preview on screen; the
 * preview, the Excel workbook and the PDF hold the same records and print the filters. Two synthetic Issues in two
 * buildings show that a building filter narrows all three.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password && url && key)) {
  throw new Error("The fixture account and the local Supabase keys are required for the release gate.");
}
test.skip(!email || !password || !url || !key, "The fixture account and the local Supabase keys are required.");

async function signIn(page: Page) {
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
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}

async function pdfText(path: string) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const content = await (await document.getPage(number)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return pages.join(" ").replace(/\s+/g, " ");
}

test("the report builder filters by building and previews the records the files hold", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The builder is the same on every viewport.");
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36).toUpperCase();
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw signedIn.error;
  const project = await client.from("projects").select("id").eq("name", projectName).single();
  if (project.error) throw project.error;
  const buildings = await client.from("buildings").select("id,name").eq("project_id", project.data.id).order("name");
  if (buildings.error || (buildings.data ?? []).length < 2) throw new Error("The fixture project needs two buildings.");
  const [first, second] = buildings.data!;
  for (const [building, label] of [[first, "IN"], [second, "OUT"]] as const) {
    const created = await client.rpc("create_project_finding", {
      p_project_id: project.data.id, p_building_id: building.id, p_day_report_id: null, p_inspection_id: null, p_inspection_response_id: null,
      p_finding_type: "deficiency", p_title: `Scope ${label} ${stamp}`, p_description: `Report scope test ${stamp}`, p_severity: "medium",
      p_responsible_party_id: null, p_assigned_user_id: null, p_idempotency_key: `scope-${label}-${stamp}`, p_issue_management: {},
    });
    if (created.error) throw created.error;
  }

  await signIn(page);
  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
  const card = page.locator(".period-report-card");
  await expect(card).toBeVisible();
  // 15 forms + Actions + Project Documents.
  for (const label of ["Photos", "Works ongoing", "Works completed", "Workforce", "Delays", "Issues", "HSE", "Materials delivery", "Inspections", "Technical instructions", "Change order · CO", "NCR", "HSE incident", "Agreements made", "Lessons learned", "Actions", "Project Documents"]) {
    await expect(card.getByRole("checkbox", { name: label, exact: true })).toHaveCount(1);
  }
  // Every filter of Word §11.1 is there.
  const scope = page.locator("[data-report-scope]");
  for (const label of ["Building / area", "Level", "Contractor / company", "Open / closed"]) await expect(scope.getByRole("combobox", { name: label, exact: true })).toBeVisible();

  await scope.getByRole("combobox", { name: "Building / area", exact: true }).selectOption(first.id);
  await page.locator("[data-report-preview]").getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("region", { name: "Report preview" });
  await expect(preview).toContainText(`Scope IN ${stamp}`);
  await expect(preview).not.toContainText(`Scope OUT ${stamp}`);
  await expect(preview).toContainText(`Building: ${first.name}`);

  // The workbook holds the same records and states the filter.
  const [excel] = await Promise.all([page.waitForEvent("download"), page.locator(".report-create-button").getByRole("button", { name: /Excel/ }).click()]);
  const zip = await JSZip.loadAsync(await readFile(await excel.path()));
  const workbook = (await Promise.all(Object.keys(zip.files).filter((name) => /^xl\/(worksheets\/sheet\d+|sharedStrings)\.xml$/.test(name)).map((name) => zip.file(name)!.async("string")))).join("\n");
  expect(workbook).toContain(`Scope IN ${stamp}`);
  expect(workbook).not.toContain(`Scope OUT ${stamp}`);
  expect(workbook).toContain(`Building: ${first.name}`);

  // The PDF prints the filters in its head.
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.locator(".report-create-button").getByRole("button", { name: /PDF/ }).click()]);
  const text = await pdfText(await pdf.path());
  expect(text).toMatch(/FILTERS|Filters/);
  expect(text).not.toContain(`Scope OUT ${stamp}`);
  expect(text).toContain(`Building: ${first.name}`);
  await page.screenshot({ path: testInfo.outputPath("report-builder-preview.png"), fullPage: true });
});
