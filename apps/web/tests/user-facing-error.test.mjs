import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { projectCodeInUse } from "../lib/forms/workspace.ts";
import { userFacingError } from "../lib/user-facing-error.ts";

const nl = (_english, dutch) => dutch;
const en = (english) => english;
const dbError = (message, code) => Object.assign(new Error(message), { code });

test("business rules are explained in the interface language", () => {
  assert.equal(userFacingError(dbError("Project start check is required", "23514"), nl), "De projectstart ontbreekt nog; start eerst de werkdag.");
  assert.equal(userFacingError(dbError("Project start check is required", "23514"), en), "Project start check is required.");
  assert.match(userFacingError(dbError("Invalid finding transition: open -> closed", "23514"), nl), /statuswijziging/);
});

test("a project code that is in use is refused; a creation that stopped halfway is finished", () => {
  assert.equal(projectCodeInUse(true, null), false);
  assert.equal(projectCodeInUse(false, { configuration_status: "active", version: 4 }), true);
  assert.equal(projectCodeInUse(false, null), true);
  assert.equal(projectCodeInUse(false, { configuration_status: "setup", version: 2 }), false);
  assert.equal(projectCodeInUse(false, { configuration_status: "active", version: 1 }), false);
  assert.match(userFacingError(new Error("A project with this code already exists. Use another code"), nl), /bestaat al een project/);
});

test("database internals never reach the screen", () => {
  for (const [message, code] of [
    ["permission denied for table organization_memberships", "42501"],
    ["new row violates row-level security policy for table \"files\"", "42501"],
    ["duplicate key value violates unique constraint \"files_pkey\"", "23505"],
    ["JWT expired", "PGRST301"],
    ["Failed to fetch", undefined],
    ["null value in column \"weather_condition\" violates not-null constraint", "23502"],
  ]) {
    const shown = userFacingError(dbError(message, code), nl);
    assert.doesNotMatch(shown, /permission denied|violates|duplicate key|JWT|Failed to fetch|null value|_/, `${message} -> ${shown}`);
  }
});

test("a sentence the app wrote itself is kept", () => {
  assert.equal(userFacingError(new Error("De reactie kon niet veilig worden opgeslagen."), nl), "De reactie kon niet veilig worden opgeslagen.");
});

test("answers of the account routes follow the interface language", () => {
  const taken = new Error("Deze naam is al in gebruik. Kies een andere naam.");
  assert.equal(userFacingError(taken, en), "This name is already in use. Choose another name.");
  assert.equal(userFacingError(taken, nl), taken.message);
});

test("the reason behind a refusal reaches the user in both languages", () => {
  const form = dbError("Complete the form before submitting: Supplier, Unit", "P0001");
  assert.equal(userFacingError(form, nl), "Vul het formulier aan voordat je indient: Supplier, Unit");
  assert.equal(userFacingError(form, en), "Complete the form before submitting: Supplier, Unit");
  assert.equal(userFacingError(dbError("A void reason of at least five characters is required", "22023"), nl), "Vul een reden voor het vervallen in van minimaal 5 tekens.");
  assert.equal(userFacingError(dbError("A period may not end before it starts", "22023"), en), "A period may not end before it starts.");
  assert.match(userFacingError(dbError("new row for relation \"files\" violates check constraint \"files_kind\"", "23514"), nl), /voldoet niet aan de eisen/);
});

test("a missing PDF service is named in both languages, without advice that cannot help", () => {
  const missing = new Error("The PDF service is not connected yet, so a preview, a PDF and publishing do not work here. Download Word does work.");
  assert.match(userFacingError(missing, nl), /nog niet aangesloten.*Word downloaden werkt wel/);
  assert.match(userFacingError(missing, en), /not connected yet.*Download Word does work/);
  assert.doesNotMatch(userFacingError(missing, nl), /probeer/i);
  assert.match(userFacingError(new Error("The PDF service is not available right now; the report was not made. Try again in a moment."), nl), /Probeer het zo opnieuw/);
});

test("messages of the browser code follow the interface language", () => {
  assert.equal(userFacingError(new Error("Offline opslag kon niet worden geopend."), en), "Offline storage could not be opened.");
  assert.equal(userFacingError(new Error("Only PDF or plain text sources are supported."), nl), "Alleen pdf- en tekstbestanden worden ondersteund.");
  assert.match(userFacingError(Object.assign(new Error("full disk"), { name: "QuotaExceededError" }), nl), /Dit apparaat is vol/);
});

test("an English screen never shows a Dutch answer of the server", () => {
  // The shared link for a contractor is Dutch by design (app/share).
  const routes = readdirSync(new URL("../app/api", import.meta.url), { recursive: true }).map(String)
    .filter((name) => name.endsWith("route.ts") && !name.includes("external-share"));
  const answers = new Set(routes.flatMap((name) => [...readFileSync(new URL(`../app/api/${name.replaceAll("\\", "/")}`, import.meta.url), "utf8").matchAll(/error: "([^"]+)"/g)].map((match) => match[1])));
  assert.ok(answers.size > 50, "the server answers were found");
  const dutch = /\b(de|het|een|je|niet|geen|kies|voor|dit|deze|ongeldige?|te veel)\b/i;
  assert.deepEqual([...answers].filter((answer) => dutch.test(answer) && dutch.test(userFacingError(new Error(answer), en))), []);
});
