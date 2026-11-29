/**
 * The dice a dry run's start formulas and effects draw (`resolution-modes` § Iterative Attempt
 * Resolution): a seeded Mersenne Twister the Preview owns, mapped as the runtime die is, so
 * `CONFIG.Dice.randomUniform` is never read, replaced or reseeded for them.
 */
import { createFoundryRollDie } from '../../../../../../../bootstrap/iterativeRollDie.js';

/** A new dry run's seed, minted only when a dry run is created. */
export const newPreviewSeed = () => Date.now() >>> 0;

/** `rollDie(faces)` over `new Twister(seed)`, built on the first draw; with no `Twister` every draw throws. */
export function createPreviewRollDie(seed, Twister = globalThis.foundry?.dice?.MersenneTwister) {
  let twister = null;
  return createFoundryRollDie(() => {
    if (typeof Twister !== 'function') throw new TypeError('No Mersenne Twister is available');
    twister ??= new Twister(seed);
    return twister.random();
  });
}

/** The die a dry resolution passes, which draws nothing and refuses every dice amount. */
export function refusingRollDie() {
  throw new Error('A dry resolution draws no dice');
}
