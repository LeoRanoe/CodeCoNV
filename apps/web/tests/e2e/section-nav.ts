import type { Locator, Page } from "@playwright/test";

/**
 * Opens a section of the current screen whichever way it is shown: a tab that is in view
 * (segmented control, underlined bar) or one inside the section menu that a phone, or a
 * section list that is too long for one line, opens from a single bar.
 */
export async function openSection(page: Page, name: string | RegExp) {
  const visibleTab = page.getByRole("tab", { name }).filter({ visible: true });
  const more = page.locator(".section-nav-more[aria-expanded='false']").filter({ visible: true });
  // A screen that is still loading has neither yet: wait for the tab in view or the menu bar that holds it.
  await visibleTab.or(page.locator(".section-nav--menu .section-nav__trigger").filter({ visible: true })).or(more).first().waitFor();
  // On a wide screen the tabs used less often stand behind "More".
  if (!(await visibleTab.count()) && (await more.count())) await more.first().click();
  if (await visibleTab.count()) {
    await visibleTab.first().click();
    return;
  }
  const menu: Locator = page.locator(".section-nav--menu").filter({ has: page.getByRole("tab", { name, includeHidden: true }) });
  await menu.first().locator(".section-nav__trigger").click();
  await menu.first().getByRole("tab", { name }).click();
}

/**
 * A module opens with its entry form, and the saved records then fold shut under one bar
 * ("Saved records"). Opens that bar when it is shut; does nothing when no form is open.
 */
export async function openSavedRecords(page: Page) {
  const fold = page.locator("details.saved-records-fold").first();
  // The module may still be loading; give the bar a moment to appear before deciding.
  await fold.waitFor({ state: "attached", timeout: 15_000 }).catch(() => undefined);
  // The form, and the fold with it, can close just after it was counted (a save that comes back): look again then.
  for (let attempt = 0; ; attempt += 1) {
    if (!(await fold.count())) return;
    if (await fold.evaluate((element) => (element as HTMLDetailsElement).open).catch(() => false)) return;
    try {
      await fold.locator("summary").click({ timeout: 10_000 });
      return;
    } catch (error) {
      if (attempt >= 2) throw error;
    }
  }
}

/**
 * Opens a main module whichever navigation the viewport has: the desktop sidebar, the phone and tablet bottom bar, or
 * the bottom bar's "More" sheet.
 */
export async function openModule(page: Page, module: string) {
  const sidebar = page.locator(".sidebar").getByRole("button", { name: module, exact: true });
  // Above 1024px (system.css) the sidebar is the navigation; right after a reload it may not be drawn yet, so wait for it.
  if ((page.viewportSize()?.width ?? 1280) > 1024) return sidebar.click();
  const nav = page.locator(".mobile-bottom-nav");
  // A form open on a phone or tablet hides the bottom bar; its back button names the module it returns to.
  if (!(await nav.isVisible().catch(() => false))) {
    const back = page.locator("main").getByRole("button", { name: module, exact: true }).first();
    if (await back.isVisible().catch(() => false)) return back.click();
    const leave = page.getByRole("button", { name: "Leave this screen" }).first();
    if (await leave.isVisible().catch(() => false)) await leave.click();
    await nav.waitFor({ state: "visible" });
  }
  const bottom = nav.getByRole("button", { name: module, exact: true });
  if (await bottom.count()) return bottom.click();
  await nav.getByRole("button", { name: /^(More|Meer)$/ }).click();
  await page.locator(".mobile-module-sheet").getByRole("button", { name: new RegExp(module) }).first().click();
}

/** Create report shows the period, for whom and the download; every other choice is folded. This opens the folds. */
export async function openReportChoices(page: Page) {
  const folds = page.locator("[data-report-fold]");
  await folds.first().waitFor();
  for (const fold of await folds.all()) {
    if (await fold.getAttribute("open") === null) await fold.locator("xpath=./summary").click();
  }
}
