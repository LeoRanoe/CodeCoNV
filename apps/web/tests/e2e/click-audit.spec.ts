import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Dialog, type Page, test as base, expect } from "@playwright/test";

/**
 * Presses every button of every screen, and every button of the dialogs and tabs behind them, for every role. It notes
 * what a user would call broken: an error in the page, a refused request, a button that does nothing, a button that
 * cannot be pressed and text such as "undefined". Findings: test-results/click-audit/<role>-<screen>.json.
 * Each worker signs in once and the screens run side by side. ONLY="Reports,Actions" narrows it. Local fixture stack only.
 */
const env = process.env;
const projectName = env.CODECO_E2E_PROJECT ?? "Paramaribo Field Readiness Demo";
const accounts = {
  supervisor: [env.CODECO_E2E_EMAIL, env.CODECO_E2E_PASSWORD],
  contractor: [env.CODECO_E2E_CONTRACTOR_EMAIL, env.CODECO_E2E_CONTRACTOR_PASSWORD],
  client: [env.CODECO_E2E_CLIENT_EMAIL, env.CODECO_E2E_CLIENT_PASSWORD],
  clientPortal: [env.CODECO_E2E_CLIENT_PORTAL_EMAIL, env.CODECO_E2E_CLIENT_PORTAL_PASSWORD],
} as const;
type Role = keyof typeof accounts;
if (env.CODECO_E2E_REQUIRED === "1" && Object.values(accounts).some(([email]) => !email)) throw new Error("The click audit needs the accounts of every role.");
const local = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.CODECO_E2E_BASE_URL ?? "http://127.0.0.1:3000");

const modules = ["Overview", "Workspace", "Actions", "Rapid Verify", "Project Documents", "Records & Photos", "Reports", "Contractor Portal", "Client Portal", "Management"];
const tiles = [
  "Photos", "Works ongoing", "Works completed", "Workforce", "Project Delay Report", "Issues", "HSE", "Materials delivery", "Inspections",
  "Technical instructions", "Change order", "NCR", "Lessons Learned", "HSE incident", "Agreements Made", "Drawings & pins", "Calculator & notes",
];
/** Ends the session, or takes the shared fixture away from the other screens. */
const leaveAlone = /sign out|log out|deactivate|block (user|access)|revoke|withdraw access|restore|archive project|delete project/i;
const budget = Number(env.CLICK_BUDGET ?? 70_000);
const maximumDepth = 2;

const test = base.extend<object, { session: (role: Role) => Promise<{ page: Page; project: string }> }>({
  session: [async ({ browser }, provide) => {
    const open = new Map<Role, { page: Page; project: string }>();
    await provide(async (role) => {
      const known = open.get(role);
      if (known) return known;
      const context = await browser.newContext({ baseURL: env.CODECO_E2E_BASE_URL ?? "http://127.0.0.1:3000", viewport: { width: 1366, height: 768 }, locale: "en-US", timezoneId: "America/Paramaribo", acceptDownloads: true });
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      await page.addInitScript(() => { if (location.protocol === "about:") return;
        for (const [key, value] of [["codeco-field-guide-seen-v3", "yes"], ["codeco-portal-guide-seen-v1-contractor", "yes"], ["codeco-portal-guide-seen-v1-client", "yes"], ["codeco-language-choice", "en"]]) localStorage.setItem(key, value);
        const audit = window as unknown as { __changes: number };
        audit.__changes = 0;
        new MutationObserver((records) => { audit.__changes += records.filter((record) => !(record.target as Element).closest?.("nextjs-portal")).length; })
          .observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "open", "value", "aria-expanded", "aria-selected", "aria-pressed", "aria-sort", "hidden", "disabled", "style"] });
      });
      await page.goto("/supervisie");
      const [email, password] = accounts[role];
      await page.locator(".access-form input[type='email']").fill(email!);
      await page.locator(".access-form input[type='password']").fill(password!);
      await page.locator(".access-form button[type='submit']").click();
      await page.getByRole("button", { name: new RegExp(projectName) }).or(page.locator(".portal-shell")).first().waitFor();
      const choice = page.getByRole("button", { name: new RegExp(projectName) }).first();
      if (await choice.isVisible()) await choice.click();
      await page.getByRole("region", { name: "Project command center" }).or(page.locator(".portal-shell")).first().waitFor();
      await page.waitForURL(/project=/, { timeout: 5_000 }).catch(() => undefined);
      const session = { page, project: new URL(page.url()).searchParams.get("project") ?? "" };
      open.set(role, session);
      return session;
    });
    for (const { page } of open.values()) await page.context().close();
  }, { scope: "worker" }],
});
test.skip(!accounts.supervisor[0] || !local, "Runs only against the local fixture stack.");
test.describe.configure({ mode: "parallel" });

/** Everything that can be pressed now, by a name that survives a redraw. An open dialog hides what is behind it. */
const controls = (page: Page, scope: string) => page.evaluate((selector) => {
  const visible = (element: HTMLElement) => { const box = element.getBoundingClientRect(); return box.width > 1 && box.height > 1 && element.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true }) && !element.closest("[inert], nextjs-portal"); };
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>("[role=dialog], dialog[open]")).filter(visible);
  const roots = dialogs.length ? [dialogs[dialogs.length - 1]] : Array.from(document.querySelectorAll<HTMLElement>(selector));
  const seen = new Map<string, number>();
  document.querySelectorAll("[data-audit]").forEach((element) => element.removeAttribute("data-audit"));
  // Kept in the page for a screen reader, but nobody can see it or press it with a mouse.
  const folded = (element: HTMLElement) => { for (let at: HTMLElement | null = element; at; at = at.parentElement) if (getComputedStyle(at).clip === "rect(0px, 0px, 0px, 0px)") return true; return false; };
  const all = [...new Set(roots.flatMap((root) => Array.from(root.querySelectorAll<HTMLElement>("button, a[href], summary, [role=tab], [role=button], [role=menuitem]"))))].filter((element) => visible(element) && !(element as HTMLButtonElement).disabled && element.getAttribute("aria-disabled") !== "true");
  const list = all.filter((element) => !folded(element));
  const unseen = all.filter(folded).map((element) => (element.getAttribute("aria-label") || element.textContent || "").replace(/\s+/g, " ").trim());
  return { dialog: dialogs.length, unseen, keys: list.map((element) => {
    const name = (element.getAttribute("aria-label") || element.innerText || element.title || element.className.toString()).replace(/\s+/g, " ").replace(/\d+/g, "#").trim().slice(0, 70);
    const count = (seen.get(name) ?? 0) + 1; seen.set(name, count);
    const key = `${name}${count > 1 ? ` (${count})` : ""}`;
    element.setAttribute("data-audit", key);
    return { key, copy: count, current: element.matches(".active, .is-chosen, [aria-selected=true], [aria-current], [aria-pressed=true]") };
  }) };
}, scope);

/** What a press can change without a request: the page, the value of a field, the focus, the scroll position. */
const footprint = (page: Page) => page.evaluate(() => [
  (window as unknown as { __changes: number }).__changes, Math.round(window.scrollY), document.activeElement?.id ?? "",
  ...Array.from(document.querySelectorAll<HTMLInputElement>("input, select, textarea")).map((field) => `${field.value}${field.checked ? "✓" : ""}`),
].join("|"));

/** Quiet for a moment, or a second and a half at most. */
const settle = async (page: Page) => {
  let last = -1;
  for (let look = 0; look < 12; look += 1) {
    const now = await page.evaluate(() => (window as unknown as { __changes: number }).__changes).catch(() => -2);
    if (now === last && now >= 0) return;
    last = now;
    await page.waitForTimeout(130);
  }
};

async function audit(page: Page, name: string, scope: string, open: () => Promise<void>) {
  const findings: Array<{ kind: string; path: string; detail: string }> = [];
  const messages: Array<[string, string]> = [];
  const events = { count: 0 };
  const listen = {
    console: (message: { type: () => string; text: () => string }) => { if (message.type() === "error" && !/Failed to load resource/.test(message.text())) messages.push(["console", message.text().slice(0, 300)]); },
    pageerror: (error: Error) => messages.push(["crash", String(error).slice(0, 300)]),
    response: (response: { status: () => number; url: () => string; request: () => { method: () => string } }) => { if (response.status() >= 400) messages.push([`http ${response.status()}`, `${response.request().method()} ${response.url().replace(/\?.*$/, "").replace(/^https?:\/\/[^/]+/, "").slice(0, 160)}`]); },
    seen: () => { events.count += 1; },
  };
  page.on("console", listen.console); page.on("pageerror", listen.pageerror); page.on("response", listen.response);
  page.on("request", listen.seen); page.on("popup", listen.seen); page.on("filechooser", listen.seen); page.on("download", listen.seen);
  // A question from the browser itself ("Are you sure?") is an answer to the press. It is always declined.
  const question = (dialog: Dialog) => { events.count += 1; void dialog.dismiss().catch(() => undefined); };
  page.on("dialog", question);
  const popup = (extra: Page) => { void extra.close().catch(() => undefined); };
  page.on("popup", popup);
  const collect = async (path: string) => {
    for (const [kind, detail] of messages.splice(0)) {
      // Only on this computer: without the Word-to-PDF service the server answers 503 and the screen says so.
      if (!env.REPORT_CONVERTER_URL && kind === "http 503" && detail === "POST /api/reports/v12") { left.push(`${path} (PDF needs REPORT_CONVERTER_URL)`); continue; }
      // The PDF library first tries its built-in copy the quick way, which the security policy refuses, then makes the file.
      if (kind === "console" && /data:application\/octet-stream;base64,AGFzbQ/.test(detail)) continue;
      findings.push({ kind, path, detail });
    }
    const wrong = await page.evaluate(() => (document.body.innerText.match(/.{0,40}(\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|This page could not|Something went wrong|Application error).{0,60}/) ?? [""])[0]).catch(() => "");
    if (wrong) findings.push({ kind: "wrong text", path, detail: wrong.replace(/\s+/g, " ") });
  };

  const started = Date.now();
  /** An open menu lies over the page, and its button would shut it on the way back in. */
  const shutMenus = async () => { if (await page.locator("main [aria-expanded='true'][aria-haspopup]").count()) { await page.keyboard.press("Escape"); await settle(page); } };
  const restore = async (path: string[], fresh = false): Promise<Awaited<ReturnType<typeof controls>>> => {
    // A menu carries the name of the chosen section, so after one choice its old name is only back after a new load.
    if (fresh) await page.goto("about:blank");
    await shutMenus(); await open(); await settle(page);
    let state = await controls(page, scope);
    for (const step of path) {
      if (!fresh && !state.keys.some((item) => item.key === step)) return restore(path, true);
      await page.locator(`[data-audit=${JSON.stringify(step)}]`).first().click({ timeout: 2_500 });
      await settle(page);
      state = await controls(page, scope);
    }
    return state;
  };
  const queue: string[][] = [];
  const known = new Set<string>();
  const pressed: string[] = [];
  const left: string[] = [];
  const add = (path: string[], keys: Array<{ key: string; copy: number }>) => {
    for (const { key, copy } of keys) {
      // Two of a kind show whether a list works; the tenth row shows nothing new.
      if (known.has(key) || copy > 2) continue;
      known.add(key);
      if (leaveAlone.test(key)) { left.push(key); continue; }
      queue.push([...path, key]);
    }
  };
  // The approved laptop layout folds these two away; showing them waits for the owner (january-progress.md).
  const waitsForOwner = /^(Photo library|Discard draft)$/;
  const reportUnseen = (path: string, names: string[]) => {
    for (const name of names) {
      if (known.has(`unseen ${name}`)) continue;
      known.add(`unseen ${name}`);
      if (waitsForOwner.test(name)) left.push(`${name} (not visible, waits for the owner)`);
      else findings.push({ kind: "not visible", path: `${path} › ${name}`, detail: "The keyboard reaches it, a mouse does not" });
    }
  };
  let state = await restore([]);
  // An empty screen is a finding or a slow computer, never a pass.
  for (let look = 0; look < 6 && !state.keys.length; look += 1) { await page.waitForTimeout(1_000); state = await controls(page, scope); }
  if (!state.keys.length) findings.push({ kind: "nothing to press", path: "(open)", detail: page.url() });
  await collect("(open)");
  reportUnseen("(open)", state.unseen);
  add([], state.keys);
  while (queue.length && Date.now() - started < budget) {
    const path = queue.shift()!;
    const parent = path.slice(0, -1);
    const key = path[path.length - 1];
    const label = path.join(" › ");
    try {
      // Whatever is on the screen is used as it stands. Only a button that is no longer there costs a way back.
      if (!state.keys.some((item) => item.key === key) && state.dialog) { await page.keyboard.press("Escape"); await settle(page); state = await controls(page, scope); }
      if (!state.keys.some((item) => item.key === key)) state = await restore(parent);
      if (!state.keys.some((item) => item.key === key)) state = await restore(parent, true);
      const target = state.keys.find((item) => item.key === key);
      if (!target) { left.push(`${label} (no longer there)`); continue; }
      messages.length = 0;
      const before = { url: page.url(), changes: await footprint(page), events: events.count, dialog: state.dialog, keys: state.keys.map((item) => item.key).join("|") };
      const element = page.locator(`[data-audit=${JSON.stringify(key)}]`).first();
      await element.click({ timeout: 2_000 }).catch(async (error) => {
        // Something that was opened a moment ago may lie on top: put the screen back and press once more.
        state = await restore(parent, true);
        if (!state.keys.some((item) => item.key === key)) throw error;
        await element.click({ timeout: 2_000 }).catch(async (covered) => {
          // Under an open menu, as for anyone: close the menu first.
          if (!(await page.locator("main [aria-expanded='true'][aria-haspopup]").count())) throw covered;
          await shutMenus();
          await element.click({ timeout: 2_000 });
        });
      });
      pressed.push(label);
      await settle(page);
      // The app's own question ("Are you sure?") is an answer to the press as well. It is always declined.
      if (await page.locator(".ask-dialog").count()) { events.count += 1; await page.keyboard.press("Escape"); await settle(page); }
      await collect(label);
      const changes = await footprint(page);
      if (page.url() === before.url && changes === before.changes && events.count === before.events && !target.current) findings.push({ kind: "does nothing", path: label, detail: "" });
      state = await controls(page, scope);
      reportUnseen(label, state.unseen);
      const same = state.dialog === before.dialog && page.url() === before.url && state.keys.map((item) => item.key).join("|") === before.keys;
      if (!same) {
        // Another screen has its own walk; a dialog or a tab of this one is looked into.
        const here = new URL(page.url()).searchParams.get("nav") === new URL(before.url).searchParams.get("nav");
        if (here && path.length < maximumDepth) add(path, state.keys);
      }
    } catch (error) {
      findings.push({ kind: "cannot be pressed", path: label, detail: String(error).replace(/\u001b\[\d+m/g, "").split("\n").filter((line) => /intercepts|not visible|outside|Timeout/.test(line)).slice(0, 2).join(" ").trim().slice(0, 260) });
      messages.length = 0; state = await controls(page, scope).catch(() => ({ dialog: 0, unseen: [], keys: [] }));
    }
  }
  page.off("dialog", question);
  for (const [event, handler] of [["console", listen.console], ["pageerror", listen.pageerror], ["response", listen.response], ["request", listen.seen], ["popup", listen.seen], ["filechooser", listen.seen], ["download", listen.seen], ["popup", popup]] as const) page.off(event as "request", handler as () => void);
  const directory = join(process.cwd(), "test-results", "click-audit");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, `${name.replace(/[^a-z0-9]+/gi, "-")}.json`), JSON.stringify({ name, seconds: Math.round((Date.now() - started) / 1000), pressed, notPressed: queue.map((path) => path.join(" › ")), leftAlone: left, findings }, null, 1));
  return findings;
}

/** The records of a screen arrive after the screen. */
const loaded = async (page: Page) => {
  await page.waitForLoadState("networkidle", { timeout: 3_000 }).catch(() => undefined);
  await page.waitForFunction(() => !/(Loading|Laden)[^.]{0,40}…/.test(document.querySelector("main")?.textContent ?? "") && (document.querySelector("main")?.textContent?.length ?? 0) > 80, null, { timeout: 5_000 }).catch(() => undefined);
};
const wanted = (name: string) => !env.ONLY || env.ONLY.split(",").some((part) => name.includes(part));
const report = (findings: Awaited<ReturnType<typeof audit>>) => expect(findings.map(({ kind, path, detail }) => `${kind} | ${path} | ${detail}`)).toEqual([]);
const goTo = async (page: Page, project: string, module: string) => {
  // The menu is quicker than loading the app again; a dialog in the way or another page needs the load.
  const quick = page.locator(".sidebar").getByRole("button", { name: module, exact: true });
  if (!(await page.locator("[role=dialog]").count()) && page.url().includes("/supervisie?") && await quick.click({ timeout: 1_000 }).then(() => true, () => false)) {
    await loaded(page);
    if (await quick.getAttribute("class").then((value) => /active/.test(value ?? ""), () => false)) return;
  }
  await page.goto(`/supervisie${project ? `?project=${project}` : ""}`, { waitUntil: "domcontentloaded" });
  const button = page.locator(".sidebar").getByRole("button", { name: module, exact: true });
  await button.click();
  await expect(button).toHaveClass(/active/);
  await loaded(page);
};

for (const screen of modules) if (wanted(`supervisor ${screen}`)) test(`supervisor · ${screen}`, async ({ session }) => {
  test.setTimeout(budget + 60_000);
  const { page, project } = await session("supervisor");
  report(await audit(page, `supervisor ${screen}`, "main", () => goTo(page, project, screen)));
});
for (const tile of tiles) if (wanted(`supervisor tile ${tile}`)) test(`supervisor · tile ${tile}`, async ({ session }) => {
  test.setTimeout(budget + 60_000);
  const { page, project } = await session("supervisor");
  report(await audit(page, `supervisor tile ${tile}`, "main", async () => {
    await goTo(page, project, "Workspace");
    await page.locator("main").getByRole("button", { name: new RegExp(`^(\\d+\\s*)?${tile}`) }).first().click();
    await loaded(page);
  }));
});
if (wanted("supervisor frame")) test("supervisor · frame", async ({ session }) => {
  test.setTimeout(budget + 60_000);
  const { page, project } = await session("supervisor");
  report(await audit(page, "supervisor frame", ".topbar, .sidebar", () => goTo(page, project, "Overview")));
});
for (const role of ["contractor", "client", "clientPortal"] as const) if (wanted(role)) test(`${role} · everything`, async ({ session }) => {
  test.setTimeout(budget + 60_000);
  const { page, project } = await session(role);
  report(await audit(page, role, ".topbar, .sidebar, .portal-shell, main", async () => { await page.goto(`/supervisie${project ? `?project=${project}` : ""}`, { waitUntil: "domcontentloaded" }); await page.locator("main").first().waitFor(); await loaded(page); }));
});
