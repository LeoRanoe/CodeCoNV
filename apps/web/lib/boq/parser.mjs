const aliases = {
  code: ["code", "item", "item_code", "post", "postnummer", "nr", "nummer"],
  description: ["description", "omschrijving", "beschrijving", "werk", "item_description"],
  quantity: ["quantity", "qty", "hoeveelheid", "aantal"], unit: ["unit", "eenheid"],
  unit_rate: ["unit_rate", "rate", "prijs", "eenheidsprijs", "unitprice"],
  contract_value: ["contract_value", "value", "bedrag", "contractbedrag", "totaal"],
  progress_percent: ["progress_percent", "progress", "voortgang", "voortgang_%", "percentage"],
};
function rowsFromCsv(text, delimiter, say) {
  const rows = [];
  let cells = [], cell = "", quoted = false, closed = false, line = 1, sourceRow = 1;
  const finishCell = () => { cells.push(cell.trim()); cell = ""; closed = false; };
  const finishRow = () => {
    finishCell();
    if (cells.some((value) => value)) rows.push({ cells, row: sourceRow });
    if (rows.length > 5001) throw new Error(say("A BOQ import can hold 5000 rows at most.", "Een BOQ-import mag maximaal 5000 regels bevatten."));
    cells = [];
  };
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (quoted) {
      if (ch === '"') {
        if (text[index + 1] === '"') { cell += '"'; index += 1; }
        else { quoted = false; closed = true; }
      } else { cell += ch; if (ch === "\n") line += 1; }
    } else if (ch === '"') {
      if (cell.trim() || closed) throw new Error(say(`Row ${line}: a quotation mark is in the wrong place.`, `Rij ${line}: ongeldig aanhalingsteken.`));
      quoted = true;
    } else if (ch === delimiter) finishCell();
    else if (ch === "\n" || ch === "\r") {
      finishRow();
      if (ch === "\r" && text[index + 1] === "\n") index += 1;
      line += 1; sourceRow = line;
    } else {
      if (closed && ch.trim()) throw new Error(say(`Row ${line}: there is text after the closing quotation mark.`, `Rij ${line}: tekst na afsluitend aanhalingsteken.`));
      cell += ch;
    }
  }
  if (quoted) throw new Error(say(`Row ${sourceRow}: the closing quotation mark is missing.`, `Rij ${sourceRow}: ontbrekend afsluitend aanhalingsteken.`));
  if (cell || cells.length) finishRow();
  return rows;
}
function numeric(value, row, field, say) {
  const clean = value.replace(/\s/g, "").replace(",", ".");
  if (!clean) return null;
  const number = Number(clean);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(clean) || !Number.isFinite(number)) throw new Error(say(`Row ${row}: ${field} must be a number.`, `Rij ${row}: ${field} moet een getal zijn.`));
  return number;
}
/** `say` picks the English or the Dutch sentence of an error; without it the errors are Dutch. */
export function parseBoqCsv(text, say = (_english, dutch) => dutch) {
  if (typeof text !== "string" || text.length > 5_000_000 || text.includes("\0")) throw new Error(say("The CSV file is invalid or too large (5 MB at most). Use UTF-8.", "Ongeldig of te groot CSV-bestand (maximaal 5 MB). Gebruik UTF-8."));
  text = text.replace(/^\uFEFF/, "");
  // Determine the delimiter using only unquoted header separators.
  let quoted = false, commas = 0, semicolons = 0;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && (ch === "\r" || ch === "\n")) break;
    if (!quoted && ch === ",") commas += 1;
    if (!quoted && ch === ";") semicolons += 1;
  }
  const rows = rowsFromCsv(text, semicolons >= commas ? ";" : ",", say);
  if (rows.length < 2) throw new Error(say("The BOQ file needs a header row and at least one row of data.", "Het BOQ-bestand moet een kopregel en minimaal één gegevensrij bevatten."));
  const headers = rows[0].cells.map((value) => value.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const indexes = {};
  for (const [key, names] of Object.entries(aliases)) {
    const matching = headers.flatMap((header, index) => names.includes(header) ? [index] : []);
    if (matching.length > 1) throw new Error(say(`The header row of the BOQ file has ${key.replaceAll("_", " ")} twice.`, `Dubbele BOQ-kolom: ${key.replaceAll("_", " ")}.`));
    indexes[key] = matching[0] ?? -1;
  }
  if (indexes.code < 0 || indexes.description < 0) throw new Error(say("The BOQ header row needs at least code/item and description/omschrijving.", "De BOQ-kopregel moet minimaal code/item en description/omschrijving bevatten."));
  const seen = new Set();
  return rows.slice(1).map(({ cells, row }) => {
    if (cells.length !== headers.length) throw new Error(say(`Row ${row}: the number of columns differs from the header row.`, `Rij ${row}: aantal kolommen wijkt af van de kopregel.`));
    const value = (key) => indexes[key] < 0 ? "" : cells[indexes[key]];
    const code = value("code"), description = value("description");
    if (!code || description.length < 3) throw new Error(say(`Row ${row}: code and description are required.`, `Rij ${row}: code en omschrijving zijn verplicht.`));
    const identity = code.toLowerCase();
    if (seen.has(identity)) throw new Error(say(`Row ${row}: BOQ code ${code} appears twice.`, `Rij ${row}: dubbele BOQ-code ${code}.`));
    seen.add(identity);
    const progress = numeric(value("progress_percent"), row, say("progress", "voortgang"), say) ?? 0;
    if (progress < 0 || progress > 100) throw new Error(say(`Row ${row}: progress must be between 0 and 100.`, `Rij ${row}: voortgang moet tussen 0 en 100 liggen.`));
    return { code, description, quantity: numeric(value("quantity"), row, say("quantity", "hoeveelheid"), say), unit: value("unit"),
      unit_rate: numeric(value("unit_rate"), row, say("unit rate", "eenheidsprijs"), say), contract_value: numeric(value("contract_value"), row, say("contract value", "contractbedrag"), say),
      progress_percent: progress, source_row: row };
  });
}
