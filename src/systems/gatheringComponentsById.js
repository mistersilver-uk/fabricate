/**
 * A crafting system's components by id, as the gathering engine names results, tools and drops.
 */
import { iterableToArray, stringOrNull } from '../utils/scalars.js';

import { resolvedComponentsFor } from './scopedEntityReads.js';

/**
 * `system`'s components by id, read through `systemManager`; empty when the read throws. It reads
 * `getComponentsForSystem` first, so a double stubbing only `getItems` still answers.
 */
export function componentsById(systemManager, system) {
  const map = new Map();
  if (!system?.id) return map;
  let components;
  try {
    if (typeof systemManager?.getComponentsForSystem === 'function') {
      components = iterableToArray(systemManager.getComponentsForSystem(system.id));
    } else if (typeof systemManager?.getItems === 'function') {
      components = iterableToArray(systemManager.getItems(system.id));
    } else {
      components = resolvedComponentsFor(system);
    }
  } catch {
    return map;
  }
  for (const component of components) {
    const id = stringOrNull(component?.id);
    if (id) map.set(id, component);
  }
  return map;
}
