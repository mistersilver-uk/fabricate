/**
 * The amounts a gathering start refuses for this character before anything is spent: each dice
 * amount the task can award, read against the character's roll data, must total finitely, as a
 * craft's must. d100 reads its enabled drop rows and its Failure set; Progressive rolls no amount.
 */
import { diceEngine } from '../utils/rollFormulaRollability.js';

import { gatheringAwardableSets } from './gatheringAwardableSets.js';
import { rolledAmountRefusals } from './rolledAmountResolver.js';

export { gatheringAwardableSets } from './gatheringAwardableSets.js';

/** Stands in for `Roll` when `actor`'s roll data cannot be read, as the award could not roll then. */
class UnreadableRoll {
  constructor() {
    throw new Error('Fabricate | roll data could not be read');
  }
}

/** One refusal per amount `actor` cannot roll on `task`, worded as a configuration error; a
 * Failure set counts only while `failureAwards`, as `gatheringAwardableSets` reads it. */
export function gatheringAmountRefusals(task, actor, Roll = diceEngine(), { failureAwards } = {}) {
  const sets = gatheringAwardableSets(task, { failureAwards });
  if (sets.length === 0 || typeof Roll !== 'function') return [];
  try {
    return rolledAmountRefusals(sets, Roll, actor?.getRollData?.() ?? {});
  } catch {
    return rolledAmountRefusals(sets, UnreadableRoll, {});
  }
}
