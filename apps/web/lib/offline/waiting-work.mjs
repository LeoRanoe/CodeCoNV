/**
 * Work that is still on this device, without React or IndexedDB so it can be tested on its own.
 */

/** Each list holds the project of every waiting item of one kind. */
export function countPerProject(...lists) {
  const counts = new Map();
  for (const projectId of lists.flat()) counts.set(projectId, (counts.get(projectId) ?? 0) + 1);
  return [...counts].map(([projectId, count]) => ({ projectId, count }));
}

export const waitingTotal = (projects) => projects.reduce((sum, project) => sum + project.count, 0);

const labels = {
  location_label: ["Place", "Plaats"],
  responsible_person: ["Responsible person", "Verantwoordelijke"],
  root_cause: ["Root cause", "Oorzaak"],
  corrective_action: ["Corrective action", "Corrigerende actie"],
  immediate_measure: ["Immediate measure", "Directe maatregel"],
  immediate_actions: ["Immediate actions", "Directe acties"],
  immediate_action_other: ["Other immediate action", "Andere directe actie"],
  impact_summary: ["Impact", "Gevolgen"],
  action_steps: ["Action steps", "Stappen"],
  reference_checklist: ["Reference checklist", "Checklist"],
  recommended_action_detail: ["Recommended action", "Aanbevolen actie"],
  notes: ["Notes", "Notities"],
  remarks: ["Remarks", "Opmerkingen"],
  comments: ["Comments", "Opmerkingen"],
  requested_to: ["To", "Aan"],
  requested_by: ["Requested by", "Aangevraagd door"],
  impact_explanation: ["Impact explanation", "Toelichting gevolgen"],
  cost_impact_explanation: ["Cost explanation", "Toelichting kosten"],
  status_description: ["Status description", "Toelichting status"],
  agreed_between: ["Agreed between", "Afgesproken tussen"],
  recovery_plan: ["Recovery plan", "Inloopplan"],
  outcome: ["Outcome", "Resultaat"],
  activity: ["Activity", "Activiteit"],
};
const readable = (value) => typeof value === "string" && value.trim() && !value.startsWith("data:") && !/^[0-9a-f-]{36}$/i.test(value) && !/^\d{4}-\d\d-\d\d/.test(value);

/**
 * The words somebody typed in a record that cannot be sent, as [name of the field, words], so they
 * can be used again. A field without a name here is shown when it holds a sentence; codes are left out.
 */
export function typedWords(input, text, known = []) {
  const seen = new Set(known.map((value) => String(value).trim()));
  const found = [];
  const walk = (value, key) => {
    if (Array.isArray(value) && value.every(readable)) value = value.join(", ");
    if (readable(value)) {
      const words = value.trim();
      const label = labels[key];
      if (seen.has(words) || (!label && !/\s/.test(words))) return;
      seen.add(words);
      found.push([label ? text(...label) : key.replace(/^./, (first) => first.toUpperCase()).replaceAll("_", " "), words]);
    } else if (value && typeof value === "object") {
      for (const [name, item] of Object.entries(value)) walk(item, Array.isArray(value) ? key : name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`));
    }
  };
  walk(input, "");
  return found;
}
