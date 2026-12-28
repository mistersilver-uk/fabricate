/**
 * One table of Progressive gathering award steps that the engine and the task rail's ladder both
 * read, so they cannot disagree: each row's step costs (a component's difficulty, `null` for none),
 * award card and rolled total, and what each reader expects. `meta` is the award report the engine
 * publishes on a player's attempt, which the engine test pins; `thresholds` is each step's
 * "Reached at" total in authored order, null for a step no total reaches; `states` is each
 * authored step's ladder state read from that report. Steps are `s1`, `s2`, … in authored order,
 * each naming component `c1`, `c2`, … unless `components` names them.
 *
 * A row with `order` is a player's start that sends it, under a task that allows re-ordering
 * unless `reorder` is false; the engine keeps only the ids that name a step, once each. The task
 * rail's try-out roll rolls the editor's draft, which no start sends an order for, so it spends
 * the authored order: such a row's `sandbox` gives the report and states that roll reads, and a
 * row without one reads the same on both.
 *
 * A row whose step has no usable cost is `refused` at start with that code, by the engine and by
 * the rail's roll alike (`meta: null`), and the ladder draws a null threshold for that step before
 * a roll; no reader may drop it.
 */

const meta = ({ awarded, remaining, partial = null, halted = null, met = [], order = null }) => ({
  awardedResultIds: awarded,
  remaining,
  partialResultId: partial,
  haltedResultId: halted,
  skippedResultIds: [],
  ...(met.length > 0 && { metResultIds: met }),
  ...(order && { resultOrder: order }),
});

/** What the rail's roll reads on the order rows' steps, spent in authored order. */
const AUTHORED_ORDER = Object.freeze({
  meta: meta({ awarded: ['s1'], remaining: 2, halted: 's2' }),
  states: ['granted', 'notReached', 'notReached'],
});

export const PROGRESSIVE_STAGE_TABLE = Object.freeze([
  {
    id: 'equal-all',
    award: { awardMode: 'equal' },
    costs: [5, 4, 3, 2],
    total: 12,
    meta: meta({ awarded: ['s1', 's2', 's3'], remaining: 0, halted: 's4' }),
    thresholds: [5, 9, 12, 14],
    states: ['granted', 'granted', 'granted', 'notReached'],
  },
  {
    id: 'equal-highest',
    award: { awardMode: 'equal', awardStages: 'highest' },
    costs: [5, 4, 3, 2],
    total: 12,
    meta: meta({ awarded: ['s3'], remaining: 0, halted: 's4', met: ['s1', 's2'] }),
    thresholds: [5, 9, 12, 14],
    states: ['skipped', 'skipped', 'granted', 'notReached'],
  },
  {
    id: 'exceed-all',
    award: { awardMode: 'exceed' },
    costs: [5, 4, 3],
    total: 9,
    meta: meta({ awarded: ['s1'], remaining: 4, halted: 's2' }),
    thresholds: [6, 10, 13],
    states: ['granted', 'notReached', 'notReached'],
  },
  {
    id: 'exceed-highest',
    award: { awardMode: 'exceed', awardStages: 'highest' },
    costs: [5, 4, 3],
    total: 13,
    meta: meta({ awarded: ['s3'], remaining: 1, met: ['s1', 's2'] }),
    thresholds: [6, 10, 13],
    states: ['skipped', 'skipped', 'granted'],
  },
  {
    id: 'partial',
    award: { awardMode: 'partial' },
    costs: [5, 4, 3],
    total: 7,
    meta: meta({ awarded: ['s1', 's2'], remaining: 0, partial: 's2' }),
    thresholds: [1, 6, 10],
    states: ['granted', 'partial', 'notReached'],
  },
  {
    // A partial award grants every step it covers: "highest only" does not apply to it.
    id: 'partial-highest',
    award: { awardMode: 'partial', awardStages: 'highest' },
    costs: [5, 4, 3],
    total: 7,
    meta: meta({ awarded: ['s1', 's2'], remaining: 0, partial: 's2' }),
    thresholds: [1, 6, 10],
    states: ['granted', 'partial', 'notReached'],
  },
  {
    // An unknown award mode is read as the default, every step at an equal total.
    id: 'unknown-mode',
    award: { awardMode: 'bogus' },
    costs: [2, 2],
    total: 3,
    meta: meta({ awarded: ['s1'], remaining: 1, halted: 's2' }),
    thresholds: [2, 4],
    states: ['granted', 'notReached'],
  },
  {
    id: 'fraction',
    award: { awardMode: 'equal' },
    costs: [2.5, 2],
    total: 5,
    meta: meta({ awarded: ['s1', 's2'], remaining: 0.5 }),
    thresholds: [3, 5],
    states: ['granted', 'granted'],
  },
  {
    // One component on two steps awards it twice where the total covers both.
    id: 'component-twice',
    award: { awardMode: 'equal' },
    costs: [3, 3],
    components: ['c1', 'c1'],
    total: 5,
    meta: meta({ awarded: ['s1'], remaining: 2, halted: 's2' }),
    thresholds: [3, 6],
    states: ['granted', 'notReached'],
  },
  {
    id: 'nothing',
    award: { awardMode: 'equal' },
    costs: [2],
    total: 0,
    meta: meta({ awarded: [], remaining: 0, halted: 's1' }),
    thresholds: [2],
    states: ['notReached'],
  },
  {
    // A player's order: s3 is spent first, and the 4 left is short of s1's 5.
    id: 'order-custom',
    award: { awardMode: 'equal' },
    costs: [5, 4, 3],
    order: ['s3', 's1', 's2'],
    total: 7,
    meta: meta({ awarded: ['s3'], remaining: 4, halted: 's1', order: ['s3', 's1', 's2'] }),
    thresholds: [5, 9, 12],
    states: ['notReached', 'notReached', 'granted'],
    sandbox: AUTHORED_ORDER,
  },
  {
    // A task that forbids re-ordering spends its authored order whatever a start sends.
    id: 'order-forbidden',
    award: { awardMode: 'equal' },
    costs: [5, 4, 3],
    order: ['s3', 's1', 's2'],
    reorder: false,
    total: 7,
    meta: AUTHORED_ORDER.meta,
    thresholds: [5, 9, 12],
    states: AUTHORED_ORDER.states,
  },
  {
    // A forged order keeps only its strings that name a step, once each; the rest follow as
    // authored.
    id: 'order-forged',
    award: { awardMode: 'equal' },
    costs: [5, 4, 3],
    order: [7, 's3', 's3', 'unknown', null],
    total: 7,
    meta: meta({ awarded: ['s3'], remaining: 4, halted: 's1', order: ['s3'] }),
    thresholds: [5, 9, 12],
    states: ['notReached', 'notReached', 'granted'],
    sandbox: AUTHORED_ORDER,
  },
  {
    id: 'cost-zero',
    award: { awardMode: 'equal' },
    costs: [0, 3],
    total: 8,
    refused: 'TASK_MISCONFIGURED',
    meta: null,
    thresholds: [null, 3],
    states: [null, null],
  },
  {
    id: 'cost-none',
    award: { awardMode: 'equal' },
    costs: [null, 3],
    total: 8,
    refused: 'TASK_MISCONFIGURED',
    meta: null,
    thresholds: [null, 3],
    states: [null, null],
  },
]);

/** A row's step results, in authored order. */
export function stageResults(row) {
  return row.costs.map((_, index) => ({
    id: `s${index + 1}`,
    componentId: row.components?.[index] ?? `c${index + 1}`,
    quantity: 1,
  }));
}

/** `meta` as the engine reports it, with every step in the order spent: the kept order's steps
 * first, then the rest as authored. */
export function withSpentSteps(meta, row) {
  if (!meta) return meta;
  const results = stageResults(row);
  const kept = (meta.resultOrder ?? []).map((id) => results.find((result) => result.id === id));
  const spent = [...kept, ...results.filter((result) => !kept.includes(result))];
  return { ...meta, steps: spent.map(({ id, componentId }) => ({ id, componentId })) };
}

/** What the rail's try-out roll reads on a row: its `sandbox`, else the row's own. */
export function sandboxReading(row) {
  return { meta: row.sandbox?.meta ?? row.meta, states: row.sandbox?.states ?? row.states };
}

/** A row's components, each once, with its cost as its difficulty; a null cost stores none. */
export function stageComponents(row, extra = {}) {
  const byId = new Map();
  for (const [index, result] of stageResults(row).entries()) {
    const cost = row.costs[index];
    byId.set(result.componentId, {
      id: result.componentId,
      name: `Step component ${result.componentId}`,
      img: '',
      ...(cost !== null && { difficulty: cost }),
      ...extra,
    });
  }
  return [...byId.values()];
}
