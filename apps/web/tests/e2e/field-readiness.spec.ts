import { openReportChoices, openSection } from "./section-nav";
import { expect, type Page, test } from "@playwright/test";

const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const projectName = process.env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";

test.skip(!email || !password, "CODECO_E2E_EMAIL and CODECO_E2E_PASSWORD are required.");

async function openAuthenticatedWorkspace(page: Page) {
  await page.goto("/supervisie");
  // These assertions use the English interface; Supervisie itself defaults to Dutch.
  await page.evaluate(() => {
    localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-contractor", "yes"); localStorage.setItem("codeco-portal-guide-seen-v1-client", "yes");
    localStorage.setItem("codeco-language-choice", "en");
  });
  await page.reload();
  await page.locator(".access-form, .project-selection-grid").first().waitFor({ state: "visible" });

  const accessForm = page.locator(".access-form");
  if (await accessForm.isVisible().catch(() => false)) {
    await accessForm.locator("input[type='email']").fill(email!);
    await accessForm.locator("input[type='password']").fill(password!);
    await page.getByRole("button", { name: "Sign in securely" }).click();
  }

  const project = page.getByRole("button", { name: new RegExp(projectName) });
  await expect(project).toBeVisible();
  await project.click();

  await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
  await page.waitForTimeout(500);
  const guideClose = page.getByRole("button", { name: "Close guide" });
  if (await guideClose.isVisible().catch(() => false)) await guideClose.click();
}

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
}

async function expectMinimumTarget(page: Page, selector: string, minimum = 44) {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `${selector} must be visible`).not.toBeNull();
  expect(box!.width, `${selector} width`).toBeGreaterThanOrEqual(minimum);
  expect(box!.height, `${selector} height`).toBeGreaterThanOrEqual(minimum);
}

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.title.startsWith("mobile ")) test.skip(testInfo.project.name !== "mobile-field");
  if (testInfo.title.startsWith("desktop ")) test.skip(testInfo.project.name !== "desktop-office");
  await openAuthenticatedWorkspace(page);
});

test("responsive workspace keeps readable register rows without horizontal overflow", async ({ page }, testInfo) => {
  if (testInfo.project.name === "desktop-office") await page.locator(".sidebar").getByRole("button", { name: "Workspace", exact: true }).click();
  else await page.locator(".mobile-bottom-nav").getByRole("button", { name: "Workspace", exact: true }).click();
  const grid = page.locator(".workspace-launcher-grid.client-workspace-grid");
  await expect(grid).toBeVisible();
  const rows = grid.locator(".workspace-launcher-tile.ui-list-row[data-workspace-destination]");
  await expect(rows.first()).toBeVisible();
  const columns = await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length);
  if (testInfo.project.name === "mobile-field") expect(columns).toBe(2);
  else if (testInfo.project.name === "tablet-field") expect(columns).toBe(2);
  else expect(columns).toBe(3);
  await expectMinimumTarget(page, ".workspace-launcher-grid [data-workspace-destination]");
  await expect(rows.first().locator("strong")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  if (testInfo.project.name !== "desktop-office") {
    // On a touch device every tile is recognisably its own button: a visible outline and space to the next one.
    const apart = await grid.evaluate((element) => {
      const tiles = [...element.querySelectorAll<HTMLElement>("[data-workspace-destination]")];
      const [first, beside, below] = [tiles[0], tiles[1], tiles[2]].map((tile) => tile.getBoundingClientRect());
      const outlined = tiles.every((tile) => {
        const style = getComputedStyle(tile);
        return ["Top", "Right", "Bottom", "Left"].every((side) => parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) >= 1)
          && style.borderTopColor !== style.backgroundColor && !/, 0\)$|transparent/.test(style.borderTopColor);
      });
      return { outlined, beside: beside.left - first.right, below: below.top - first.bottom };
    });
    expect(apart.outlined, "every tile has an outline").toBe(true);
    expect(apart.beside).toBeGreaterThanOrEqual(8);
    expect(apart.below).toBeGreaterThanOrEqual(8);
  }
  if (testInfo.project.name === "mobile-field") {
    await page.setViewportSize({ width: 320, height: 844 });
    await expect.poll(() => grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length)).toBe(2);
    expect(await rows.first().locator("strong").evaluate((label) => label.scrollWidth <= label.clientWidth + 1)).toBe(true);
    await expectNoHorizontalOverflow(page);
  }
});

test("mobile navigation exposes reports, management and uncluttered report steps", async ({ page }) => {
  const bottomNav = page.locator(".mobile-bottom-nav");
  await expect(bottomNav).toBeVisible();
  await expect(bottomNav.getByRole("button")).toHaveCount(5);
  await expect(bottomNav).toContainText("Overview");
  await expect(bottomNav).toContainText("Workspace");
  await expect(bottomNav).toContainText("Photo");
  await expect(bottomNav).toContainText("Actions");
  await expect(bottomNav).toContainText("More");

  // On a phone the header keeps only notifications and help; management and sign-out
  // live in "More", where every capability of the desktop sidebar is still reachable.
  await expect(page.locator(".topbar .management-button")).toBeHidden();
  await expectMinimumTarget(page, ".top-actions button[aria-label^='Notifications']");
  await expectMinimumTarget(page, ".field-guide-trigger");
  await expectNoHorizontalOverflow(page);

  const helpBox = await page.locator(".field-guide-trigger").boundingBox();
  const bottomBox = await bottomNav.boundingBox();
  expect(helpBox && bottomBox).toBeTruthy();
  expect(helpBox!.y + helpBox!.height).toBeLessThanOrEqual(bottomBox!.y);

  await bottomNav.getByRole("button", { name: "More", exact: true }).click();
  const moduleMenu = page.getByRole("dialog", { name: "All project modules" });
  await expect(moduleMenu).toBeVisible();
  await expect(moduleMenu.getByRole("button", { name: /Management/ })).toBeVisible();
  await expect(moduleMenu.getByRole("button", { name: /Sign out/ })).toBeVisible();
  await moduleMenu.getByRole("button", { name: /Reports/ }).click();
  await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Report workspace", includeHidden: true }).getByRole("tab", { includeHidden: true })).toHaveText([
    "Day overview",
    "Daily report",
    "Weekly report",
    "Monthly report",
    "Create report",
    "Review & sign",
    "Versions & history",
    "Beyond this app",
  ]);
  // Reports opens on the central day overview: everything recorded today under Workspace.
  await expect(page.locator(".day-overview")).toBeVisible();
  await openSection(page, /^Create report$/);
  // First the short path (period, for whom, download); the other choices are folded.
  await expect(page.locator("[data-report-word]")).toBeVisible();
  await expect(page.locator(".period-report-card")).toBeHidden();
  await openReportChoices(page);
  await expect(page.locator(".period-report-card")).toBeVisible();
  await openSection(page, /^Weekly report$/);
  await expect(page.locator("[data-report-type]")).toHaveValue("weekly");
  await expectNoHorizontalOverflow(page);

  await openSection(page, /Review & sign/);
  await expect(page.locator(".report-next-step")).toContainText(/Current next step|Next:/);
  await expect(page.locator(".workflow-grid")).toBeVisible();
  await expect(page.locator(".period-report-card")).toBeHidden();

  await openSection(page, /Versions & history/);
  await expect(page.locator(".report-history-grid")).toBeVisible();
  await expect(page.locator(".workflow-grid")).toBeHidden();
  await expectNoHorizontalOverflow(page);
});

test("mobile workspace keeps daily work within two taps and action uses the correct form", async ({ page }) => {
  const bottomNav = page.locator(".mobile-bottom-nav");
  await bottomNav.getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Workspace", exact: true })).toBeVisible();
  // Fifteen modules: the client struck the standalone Delays tile (daily delays and the PDR stay).
  await expect(page.locator(".workspace-launcher-grid [data-workspace-destination]")).toHaveCount(15);
  await expect(page.locator('[data-workspace-destination="delays"]')).toHaveCount(0);
  await expect(page.locator('[data-workspace-destination="delay-report"]')).toHaveCount(1);
  await expect(page.locator('[data-workspace-destination="works-ongoing"]')).toBeVisible();
  await expect(page.locator('[data-workspace-destination="works-completed"]')).toBeVisible();
  await expect(page.locator('[data-workspace-destination="agreements-made"]')).toBeVisible();
  await expect(page.locator('[data-workspace-destination="rfi"]')).toHaveCount(0);
  // A tile opens its module with the form ready; the module title is the page heading.
  await page.locator('[data-workspace-destination="issues"]').click();
  await expect(page.locator(".workspace-current-module").getByRole("heading", { name: /Issues/ })).toBeVisible();
  await page.locator(".workspace-back-button").click();

  await bottomNav.getByRole("button", { name: "Actions", exact: true }).click();
  await page.getByRole("button", { name: /^(Add|New) action$/ }).click();
  await expect(page.getByRole("dialog", { name: /Create central action|Centrale actie maken/ })).toBeVisible();
  await expect(page.getByRole("dialog").getByText(/Take photo|Maak foto|Foto maken/)).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test("desktop workspace exposes every client module through a working destination", async ({ page }) => {
  const sidebar = page.locator(".sidebar");
  const openWorkspace = async () => {
    await sidebar.getByRole("button", { name: "Workspace", exact: true }).click();
    await expect(page.locator(".workspace-launcher-grid")).toBeVisible();
  };
  const openTile = async (id: string) => {
    const tile = page.locator(`[data-workspace-destination="${id}"]`);
    await expect(tile).toBeVisible();
    await expect(tile).toBeEnabled();
    await tile.click();
  };
  const returnFromWorkspaceModule = async () => {
    const back = page.locator(".workspace-back-button");
    await expect(back).toBeVisible();
    await back.click();
    await expect(page.locator(".workspace-launcher-grid")).toBeVisible();
  };

  await openWorkspace();
  // Fifteen modules: the client struck the standalone Delays tile (daily delays and the PDR stay).
  await expect(page.locator(".workspace-launcher-grid [data-workspace-destination]")).toHaveCount(15);
  await expect(page.locator('[data-workspace-destination="delays"]')).toHaveCount(0);
  await expect(page.locator('[data-workspace-destination="delay-report"]')).toHaveCount(1);

  const taskDestinations = [
    ["inspections", "Inspections"],
    ["hse", "HSE"],
  ] as const;
  for (const [id, heading] of taskDestinations) {
    await openTile(id);
    await expect(page.locator(".workspace-current-module").getByRole("heading", { name: heading })).toBeVisible();
    await returnFromWorkspaceModule();
  }

  for (const id of ["issues", "ncr"] as const) {
    await openTile(id);
    await expect(page.locator(".workspace-current-module").getByRole("heading", { name: id === "ncr" ? /NCR/ : /Issues/ })).toBeVisible();
    await returnFromWorkspaceModule();
  }

  const registerDestinations = ["materials-delivery", "technical-instructions", "change-order", "agreements-made"] as const;
  for (const id of registerDestinations) {
    await openTile(id);
    await expect(page.locator(".workspace-current-module").getByRole("heading")).not.toBeEmpty();
    await returnFromWorkspaceModule();
  }

  // Deadlines left the tile grid but stayed one tap away among the supporting tools.
  await page.locator(".workspace-support-strip").getByRole("button", { name: /Deadlines/ }).click();
  await expect(page.getByRole("heading", { name: "Actions", exact: true })).toBeVisible();
  await openWorkspace();

  // Reports, Management, Rapid Verify and Project Documents are in the main navigation and are not repeated on the strip (OPUS-F06).
  await expect(page.locator(".workspace-support-strip").getByRole("button", { name: /Rapid Verify|Project Docs|Assets & folders/ })).toHaveCount(0);
  await expect(page.locator(".workspace-support-strip").getByRole("button", { name: "Reports", exact: true })).toHaveCount(0);
  await expect(page.locator(".workspace-support-strip").getByRole("button", { name: /Submissions & management/ })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test("desktop reports show one calm task area at a time and secondary actions are visible", async ({ page }) => {
  await expect(page.locator(".sidebar, .mobile-bottom-nav").filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator(".mobile-bottom-nav")).toBeHidden();
  await page.locator(".sidebar").getByRole("button", { name: "Reports", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();
  await expect(page.locator(".day-overview")).toBeVisible();
  await expect(page.locator(".workflow-grid")).toHaveCount(0);
  await openSection(page, /^Create report$/);
  // First the short path (period, for whom, download); the other choices are folded.
  await expect(page.locator("[data-report-word]")).toBeVisible();
  await expect(page.locator(".period-report-card")).toBeHidden();
  await openReportChoices(page);
  await expect(page.locator(".period-report-card")).toBeVisible();

  await openSection(page, /Review & sign/);
  await expect(page.locator(".period-report-card")).toHaveCount(0);
  await expect(page.locator(".workflow-grid")).toBeVisible();
  await expect(page.locator(".workflow-card.current, .workflow-card.locked, .workflow-card.complete")).toHaveCount(3);

  const secondary = page.locator(".workflow-grid .ui-button--secondary").first();
  const style = await secondary.evaluate((element) => {
    const computed = getComputedStyle(element);
    return { background: computed.backgroundColor, border: computed.borderTopColor };
  });
  expect(style.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(style.border).not.toBe("rgba(0, 0, 0, 0)");

  await openSection(page, /Versions & history/);
  await expect(page.locator(".report-history-grid")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
