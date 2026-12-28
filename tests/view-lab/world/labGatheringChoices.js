/**
 * The `gatheringSystemMode` seeds for a gathering result set holding a choice group. Each starts
 * from a seed of `labGatheringSystemMode.js` and gives one set a group: Tend the Slow Bloom's
 * Success set under Simple, the player choosing any one, up to two, or a rolled draw of 1d3 with
 * replacement; the first tier's set of Forage for Herbs under Routed; Scrape Ridge Moss's Failure
 * set under d100; a Success set whose group holds an all-of alternative, which the one rule
 * refuses; and Forage for Herbs found in blind Shadow Thicket, its Success set offering a pick,
 * or, under Routed and d100, its first tier's set or its Failure set holding the pick alone.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const SLOWBLOOM = 'hb-task-slowbloom';
const FORAGE = 'hb-task-forage';
const MOSS = 'hb-task-ridgemoss';
const THICKET = 'hb-env-thicket';
const GATHERER = 'lab-actor-brenna';

const member = (id, componentId, quantity, range = null) => ({
  id: `lab-choice-${id}`,
  componentId,
  quantity,
  ...(range && { selectionRange: { from: range[0], to: range[1] } }),
});

const ANY_ONE = {
  id: 'lab-choice-group',
  alternatives: [member('frostcap', 'hb-frostcap', 1), member('bark', 'hb-bitterbark', 2)],
};
const UP_TO = {
  ...ANY_ONE,
  awardStrategy: 'upTo',
  awardCount: 2,
  alternatives: [...ANY_ONE.alternatives, member('moonleaf', 'hb-moonleaf', 1)],
};
const DRAW = {
  id: 'lab-choice-group',
  chooser: 'rolled',
  awardStrategy: 'upTo',
  awardCountFormula: '1d3',
  withReplacement: true,
  selectionFormula: '1d20',
  alternatives: [
    member('frostcap', 'hb-frostcap', 1, [1, 10]),
    member('bark', 'hb-bitterbark', 1, [11, 20]),
  ],
};
const ALL_OF = {
  id: 'lab-choice-group',
  alternatives: [
    member('frostcap', 'hb-frostcap', 1),
    {
      id: 'lab-choice-bundle',
      allOf: [member('bundle-bark', 'hb-bitterbark', 1), member('bundle-leaf', 'hb-moonleaf', 1)],
    },
  ],
};
const LEAD = { id: 'lab-choice-moonleaf-lead', componentId: 'hb-moonleaf', quantity: 1 };

/** Each flag: the seed it starts from, the task, which set (`success`, `failure` or `first`) and
 *  the group that set gains after its first row. */
export const CHOICE_SEEDS = Object.freeze({
  'choice-simple-anyone': {
    base: 'simple-check-on',
    task: SLOWBLOOM,
    set: 'success',
    group: ANY_ONE,
  },
  'choice-simple-upto-player': {
    base: 'simple-check-on',
    task: SLOWBLOOM,
    set: 'success',
    group: UP_TO,
  },
  'choice-simple-draw-rolled': {
    base: 'simple-check-on',
    task: SLOWBLOOM,
    set: 'success',
    group: DRAW,
  },
  'choice-simple-all-of': {
    base: 'simple-check-on',
    task: SLOWBLOOM,
    set: 'success',
    group: ALL_OF,
  },
  'choice-routed': { base: 'routed-try', task: FORAGE, set: 'first', group: ANY_ONE },
  'choice-d100-failure': { base: 'd100-failure-events', task: MOSS, set: 'failure', group: DRAW },
  // Forage for Herbs, found in blind Shadow Thicket, whose Success set offers the player a pick.
  'choice-blind-discovered': {
    base: 'simple-detail-discovered',
    task: FORAGE,
    set: 'success',
    group: UP_TO,
  },
  // The same found task under Routed and d100, a set holding the pick and nothing else.
  'choice-blind-routed': {
    base: 'routed-try',
    task: FORAGE,
    set: 'first',
    group: ANY_ONE,
    only: true,
    found: true,
  },
  'choice-blind-d100': {
    base: 'd100-failure-events',
    task: FORAGE,
    set: 'failure',
    group: ANY_ONE,
    only: true,
    found: true,
  },
});

/** The index of the set `which` names in `groups`, or -1. */
function setIndex(groups, which) {
  if (which === 'failure') return groups.findIndex((group) => group?.role === 'failure');
  return groups.findIndex((group) => group?.role !== 'failure');
}

function withGroup(task, seed) {
  if (task.id !== seed.task) return task;
  const groups = structuredClone(task.resultGroups ?? []);
  let at = setIndex(groups, seed.set);
  if (at < 0 && seed.set === 'failure') {
    at = groups.length;
    groups.push({ id: `${task.id}-failure`, name: 'Failure', role: 'failure', results: [] });
  } else if (at < 0) {
    groups.unshift({ id: `${task.id}-success`, name: 'Success', results: [] });
    at = 0;
  }
  const results = groups[at].results ?? [];
  // A Failure set keeps what it holds; any other set given none leads with one plain row.
  const lead = seed.set !== 'failure' && results.length === 0 ? [LEAD] : results;
  const kept = seed.only ? [] : lead;
  groups[at] = { ...groups[at], results: [...kept, structuredClone(seed.group)] };
  return { ...task, resultGroups: groups };
}

/** The gatherer's reveal of Forage for Herbs in Shadow Thicket, under the party's actor key. */
function reveal(content) {
  const key = `actor:Actor_${GATHERER}:${THICKET}:${FORAGE}`;
  const flags = (content.actorFlags ??= {});
  const state = (((flags[GATHERER] ??= {}).fabricate ??= {}).gatheringState ??= {});
  state.reveals = {
    ...state.reveals,
    [key]: { environmentId: THICKET, taskId: FORAGE, scope: 'party' },
  };
}

/** Seeds `flag` when it is one of `CHOICE_SEEDS`, starting from its base through `seedBase`. */
export function seedGatheringChoices(content, flag, seedBase) {
  const seed = CHOICE_SEEDS[flag];
  if (!seed) return false;
  seedBase(content, seed.base);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map((task) => withGroup(task, seed));
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map((task) =>
    withGroup(task, seed)
  );
  if (seed.found) reveal(content);
  return true;
}
