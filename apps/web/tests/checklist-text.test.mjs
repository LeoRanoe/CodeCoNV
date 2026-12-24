import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checklistText } from "../lib/checklists/checklist-text.mjs";

const migration = readFileSync(new URL("../../../supabase/migrations/202607220002_client_pdf_requirements.sql", import.meta.url), "utf8");
const supplied = migration.slice(migration.indexOf("unnest(array["), migration.indexOf("]::text[])")).match(/'([^']+)'/g).map((name) => name.slice(1, -1));

test("every supplied checklist has an English name", () => {
  assert.equal(supplied.length, 100);
  for (const name of supplied) assert.notEqual(checklistText(name, "en"), name, name);
});

test("a question that holds the name of its checklist is English as a whole", () => {
  for (const name of supplied) {
    const shown = checklistText(`Voldoet de uitvoering van ${name.toLowerCase()} aan tekening, specificatie, kwaliteit en veiligheid?`, "en");
    assert.match(shown, /^Does the execution of /, name);
  }
  assert.equal(checklistText("Zijn de taakrisicoanalyse, vergunningen en verantwoordelijkheden voor werken op hoogte bevestigd?", "en"), "Are the task risk analysis, permits and responsibilities for work at height confirmed?");
});

test("Dutch and a project's own checklist stay as written", () => {
  assert.equal(checklistText("Ontgraving", "nl"), "Ontgraving");
  assert.equal(checklistText("Eigen vraag van het project?", "en"), "Eigen vraag van het project?");
  assert.equal(checklistText("", "en"), "");
});
