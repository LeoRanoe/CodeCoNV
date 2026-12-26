import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

/** My projects: the administrator renames, archives, deletes and restores a project, and starts a fresh one with the same code. */
const email = process.env.CODECO_E2E_EMAIL;
const password = process.env.CODECO_E2E_PASSWORD;
const url = process.env.CODECO_E2E_SUPABASE_URL;
const key = process.env.CODECO_E2E_PUBLISHABLE_KEY;

test.skip(!email || !password || !url || !key, "The fixture account and the local Supabase keys are required.");

test("a project is renamed, archived, deleted and restored, and its code can be used again", async ({ page }, testInfo) => {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  expect((await client.auth.signInWithPassword({ email: email!, password: password! })).error).toBeNull();
  const organization = await client.from("organizations").select("id").limit(1).single();
  const stamp = `${Date.now().toString(36).slice(-5)}${testInfo.parallelIndex}`.toUpperCase();
  const code = `WEG-${stamp}`;
  const create = async (name: string) => {
    const result = await client.rpc("create_project_workspace", {
      p_organization_id: organization.data!.id, p_code: code, p_name: name, p_location: "Paramaribo", p_client_name: "Client",
      p_building_code: "B1", p_building_name: "Building 1", p_contractor_name: "Contractor",
    });
    expect(result.error).toBeNull();
    return result.data as { project_id: string; created: boolean };
  };
  const old = await create(`Practice ${stamp}`);
  const name = `Practice renamed ${stamp}`;

  await page.goto("/supervisie");
  await page.evaluate(() => { localStorage.setItem("codeco-field-guide-seen-v3", "yes"); localStorage.setItem("codeco-language-choice", "en"); });
  await page.reload();
  const form = page.locator("form").first();
  await form.locator("input[type='email']").fill(email!);
  await form.locator("input[type='password']").fill(password!);
  await form.locator("button[type='submit']").click();

  const card = (project: string) => page.locator(".project-selection-card", { hasText: project });
  const manage = async (project: string, action: string) => {
    const menu = page.getByRole("group", { name: `Manage ${project}` });
    await menu.locator(".more-actions-trigger").click();
    await menu.getByRole("button", { name: action, exact: true }).click();
  };
  const putAway = page.locator(".put-away-projects");
  const restore = async (project: string) => {
    if (!(await putAway.evaluate((element) => (element as HTMLDetailsElement).open))) await putAway.locator("summary").click();
    await putAway.getByRole("button", { name: `Restore ${project}` }).click();
  };

  await manage(`Practice ${stamp}`, "Rename");
  await page.getByRole("dialog").locator("input").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(card(name)).toBeVisible();

  await manage(name, "Archive");
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive" }).click();
  await expect(card(name)).toHaveCount(0);
  await restore(name);
  await expect(card(name)).toBeVisible();

  // A wrong name deletes nothing.
  await manage(name, "Delete");
  await page.getByRole("dialog").locator("input").fill("Something else");
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page.locator(".context-heading [role='status']")).toContainText("The typed name is not the name of this project");
  await expect(card(name)).toBeVisible();
  await manage(name, "Delete");
  await page.getByRole("dialog").locator("input").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(card(name)).toHaveCount(0);

  const fresh = await create(`Fresh start ${stamp}`);
  expect(fresh.created).toBe(true);
  expect(fresh.project_id).not.toBe(old.project_id);
  await restore(name);
  await expect(card(name)).toContainText(`${code}-2`);

  // Out of the list again for the other tests.
  for (const [id, typed] of [[old.project_id, name], [fresh.project_id, `Fresh start ${stamp}`]] as const) {
    expect((await client.rpc("delete_project", { p_project_id: id, p_confirm_name: typed })).error).toBeNull();
  }
});
