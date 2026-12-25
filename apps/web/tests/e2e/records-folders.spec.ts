import { openModule } from "./section-nav";
import { expect, type Page, test } from "@playwright/test";

/**
 * Records & Photos opens on folders: one for every Workspace item, with the same name. A folder lists the
 * submitted records of that item; Photos opens the photo library.
 */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
test.skip(!email || !password, "A fixture account is required.");

async function signIn(page: Page) {
  await page.goto("/supervisie");
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  const form = page.locator(".access-form");
  await form.waitFor({ state: "visible" });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await form.locator("input[type='email']").fill(email!);
  await form.locator("input[type='password']").fill(password!);
  await form.locator("button[type='submit']").click();
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click();
  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
  return new URL(page.url()).searchParams.get("project")!;
}

test("Records & Photos folders carry the Workspace names and open their records", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough for the folder names.");
  test.setTimeout(180_000);
  const project = await signIn(page);

  await openModule(page, "Workspace");
  await expect(page.locator("[data-workspace-destination]").first()).toBeVisible({ timeout: 30_000 });
  const tiles = (await page.locator("[data-workspace-destination] strong").allTextContents()).map((name) => name.trim());
  expect(tiles.length).toBeGreaterThanOrEqual(10);
  const counted = (attribute: string) => page.locator(`[${attribute}]:has(.workspace-launcher-count)`).evaluateAll((items, name) =>
    Object.fromEntries(items.map((item) => [item.getAttribute(name), item.querySelector(".workspace-launcher-count")!.textContent])), attribute);
  const onTiles = await counted("data-workspace-destination");

  // The folders of Records & Photos.
  await page.goto(`/supervisie?project=${project}&nav=records`);
  await expect(page.getByRole("heading", { name: "Records & Photos" })).toBeVisible();
  const folders = page.locator("[data-records-folder]").filter({ hasNot: page.locator("xpath=self::*[@data-records-folder='all' or @data-records-folder='back']") });
  await expect(folders.first()).toBeVisible();
  // Folders without records stand behind one button.
  const showAll = page.locator("[data-records-show-empty]");
  if (await showAll.count()) await showAll.click();
  const names = (await page.locator(".records-folders [data-records-folder] strong").allTextContents()).map((name) => name.trim());
  for (const tile of tiles) expect(names, `folder "${tile}"`).toContain(tile);
  expect(names[0]).toBe("Photos");
  // The same name carries the same number on both screens.
  const inFolders = await counted("data-records-folder");
  for (const id of ["photos", "issues", "hse", "hse-incident", "ncr", "inspections"]) expect(inFolders[id], `count of ${id}`).toBe(onTiles[id]);

  // A folder lists its records, and the way back returns to the folders.
  await page.locator('[data-records-folder="issues"]').click();
  await expect(page.getByRole("heading", { name: "Issues", exact: true })).toBeVisible();
  await expect(page.locator("[data-archive-source]")).toBeVisible();
  await page.locator('[data-records-folder="back"]').click();
  await expect(page.locator('[data-records-folder="issues"]')).toBeVisible();

  // Photos opens the photo library.
  await page.locator('[data-records-folder="photos"]').click();
  await expect(page.getByRole("heading", { name: "Project photos" })).toBeVisible();
});

test("Back from an opened record shows the same list, in Records & Photos and in the Workspace search", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "One viewport is enough for the way back.");
  test.setTimeout(180_000);
  const project = await signIn(page);
  const closeRecord = async () => {
    const dialog = page.getByRole("dialog");
    await dialog.first().waitFor({ state: "visible", timeout: 15_000 }).catch(() => undefined);
    if (await dialog.count()) await dialog.first().getByRole("button", { name: "Close" }).first().click();
    await expect(dialog).toHaveCount(0);
  };

  // Records & Photos: folder and search word.
  await page.goto(`/supervisie?project=${project}&nav=records`);
  await page.locator('[data-records-folder="issues"]').click();
  const archive = page.locator(".records-archive");
  const row = archive.locator(".portal-list button").first();
  await expect(row).toBeVisible({ timeout: 30_000 });
  const code = (await row.locator(".ui-list-row__code").textContent())!.split(" · ")[0].trim();
  await archive.getByRole("textbox", { name: "Search records" }).fill(code);
  await expect(archive.locator("[data-archive-source='server']")).toBeVisible({ timeout: 30_000 });
  await expect(row).toContainText(code);
  await row.click();
  await expect(archive).toHaveCount(0);
  await closeRecord();
  await page.locator(".workspace-back-button").click();
  await expect(page.getByRole("heading", { name: "Issues", exact: true })).toBeVisible();
  await expect(archive.getByRole("textbox", { name: "Search records" })).toHaveValue(code);
  await expect(row).toContainText(code);

  // Workspace: the search stays while one of its results is open.
  await page.goto(`/supervisie?project=${project}&nav=project`);
  const search = page.locator(".workspace-launcher-search input").first();
  await search.fill(code);
  const result = page.locator(".workspace-code-group > button").filter({ hasText: code }).first();
  await result.click();
  await expect(page.locator(".workspace-current-module")).toBeVisible();
  await closeRecord();
  await page.locator(".workspace-back-button").click();
  await expect(search).toHaveValue(code);
  await expect(result).toBeVisible();
});

test("On a phone no Dutch tile name breaks inside a word", async ({ page }, testInfo) => {
  test.skip((testInfo.project.name !== "desktop-office" && !process.env.CODECO_E2E_ALL_VIEWPORTS), "The test sets its own phone widths.");
  test.setTimeout(120_000);
  const project = await signIn(page);
  await page.evaluate(() => localStorage.setItem("codeco-language-choice", "nl"));
  for (const nav of ["project", "records"]) {
    await page.goto(`/supervisie?project=${project}&nav=${nav}`);
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      const names = page.locator(".workspace-launcher-tile > strong");
      await expect(names.filter({ hasText: "Materiaallevering" })).toBeVisible({ timeout: 30_000 });
      const broken = await names.evaluateAll((items) => items.flatMap((item) => {
        const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        const found: string[] = [];
        while (walker.nextNode()) {
          for (const word of walker.currentNode.textContent!.matchAll(/[^\s/\u00AD-]+/g)) {
            // Letter by letter, and the last box of each: the hyphen drawn at a soft hyphen counts as a box of the next letter.
            const lines = new Set(Array.from(word[0], (_, letter) => {
              const range = document.createRange();
              range.setStart(walker.currentNode, word.index + letter);
              range.setEnd(walker.currentNode, word.index + letter + 1);
              return Math.round([...range.getClientRects()].at(-1)?.top ?? 0);
            }));
            if (lines.size > 1) found.push(word[0]);
          }
        }
        return found;
      }));
      expect(broken, `${nav} at ${width} px`).toEqual([]);
    }
  }
});
