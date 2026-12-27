/**
 * What a Progressive gathering step costs: its component's difficulty, read from the system's
 * resolved components. The engine spends the total by it, and a mode change asks it whether a
 * task could be switched to Progressive.
 */

import { stringOrNull } from '../utils/scalars.js';

import { resolvedComponentsFor } from './scopedEntityReads.js';

/** The difficulty of `result`'s component in `system`, or null when it has no finite one. */
export function difficultyForResult(system, result) {
  const componentId = stringOrNull(result?.componentId ?? result?.systemItemId);
  if (!componentId) return null;
  const component = resolvedComponentsFor(system).find((entry) => entry?.id === componentId);
  const difficulty = Number(component?.difficulty);
  return Number.isFinite(difficulty) ? difficulty : null;
}
