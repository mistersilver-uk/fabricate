/**
 * The Resource nodes card's sentences: the summary of the defaults for a new pool, two whole
 * sentences, and the pool strip's lines, which count tasks. `text(key, fallback, data)` localizes.
 * Each counted phrase is a pair of `[key, fallback]`, one for a count of 1 and one for the rest.
 */

import { respawnGainAmount } from '../../../../../systems/gatheringNodeConfig.js';
import { formulaRolls, hasRollDataPath } from '../../../../../utils/rollFormulaRollability.js';
import { recordNodePool } from '../environment/recordNodePool.js';

const counted = (text, count, [one, other], data = {}) =>
  count === 1 ? text(...one, data) : text(...other, { count, ...data });

const INTERVALS = {
  minutes: [
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.minutes', 'minute'],
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.minutesMany', '{count} minutes'],
  ],
  hours: [
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.hours', 'hour'],
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.hoursMany', '{count} hours'],
  ],
  days: [
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.days', 'day'],
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.daysMany', '{count} days'],
  ],
  weeks: [
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.weeks', 'week'],
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Interval.weeksMany', '{count} weeks'],
  ],
};

const START = {
  onSuccess: [
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.StartSuccessOne',
      'New pools start with 1 node and lose it on a success.',
    ],
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.StartSuccess',
      'New pools start with {count} nodes and lose one on each success.',
    ],
  ],
  onStart: [
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.StartAttemptOne',
      'New pools start with 1 node and lose it when an attempt starts.',
    ],
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.StartAttempt',
      'New pools start with {count} nodes and lose one when an attempt starts.',
    ],
  ],
};

const REGAIN = [
  ['FABRICATE.Admin.Manager.Economy.NodesCard.RegainOne', 'They regain 1 node every {interval}.'],
  [
    'FABRICATE.Admin.Manager.Economy.NodesCard.Regain',
    'They regain {amount} nodes every {interval}.',
  ],
];

const STRIP = {
  pools: [
    ['FABRICATE.Admin.Manager.Economy.NodesCard.PoolsOne', '1 task has a node pool.'],
    ['FABRICATE.Admin.Manager.Economy.NodesCard.Pools', '{count} tasks have a node pool.'],
  ],
  'none-empty': [
    ['FABRICATE.Admin.Manager.Economy.NodesCard.NoneEmptyOne', 'It is not empty.'],
    ['FABRICATE.Admin.Manager.Economy.NodesCard.NoneEmpty', 'None of them is empty.'],
  ],
  refilling: [
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.RefillingOne',
      '1 is empty in at least one environment and will refill.',
    ],
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.Refilling',
      '{count} are empty in at least one environment and will refill.',
    ],
  ],
  restock: [
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.RestockOne',
      '1 is empty in at least one environment and needs a restock.',
    ],
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.Restock',
      '{count} are empty in at least one environment and need a restock.',
    ],
  ],
  gone: [
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.GoneOne',
      '1 is gone for good in at least one environment.',
    ],
    [
      'FABRICATE.Admin.Manager.Economy.NodesCard.Gone',
      '{count} are gone for good in at least one environment.',
    ],
  ],
};

/** "day" or "3 days", from the eight interval keys. */
export function intervalPhrase(respawn, text) {
  const forms = INTERVALS[respawn?.intervalUnit] ?? INTERVALS.days;
  return counted(text, Math.max(1, Math.floor(Number(respawn?.intervalAmount)) || 1), forms);
}

/** The two summary sentences for `defaults`, a normalised node pool default. */
export function nodeDefaultsSummary(defaults, text) {
  const count = Math.max(1, Number(defaults?.max) || 1);
  const start = START[defaults?.depletionTiming] ?? START.onStart;
  return [counted(text, count, start), respawnSentence(defaults?.respawn ?? {}, text)];
}

function respawnSentence(respawn, text) {
  if (respawn.policy === 'nonRegenerating') {
    return text('FABRICATE.Admin.Manager.Economy.NodesCard.Never', 'They never come back.');
  }
  if (respawn.policy !== 'overTime') {
    return text(
      'FABRICATE.Admin.Manager.Economy.NodesCard.Manual',
      'They come back only when you restock them.'
    );
  }
  const interval = intervalPhrase(respawn, text);
  if (respawn.gainMode === 'refill') {
    return text(
      'FABRICATE.Admin.Manager.Economy.NodesCard.Refill',
      'They refill to full every {interval}.',
      { interval }
    );
  }
  if (respawn.gainMode === 'expression') {
    // Dice that cannot be rolled are never repeated as a rule; the field shows them, marked.
    const formula = String(respawn.amountExpression ?? '').trim();
    if (formula === '' || hasRollDataPath(formula) || !formulaRolls(formula)) {
      return text(
        'FABRICATE.Admin.Manager.Economy.NodesCard.DiceUnreadable',
        'They regain a rolled number of nodes every {interval}.',
        { interval }
      );
    }
    return text(
      'FABRICATE.Admin.Manager.Economy.NodesCard.Dice',
      'They regain {formula} nodes every {interval}.',
      { formula, interval }
    );
  }
  if (respawn.gainMode === 'chance') {
    return text(
      'FABRICATE.Admin.Manager.Economy.NodesCard.Chance',
      'They may regain one node every {interval}.',
      { interval }
    );
  }
  const amount = respawnGainAmount(respawn.gainAmount);
  return counted(text, amount, REGAIN, { amount, interval });
}

/** Whether a world-time rule ever brings nodes back: the engine never respawns at an interval of 0. */
function comesBack(respawn) {
  const every = respawn?.intervalUnit
    ? Number(respawn.intervalAmount)
    : Number(respawn?.intervalSeconds);
  return respawn?.policy === 'overTime' && every > 0;
}

/** Whether `task`'s pool is empty in an environment that stores it; an unseeded one is full. */
function emptySomewhere(task, environments) {
  return environments.some((environment) => {
    if (!environment?.nodeRuntime?.[task.id]) return false;
    const pool = recordNodePool('task', { id: task.id, record: task }, environment);
    return pool.hasNodes && pool.current <= 0;
  });
}

/** The pool strip's lines, `{ id, text }`, each drawn only when it applies. */
export function nodePoolStrip({ tasks = [], environments = [] } = {}, text) {
  const pooled = (Array.isArray(tasks) ? tasks : []).filter((task) => Number(task?.nodes?.max) > 0);
  if (pooled.length === 0) {
    const none = text(
      'FABRICATE.Admin.Manager.Economy.NodesCard.NoPools',
      'No task has a node pool yet.'
    );
    return [{ id: 'none', text: none }];
  }
  const places = Array.isArray(environments) ? environments : [];
  const empty = { refilling: 0, restock: 0, gone: 0 };
  // A world-time pool at an interval of 0 never comes back, so it waits for a restock.
  const kindOf = ({ respawn } = {}) => {
    if (respawn?.policy === 'nonRegenerating') return 'gone';
    return comesBack(respawn) ? 'refilling' : 'restock';
  };
  for (const task of pooled) {
    if (emptySomewhere(task, places)) empty[kindOf(task.nodes)] += 1;
  }
  const line = (id, count) => ({ id, text: counted(text, count, STRIP[id]) });
  const lines = [line('pools', pooled.length)];
  if (empty.refilling + empty.restock + empty.gone === 0) {
    return [...lines, line('none-empty', pooled.length)];
  }
  for (const id of ['refilling', 'restock', 'gone']) {
    if (empty[id] > 0) lines.push(line(id, empty[id]));
  }
  return lines;
}
