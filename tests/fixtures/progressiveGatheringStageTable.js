/**
 * One table of Progressive gathering award steps that the engine and the task rail's ladder both
 * read, so they cannot disagree: each row's step costs (a component's difficulty, `null` for none),
 * award card and rolled total, and what each reader expects. `meta` is the award report the engine
 * publishes on the attempt, which the engine test pins and the mounted ladder is answered with;
 * `thresholds` is each step's "Reached at" total, null for a step no total reaches; `states` is
 * each step's ladder state. A row whose step has no usable cost expects a refused attempt from
 * the engine (`meta: null`) and a null threshold for that step from the ladder; no reader may drop
 * it. Steps are `s1`, `s2`, … in authored order, each naming component `c1`, `c2`, … unless
 * `components` names them.
 */

const meta = ({ awarded, remaining, partial = null, halted = null, met = [] }) => ({
  awardedResultIds: awarded,
  remaining,
  partialResultId: partial,
  haltedResultId: halted,
  skippedResultIds: [],
  ...(met.length > 0 && { metResultIds: met }),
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
    id: 'cost-zero',
    award: { awardMode: 'equal' },
    costs: [0, 3],
    total: 8,
    meta: null,
    thresholds: [null, 3],
    states: [null, null],
  },
  {
    id: 'cost-none',
    award: { awardMode: 'equal' },
    costs: [null, 3],
    total: 8,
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
