/**
 * The odds a d100 gathering task offers at its authored chances: each face of the attempt's one
 * d100 is settled as the engine settles it, the task's own flat modifier included, so only
 * conditions and character modifiers are left out.
 */
import { d100Rule } from './gatheringD100Rule.js';
import { clampDropRate, dropThreshold, numericModifier } from './gatheringRichStateInternals.js';
import { normalizeGatheringRules, selectDrops } from './gatheringRules.js';

const FACES = 100;

/** The fields `selectDrops` reads, as the engine's rolled rows carry them: the task's modifier
 *  moves a rule's effective chance, which the rarest modes compare. `selectDrops` clones what it
 *  keeps, so it is handed nothing more. */
const slimRows = (rows, modifier) =>
  rows.map(({ rank, finalDropRate }) => ({ rank, finalDropRate, modifier }));

/** The rules one face drops: none below the failure rule, which reads the raw face; otherwise
 *  each rule the face with the task's modifier reaches. */
const droppedOn = (face, slim, failingFaces, modifier) =>
  face <= failingFaces
    ? []
    : slim.filter((entry) => face + modifier >= dropThreshold(entry.finalDropRate));

/** The task's enabled drop rules, ranked in authored order, at their authored chances. */
function authoredRows(task) {
  const rows = task?.dropRows ?? task?.itemDrops;
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row && row.enabled !== false)
    .map((row, rank) => ({ row, rank, finalDropRate: clampDropRate(row.dropRate) }));
}

/**
 * One task's odds under `system`'s failure rule and `rules`: `nothing` (0–1) is the share of faces
 * that award nothing, `drops` the drop rules an attempt awards on average, and `rarest` its least
 * likely rule, the earlier on a tie, with the share of faces it drops on (0–1).
 */
export function d100TaskOdds(task, { system, rules } = {}) {
  const rows = authoredRows(task);
  const failingFaces = d100Rule.failingFaces(system);
  const { rewardSelectionMode, rewardLimit } = normalizeGatheringRules(rules);
  const modifier = numericModifier(task?.gatheringModifier, 0);
  const slim = slimRows(rows, modifier);
  const rarest = rows.reduce(
    (least, entry) => (!least || entry.finalDropRate < least.finalDropRate ? entry : least),
    null
  );
  let awarded = 0;
  let empty = 0;
  let rarestHits = 0;
  for (let face = 1; face <= FACES; face += 1) {
    const dropped = droppedOn(face, slim, failingFaces, modifier);
    const count = selectDrops(dropped, rewardSelectionMode, rewardLimit).length;
    awarded += count;
    if (count === 0) empty += 1;
    if (rarest && dropped.some((entry) => entry.rank === rarest.rank)) rarestHits += 1;
  }
  return {
    task,
    rules: rows.length,
    nothing: empty / FACES,
    drops: awarded / FACES,
    rarest: rarest ? { row: rarest.row, chance: rarestHits / FACES } : null,
  };
}

/** Every enabled task's odds, the likeliest to find nothing first, then the smallest haul. */
export function d100OddsByTask(tasks, options = {}) {
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => task && task.enabled !== false)
    .map((task) => d100TaskOdds(task, options))
    .sort((left, right) => right.nothing - left.nothing || left.drops - right.drops);
}

/**
 * The ids of the task's enabled drop rules that some face of the one d100 hits but `rules` never
 * keep, at authored chances under `system`'s failure rule: whenever such a rule hits, the Rewards
 * rule keeps another instead.
 */
export function d100NeverGranted(task, { system, rules } = {}) {
  const rows = authoredRows(task);
  const failingFaces = d100Rule.failingFaces(system);
  const { rewardSelectionMode, rewardLimit } = normalizeGatheringRules(rules);
  const modifier = numericModifier(task?.gatheringModifier, 0);
  const slim = slimRows(rows, modifier);
  const hit = new Set();
  const kept = new Set();
  for (let face = 1; face <= FACES; face += 1) {
    const dropped = droppedOn(face, slim, failingFaces, modifier);
    for (const entry of dropped) hit.add(entry.rank);
    for (const entry of selectDrops(dropped, rewardSelectionMode, rewardLimit))
      kept.add(entry.rank);
  }
  return rows.filter(({ rank }) => hit.has(rank) && !kept.has(rank)).map(({ row }) => row.id);
}
