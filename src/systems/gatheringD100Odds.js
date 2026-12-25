/**
 * The odds a d100 gathering task offers at its authored chances: each face of the attempt's one
 * d100 is settled as the engine settles it, so conditions and character modifiers are left out.
 */
import { d100Rule } from './gatheringD100Rule.js';
import { anyFindChance } from './gatheringD100Settle.js';
import { clampDropRate, dropThreshold } from './gatheringRichStateInternals.js';
import { normalizeGatheringRules, selectDrops } from './gatheringRules.js';

const FACES = 100;

/** The task's enabled drop rules, ranked in authored order, at their authored chances. */
function authoredRows(task) {
  const rows = task?.dropRows ?? task?.itemDrops;
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row && row.enabled !== false)
    .map((row, rank) => ({ row, rank, finalDropRate: clampDropRate(row.dropRate) }));
}

/** How many drop rules an attempt showing `face` awards: none on a failing face. */
function awardedAt(face, rows, rules, failingFaces) {
  if (face <= failingFaces) return 0;
  const dropped = rows.filter((entry) => face >= dropThreshold(entry.finalDropRate));
  return selectDrops(dropped, rules.rewardSelectionMode, rules.rewardLimit).length;
}

/**
 * One task's odds under `system`'s failure rule and `rules`: `nothing` (0–1) is the chance an
 * attempt finds nothing, `drops` the drop rules an attempt awards on average, `share` that as a
 * fraction of the task's rules, and `rarest` its least likely rule with its listed chance (0–1).
 */
export function d100TaskOdds(task, { system, rules } = {}) {
  const rows = authoredRows(task);
  const failingFaces = d100Rule.failingFaces(system);
  const normalized = normalizeGatheringRules(rules);
  let awarded = 0;
  for (let face = 1; face <= FACES; face += 1) {
    awarded += awardedAt(face, rows, normalized, failingFaces);
  }
  const listed = (entry) => d100Rule.listedRate(entry.finalDropRate, failingFaces) / 100;
  const rarest = rows.reduce(
    (least, entry) => (!least || entry.finalDropRate < least.finalDropRate ? entry : least),
    null
  );
  const drops = awarded / FACES;
  return {
    task,
    rules: rows.length,
    nothing: 1 - anyFindChance(rows.map(listed)),
    drops,
    share: rows.length > 0 ? drops / rows.length : 0,
    rarest: rarest ? { row: rarest.row, chance: listed(rarest) } : null,
  };
}

/** Every enabled task's odds, the likeliest to find nothing first, then the smallest haul. */
export function d100OddsByTask(tasks, options = {}) {
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => task && task.enabled !== false)
    .map((task) => d100TaskOdds(task, options))
    .sort((left, right) => right.nothing - left.nothing || left.drops - right.drops);
}
