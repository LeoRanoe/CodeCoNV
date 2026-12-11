import type { Locator } from "@playwright/test";

/**
 * Fills every empty field of the client's developer specification (FINAL v2) that a form
 * shows — the sections rendered by app/forms/spec-fields.tsx — with the first valid choice or
 * a plain test value. It repeats until nothing changes, because choosing a type reveals its
 * category list and "Other" reveals an explanation box.
 */
export async function fillSpecFields(scope: Locator) {
  await fillVisibleSpecFields(scope);
  // G03 / D-59: the Location card's exact location sits outside the spec fields and is required on submit.
  // It may sit in the Location block beside the shell, so the open form's page is searched.
  const exact = scope.page().getByRole("textbox", { name: /^Exact location \/ grid \/ level/ }).filter({ visible: true });
  if (await exact.count() && !(await exact.first().inputValue())) await exact.first().fill("Level 1, grid B / 2");
  // Developer package v5, Materials Delivery: traceable material (cement, steel, precast, piles) needs its
  // certificate. The upload sits beside the form fields, so it is attached here when the form shows it.
  const certificate = scope.locator("[data-sheet-slot='certificate'] input[type='file']");
  // The upload needs the private Blob store, which only the fake Blob stack provides (the CI job has none).
  if (process.env.CODECO_E2E_FAKE_BLOB && (await certificate.count())) {
    const attached = await scope.locator("[data-sheet-slot='certificate'] .boq-preview").count();
    if (!attached) await certificate.first().setInputFiles({ name: "certificate.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 certificate") });
  }
}

async function fillVisibleSpecFields(scope: Locator) {
  for (let pass = 0; pass < 8; pass += 1) {
    let changed = false;
    const fields = scope.locator("[data-spec-form] [data-spec-field]");
    const count = await fields.count();
    for (let index = 0; index < count; index += 1) {
      const field = fields.nth(index);
      if (!(await field.isVisible().catch(() => false))) continue;
      // A people picker: add one from the register, or a typed name when the register is empty.
      if (await field.locator(".spec-people-add").count()) {
        if (!(await field.locator(".spec-chips li").count())) {
          const add = field.locator(".spec-people-add select");
          const values = await add.locator("option").evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value).filter(Boolean));
          if (values.length) await add.selectOption(values[0]);
          else {
            await field.locator(".spec-people-other").fill("E2E");
            await field.locator(".spec-people-add button").click();
          }
          changed = true;
        }
        continue;
      }
      // A register picker that also takes a typed reference (Materials Delivery purchase order): the typed reference,
      // so the fields it would fill stay editable for the rest of the form (v5-delivery-po.spec.ts links a register PO).
      const typedOption = field.locator(".spec-record-search select option[value='__typed']");
      if (await typedOption.count()) {
        await field.locator(".spec-record-search select").selectOption("__typed");
        await field.locator("input:not([type='search'])").first().fill("E2E-PO-1");
        changed = true;
        continue;
      }
      // A document revision picker: choose the first revision, or type a reference when the register is empty.
      const typed = field.getByRole("button", { name: "Not in the register" });
      if (await typed.count()) {
        const pick = field.locator(".spec-record-search select");
        const values = await pick.locator("option").evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value).filter(Boolean));
        if (values.length) {
          await pick.selectOption(values[0]);
          changed = true;
        } else {
          await typed.click();
          await field.getByRole("textbox", { name: "Reference not in the register" }).fill("E2E-REF rev A");
          await field.getByRole("textbox", { name: "Reference not in the register" }).blur();
          changed = true;
        }
        continue;
      }
      // A short list shown as pictured tiles: pick the first allowed tile.
      const radios = field.locator(".choice-tiles input[type='radio']");
      if (await radios.count()) {
        if (!(await field.locator(".choice-tiles input[type='radio']:checked").count())) {
          const labels = await field.locator(".choice-tile").evaluateAll((tiles) => tiles.map((tile) => ({ text: tile.textContent?.trim() ?? "", disabled: Boolean(tile.querySelector("input:disabled")) })));
          const index = labels.findIndex((tile) => !tile.disabled && !/^other\b/i.test(tile.text) && !/^not applicable/i.test(tile.text));
          const pick = index >= 0 ? index : labels.findIndex((tile) => !tile.disabled);
          if (pick >= 0) {
            await field.locator(".choice-tile").nth(pick).click();
            changed = true;
          }
        }
      } else {
      const checkboxes = field.locator("input[type='checkbox']");
      if (await checkboxes.count()) {
        if (!(await field.locator("input[type='checkbox']:checked").count())) {
          await checkboxes.first().check();
          changed = true;
        }
      } else {
        const select = field.locator("select").first();
        if (await select.count()) {
          if (!(await select.inputValue())) {
            const values = await select.locator("option").evaluateAll((options) => options.filter((option) => !(option as HTMLOptionElement).disabled).map((option) => (option as HTMLOptionElement).value).filter(Boolean));
            const choice = values.find((value) => !/^other\b/i.test(value) && !/^not applicable/i.test(value)) ?? values[0];
            if (choice) {
              await select.selectOption(choice);
              changed = true;
            }
          }
        } else {
          const input = field.locator("input, textarea").first();
          if (await input.count() && !(await input.inputValue())) {
            const type = await input.getAttribute("type");
            const value = type === "number" ? "1" : type === "date" ? "2026-11-20" : type === "datetime-local" ? "2026-11-20T09:00" : type === "time" ? "08:00" : "E2E";
            await input.fill(value);
            changed = true;
          }
        }
      }
      }
      for (const other of await field.locator(".spec-other input, .spec-other-name").all()) {
        if (!(await other.inputValue())) {
          await other.fill("E2E");
          changed = true;
        }
      }
    }
    if (!changed) return;
  }
}
