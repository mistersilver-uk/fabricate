import { withDcScope } from '../gatheringCheckTarget.js';
import { withAwardStages } from '../gatheringProgressiveStages.js';

import { withGatheringTriggers } from './gatheringTriggers.js';

/** A stored slot without its triggers, so the shared normalizer mints no trigger id. */
function withoutTriggers(stored) {
  if (!stored || typeof stored !== 'object') return stored;
  const {
    checkBreakage: _triggers,
    diceCrits: _crits,
    natStepping: _natStepping,
    ...rest
  } = stored;
  return rest;
}

/**
 * The gathering check's per-mode slots, normalized by the shared slot normalizers the caller passes
 * in, so this module and `craftingCheck.js` do not import each other. Key order is the stored
 * order. Progressive gains the gathering-only `awardStages`, Routed and Simple the gathering-only
 * `dcScope`, around the shared blocks, and every slot gathering's own trigger list (`triggers`).
 */
export function normalizeGatheringSlots(source, { progressive, routed, simple, triggers }) {
  const slot = (key, normalize) =>
    withGatheringTriggers(normalize(withoutTriggers(source[key])), source[key], key, triggers);
  return {
    progressive: withAwardStages(slot('progressive', progressive), source.progressive),
    routed: withDcScope(slot('routed', routed), source.routed),
    simple: withDcScope(slot('simple', simple), source.simple),
  };
}
