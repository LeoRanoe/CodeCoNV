/**
 * Excel v5.0 `Technical Prompts`, the "System-calculated" rows: worked out from the other answers of the same activity,
 * never typed.
 *  - Compaction & Testing · Result: "Pass if achieved ≥ required" (Achieved compaction against Required compaction).
 *  - Concrete Testing · Result: Pass when the measured strength reaches the required strength.
 *  - Preloading & Settlement Monitoring · Settlement since previous reading / Cumulative settlement (mm): "From previous
 *    reading of same marker", from the Measured level (m +NSP) of the earlier readings of that marker in this project.
 */

const number = (value) => {
  const parsed = Number(String(value ?? "").replace(",", ".").trim());
  return String(value ?? "").trim() && Number.isFinite(parsed) ? parsed : null;
};

/** @param {Array<{ step?: string, answer?: string }>} rows */
const answerOf = (rows, label) => rows.find((row) => row.step === label)?.answer ?? "";

/**
 * The earlier settlement readings of this project: one per Works record that answered the marker and the measured level.
 * @param {Array<{ id: string, occurred_at?: string | null, created_at?: string | null, details?: any }>} entries
 * @returns {Array<{ id: string, marker: string, level: number, at: string }>}
 */
export function markerReadings(entries) {
  const readings = [];
  for (const entry of entries ?? []) {
    const rows = entry?.details?.spec?.activity_answers;
    if (!Array.isArray(rows)) continue;
    const marker = String(answerOf(rows, "Settlement plate / marker ID")).trim();
    const level = number(answerOf(rows, "Measured level"));
    if (!marker || level === null) continue;
    readings.push({ id: entry.id, marker, level, at: String(entry.occurred_at ?? entry.created_at ?? "") });
  }
  return readings.sort((a, b) => a.at.localeCompare(b.at));
}

const round = (value) => String(Math.round(value * 10) / 10);

/**
 * The value of a calculated row, or "" while what it needs is missing.
 * @param {string} label
 * @param {Array<{ step?: string, answer?: string }>} rows
 * @param {{ readings?: Array<{ id: string, marker: string, level: number, at: string }>, selfId?: string }} [context]
 */
export function calculatedAnswer(label, rows, { readings = [], selfId = "" } = {}) {
  if (label === "Result") {
    const pairs = [["Achieved compaction", "Required compaction"], ["Measured strength", "Required strength"]];
    for (const [achievedLabel, requiredLabel] of pairs) {
      const achieved = number(answerOf(rows, achievedLabel));
      const required = number(answerOf(rows, requiredLabel));
      if (rows.some((row) => row.step === achievedLabel)) return achieved === null || required === null ? "" : achieved >= required ? "Pass" : "Fail";
    }
    return "";
  }
  if (label === "Settlement since previous reading" || label === "Cumulative settlement") {
    const marker = String(answerOf(rows, "Settlement plate / marker ID")).trim();
    const level = number(answerOf(rows, "Measured level"));
    if (!marker || level === null) return "";
    const earlier = readings.filter((reading) => reading.marker === marker && reading.id !== selfId);
    // The first reading of a marker is its zero: nothing has settled yet.
    if (!earlier.length) return "0";
    const reference = label === "Cumulative settlement" ? earlier[0] : earlier[earlier.length - 1];
    return round((reference.level - level) * 1000);
  }
  return "";
}

/**
 * The rows with every calculated row worked out again.
 * @param {Array<{ step?: string, answer?: string }>} rows
 * @param {string[]} calculatedLabels
 * @param {{ readings?: Array<{ id: string, marker: string, level: number, at: string }>, selfId?: string }} [context]
 */
export function withCalculatedAnswers(rows, calculatedLabels, context) {
  return rows.map((row) => (row.step && calculatedLabels.includes(row.step) ? { ...row, answer: calculatedAnswer(row.step, rows, context) } : row));
}
