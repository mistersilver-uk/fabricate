/**
 * The component references a crafting system's Crafting Action materials hold: each option's
 * `match.componentId`, found by key as the shared reference walk finds every other one. Counter,
 * action, material and option ids, and a currency option's `unit`, are never remapped, and a
 * library newer than this build is left verbatim.
 */
import { isPlainObject } from '../utils/scalars.js';

import { iterativeLibraryVersionUnsupported } from './normalize/iterativeLibrary.js';

const listOf = (value) => (Array.isArray(value) ? value : []);

/** Each material option whose `match` carries a `componentId`, as `{ action, match }`. */
function componentMatches(system) {
  const library = system?.iterative;
  if (!isPlainObject(library) || iterativeLibraryVersionUnsupported(library)) return [];
  return listOf(library.actions).flatMap((action) =>
    listOf(action?.materials).flatMap((material) =>
      listOf(material?.options)
        .map((option) => option?.match)
        .filter((match) => isPlainObject(match) && 'componentId' in match)
        .map((match) => ({ action, match }))
    )
  );
}

/** Rewrites, in place, each material option's `match.componentId` through `remapComponent`. */
export function rewriteIterativeMaterialReferences(system, remapComponent) {
  for (const { match } of componentMatches(system)) {
    match.componentId = remapComponent(match.componentId);
  }
}

/**
 * Calls `push('componentLink', 'action', owner, componentId)` once per option naming an id outside
 * `componentIds`, `owner` being its Crafting Action as `{ id, name }`.
 */
export function reportIterativeMaterialReferences(system, componentIds, push) {
  for (const { action, match } of componentMatches(system)) {
    const { componentId } = match;
    if (typeof componentId === 'string' && componentId && !componentIds.has(componentId)) {
      push('componentLink', 'action', { id: action?.id, name: action?.label }, componentId);
    }
  }
}
