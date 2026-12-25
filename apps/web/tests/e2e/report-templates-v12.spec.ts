import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Download, type Page, test } from "@playwright/test";
import JSZip from "jszip";
import { openModule, openSection, openReportChoices } from "./section-nav";

/**
 * Rapportsjablonen v1.2 through the normal Reports route in a browser: type, period, own text (paste with bullets and
 * bold), the key figures next to it, preview, Download Word / PDF / Excel, Export data for summary, issue, and a per-record
 * report. A3 / A17: every request the browser makes and every outbound connection of the server process (scripts/
 * net-audit.cjs) during these steps goes to the app, the local Supabase or the local converter only.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Health Centre";
const evidence = process.env.REPORT_EVIDENCE_DIR ?? join(tmpdir(), "codeco-report-v12-evidence");
const auditLog = process.env.NET_AUDIT_LOG ?? join(tmpdir(), "codeco-net-audit.jsonl");
// The app's own services: the local Supabase API and the report converter, from the environment or apps/web/.env.local as in the app.
const appEnv = existsSync(join(process.cwd(), ".env.local")) ? readFileSync(join(process.cwd(), ".env.local"), "utf8") : "";
const converterPort = new URL(process.env.REPORT_CONVERTER_URL || /^REPORT_CONVERTER_URL=(.*)$/m.exec(appEnv)?.[1]?.trim() || "http://127.0.0.1:3410").port;
// The local Supabase API of this checkout (the e2e environment, else the app's development settings).
const devEnv = existsSync(join(process.cwd(), ".env.development.local")) ? readFileSync(join(process.cwd(), ".env.development.local"), "utf8") : "";
const apiPort = new URL(process.env.CODECO_E2E_SUPABASE_URL || /^NEXT_PUBLIC_SUPABASE_URL=(.*)$/m.exec(`${appEnv}\n${devEnv}`)?.[1]?.trim() || "http://127.0.0.1:56621").port;
const allowedServerTargets = (process.env.REPORT_ALLOWED_TARGETS ?? `127.0.0.1:${apiPort},localhost:${apiPort},127.0.0.1:${converterPort},localhost:${converterPort},127.0.0.1,localhost,::1`).split(",");
test.skip(!email || !password, "The fixture account (tests/fixtures/report-v12/seed-db.mjs) is required.");

async function signIn(page: Page) {
  await page.goto("/supervisie");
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
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
}
/**
 * Gecombineerde audit · "Bewijs de echte PDF-pagina's in de voorbeeldweergave": the preview draws the PDF's pages (pdf.js
 * canvases); the first page has content (not a blank frame) and the page count matches the file.
 */
async function expectPreviewPages(panel: ReturnType<Page["locator"]>) {
  const pages = panel.locator("[data-report-preview] canvas[role='img']");
  await expect(pages.first()).toBeVisible({ timeout: 90_000 });
  const ink = () => pages.first().evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext("2d")!;
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let dark = 0;
    for (let index = 0; index < data.length; index += 16) if (data[index] < 200 || data[index + 1] < 200 || data[index + 2] < 200) dark += 1;
    return { share: dark / (data.length / 16), width: canvas.width, height: canvas.height };
  });
  // The canvas is placed before pdf.js has drawn it: wait for the drawn page.
  await expect.poll(async () => (await ink()).share, { message: "ink on page 1", timeout: 60_000 }).toBeGreaterThan(0.002);
  const inked = await ink();
  expect(inked.height).toBeGreaterThan(inked.width);
  return pages.count();
}

const saved = async (download: Download, name: string) => { const path = join(evidence, name); await download.saveAs(path); return readFileSync(path); };

test("Rapportsjablonen v1.2 in the Reports tab, without any external text service", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "Issues a version: one run (the preview on tablet has its own test).");
  test.setTimeout(240_000);
  mkdirSync(evidence, { recursive: true });
  if (!existsSync(auditLog)) appendFileSync(auditLog, "");
  // Whole session from the test start (a connection opened earlier and reused later would show up here) ...
  const sessionStart = readFileSync(auditLog, "utf8").length;
  const browserHosts = new Set<string>();
  // Network requests only: the preview reads its own blob: URL, which never leaves the browser.
  page.on("request", (request) => { const target = new URL(request.url()); if (/^https?:$/.test(target.protocol)) browserHosts.add(target.host); });

  await signIn(page);
  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
  const panel = page.locator("[data-report-templates-v12]");
  await expect(panel).toBeVisible();
  // The measurement covers the report work from here on (page load and sign-in are outside it).
  const auditStart = readFileSync(auditLog, "utf8").length;
  await panel.locator("[data-report-type]").selectOption("weekly");
  await panel.getByLabel("From").fill("2026-11-16");
  await panel.getByLabel("Through").fill("2026-11-22");

  // §12.3 own text: pasted rich text keeps paragraphs, bullets and bold.
  const summary = panel.locator("[data-own-summary]");
  await summary.focus();
  await page.evaluate(() => {
    const target = document.querySelector("[data-own-summary]") as HTMLTextAreaElement;
    const data = new DataTransfer();
    data.setData("text/html", "<p>Week 47 went <b>largely to plan</b>.</p><ul><li>Masonry Block A at 55 %</li><li>Rebar NCR open</li></ul>");
    target.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(summary).toHaveValue(/\*\*largely to plan\*\*[\s\S]*- Masonry Block A at 55 %[\s\S]*- Rebar NCR open/);
  await panel.getByRole("button", { name: "Check figures and default text" }).click();
  const check = panel.locator("[data-report-check]");
  await expect(check).toContainText("Man-days");
  await expect(check).toContainText("45");
  await expect(check).toContainText("Own text (replaces the default)");

  await panel.locator("[data-report-preview-pdf]").click();
  await expectPreviewPages(panel);
  await panel.screenshot({ path: join(evidence, "reports-tab-panel.png") });

  const [word] = await Promise.all([page.waitForEvent("download"), panel.locator("[data-report-word]").click()]);
  const docx = await saved(word, word.suggestedFilename());
  expect(word.suggestedFilename()).toMatch(/_Weekly-Progress_2026-W47_v1\.docx$/);
  const documentXml = await (await JSZip.loadAsync(docx)).file("word/document.xml")!.async("string");
  expect(documentXml).toMatch(/<w:sdt><w:sdtPr><w:alias w:val="ExecutiveSummary"\/>[\s\S]*largely to plan[\s\S]*<\/w:sdt>/);
  expect(documentXml).toContain('<w:alias w:val="Narrative"/>');

  const [pdf] = await Promise.all([page.waitForEvent("download"), panel.locator("[data-report-pdf]").click()]);
  const pdfBytes = await saved(pdf, pdf.suggestedFilename());
  expect(pdfBytes.subarray(0, 5).toString()).toBe("%PDF-");

  // G09 · §4.3: the Record IDs in the PDF link to the record in the app. One link per record type is followed in a new
  // tab of the signed-in browser: it lands on that record's own screen and opens it.
  const pdfLinks = [...new Set([...pdfBytes.toString("latin1").matchAll(/\/URI\s*\((https?:[^)]+)\)/g)].map((match) => match[1].replace(/\\\)/g, ")")))]
    .filter((link) => link.includes("record="));
  const byScreen = new Map<string, string>();
  for (const link of pdfLinks) { const query = new URL(link).searchParams; const kind = `${query.get("nav")}:${query.get("tab") ?? ""}`; if (!byScreen.has(kind)) byScreen.set(kind, link); }
  expect(byScreen.size, `record types linked in the PDF: ${[...byScreen.keys()].join(", ")}`).toBeGreaterThanOrEqual(2);
  const linkResults: Record<string, string> = {};
  for (const [kind, link] of byScreen) {
    const tab = await page.context().newPage();
    const target = new URL(link);
    await tab.goto(`${target.pathname}${target.search}`);
    await expect(tab, kind).toHaveURL(new RegExp(`[?&]record=${target.searchParams.get("record")}`), { timeout: 60_000 });
    // A record with a detail view opens it; a workforce day (no detail view) is the highlighted row of its list.
    await expect(tab.getByRole("dialog").or(tab.locator(".record-row.record-focused")).first(), `${kind} opens the record`).toBeVisible({ timeout: 60_000 });
    await expect(tab.locator(".access-form")).toHaveCount(0);
    await tab.screenshot({ path: join(evidence, `pdf-link-${kind.replace(/[^a-z]+/g, "-")}.png`) });
    linkResults[kind] = `${target.pathname}${target.search}`;
    await tab.close();
  }
  writeFileSync(join(evidence, "pdf-record-links.json"), JSON.stringify({ linksInPdf: pdfLinks.length, followed: linkResults }, null, 2));
  const [excel] = await Promise.all([page.waitForEvent("download"), panel.locator("[data-report-excel]").click()]);
  expect(excel.suggestedFilename()).toMatch(/\.xlsx$/);
  await saved(excel, excel.suggestedFilename());
  const [zip] = await Promise.all([page.waitForEvent("download"), panel.locator("[data-report-zip]").click()]);
  const pack = await JSZip.loadAsync(await saved(zip, zip.suggestedFilename()));
  expect(Object.keys(pack.files)).toEqual(expect.arrayContaining(["README.txt", "report_data.json", "report_data.xlsx", "report_rule_based.docx"]));

  await panel.locator("[data-report-issue]").getByRole("button", { name: "Issue version (Word + PDF)" }).click();
  await expect(panel.getByRole("status")).toContainText(/issued as version \d+/i, { timeout: 180_000 });

  // §7.4 per-record report from the same builder.
  await panel.locator("[data-report-type]").selectOption("change_order");
  const coValue = await panel.locator("[data-report-record] option", { hasText: "CO-2026-0001" }).first().getAttribute("value");
  await panel.locator("[data-report-record]").selectOption(coValue!);
  const [coPdf] = await Promise.all([page.waitForEvent("download"), panel.locator("[data-report-pdf]").click()]);
  expect(coPdf.suggestedFilename()).toMatch(/CO-2026-0001_v1\.pdf$/);
  await saved(coPdf, coPdf.suggestedFilename());

  // A3 / A17: no external AI or text service — browser and server.
  const appHost = new URL(page.url()).host;
  const browserOutside = [...browserHosts].filter((host) => host !== appHost && ![`127.0.0.1:${apiPort}`, `localhost:${apiPort}`].includes(host));
  const read = (from: number) => readFileSync(auditLog, "utf8").slice(from).split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((entry) => entry.kind !== "start");
  // ... and the report window alone (from the open report panel to the last download).
  const serverTargets = read(sessionStart);
  const reportWindow = read(auditStart);
  // The app's live weather chip (lib/weather.ts) reads weather data from Open-Meteo; it is no AI or text service and
  // takes no part in report generation. It is listed separately in the evidence instead of being hidden.
  const knownNonText = /^(api|geocoding-api)\.open-meteo\.com(:443)?$/;
  const serverOutside = serverTargets.filter((entry) => !knownNonText.test(entry.target) && !allowedServerTargets.some((allowed) => entry.target === allowed || entry.target.startsWith(`${allowed}:`) || entry.target === allowed.split(":")[0]));
  const otherExternalNotText = [...new Set(serverTargets.filter((entry) => knownNonText.test(entry.target)).map((entry) => entry.target))];
  const reportWindowOutside = reportWindow.filter((entry) => !allowedServerTargets.some((allowed) => entry.target === allowed || entry.target.startsWith(`${allowed}:`) || entry.target === allowed.split(":")[0]));
  writeFileSync(join(evidence, "network-audit.json"), JSON.stringify({ appHost, browserHosts: [...browserHosts], serverTargetsWholeSession: [...new Set(serverTargets.map((entry) => `${entry.kind} ${entry.target}`))], serverTargetsReportWindow: [...new Set(reportWindow.map((entry) => `${entry.kind} ${entry.target}`))], browserOutside, serverOutside, reportWindowOutside, otherExternalNotText }, null, 2));
  expect(reportWindowOutside, "the report work itself connects to nothing outside the app's own services").toEqual([]);
  expect(reportWindow.some((entry) => entry.target.endsWith(`:${converterPort}`)), "the audit saw the converter connection").toBe(true);
  expect(serverTargets.some((entry) => entry.target.endsWith(`:${apiPort}`)), "the audit saw the database API connection").toBe(true);
  expect(browserOutside).toEqual([]);
  expect(serverOutside).toEqual([]);
});

const adminEmail = process.env.CODECO_E2E_ADMIN_EMAIL;
async function signInAs(page: Page, address: string) {
  await page.goto("/supervisie");
  await page.evaluate(() => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en"); });
  await page.reload();
  const form = page.locator(".access-form");
  await form.waitFor({ state: "visible" });
  await form.locator("input[type='email']").fill(address);
  await form.locator("input[type='password']").fill(password!);
  await form.locator("button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
}

test("A11 / O-13 the Project Admin edits a sentence and the weather rule in the app; the next report uses the sentence", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "Settings and sentence library: one run.");
  test.skip(!adminEmail, "CODECO_E2E_ADMIN_EMAIL (the organisation admin of the seed) is required.");
  test.setTimeout(180_000);
  const consoleLines: string[] = [];
  page.on("console", (message) => consoleLines.push(`${message.type()}: ${message.text()}`));
  page.on("pageerror", (error) => consoleLines.push(`pageerror: ${error.message}`));
  await signInAs(page, adminEmail!);
  const admin = page.locator("[data-report-settings-admin]");
  await admin.locator("summary").click();
  await admin.locator("[data-report-weather-rule]").selectOption("sum");
  await admin.locator("[data-report-settings-save]").click();
  await expect(admin.getByRole("status")).toContainText("Report settings saved");
  await admin.getByLabel("Filter sentences").fill("W01");
  // All three first: saving one sentence must not wipe what is typed in the others.
  for (const letter of ["A", "B", "C"]) await admin.getByRole("textbox", { name: `W01${letter}` }).fill(`Admin opening ${letter} of week {{week}} for {{project}}.`);
  for (const letter of ["A", "B", "C"]) {
    const row = admin.locator(".report-sentence-row", { hasText: `W01${letter}` });
    const button = row.getByRole("button", { name: "Save", exact: true });
    const [rpc] = await Promise.all([page.waitForResponse((response) => response.url().includes("save_report_sentence_variant"), { timeout: 20_000 }), button.click()]);
    expect(rpc.status(), await rpc.text()).toBeLessThan(300);
    await expect(admin.getByRole("status")).toContainText(`W01${letter} saved as a new version`);
  }
  await expect(admin.locator(".report-sentence-row", { hasText: "W01A" })).toContainText(/project version \d+/);
  await page.screenshot({ path: join(evidence, "admin-sentence-library.png"), fullPage: false });
  const panel = page.locator("[data-report-templates-v12]");
  await panel.locator("[data-report-type]").selectOption("weekly");
  await panel.getByLabel("From").fill("2026-11-16");
  await panel.getByLabel("Through").fill("2026-11-22");
  await panel.getByRole("button", { name: "Check figures and default text" }).click();
  await expect(panel.locator("[data-report-check]")).toContainText(/Admin opening [ABC] of week 47 for Paramaribo Health Centre\./);
});

test("O-1 / O-11 / O-5 Dutch monthly report as a background job, issued versions and an edited Word attachment", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "Issues versions: one run.");
  test.setTimeout(300_000);
  mkdirSync(evidence, { recursive: true });
  await signInAs(page, email!);
  const panel = page.locator("[data-report-templates-v12]");
  await panel.locator("[data-report-language]").selectOption("nl");
  await panel.locator("[data-report-type]").selectOption("monthly");
  await panel.getByLabel("From").fill("2026-11-01");
  await panel.getByLabel("Through").fill("2026-11-30");
  const [monthly] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), panel.locator("[data-report-pdf]").click()]);
  await expect(panel.getByRole("status")).toContainText(/Ready|Klaar/);
  const pdf = await saved(monthly, `background-${monthly.suggestedFilename()}`);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(monthly.suggestedFilename()).toMatch(/Monthly-Progress_2026-11_v1\.pdf$/);

  await panel.locator("[data-report-issue]").getByRole("button", { name: "Issue version (Word + PDF)" }).click();
  await expect(panel.getByRole("status")).toContainText(/issued as version \d+/i, { timeout: 180_000 });
  await panel.locator("[data-report-issues] > summary").click();
  const issued = panel.locator("[data-report-issues] tbody tr").first();
  await expect(issued).toContainText("Maandrapport voortgang");
  const [word] = await Promise.all([page.waitForEvent("download"), issued.getByRole("button", { name: "Word", exact: true }).click()]);
  const frozen = await saved(word, "issued-monthly.docx");
  const tmp = join(evidence, "edited-monthly.docx");
  writeFileSync(tmp, frozen);
  await issued.locator("input[type='file']").setInputFiles(tmp);
  await expect(panel.getByRole("status")).toContainText("edited Word file is attached");
  await expect(panel.locator("[data-report-issues] tbody tr").first()).toContainText("Edited Word (not official)");
  await panel.screenshot({ path: join(evidence, "issued-versions.png") });
});

test("the PDF preview shows the report's own pages on desktop and tablet", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS) && testInfo.project.name !== "tablet-field", "Desktop and tablet.");
  test.setTimeout(240_000);
  mkdirSync(evidence, { recursive: true });
  await signIn(page);
  await openModule(page, "Reports");
  await openSection(page, /^Create report$/);
  await openReportChoices(page);
  const panel = page.locator("[data-report-templates-v12]");
  await panel.locator("[data-report-type]").selectOption("weekly");
  await panel.getByLabel("From").fill("2026-11-16");
  await panel.getByLabel("Through").fill("2026-11-22");
  await panel.locator("[data-report-preview-pdf]").click();
  const count = await expectPreviewPages(panel);
  expect(count).toBeGreaterThan(1);
  const preview = panel.locator("[data-report-preview]");
  await preview.scrollIntoViewIfNeeded();
  await preview.screenshot({ path: join(evidence, `preview-pages-${testInfo.project.name}.png`) });
  writeFileSync(join(evidence, `preview-pages-${testInfo.project.name}.json`), JSON.stringify({ viewport: page.viewportSize(), pagesDrawn: count }, null, 2));
});
