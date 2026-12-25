const units = {
  Hours: [["hour", "uur"], ["hours", "uur"]],
  "Working Days": [["working day", "werkdag"], ["working days", "werkdagen"]],
  "Calendar Days": [["calendar day", "kalenderdag"], ["calendar days", "kalenderdagen"]],
  Days: [["day", "dag"], ["days", "dagen"]],
  Weeks: [["week", "week"], ["weeks", "weken"]],
};

/** "1 hour", "3 werkdagen": a stored amount with the unit it was entered in. No amount, no text. */
export function durationText(amount, unit, text) {
  const value = String(amount ?? "").trim();
  if (!value || Number(value) === 0) return "";
  const words = units[unit]?.[Number(value) === 1 ? 0 : 1];
  return words ? text(`${value} ${words[0]}`, `${value} ${words[1]}`) : [value, String(unit ?? "").trim()].filter(Boolean).join(" ");
}
