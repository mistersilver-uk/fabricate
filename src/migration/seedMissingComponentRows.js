/** The `1.37.0` pass seeding the in-system row a component membership names and its system lacks,
 * by the join's own seed rule. Pure and idempotent; it deletes nothing, and an unchanged roster is
 * answered by reference. Contract: `destructive-changes-and-migrations/spec.md` § Component Row
 * Reconciliation. */
import { worldComponentAdoptionSeed } from '../systems/componentScope.js';
import { subKeyEntries } from '../systems/scopedDefinitionStore.js';
import { trimString } from '../utils/scalars.js';
import { getItemMatchUuids } from '../utils/sourceReferenceUnion.js';

import { isPlainObject } from './migrationHelpers.js';

/** The world entities each system's memberships name, by system id, in stored membership order. */
function memberEntitiesBySystem(componentScope) {
  const scope = isPlainObject(componentScope) ? componentScope : {};
  const entities = new Map();
  for (const entity of Array.isArray(scope.entities) ? scope.entities : []) {
    const id = trimString(entity?.id);
    if (isPlainObject(entity) && id && !entities.has(id)) entities.set(id, entity);
  }
  const bySystem = new Map();
  for (const record of subKeyEntries(scope.membership)) {
    const entity = entities.get(trimString(record?.entityId));
    const systemId = trimString(record?.systemId);
    if (!entity || !systemId) continue;
    if (!bySystem.has(systemId)) bySystem.set(systemId, []);
    bySystem.get(systemId).push(entity);
  }
  return bySystem;
}

/** One system's seeded rows; a seed whose source another row already claims is declined, as the
 * manager's per-system source uniqueness would refuse it at the next save. */
function seedsFor(system, entities) {
  const components = Array.isArray(system.components) ? system.components : [];
  const held = new Set(components.map((row) => trimString(row?.id)));
  const claimed = new Set(components.flatMap((row) => getItemMatchUuids(row)));
  const seeds = [];
  for (const entity of entities) {
    const seed = worldComponentAdoptionSeed(entity);
    seed.id = seed.id.trim();
    const sources = getItemMatchUuids(seed);
    if (held.has(seed.id) || sources.some((ref) => claimed.has(ref))) continue;
    held.add(seed.id);
    for (const ref of sources) claimed.add(ref);
    seeds.push(seed);
  }
  return seeds;
}

export function seedMissingComponentRows(data) {
  if (!isPlainObject(data) || !Array.isArray(data.systems)) return {};
  const bySystem = memberEntitiesBySystem(data.componentScope);
  let changed = false;
  const systems = data.systems.map((system) => {
    const entities = isPlainObject(system) ? bySystem.get(trimString(system.id)) : null;
    if (!entities) return system;
    const seeds = seedsFor(system, entities);
    if (seeds.length === 0) return system;
    changed = true;
    const components = Array.isArray(system.components) ? system.components : [];
    return { ...system, components: [...components, ...seeds] };
  });
  return { systems: changed ? systems : data.systems };
}
