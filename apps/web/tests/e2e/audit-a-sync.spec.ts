import { expect, type Page, test } from "@playwright/test";
import { fillIssue, ok, openTile, ownProject, requireFixture, signIn, submitButton } from "./audit-a-helpers";
import { openModule } from "./section-nav";
import { finishSigning } from "./sign-popup";

/** Audit of 23 December 2026, items 2-24: what waits on the device, and photos that are not saved yet. */
requireFixture();

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const photo = { name: "site.png", mimeType: "image/png", buffer: png };
const createFinding = "**/rest/v1/rpc/create_project_finding";

async function submitIssue(page: Page, title: string) {
  await openTile(page, "issues");
  await fillIssue(page, title);
  await submitButton(page).click();
  await finishSigning(page);
}

test("audit 11: a connection that drops after the server saved does not make a second record", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  let sends = 0;
  // The first call reaches the server and only its answer is lost; later calls go through.
  await page.route(createFinding, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sends += 1;
    if (sends > 1) return route.continue();
    await route.fetch();
    await route.abort("connectionfailed");
  });
  await submitIssue(page, "Saved once");
  // The queue is retried by itself, at the latest after a minute.
  await expect.poll(() => sends, { timeout: 100_000 }).toBeGreaterThan(1);
  await expect(page.locator(".storage-state")).not.toContainText("waiting on this device");
  expect(ok(await project.client.from("findings").select("id").eq("project_id", project.id))).toHaveLength(1);
});

test("audit 18: the header counts a record that could not be sent while online", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await page.route(createFinding, (route) => route.abort("connectionfailed"));
  await submitIssue(page, "Still on the device");
  await expect(page.locator(".storage-state.waiting")).toContainText("waiting on this device");
});

test("audit 15: a photo on the Photos form is still there after leaving the screen", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  const form = page.locator("[data-sheet-form='photo']");
  await openTile(page, "photos");
  await form.locator("[data-spec-field='photo_upload'] input[type='file']:not([capture])").setInputFiles(photo);
  await expect(form.locator(".photo-record-thumb")).toHaveCount(1);
  await expect(page.getByText("draft saved on this device")).toBeVisible();
  await openModule(page, "Overview");
  await openTile(page, "photos");
  await expect(form.locator(".photo-record-thumb")).toHaveCount(1);
});

test("audit 17: hiding the unsaved-photo bar does not delete the photo", async ({ page }) => {
  const project = await ownProject();
  await signIn(page, project.name);
  await page.locator("input[type='file'][capture='environment']").first().setInputFiles(photo);
  await expect(page.locator(".toast")).toContainText("Photo added");
  const bar = page.getByText("A photo you took is not saved yet");
  const restart = async () => {
    await openModule(page, "Overview");
    await page.reload();
    // The project is remembered; enterProject would mistake the sidebar's project button for the picker.
    await expect(page.getByRole("region", { name: "Project command center" })).toBeVisible();
  };
  await restart();
  await expect(bar).toBeVisible();
  await page.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(bar).toHaveCount(0);
  await restart();
  await expect(bar).toBeVisible();
});
