/**
 * Whether a system chooses its Gathering Resolution Mode on its settings: the one predicate the
 * mode cards show by and the store's save is refused by. Kept free of the engine, for the UI.
 */
import { resolveGatheringResolution } from './gatheringResolutionMode.js';

/** The local hook a stored gathering mode change raises on every client, with `{ systemIds }`. */
export const GATHERING_MODE_CHANGED_HOOK = 'fabricate.gatheringModeChanged';

/** The mode a system with `slice` chooses on its settings, or null when it may not choose one. */
export function savableGatheringMode(slice, world) {
  const resolution = resolveGatheringResolution({ slice, world });
  return resolution.source === 'system' ? resolution.mode : null;
}
