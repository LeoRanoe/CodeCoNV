import assert from "node:assert/strict";
import test from "node:test";
import { linkFirstFields, linkPrefillPatch, pickLinkSpec } from "../lib/forms/link-prefill.mjs";
import { buildRecordDirectory } from "../lib/records/record-directory.mjs";

const source = { linkSpec: { discipline: "Concrete & Structural", activity: "Concrete pour", exact_location: "Grid B-3, level 2" } };

test("the linked record gives its discipline, activity and location to the empty fields of the form", () => {
  const patch = linkPrefillPatch(source, ["discipline", "activity", "exact_location", "title"], {});
  assert.deepEqual(patch, source.linkSpec);
});

test("a field that was already filled is never replaced, and an activity follows its discipline", () => {
  assert.deepEqual(linkPrefillPatch(source, ["discipline", "activity", "exact_location"], { discipline: "Finishes" }), { exact_location: "Grid B-3, level 2" });
  assert.deepEqual(linkPrefillPatch(source, ["discipline", "activity"], { discipline: "Concrete & Structural", activity: "Rebar" }), {});
  assert.deepEqual(linkPrefillPatch(source, ["activity"], {}), {}, "an activity without a discipline would be unusable");
});

test("fields the form does not have are not added, and a record without detail gives nothing", () => {
  assert.deepEqual(linkPrefillPatch(source, ["exact_location"], {}), { exact_location: "Grid B-3, level 2" });
  assert.deepEqual(linkPrefillPatch({ linkSpec: null }, ["discipline"], {}), {});
  assert.deepEqual(linkPrefillPatch(undefined, ["discipline"], {}), {});
});

test("the directory offers a record's linkable detail and the link-first fields are the ones of the specification", () => {
  assert.deepEqual(pickLinkSpec({ discipline: " Concrete ", other: "x", activity: "" }), { discipline: "Concrete" });
  assert.equal(pickLinkSpec({}), null);
  const entries = buildRecordDirectory({ registerEntries: [{ id: "w1", entry_number: "P-WO-2026-0001", title: "Slab", register_type: "works_ongoing", details: { spec: { discipline: "Concrete & Structural", activity: "Concrete pour" } } }] });
  assert.deepEqual(entries[0].linkSpec, { discipline: "Concrete & Structural", activity: "Concrete pour" });
  // Materials Delivery row 5 (v5.0): the purchase order is picked first and fills the delivery.
  assert.deepEqual(linkFirstFields, ["related_inspection", "related_record", "affected_activity", "purchase_order"]);
});

test("Works Completed offers only Works Ongoing that is not completed yet, the same activity first", async () => {
  const { candidatesNotYetCompleted } = await import("../lib/forms/link-prefill.mjs");
  const records = [
    { id: "a", kind: "register", linkSpec: { activity: "Rebar" } },
    { id: "b", kind: "register", linkSpec: { activity: "Concrete pour" } },
    { id: "c", kind: "register", linkSpec: { activity: "Concrete pour" } },
    { id: "wc1", kind: "register", linkedRefs: ["register:c"] },
  ];
  assert.deepEqual(candidatesNotYetCompleted(records, { activity: "Concrete pour" }).map((r) => r.id), ["b", "a", "wc1"]);
  assert.deepEqual(candidatesNotYetCompleted(records, { keep: "register:c" }).map((r) => r.id), ["a", "b", "c", "wc1"]);
});

test("V5-05 Materials Delivery row 5: a register PO fills and locks supplier, material, remaining quantity and unit", async () => {
  const { purchaseOrderLinkSpec, linkPrefillPatch, linkFirstFields } = await import("../lib/forms/link-prefill.mjs");
  const { specForms } = await import("../lib/forms/spec-forms.ts");
  const { buildRecordDirectory } = await import("../lib/records/record-directory.mjs");
  const order = { id: "po1", register_type: "purchase_order", status: "open", entry_number: "PURC-0001", title: "PO-2026-221", details: { spec: { po_number: "PO-2026-221", supplier: "Suriname Concrete Supply", supplier_ref: "party:s1", material_group: "Concrete & Precast", material_category: "Ready-mix concrete", material_specification: "C25/30 ready-mix", ordered_quantity: "24", unit: "m³" } } };
  const delivered = { id: "d1", register_type: "delivery", status: "open", details: { spec: { purchase_order_ref: "register:po1", delivered_quantity: "6.5" } } };
  const cancelled = { id: "d2", register_type: "delivery", status: "cancelled", details: { spec: { purchase_order_ref: "register:po1", delivered_quantity: "10" } } };
  const spec = purchaseOrderLinkSpec(order, [order, delivered, cancelled]);
  // Row 10: the ordered quantity is what remains of the order.
  assert.equal(spec.ordered_quantity, "17.5");
  assert.equal(purchaseOrderLinkSpec(order, [order, delivered], "d1").ordered_quantity, "24");
  assert.ok(linkFirstFields.includes("purchase_order"));
  const directory = buildRecordDirectory({ registerEntries: [order, delivered] });
  const po = directory.find((item) => item.id === "po1");
  assert.equal(po.code, "PO-2026-221");
  const keys = specForms.delivery.map((field) => field.key);
  // A linked order replaces what was typed before, because those fields now follow the order.
  const patch = linkPrefillPatch({ ...po, registerType: "purchase_order" }, keys, { supplier: "Typed supplier", material_group: "Insulation" });
  assert.deepEqual(patch, { supplier: "Suriname Concrete Supply", supplier_ref: "party:s1", material_group: "Concrete & Precast", material_category: "Ready-mix concrete", material_specification: "C25/30 ready-mix", unit: "m³", ordered_quantity: "17.5" });
  for (const key of ["supplier", "material_group", "material_category", "material_specification", "ordered_quantity", "unit"]) {
    assert.equal(specForms.delivery.find((field) => field.key === key).lockedBy, "purchase_order_ref", key);
  }
  const field = specForms.delivery.find((item) => item.key === "purchase_order");
  assert.equal(field.kind, "record");
  assert.equal(field.freeText, true);
  assert.deepEqual(field.recordKinds, ["register:purchase_order"]);
  // Delivered quantity stays the user's own entry.
  assert.equal(specForms.delivery.find((item) => item.key === "delivered_quantity").lockedBy, undefined);
});

test("Inspections row 9: the discipline follows the linked work record, replacing an earlier choice", () => {
  const source = { linkSpec: { discipline: "Concrete & Reinforced Concrete", activity: "Concrete Pouring" } };
  const values = { discipline: "Finishes" };
  assert.deepEqual(linkPrefillPatch(source, ["discipline"], values), {}, "without follow an earlier choice is kept");
  assert.deepEqual(linkPrefillPatch(source, ["discipline", "activity"], values, ["discipline"]), { discipline: "Concrete & Reinforced Concrete", activity: "Concrete Pouring" });
});
