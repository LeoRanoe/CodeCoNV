import type { SpecConfiguration } from "./spec-forms.ts";

/** One text per value, whatever the order of the keys: the database gives an object back in an order of its own. */
export const settingsKey = (value: unknown) => JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left < right ? -1 : 1))
  : item) ?? "";

const isPlain = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** What someone changed since `seen`, on top of what is stored now: a field they left alone follows the stored value. */
export function keepTyped<T>(typed: T, seen: unknown, stored: unknown): T {
  if (settingsKey(typed) === settingsKey(seen)) return stored as T;
  if (!isPlain(typed) || !isPlain(stored)) return typed;
  const before = isPlain(seen) ? seen : {};
  return Object.fromEntries([...new Set([...Object.keys(stored), ...Object.keys(typed)])].map((key) => [key, keepTyped(typed[key], before[key], stored[key])])) as T;
}

/**
 * Workflows & lists and Document settings share one stored object. A section sends only its own keys, on top of what is
 * stored now, so saving one never puts back an old copy of the other. A key sent as undefined is taken out. With `seen`,
 * the values the section opened with, a change of somebody else inside the same section stays too.
 */
export const mergeSpecConfiguration = (stored: SpecConfiguration | null | undefined, patch: Partial<SpecConfiguration>, seen?: Partial<SpecConfiguration>): SpecConfiguration =>
  ({ ...stored, ...(seen ? keepTyped(patch, seen, stored ?? {}) : patch), lists_version: (stored?.lists_version ?? 0) + 1 });

/** What Workflows & lists stores: no empty stage settings, half-filled delegations, or empty and double ratings. */
export function cleanSpecLists(configuration: SpecConfiguration): Pick<SpecConfiguration, "lists" | "risk_matrix" | "workflows"> {
  const workflows = Object.fromEntries(Object.entries(configuration.workflows ?? {}).map(([code, workflow]) => [code, {
    ...workflow,
    delegations: (workflow.delegations ?? []).filter((item) => item.from && item.to),
    stages: Object.fromEntries(Object.entries(workflow.stages ?? {}).map(([stage, value]) => [stage, Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== "" && !(Array.isArray(item) && !item.length)))]).filter(([, value]) => Object.keys(value).length)),
  }]));
  const ratings = [...new Set((configuration.risk_matrix?.ratings ?? []).map((item) => item.trim()).filter(Boolean))];
  return {
    lists: configuration.lists,
    risk_matrix: configuration.risk_matrix && { ...configuration.risk_matrix, ratings: ratings.length ? ratings : undefined },
    workflows,
  };
}
