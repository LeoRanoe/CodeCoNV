import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

/**
 * The client approved the layout of the forms: the same sections, fields, buttons and signature boxes, in the
 * same order and beside the same neighbours. form-layout.json is that approved state (commit e09e67f, laptop,
 * tablet and phone). A difference means the change is wrong; only the owner approves a new layout, and then
 * RECORD_LAYOUT=1 with --workers=1 writes the file again. The approved state is of a project with a drawing: on an
 * empty database run v5-location-block first, which registers one.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
if (process.env.CODECO_E2E_REQUIRED === "1" && !(email && password)) throw new Error("The form layout check needs a fixture account.");
test.skip(!email || !password, "A fixture account is required (tests/e2e/seed-local-fixtures.mjs).");

const file = join(process.cwd(), "tests", "e2e", "form-layout.json");
const viewports = [["phone", 390, 844], ["tablet", 820, 1180], ["laptop", 1366, 768]] as const;
const tiles = [
  "Photos", "Works ongoing", "Works completed", "Workforce", "Project Delay Report", "Issues", "HSE", "Materials delivery",
  "Inspections", "Technical instructions", "Change order", "NCR", "Lessons Learned", "HSE incident", "Agreements Made",
] as const;

/** One line per part of the form: its row, its place in that row, what it is and its name. */
const outline = (page: Page) => page.evaluate(() => {
  const clean = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").replace(/\d+/g, "#").trim().slice(0, 60);
  const scope = document.querySelector("main .record-form-shell, main .operation-form, main form") ?? document.querySelector("main")!;
  const parts = Array.from(scope.querySelectorAll<HTMLElement>("h2, h3, input:not([type=hidden]):not([type=file]), select, textarea, button, .signature-field")).flatMap((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (rect.width < 2 || rect.height < 2 || style.visibility === "hidden" || element.closest(".record-list, .drawing-canvas-surface")) return [];
    const tag = element.tagName.toLowerCase();
    const caption = element.closest(".form-field, label, fieldset");
    const own = caption?.querySelector(":scope > span, :scope > label, :scope > legend")?.textContent;
    const isField = ["input", "select", "textarea"].includes(tag);
    const name = clean(element.getAttribute("aria-label") ?? (isField ? own ?? caption?.textContent : element.textContent));
    const kind = isField ? `${tag}${tag === "input" ? `:${element.getAttribute("type") ?? "text"}` : ""}` : element.matches(".signature-field") ? "signature" : tag;
    // The bar at the foot stays in view, so what it happens to float over is not its neighbour: it is listed by itself.
    let bar = false;
    for (let parent: HTMLElement | null = element; parent && parent !== scope; parent = parent.parentElement) bar ||= ["sticky", "fixed"].includes(getComputedStyle(parent).position);
    return [{ bar, top: rect.top + scrollY, bottom: rect.bottom + scrollY, left: rect.left, line: `${kind} ${kind === "signature" ? "" : name}`.trim() }];
  });
  // Parts whose middles lie within half of the smaller height of each other stand in one row (one pixel to spare: the microphone in a text box lies on that line).
  const rows: Array<typeof parts> = [];
  for (const part of parts.sort((a, b) => a.top - b.top || a.left - b.left)) {
    const row = rows.find(([first]) => first.bar === part.bar && Math.abs(first.top + first.bottom - part.top - part.bottom) < Math.min(first.bottom - first.top, part.bottom - part.top) + 2);
    if (row) row.push(part); else rows.push([part]);
  }
  return [...rows.filter(([first]) => !first.bar), ...rows.filter(([first]) => first.bar)].flatMap((row) => row.sort((a, b) => a.left - b.left).map((part, index) => `${part.bar ? "bar: " : ""}${index ? "  beside " : ""}${part.line}`));
});

test.describe.configure({ mode: "parallel" });
for (const [size, width, height] of viewports) test(`every form keeps the layout the client approved on a ${size}`, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-office", "This check sets the three sizes itself.");
  test.setTimeout(900_000);
  // A part that does not appear is reported within half a minute instead of at the end of the test.
  page.setDefaultTimeout(30_000);
  await page.goto("/supervisie");
  await page.evaluate(() => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en"); });
  await page.reload();
  await page.locator(".access-form").waitFor();
  await page.locator(".access-form input[type='email']").fill(email!);
  await page.locator(".access-form input[type='password']").fill(password!);
  await page.locator(".access-form button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
  await page.locator(".sidebar").getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(page).toHaveURL(/nav=/);
  const workspace = new URL(page.url()).search;

  const found: Record<string, string[]> = {};
  await page.setViewportSize({ width, height });
  for (const tile of tiles) {
    await page.goto(`/supervisie${workspace}`, { waitUntil: "domcontentloaded" });
    await page.locator("main").getByRole("button", { name: new RegExp(`^(\\d+\\s*)?${tile}`) }).first().click();
    await expect(page.locator(".workspace-launcher-grid")).toHaveCount(0);
    // Lists and defaults arrive after the form: wait until two looks are the same.
    let lines = await outline(page);
    for (let look = 0; look < 12; look += 1) {
      await page.waitForTimeout(500);
      const next = await outline(page);
      if (look > 1 && next.length > 5 && next.join() === lines.join()) break;
      lines = next;
    }
    found[`${tile} · ${size}`] = lines;
  }
  const approved = JSON.parse(await readFile(file, "utf8").catch(() => "{}")) as Record<string, string[]>;
  if (process.env.RECORD_LAYOUT === "1") { await writeFile(file, `${JSON.stringify({ ...approved, ...found }, null, 1)}\n`); return; }
  for (const [form, lines] of Object.entries(found)) expect.soft(lines, form).toEqual(approved[form]);
});
