import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { roleName } from "../lib/role-names.ts";

const migration = (name) => readFileSync(new URL(`../../../supabase/migrations/${name}.sql`, import.meta.url), "utf8");

test("every system role has an English name; Dutch and own names stay as stored", () => {
  const names = [
    ...migration("202607180001_core_supervision_foundation").matchAll(/'(?:project|organization)', '[a-z_]+', '([^']+)', true/g),
    ...migration("202611220001_portals_and_document_register").matchAll(/\('(?:contractor|client)_[a-z]+', '([^']+)'\)/g),
  ].map((match) => match[1]);
  assert.ok(names.length >= 15, `found ${names.length} roles`);
  for (const name of names) {
    assert.doesNotMatch(roleName(name, "en"), /beheerder|aannemer|opdrachtgever|leider|inspecteur|gast|kwaliteit/i, name);
    assert.equal(roleName(name, "nl"), name);
  }
  assert.equal(roleName("Night shift lead", "en"), "Night shift lead");
  assert.equal(roleName(null, "en"), "");
});
