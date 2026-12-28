/**
 * What a finished gathering run credited and awarded, its attempt's and its settled picks', for the
 * chat card and the Journal. An opaque blind run's receipt names no credit.
 */
import { iterableToArray } from '../utils/scalars.js';

export const GATHERING_REWARDS_EFFECT_ID = 'rewards';

/** Each credit `run` made, its attempt's then its settled picks'; none before it ran. */
export function gatheringRunCredits(run) {
  const effects = iterableToArray(run?.executionJournal?.effects);
  const effect = effects.find((entry) => entry?.effectId === GATHERING_REWARDS_EFFECT_ID);
  const attempt =
    effect?.phase === 'applied' ? iterableToArray(effect?.receipt?.currencyCredits) : [];
  return [...attempt, ...iterableToArray(run?.currencyCredits)];
}

/** The picks `run` settled: a current run's own list, which starts empty and holds picks alone. */
function settledPicks(run) {
  const choices = iterableToArray(run?.pendingAwardChoices);
  const picked = choices.some((choice) => choice?.outcome === 'awarded');
  return picked ? iterableToArray(run?.createdResults) : [];
}

/** The attempt's item receipts `items` and `run`'s settled picks, carrying its credits. */
export const withRunCredits = (items, run) =>
  Object.defineProperty([...items, ...settledPicks(run)], 'currencyCredits', {
    value: gatheringRunCredits(run),
  });
