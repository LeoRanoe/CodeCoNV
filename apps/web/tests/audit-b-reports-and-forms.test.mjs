import assert from "node:assert/strict";
import test from "node:test";
import { loadSignoffHistory } from "../lib/forms/signoff.ts";
import { createProjectActionSchema } from "../lib/forms/actions.ts";
import { createProjectSetupSchema } from "../lib/forms/workspace.ts";

// Like the API: oldest first, never more than 1000 rows per request.
function cappedClient(rows) {
  const query = (from, to) => Promise.resolve({ data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null });
  const builder = {
    select: () => builder, eq: () => builder, in: () => builder, order: () => builder,
    range: query,
    limit: (count) => query(0, count - 1),
    then: (resolve, reject) => query(0, rows.length - 1).then(resolve, reject),
  };
  return { from: () => builder };
}

test("audit 30: the newest signatures are read past the first 1000 rows", async () => {
  const rows = Array.from({ length: 1500 }, (_, index) => ({ id: `event-${index}`, record_id: "record" }));
  const events = (await loadSignoffHistory(cappedClient(rows), "project")).get("record");
  assert.equal(events.length, 1500);
  assert.equal(events.at(-1).id, "event-1499");
});

test("audit 39: every refused setup field names itself, in the interface language", () => {
  const blank = { code: "", name: "", location: "", clientName: "", buildingCode: "", buildingName: "", contractorName: "" };
  const message = (language, field) => createProjectSetupSchema(language).safeParse(blank).error.issues.find((issue) => issue.path[0] === field).message;
  assert.match(message("en", "code"), /^Project code:/);
  assert.match(message("nl", "code"), /^Projectcode:/);
  assert.match(message("en", "contractorName"), /^Main contractor:/);
  assert.equal(createProjectActionSchema("en").safeParse({ title: "" }).error.issues.find((issue) => issue.path[0] === "title").message, "Describe the action in at least 3 characters.");
});
