/**
 * The currency a finished gathering run credited, read from its credit effect's receipt, for the
 * readers that state an award: the chat card and the Journal. An opaque blind run's receipt names
 * none, so neither states one.
 */
import { iterableToArray } from '../utils/scalars.js';

export const GATHERING_REWARDS_EFFECT_ID = 'rewards';

/** Each credit `run` made, `{ resultId, unit, unitName, amount, rolled }`; none before it ran. */
export function gatheringRunCredits(run) {
  const effects = iterableToArray(run?.executionJournal?.effects);
  const effect = effects.find((entry) => entry?.effectId === GATHERING_REWARDS_EFFECT_ID);
  return effect?.phase === 'applied' ? iterableToArray(effect?.receipt?.currencyCredits) : [];
}

/** A copy of `items` carrying the currency `run` credited, as a field no list copies. */
export const withRunCredits = (items, run) =>
  Object.defineProperty([...items], 'currencyCredits', { value: gatheringRunCredits(run) });
