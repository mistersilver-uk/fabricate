import { withDcScope } from '../gatheringCheckTarget.js';
import { withAwardStages } from '../gatheringProgressiveStages.js';

/**
 * The gathering check's per-mode slots, normalized by the shared slot normalizers the caller passes
 * in, so this module and `craftingCheck.js` do not import each other. Key order is the stored
 * order. Progressive gains the gathering-only `awardStages`, Routed and Simple the gathering-only
 * `dcScope`, around the shared blocks.
 */
export function normalizeGatheringSlots(source, { progressive, routed, simple }) {
  return {
    progressive: withAwardStages(progressive(source.progressive), source.progressive),
    routed: withDcScope(routed(source.routed), source.routed),
    simple: withDcScope(simple(source.simple), source.simple),
  };
}
