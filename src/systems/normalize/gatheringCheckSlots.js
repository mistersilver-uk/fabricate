import { withAwardStages } from '../gatheringProgressiveStages.js';

/**
 * The gathering check's per-mode slots, normalized by the shared slot normalizers the caller passes
 * in, so this module and `craftingCheck.js` do not import each other. Key order is the stored
 * order. Progressive gains the gathering-only `awardStages` around the shared block.
 */
export function normalizeGatheringSlots(source, { progressive, routed, simple }) {
  return {
    progressive: withAwardStages(progressive(source.progressive), source.progressive),
    routed: routed(source.routed),
    simple: simple(source.simple),
  };
}
