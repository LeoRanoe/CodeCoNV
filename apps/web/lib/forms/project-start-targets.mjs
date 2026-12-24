/**
 * The buildings a workday start for "All buildings" is written to: the ones without a start
 * check today, so a check that was already recorded is not overwritten. When every building
 * has one, saving is a deliberate change of all of them.
 */
export function projectStartTargets(buildings, startChecks) {
  const missing = buildings.filter((building) => !startChecks.some((row) => row.building_id === building.id));
  return missing.length ? missing : buildings;
}
