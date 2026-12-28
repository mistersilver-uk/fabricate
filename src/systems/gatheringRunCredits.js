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

const sameReceipt = (a, b) => a?.itemUuid === b?.itemUuid && a?.quantity === b?.quantity;

/** The picks `run`'s own list adds to `items`, read past a copy of the receipt it starts with. */
function settledPicks(items, run) {
  const picked = iterableToArray(run?.pendingAwardChoices).some(
    (choice) => choice?.outcome === 'awarded'
  );
  if (!picked) return [];
  const created = iterableToArray(run?.createdResults);
  const copied =
    items.length > 0 && items.every((item, index) => sameReceipt(item, created[index]));
  return copied ? created.slice(items.length) : created;
}

/** The attempt's item receipts `items` and `run`'s settled picks, carrying its credits. */
export const withRunCredits = (items, run) =>
  Object.defineProperty([...items, ...settledPicks(items, run)], 'currencyCredits', {
    value: gatheringRunCredits(run),
  });
