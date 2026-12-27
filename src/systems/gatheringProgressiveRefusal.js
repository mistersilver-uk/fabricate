/**
 * A Progressive check's static refusal, summed roll-under or a pool's rules: the one reading the
 * start gate and the player's listing share. The rule is in the gate's words, read with `actor`'s
 * roll data; null for another task, or a check that cannot be read.
 */
import { actorRollData, refusalMessage } from './checkTarget.js';
import { progressiveCheckRefusal } from './countCheck.js';
import { COUNT_REFUSALS } from './countEvaluation.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';

const STATIC_REFUSALS = new Set(['progressive-under', ...COUNT_REFUSALS]);

export function progressiveStaticRefusal({ task, system, actor }) {
  if (runtimeResolutionBranch(task) !== 'progressive') return null;
  try {
    const config = system?.gatheringCraftingCheck?.progressive;
    const refusal = progressiveCheckRefusal(config, () => actorRollData(actor));
    return STATIC_REFUSALS.has(refusal?.reason) ? refusalMessage(refusal, 'Gathering') : null;
  } catch {
    return null;
  }
}
