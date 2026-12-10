/**
 * The component references a crafting system's Starting Counter Rules hold: each
 * `iterative.componentRules[].componentId`, remapped by copy-mode import and the world-scope
 * migration, reported when an import names an absent component, and pruned when the component is
 * deleted. A rule's own ids are never remapped, and a library newer than this build is left verbatim.
 */
import { isPlainObject } from '../utils/scalars.js';

import { iterativeLibraryVersionUnsupported } from './normalize/iterativeLibrary.js';

/** The library's `componentRules` list, or `null` when there is none this build may touch. */
function componentRulesOf(system) {
  const library = system?.iterative;
  if (!isPlainObject(library) || iterativeLibraryVersionUnsupported(library)) return null;
  return Array.isArray(library.componentRules) ? library.componentRules : null;
}

const entriesOf = (system) => (componentRulesOf(system) ?? []).filter(isPlainObject);

/** Rewrites, in place, each entry's `componentId` through `remapComponent`. */
export function rewriteIterativeComponentRuleReferences(system, remapComponent) {
  for (const entry of entriesOf(system)) entry.componentId = remapComponent(entry.componentId);
}

/**
 * Calls `push('componentLink', 'component', owner, componentId)` once per entry naming an id
 * outside `componentIds`, `owner` being the absent component as `{ id }`.
 */
export function reportIterativeComponentRuleReferences(system, componentIds, push) {
  for (const { componentId } of entriesOf(system)) {
    if (typeof componentId === 'string' && componentId && !componentIds.has(componentId)) {
      push('componentLink', 'component', { id: componentId }, componentId);
    }
  }
}

/** Drops, in place, the entries of every component in `removedIds`, and the list once it is empty. */
export function pruneComponentRules(system, removedIds) {
  const rules = componentRulesOf(system);
  if (!rules) return;
  const kept = rules.filter((entry) => !removedIds.has(entry?.componentId));
  if (kept.length > 0) system.iterative.componentRules = kept;
  else delete system.iterative.componentRules;
}
