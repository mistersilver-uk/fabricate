/**
 * What the Circumstances card states about a roll: its reading ("Rolls 1 to 100") and each range's
 * odds on it. An exact `NdF ± k` roll or a constant is counted exactly; any other roll is sampled
 * {@link ODDS_SAMPLES} times through the Preview's seeded die, so the same roll always reads the same.
 * Every key is a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { exactRollSpan } from '../../../../../systems/iterative/circumstanceReadiness.js';
import {
  analyzeIterativeExpression,
  evaluateIterativeExpression,
} from '../../../../../systems/iterative/expression.js';
import { trimString } from '../../../../../utils/scalars.js';
import { interpolate } from '../checks/checksCopy.js';
import { createPreviewRollDie } from '../recipe/iterative/preview/previewDice.js';

/** The seed every sampled roll's Twister is built with, so a reading never moves between draws. */
export const CIRCUMSTANCE_ODDS_SEED = 0x0c_1c_5e_ed;
export const ODDS_SAMPLES = 4000;

/** The most convolution steps, about `count² · faces² / 2`, an exact roll is counted in before it is sampled instead. */
const EXACT_WORK = 5_000_000;
const PROFILE = 'circumstanceRoll';
const NO_ROOTS = Object.freeze({
  counters: new Map(),
  min: new Map(),
  max: new Map(),
  target: new Map(),
});
const refuseDie = () => {
  throw new Error('a constant draws no die');
};

const readsRoot = ({ roots }) =>
  roots.sessionCount ||
  ['counter', 'min', 'max', 'target', 'recipe', 'status', 'circumstance'].some(
    (kind) => roots[kind].length > 0
  );

/** The totals of `count` dice of `faces` faces, each with its probability, shifted by `shift`. */
function convolved(count, faces, shift) {
  let cells = [1];
  for (let die = 0; die < count; die += 1) {
    const next = Array.from({ length: cells.length + faces - 1 }, () => 0);
    for (const [at, p] of cells.entries()) {
      for (let face = 0; face < faces; face += 1) next[at + face] += p / faces;
    }
    cells = next;
  }
  return cells.map((p, at) => ({ total: at + count + shift, p }));
}

/** The exact distribution of an `NdF ± k` roll small enough to count, else `null`. */
function exactDistribution(roll) {
  const span = exactRollSpan(roll);
  const match = span && /^(\d*)d(\d+)/u.exec(trimString(roll));
  if (!match) return null;
  const count = match[1] === '' ? 1 : Number(match[1]);
  const faces = Number(match[2]);
  if (count < 1 || faces < 1 || (count * count * faces * faces) / 2 > EXACT_WORK) return null;
  return convolved(count, faces, span.low - count);
}

const constantOf = (roll) => {
  const outcome = evaluateIterativeExpression(roll, {
    profile: PROFILE,
    roots: NO_ROOTS,
    rollDie: refuseDie,
  });
  return outcome.ok ? outcome.value : null;
};

/**
 * {@link ODDS_SAMPLES} totals of `roll` over one Twister seeded with {@link CIRCUMSTANCE_ODDS_SEED},
 * as `{ totals }`, or `{ reason }` for the first draw that failed.
 */
function sampledTotals(roll, Twister) {
  const rollDie = createPreviewRollDie(CIRCUMSTANCE_ODDS_SEED, Twister);
  const totals = [];
  for (let drawn = 0; drawn < ODDS_SAMPLES; drawn += 1) {
    const outcome = evaluateIterativeExpression(roll, {
      profile: PROFILE,
      roots: NO_ROOTS,
      rollDie,
    });
    if (!outcome.ok) return { reason: outcome.reason };
    totals.push(outcome.value);
  }
  return { totals };
}

/**
 * What `roll` is: `{ kind: 'exact', cells }`, `{ kind: 'sampled', cells }` (each cell
 * `{ total, p }`), `{ kind: 'varies' }` when it reads workpiece state, or `{ kind: 'none' }` when
 * it does not parse or no die can be drawn.
 */
function distributionOf(roll, Twister) {
  const analysis = analyzeIterativeExpression(roll, PROFILE);
  if (!analysis.ok || analysis.explodeUnbounded) return { kind: 'none' };
  if (readsRoot(analysis)) return { kind: 'varies' };
  const exact = exactDistribution(roll);
  if (exact) return { kind: 'exact', cells: exact };
  const constant = constantOf(roll);
  if (constant !== null) return { kind: 'exact', cells: [{ total: constant, p: 1 }] };
  const { totals, reason } = sampledTotals(roll, Twister);
  if (reason === 'roll-unavailable') return { kind: 'none' };
  if (!totals) return { kind: 'varies' };
  return { kind: 'sampled', cells: totals.map((total) => ({ total, p: 1 / totals.length })) };
}

/**
 * A reader of rolls, `(roll) => distribution`, remembering each roll it has read so an edit
 * elsewhere on the card draws no die. `Twister` is the sampled rolls' generator class.
 */
export function createOddsReader(Twister = globalThis.foundry?.dice?.MersenneTwister) {
  const read = new Map();
  return (roll) => {
    const key = trimString(roll);
    if (!read.has(key)) read.set(key, distributionOf(key, Twister));
    return read.get(key);
  };
}

const inRange = (total, { min, max }) => (min ?? -Infinity) <= total && total <= (max ?? Infinity);

/**
 * The odds a `range` (`{ min, max }` with an open end `null`, or `null`) is met on a distribution:
 * "N%" exact, "≈N%" sampled, "Follow-up only" with no range, "Varies" for a roll reading
 * workpiece state, else `''`.
 */
export function rangeOddsText(distribution, range, text) {
  if (range == null) {
    return text('FABRICATE.Admin.Manager.Iterative.Circumstances.FollowOnly', 'Follow-up only');
  }
  if (distribution.kind === 'varies') {
    return text('FABRICATE.Admin.Manager.Iterative.Circumstances.Varies', 'Varies');
  }
  if (distribution.kind === 'none') return '';
  const p = distribution.cells.reduce(
    (sum, cell) => sum + (inRange(cell.total, range) ? cell.p : 0),
    0
  );
  const percent = Math.round(p * 100);
  return distribution.kind === 'exact'
    ? interpolate(text('FABRICATE.Admin.Manager.Iterative.Circumstances.OddsExact', '{percent}%'), {
        percent,
      })
    : interpolate(
        text('FABRICATE.Admin.Manager.Iterative.Circumstances.OddsSampled', '≈{percent}%'),
        { percent }
      );
}

/** The roll field's reading: "Rolls {lo} to {hi}" for an exact roll or a constant, else "Dice and character data", or `''` for one that does not parse. */
export function rollReadingText(roll, text) {
  const analysis = analyzeIterativeExpression(trimString(roll), PROFILE);
  if (!analysis.ok) return '';
  const span = exactRollSpan(roll);
  const constant = span || readsRoot(analysis) ? null : constantOf(trimString(roll));
  const bounds = span ?? (constant === null ? null : { low: constant, high: constant });
  if (!bounds) {
    return text(
      'FABRICATE.Admin.Manager.Iterative.Circumstances.RollVaries',
      'Dice and character data'
    );
  }
  return interpolate(
    text('FABRICATE.Admin.Manager.Iterative.Circumstances.RollReading', 'Rolls {lo} to {hi}'),
    { lo: bounds.low, hi: bounds.high }
  );
}
