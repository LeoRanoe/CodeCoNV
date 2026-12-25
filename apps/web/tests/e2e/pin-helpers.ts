import { type APIRequestContext, expect, type Page } from "@playwright/test";
import type { OwnProject } from "./audit-a-helpers";

/** A portal account of one organisation in the test's own project, made the way an administrator makes it. */
export async function makePinAccount(request: APIRequestContext, project: OwnProject, partyId: string, roleCode: string, loginName: string, pin: string) {
  const session = (await project.client.auth.getSession()).data.session!;
  const made = await request.post("/api/admin/pin-accounts", {
    headers: { authorization: `Bearer ${session.access_token}` },
    data: { organizationId: project.organizationId, projectId: project.id, partyId, roleCode, loginName, pin },
  });
  expect(made.ok(), await made.text()).toBe(true);
}

/** Signs in with a name and a PIN; an account with one project lands in its portal by itself. */
export async function signInWithPin(page: Page, name: string, pin: string) {
  await page.addInitScript(() => {
    localStorage.setItem("codeco-language-choice", "en"); localStorage.setItem("codeco-field-guide-seen-v3", "yes");
    for (const side of ["contractor", "client"]) localStorage.setItem(`codeco-portal-guide-seen-v1-${side}`, "yes");
  });
  await page.goto("/supervisie");
  await page.getByRole("tab", { name: "With PIN" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("PIN", { exact: true }).fill(pin);
  await page.locator(".access-form button[type='submit']").click();
  await expect(page.locator(".portal-shell")).toBeVisible({ timeout: 60_000 });
}
