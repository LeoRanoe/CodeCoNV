import assert from "node:assert/strict";
import test from "node:test";
import { settlePlurals } from "../lib/plural.mjs";

test("a count is written as one or as several, never as day(s)", () => {
  assert.equal(settlePlurals("1 day(s) overdue"), "1 day overdue");
  assert.equal(settlePlurals("34 dag(en) te laat"), "34 dagen te laat");
  assert.equal(settlePlurals("0 record(s) and 1 file(s) sent."), "0 records and 1 file sent.");
  assert.equal(settlePlurals("2 niet-verstuurd(e) item(s), 3 foto('s)"), "2 niet-verstuurde items, 3 foto's");
  // Without a figure there is nothing to decide, and other brackets are left alone.
  assert.equal(settlePlurals("Reviewer(s) (stage 2)"), "Reviewer(s) (stage 2)");
});
