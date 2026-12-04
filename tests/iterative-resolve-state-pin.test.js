/**
 * Pins the Iterative Attempt resolver's outputs (#3165): every case asserts a whole result against a
 * literal, the die draws as `requested` faces, and that no frozen input was mutated.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  action,
  atLeast,
  cost,
  counter,
  deepFreeze,
  effect,
  instance,
  library,
  state,
  step,
} from './helpers/iterativeAttemptFixtures.js';
import { scriptedRollDie } from './helpers/scriptedRollDie.js';

const { applyingEffects, endingRules, resolveAttempt } =
  await import('../src/systems/iterative/resolveAttempt.js');
const { prepareIterativeStepStart } =
  await import('../src/systems/iterative/iterativeStepStart.js');

const OPEN = Object.freeze({ success: [atLeast('heat', 99)] });
const STATUSES = Object.freeze([
  { id: 'molten', label: 'Molten', maxStacks: 3 },
  { id: 'brittle', label: 'Brittle', maxStacks: 1 },
  { id: 'steady', label: 'Steady', maxStacks: 2 },
]);
const ALL = { combine: 'all' };
const held = (statusId, remaining, stacks = 1) => ({ statusId, remaining, stacks });
const status = (id, statusId, op, amount = '') => ({
  id,
  when: ALL,
  target: { kind: 'status', statusId },
  op,
  amount,
});
const every = (id, counterId, op, amount, rules = []) => ({
  id,
  when: { combine: 'all', ...(rules.length > 0 && { rules }) },
  target: { kind: 'counter', counterId },
  op,
  amount,
});
const modifier = (id, op, target, amount, extra = {}) => ({
  id,
  name: id,
  op,
  target,
  counterId: null,
  from: { kind: 'all' },
  amount,
  when: { combine: 'all', rules: [] },
  ...extra,
});
const rolled = (value, extra = {}) => ({ success: true, outcomeId: 'hit', value, ...extra });
const LANDED = Object.freeze({ success: true, outcomeId: 'hit', value: null, landed: true });

/** Normal 1-60, Good 61-90 (rolled follower to Poor on 1-2), Poor 91 and up. */
const table = () => ({
  enabled: true,
  startId: 'normal',
  roll: '1d100',
  list: [
    {
      id: 'normal',
      label: 'Normal',
      tint: null,
      range: { min: 1, max: 60 },
      next: null,
      checkBonus: 0,
    },
    {
      id: 'good',
      label: 'Good',
      tint: null,
      range: { min: 61, max: 90 },
      next: { circumstanceId: 'poor', always: false, roll: '1d6', range: { min: 1, max: 2 } },
      checkBonus: 2,
    },
    {
      id: 'poor',
      label: 'Poor',
      tint: null,
      range: { min: 91, max: null },
      next: null,
      checkBonus: -1,
    },
  ],
});
const withTable = (edit = () => {}) => {
  const circumstances = table();
  edit(circumstances);
  return circumstances;
};

/** Resolves one attempt on frozen inputs; the die script must be fully drawn. */
function go({
  stateExtra = {},
  values = {},
  act = {},
  lib = {},
  stepExtra = OPEN,
  check = null,
  advance,
  script = [],
  prereq,
} = {}) {
  const inputs = deepFreeze({
    state: state({ values, ...stateExtra }),
    action: action(act),
    stepTerms: library({
      stepIndex: 1,
      statuses: structuredClone(STATUSES),
      step: step(stepExtra),
      ...lib,
    }),
    rollData: { power: 3 },
    check,
    ...(prereq && { prerequisiteRollData: prereq }),
  });
  const before = structuredClone(inputs);
  const die = scriptedRollDie(script);
  const result = resolveAttempt({ ...inputs, advance, rollDie: die.rollDie });
  assert.deepStrictEqual(inputs, before, 'no input is mutated');
  die.assertDrained();
  return { result, requested: die.requested };
}

const CIRC = (extra = {}) => ({ circumstances: table(), ...extra });
const session = (extra = {}) => ({
  ...extra,
  stateExtra: { circumstanceId: 'normal', ...extra.stateExtra },
});

/** One recipe-valued stepTerms: Recipe Values, a step value, bounded instances with a target, a status, circumstances. */
const ROOTED = () => ({
  recipeValues: [
    { id: 'power', label: 'Power', defaultValue: 100 },
    { id: 'grain', label: 'Grain', defaultValue: 1 },
  ],
  circumstances: table(),
  stepValues: [{ recipeValueId: 'grain', value: 4 }],
});
const rootedLib = (extra = {}) => ({
  recipeValues: ROOTED().recipeValues,
  circumstances: table(),
  step: step({ ...OPEN, values: ROOTED().stepValues }),
  ...extra,
});
const SUM_ALL =
  '@counter.heat + 10*@counter.ember + 100*@min.heat + 1000*@max.heat + 10000*@target.heat + 100000*@recipe.grain + 1000000*@status.molten + 10000000*@circumstance.good + 100000000*@sessionCount';

const CASES = {
  'entry free no-check action': () => go({ act: { usesSession: false } }),
  'entry crafting session number': () => go({ stateExtra: { sessionCount: 2, attemptCount: 2 } }),
  'paid changed first-touch cancel set locked clamp': () =>
    go({
      stepExtra: { ...OPEN, lockedCounterIds: ['fuel'] },
      act: {
        costs: [cost('c1', 'ember', 2), cost('c2', 'heat', 1), cost('c3', 'fuel', 1)],
        effects: [
          effect('e1', 'heat', 'add', '3'),
          effect('e2', 'ember', 'add', '2'),
          effect('e3', 'ember', 'subtract', '2'),
          effect('e4', 'heat', 'set', '25'),
          effect('e5', 'fuel', 'add', '5'),
        ],
      },
    }),
  'adjustments cost and effect evidence with check value': () =>
    go({
      check: rolled(4),
      act: {
        check: 'roll',
        costs: [cost('c1', 'ember', 2)],
        effects: [effect('e1', 'heat', 'add', '1')],
      },
      lib: {
        actionAdjustments: [
          modifier('m1', 'add', 'cost', '1'),
          modifier('m2', 'add', 'increase', '@check.value'),
          modifier('m3', 'multiply', 'increase', '2'),
        ],
      },
    }),
  'adjustments landed check skips an amount reading check': () =>
    go({
      check: LANDED,
      act: {
        check: 'roll',
        effects: [effect('e1', 'heat', 'add', '1'), effect('e2', 'ember', 'add', '@check.value')],
      },
      lib: {
        check: { enabled: false, landingOutcomeId: 'hit' },
        actionAdjustments: [modifier('m2', 'add', 'increase', '@check.value')],
      },
    }),
  'effect dice read check value': () =>
    go({
      check: rolled(2),
      script: [3, 4],
      act: { check: 'roll', effects: [effect('e1', 'heat', 'add', '1d6 + @check.value + 1d4')] },
    }),
  'when value holds': () =>
    go({
      check: rolled(7),
      act: {
        check: 'roll',
        effects: [
          effect('e1', 'heat', 'add', '1', { combine: 'all', value: { op: '>=', value: 7 } }),
        ],
      },
    }),
  'when value fails': () =>
    go({
      check: rolled(6),
      act: {
        check: 'roll',
        effects: [
          effect('e1', 'heat', 'add', '1', { combine: 'all', value: { op: '>=', value: 7 } }),
        ],
      },
    }),
  'when value landed holds nothing': () =>
    go({
      check: LANDED,
      lib: { check: { enabled: false, landingOutcomeId: 'hit' } },
      act: {
        check: 'roll',
        effects: [
          effect('e1', 'heat', 'add', '1', { combine: 'all', value: { op: '>=', value: 0 } }),
        ],
      },
    }),
  'status apply stack to max and remove': () =>
    go({
      stateExtra: { statuses: [held('molten', 5, 2), held('brittle', 2)] },
      act: {
        effects: [
          status('a1', 'molten', 'apply', '3'),
          status('a2', 'molten', 'apply', '9'),
          status('a3', 'brittle', 'remove'),
          status('a4', 'brittle', 'remove'),
          status('a5', 'steady', 'apply'),
        ],
      },
    }),
  'status max stacks one does not grow and longer duration wins': () =>
    go({
      stateExtra: { statuses: [held('brittle', 4)] },
      act: {
        effects: [status('a1', 'brittle', 'apply', '2'), status('a2', 'molten', 'apply', '0.2')],
      },
    }),
  'status fresh not counted down timed decrements and ends': () =>
    go({
      stateExtra: { statuses: [held('molten', 3, 2), held('brittle', 1), held('steady', null)] },
      act: { effects: [status('a1', 'steady', 'apply', '2')] },
    }),
  'status free action does not count down': () =>
    go({
      act: { usesSession: false },
      stateExtra: { statuses: [held('molten', 3), held('brittle', 1)] },
    }),
  'status order of next statuses': () =>
    go({
      stateExtra: { statuses: [held('steady', 4), held('molten', 2)] },
      act: { effects: [status('a1', 'brittle', 'apply', '4'), status('a2', 'molten', 'remove')] },
    }),
  'circumstance always follower': () =>
    go(
      session({
        lib: CIRC({
          circumstances: withTable((c) => {
            c.list[0].next = { circumstanceId: 'good', always: true, roll: '1d100', range: null };
          }),
        }),
      })
    ),
  'circumstance rolled follower hit': () =>
    go(session({ stateExtra: { circumstanceId: 'good' }, lib: CIRC(), script: [2] })),
  'circumstance rolled follower miss falls through to roll': () =>
    go(session({ stateExtra: { circumstanceId: 'good' }, lib: CIRC(), script: [5, 95] })),
  'circumstance reroll until allowed': () =>
    go(
      session({
        lib: CIRC({
          step: step({
            ...OPEN,
            circumstances: { mode: 'only', circumstanceIds: ['normal', 'poor'] },
          }),
        }),
        script: [70, 80, 95],
      })
    ),
  'circumstance reroll limit keeps current': () =>
    go(
      session({
        lib: CIRC({
          step: step({ ...OPEN, circumstances: { mode: 'only', circumstanceIds: ['normal'] } }),
        }),
        script: Array.from({ length: 20 }, () => 95),
      })
    ),
  'circumstance miss on every range keeps current': () =>
    go(
      session({
        lib: CIRC({
          circumstances: withTable((c) => {
            c.list[2].range = { min: 91, max: 95 };
          }),
        }),
        script: [99],
      })
    ),
  'circumstance advance false': () => go(session({ lib: CIRC(), advance: false })),
  'circumstance ended step does not advance': () =>
    go(session({ lib: CIRC(), stepExtra: { success: [atLeast('heat', 2)] } })),
  'circumstance free action does not advance': () =>
    go(session({ lib: CIRC(), act: { usesSession: false } })),
  'circumstance null or unknown current': () => [
    go({ stateExtra: { circumstanceId: null }, lib: CIRC() }),
    go({ stateExtra: { circumstanceId: 'ghost' }, lib: CIRC() }),
  ],
  'circumstances off': () => go({ stateExtra: { circumstanceId: 'normal' } }),
  'circumstance check bonus flows through': () =>
    go(
      session({
        lib: CIRC(),
        check: rolled(5, { circumstanceBonus: 3 }),
        act: { check: 'roll' },
        script: [50],
      })
    ),
  'circumstance follower not allowed skips follow draw': () =>
    go(
      session({
        stateExtra: { circumstanceId: 'good' },
        lib: CIRC({
          step: step({
            ...OPEN,
            circumstances: { mode: 'only', circumstanceIds: ['good', 'normal'] },
          }),
        }),
        script: [10],
      })
    ),
  'circumstance failing roll refuses after earlier draws': () =>
    go(
      session({
        stateExtra: { circumstanceId: 'good' },
        lib: CIRC({
          circumstances: withTable((c) => {
            c.roll = '1d100 + @counter.ghost';
          }),
        }),
        script: [5],
      })
    ),
  'circumstance status read after countdown': () => [
    go(
      session({
        stateExtra: { statuses: [held('molten', 1, 2), held('steady', 3, 2)] },
        lib: CIRC({
          circumstances: withTable((c) => {
            c.roll = '1d100 + 100 * @status.molten + 10000 * @status.steady';
          }),
        }),
        script: [1],
      })
    ),
  ],
  'every-session one snapshot and skips': () =>
    go({
      stateExtra: { statuses: [held('molten', 2)] },
      lib: {
        counters: [...library().counters, counter('slag')],
        everySession: [
          every('s1', 'ember', 'add', '3'),
          every('s2', 'ember', 'add', '@counter.ember'),
          every('s3', 'fuel', 'add', '1d6'),
          every('s4', 'slag', 'add', '1d6'),
        ],
        step: step({ ...OPEN, lockedCounterIds: ['fuel'] }),
      },
    }),
  'every-session invalid expression refuses': () =>
    go({ lib: { everySession: [every('s1', 'ember', 'add', '1 +')] } }),
  'every-session reclamp ends the step': () =>
    go({
      stepExtra: {
        success: [atLeast('heat', 99)],
        failure: [{ source: 'counter', counterId: 'ember', op: '>=', value: 8 }],
      },
      lib: { everySession: [every('s1', 'ember', 'add', '4')] },
    }),
  'terminal success skips every-session': () =>
    go({
      stepExtra: { success: [atLeast('heat', 4)] },
      act: { effects: [effect('e1', 'heat', 'add', '5')] },
      lib: { everySession: [every('s1', 'ember', 'add', '1d6')] },
    }),
  'terminal success wins over failure and routes group': () =>
    go({
      stepExtra: { success: [atLeast('heat', 4)], failure: [atLeast('heat', 4)] },
      act: { effects: [effect('e1', 'heat', 'add', '5')] },
    }),
  'terminal failure routes failure group': () =>
    go({
      stepExtra: { success: [atLeast('heat', 99)], failure: [atLeast('heat', 4)] },
      act: { effects: [effect('e1', 'heat', 'add', '5')] },
    }),
  'terminal returned object equals but is not persisted': () => {
    const { result } = go({
      stepExtra: { success: [atLeast('heat', 4)] },
      act: { effects: [effect('e1', 'heat', 'add', '5')] },
    });
    const { rules: _rules, ...persisted } = result.terminal;
    assert.deepStrictEqual(persisted, result.next.terminal);
    return { terminal: result.terminal, same: result.terminal === result.next.terminal };
  },
  'ended at reclamp keeps the countdown running': () =>
    go({
      stateExtra: { statuses: [held('molten', 3)] },
      stepExtra: {
        success: [atLeast('heat', 99)],
        failure: [{ source: 'counter', counterId: 'ember', op: '>=', value: 8 }],
      },
      lib: { everySession: [every('s1', 'ember', 'add', '4')] },
    }),
  'ended at reclamp does not advance the circumstance': () =>
    go(
      session({
        stateExtra: { statuses: [held('molten', 3)] },
        stepExtra: {
          success: [atLeast('heat', 99)],
          failure: [{ source: 'counter', counterId: 'ember', op: '>=', value: 8 }],
        },
        lib: CIRC({ everySession: [every('s1', 'ember', 'add', '4')] }),
      })
    ),
  'preflight refusal': () => go({ act: { costs: [cost('c1', 'ember', 9)] } }),
  'check mismatch refusal': () => go({ act: { check: 'roll' } }),
  'effect expression refusal': () =>
    go({
      act: { effects: [effect('e1', 'heat', 'add', '1d6'), effect('e2', 'ember', 'add', '1d4 +')] },
      script: [2],
    }),
  'leakage across two calls': () => {
    const inputs = deepFreeze({
      state: state({ circumstanceId: 'normal' }),
      action: action(),
      stepTerms: library({ stepIndex: 1, circumstances: table() }),
      rollData: { power: 3 },
      check: null,
    });
    const die = scriptedRollDie([95, 10]);
    const first = resolveAttempt({ ...inputs, rollDie: die.rollDie });
    const second = resolveAttempt({ ...inputs, advance: false, rollDie: die.rollDie });
    return {
      first: first.entry.circumstance,
      second: second.entry.circumstance,
      shared: first.entry.circumstance.rolls === second.entry.circumstance.rolls,
      requested: die.requested,
    };
  },
  'combined dice order': () =>
    go(
      session({
        stateExtra: { circumstanceId: 'good' },
        act: {
          effects: [effect('e1', 'heat', 'add', '1d6'), status('a1', 'molten', 'apply', '1d4')],
        },
        lib: CIRC({ everySession: [every('s1', 'ember', 'add', '1d8')] }),
        script: [6, 3, 7, 5, 91],
      })
    ),
  'roots at ctx.roots effect amount status duration and counter read from before': () =>
    go({
      advance: false,
      values: { ember: 2 },
      stateExtra: { sessionCount: 3, circumstanceId: 'good', statuses: [held('molten', 9, 2)] },
      lib: rootedLib(),
      check: rolled(5),
      act: {
        check: 'roll',
        effects: [
          effect('e1', 'ember', 'add', SUM_ALL),
          effect('e2', 'ember', 'add', '@counter.ember + @check.value'),
          status('a1', 'steady', 'apply', SUM_ALL),
        ],
      },
    }),
  'roots at preflight price cost and cost adjustment': () =>
    go({
      advance: false,
      values: { ember: 99_999 },
      stateExtra: { sessionCount: 3, circumstanceId: 'good', statuses: [held('molten', 9, 2)] },
      lib: {
        ...rootedLib(),
        actionAdjustments: [
          modifier(
            'm1',
            'add',
            'cost',
            '@status.molten + 10*@circumstance.good + 100*@sessionCount + 1000*@counter.heat'
          ),
        ],
      },
      act: {
        costs: [
          cost(
            'c1',
            'ember',
            '@status.molten + 10*@circumstance.good + 100*@sessionCount + 1000*@counter.fuel'
          ),
        ],
      },
    }),
  'roots at every-session snapshot rows': () =>
    go({
      advance: false,
      values: { ember: 2 },
      stateExtra: { sessionCount: 3, circumstanceId: 'good', statuses: [held('molten', 9, 2)] },
      lib: {
        ...rootedLib(),
        everySession: [
          every('s1', 'ember', 'add', '@counter.ember'),
          every(
            's2',
            'heat',
            'add',
            '@counter.ember + 10*@status.molten + 100*@circumstance.good + 1000*@sessionCount'
          ),
        ],
      },
    }),
  'roots at circumstance advance roll and follower roll': () =>
    go({
      values: { ember: 2 },
      stateExtra: { sessionCount: 3, circumstanceId: 'good', statuses: [held('molten', 9, 2)] },
      act: { effects: [effect('e1', 'ember', 'add', '1')] },
      lib: rootedLib({
        circumstances: withTable((c) => {
          c.roll =
            '@counter.ember + 100*@sessionCount + 10000*@circumstance.good + 1000000*@status.molten';
          c.list[1].next.roll =
            '@counter.ember + 100*@sessionCount + 10000*@circumstance.good + 1000000*@status.molten';
          c.list[1].next.range = { min: 1, max: 1 };
        }),
      }),
      script: [],
    }),
};

const instances = (extra = {}) => [
  instance('heat', { start: 2, min: 1, max: 18, target: 12, ...extra.heat }),
  instance('ember', { start: 5, ...extra.ember }),
];

/** The terms of a one-step recipe from the fixture library, with `componentRules`. */
function termsOf({ lib = {}, rules = [], stepValues } = {}) {
  const held = library({ ...lib });
  const { instances: counters, step: stepConfig, resultGroups: _groups, ...iterative } = held;
  return {
    iterative: { ...iterative, componentRules: rules },
    recipe: {
      iterative: { counters, step: { ...stepConfig, ...(stepValues && { values: stepValues }) } },
    },
  };
}

function prepare({ terms, stepIndex = 0, steps = [], script = [], consumed = [] }) {
  const run = deepFreeze({ termsSnapshot: terms, steps });
  const die = scriptedRollDie(script);
  const before = structuredClone(run);
  const result = prepareIterativeStepStart({
    run,
    stepIndex,
    actor: null,
    rollDie: die.rollDie,
    consumed,
  });
  assert.deepStrictEqual(run, before, 'no run input is mutated');
  die.assertDrained();
  return { result, requested: die.requested };
}

const START = {
  'start step 0 plain': () => prepare({ terms: termsOf() }),
  'start step 0 formula clamped and unclamped': () =>
    prepare({
      terms: termsOf({
        lib: {
          instances: instances({ heat: { startFormula: '1d20' }, ember: { startFormula: '2d4' } }),
        },
      }),
      script: [20, 3, 4],
    }),
  'start formula reads min max target and recipe': () =>
    prepare({
      terms: termsOf({
        lib: {
          recipeValues: [{ id: 'grain', label: 'Grain', defaultValue: 1 }],
          instances: instances({
            heat: {
              startFormula: '@min.heat + 10*@max.heat + 100*@target.heat + 1000*@recipe.grain',
              max: 90_000,
            },
          }),
        },
        stepValues: [{ recipeValueId: 'grain', value: 4 }],
      }),
    }),
  'start formula failing refuses with draws counted': () =>
    prepare({
      terms: termsOf({
        lib: {
          instances: instances({ heat: { startFormula: '1d6' }, ember: { startFormula: '1d6 +' } }),
        },
      }),
      script: [3],
    }),
  'start non-finite raw start without formula': () =>
    prepare({ terms: termsOf({ lib: { instances: instances({ ember: { start: null } }) } }) }),
  'start version unsupported': () => prepare({ terms: termsOf({ lib: { version: 99 } }) }),
  'start limit fault': () =>
    prepare({
      terms: termsOf({
        lib: { counters: [counter('heat', { limit: 'weird' }), counter('ember')] },
      }),
    }),
  'start state fails to read at later step': () =>
    prepare({ terms: termsOf(), stepIndex: 1, steps: [{}] }),
  'start newer state version at later step': () =>
    prepare({ terms: termsOf(), stepIndex: 1, steps: [{ iterative: { version: 99 } }] }),
  'start carried at later step': () =>
    prepare({
      terms: termsOf({ lib: { circumstances: table(), statuses: structuredClone(STATUSES) } }),
      stepIndex: 1,
      steps: [
        {
          iterative: state({
            values: { heat: 5, ember: 6 },
            statuses: [held('molten', 2)],
            circumstanceId: 'good',
          }),
        },
      ],
    }),
  'start run without iterative terms': () => prepare({ terms: { recipe: {} } }),
  'start contributions read recipe min max target and keep dice order': () =>
    prepare({
      terms: termsOf({
        lib: {
          recipeValues: [{ id: 'grain', label: 'Grain', defaultValue: 1 }],
          instances: instances({ heat: { startFormula: '1d6' }, ember: { startFormula: '1d6' } }),
        },
        stepValues: [{ recipeValueId: 'grain', value: 4 }],
        rules: [
          {
            componentId: 'ore',
            rules: [
              {
                id: 'r1',
                counterId: 'heat',
                op: 'add',
                amount: '1d4 + @recipe.grain',
                per: 'unit',
              },
              {
                id: 'r2',
                counterId: 'ember',
                op: 'add',
                amount: '@min.heat + 10*@max.heat + 100*@target.heat',
                per: 'unit',
              },
            ],
          },
        ],
      }),
      consumed: [{ componentId: 'ore', units: 2, override: null }],
      script: [3, 4, 2],
    }),
  'start contributions draw dice on both instances in authored order': () =>
    prepare({
      terms: termsOf({
        lib: {
          instances: instances({ heat: { startFormula: '1d6' }, ember: { startFormula: '1d6' } }),
        },
        rules: [
          {
            componentId: 'ore',
            rules: [
              { id: 'r1', counterId: 'heat', op: 'add', amount: '1d4', per: 'unit' },
              { id: 'r2', counterId: 'ember', op: 'add', amount: '1d8', per: 'unit' },
            ],
          },
        ],
      }),
      consumed: [{ componentId: 'ore', units: 2, override: null }],
      script: [3, 4, 2, 5],
    }),
};

const TABLE = {
  'ending rules': () => {
    const facts = (heat) => ({
      counters: new Map([['heat', heat]]),
      sessionCount: 0,
      previousActionId: null,
    });
    const lone = { success: [atLeast('heat', 10)], failure: [atLeast('heat', 5)] };
    return {
      success: endingRules(lone, facts(10)),
      failure: endingRules(lone, facts(7)),
      none: endingRules(lone, facts(1)),
      empty: endingRules({}, facts(10)),
    };
  },
  'comparison truth table through when.value': () => {
    const values = [4, 5, 6];
    const rows = {};
    for (const op of ['>=', '<=', '>', '<', '=']) {
      rows[op] = values.map(
        (value) =>
          applyingEffects({
            state: state(),
            action: action({
              effects: [
                effect('e', 'heat', 'add', '1', { combine: 'all', value: { op, value: 5 } }),
              ],
            }),
            stepTerms: library(),
            check: rolled(value),
          }).length
      );
    }
    const odd = {};
    for (const value of ['5', ' 5 ', '', 'abc', NaN, Infinity, 0]) {
      odd[String(value)] = [5, 0, '5', Infinity].map(
        (checked) =>
          applyingEffects({
            state: state(),
            action: action({
              effects: [
                effect('e', 'heat', 'add', '1', { combine: 'all', value: { op: '>=', value } }),
              ],
            }),
            stepTerms: library(),
            check: rolled(checked),
          }).length
      );
    }
    const whenOf = (when, check = rolled(5)) =>
      applyingEffects({
        state: state(),
        action: action({ effects: [effect('e', 'heat', 'add', '1', when)] }),
        stepTerms: library(),
        check,
      }).length;
    return {
      rows,
      odd,
      zeroPresent: whenOf({ combine: 'all', value: 0 }),
      falsePresent: whenOf({ combine: 'all', value: false }),
      extraKeys: whenOf({ combine: 'all', value: { op: '>=', value: 5, source: 'counter' } }),
      invalidOp: whenOf({ combine: 'all', value: { op: '~', value: 5 } }),
      stringCheck: whenOf({ combine: 'all', value: { op: '>=', value: 5 } }, rolled('5')),
      nullCheck: whenOf({ combine: 'all', value: { op: '>=', value: 5 } }, null),
    };
  },
  'comparison truth table through counter rules': () => {
    const stepWith = (rule) => ({ success: [rule] });
    const facts = (counters, sessionCount) => ({
      counters: new Map(counters),
      sessionCount,
      previousActionId: null,
    });
    const rows = {};
    for (const op of ['>=', '<=', '>', '<', '=']) {
      rows[op] = [4, 5, 6].map((value) => [
        endingRules(stepWith({ source: 'sessionCount', op, value: 5 }), facts([], value)) !== null,
        endingRules(
          stepWith({ source: 'counter', counterId: 'heat', op, value: 5 }),
          facts([['heat', value]], 0)
        ) !== null,
        applyingEffects({
          state: state({ values: { heat: value } }),
          action: action({
            effects: [
              effect('e', 'ember', 'add', '1', {
                combine: 'all',
                rules: [{ source: 'counter', counterId: 'heat', op, value: 5 }],
              }),
            ],
          }),
          stepTerms: library(),
        }).length,
      ]);
    }
    return {
      rows,
      missing: endingRules(
        stepWith({ source: 'counter', counterId: 'ghost', op: '>=', value: 0 }),
        facts([], 0)
      ),
    };
  },
};

const WANT = {
  'entry free no-check action': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 0,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: null,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'entry crafting session number': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 3,
        sessionCount: 3,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 3,
        sessionNumber: 3,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'paid changed first-touch cancel set locked clamp': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 18 },
          { counterId: 'ember', value: 3 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [
          { counterId: 'ember', delta: -2 },
          { counterId: 'heat', delta: -1 },
        ],
        changed: [{ counterId: 'heat', delta: 24 }],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'adjustments cost and effect evidence with check value': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 12 },
          { counterId: 'ember', value: 2 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: 4 },
        rolls: [],
        paid: [{ counterId: 'ember', delta: -3 }],
        changed: [{ counterId: 'heat', delta: 10 }],
        adjustments: [
          { kind: 'cost', entryId: 'c1', adjustmentIds: ['m1'] },
          { kind: 'effect', entryId: 'e1', adjustmentIds: ['m2', 'm3'] },
        ],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'adjustments landed check skips an amount reading check': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 3 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: null, landed: true },
        rolls: [],
        paid: [],
        changed: [{ counterId: 'heat', delta: 1 }],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'effect dice read check value': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 11 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: 2 },
        rolls: [{ effectId: 'e1', total: 7 }],
        paid: [],
        changed: [{ counterId: 'heat', delta: 9 }],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [6, 4],
  },
  'when value holds': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 3 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: 7 },
        rolls: [],
        paid: [],
        changed: [{ counterId: 'heat', delta: 1 }],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'when value fails': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: 6 },
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'when value landed holds nothing': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: null, landed: true },
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'status apply stack to max and remove': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [
          { statusId: 'molten', remaining: 9, stacks: 3 },
          { statusId: 'steady', remaining: null, stacks: 1 },
        ],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [
          { statusId: 'molten', change: 'applied', remaining: 5, stacks: 3 },
          { statusId: 'molten', change: 'applied', remaining: 9, stacks: 3 },
          { statusId: 'brittle', change: 'removed', remaining: 2, stacks: 1 },
          { statusId: 'steady', change: 'applied', remaining: null, stacks: 1 },
        ],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'status max stacks one does not grow and longer duration wins': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'brittle', remaining: 4, stacks: 1 }],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [{ statusId: 'brittle', change: 'applied', remaining: 4, stacks: 1 }],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'status fresh not counted down timed decrements and ends': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [
          { statusId: 'molten', remaining: 2, stacks: 2 },
          { statusId: 'steady', remaining: null, stacks: 2 },
        ],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [
          { statusId: 'steady', change: 'applied', remaining: null, stacks: 2 },
          { statusId: 'brittle', change: 'ended', remaining: 1, stacks: 1 },
        ],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'status free action does not count down': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [
          { statusId: 'molten', remaining: 3, stacks: 1 },
          { statusId: 'brittle', remaining: 1, stacks: 1 },
        ],
        attemptCount: 1,
        sessionCount: 0,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: null,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'status order of next statuses': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [
          { statusId: 'steady', remaining: 3, stacks: 1 },
          { statusId: 'brittle', remaining: 4, stacks: 1 },
        ],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [
          { statusId: 'brittle', change: 'applied', remaining: 4, stacks: 1 },
          { statusId: 'molten', change: 'removed', remaining: 2, stacks: 1 },
        ],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'circumstance always follower': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'good',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: { id: 'normal', checkBonus: 0, rolls: [], nextId: 'good' },
      },
      terminal: null,
    },
    requested: [],
  },
  'circumstance rolled follower hit': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'poor',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'good',
          checkBonus: 0,
          rolls: [{ kind: 'follow', total: 2 }],
          nextId: 'poor',
        },
      },
      terminal: null,
    },
    requested: [6],
  },
  'circumstance rolled follower miss falls through to roll': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'poor',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'good',
          checkBonus: 0,
          rolls: [
            { kind: 'follow', total: 5 },
            { kind: 'roll', total: 95 },
          ],
          nextId: 'poor',
        },
      },
      terminal: null,
    },
    requested: [6, 100],
  },
  'circumstance reroll until allowed': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'poor',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'normal',
          checkBonus: 0,
          rolls: [
            { kind: 'roll', total: 70 },
            { kind: 'roll', total: 80 },
            { kind: 'roll', total: 95 },
          ],
          nextId: 'poor',
        },
      },
      terminal: null,
    },
    requested: [100, 100, 100],
  },
  'circumstance reroll limit keeps current': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'normal',
          checkBonus: 0,
          rolls: [
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
            { kind: 'roll', total: 95 },
          ],
          nextId: 'normal',
        },
      },
      terminal: null,
    },
    requested: [
      100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
      100,
    ],
  },
  'circumstance miss on every range keeps current': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'normal',
          checkBonus: 0,
          rolls: [{ kind: 'roll', total: 99 }],
          nextId: 'normal',
        },
      },
      terminal: null,
    },
    requested: [100],
  },
  'circumstance advance false': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: { id: 'normal', checkBonus: 0, rolls: [], nextId: null },
      },
      terminal: null,
    },
    requested: [],
  },
  'circumstance ended step does not advance': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: { kind: 'success', attempt: 1, resultGroupId: 'g-plain' },
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: { id: 'normal', checkBonus: 0, rolls: [], nextId: null },
      },
      terminal: {
        kind: 'success',
        attempt: 1,
        resultGroupId: 'g-plain',
        rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 2 }],
      },
    },
    requested: [],
  },
  'circumstance free action does not advance': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 0,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: null,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: { id: 'normal', checkBonus: 0, rolls: [], nextId: null },
      },
      terminal: null,
    },
    requested: [],
  },
  'circumstance null or unknown current': [
    {
      result: {
        ok: true,
        next: {
          version: 4,
          counters: [
            { counterId: 'heat', value: 2 },
            { counterId: 'ember', value: 5 },
            { counterId: 'fuel', value: 3 },
          ],
          statuses: [],
          attemptCount: 1,
          sessionCount: 1,
          startedWith: [],
          log: [],
          compacted: null,
          labels: null,
          toolBreakOwed: null,
          terminal: null,
          circumstanceId: null,
        },
        entry: {
          attempt: 1,
          sessionNumber: 1,
          actionId: 'work',
          check: null,
          rolls: [],
          paid: [],
          changed: [],
          everySession: [],
          statusChanges: [],
          circumstance: null,
        },
        terminal: null,
      },
      requested: [],
    },
    {
      result: {
        ok: true,
        next: {
          version: 4,
          counters: [
            { counterId: 'heat', value: 2 },
            { counterId: 'ember', value: 5 },
            { counterId: 'fuel', value: 3 },
          ],
          statuses: [],
          attemptCount: 1,
          sessionCount: 1,
          startedWith: [],
          log: [],
          compacted: null,
          labels: null,
          toolBreakOwed: null,
          terminal: null,
          circumstanceId: 'ghost',
        },
        entry: {
          attempt: 1,
          sessionNumber: 1,
          actionId: 'work',
          check: null,
          rolls: [],
          paid: [],
          changed: [],
          everySession: [],
          statusChanges: [],
          circumstance: null,
        },
        terminal: null,
      },
      requested: [],
    },
  ],
  'circumstances off': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'circumstance check bonus flows through': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: 5 },
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'normal',
          checkBonus: 3,
          rolls: [{ kind: 'roll', total: 50 }],
          nextId: 'normal',
        },
      },
      terminal: null,
    },
    requested: [100],
  },
  'circumstance follower not allowed skips follow draw': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'good',
          checkBonus: 0,
          rolls: [{ kind: 'roll', total: 10 }],
          nextId: 'normal',
        },
      },
      terminal: null,
    },
    requested: [100],
  },
  'circumstance failing roll refuses after earlier draws': {
    result: { ok: false, reason: 'roll-unavailable', detail: { entryId: 'circumstanceRoll' } },
    requested: [6, 100],
  },
  'circumstance status read after countdown': [
    {
      result: {
        ok: true,
        next: {
          version: 4,
          counters: [
            { counterId: 'heat', value: 2 },
            { counterId: 'ember', value: 5 },
            { counterId: 'fuel', value: 3 },
          ],
          statuses: [{ statusId: 'steady', remaining: 2, stacks: 2 }],
          attemptCount: 1,
          sessionCount: 1,
          startedWith: [],
          log: [],
          compacted: null,
          labels: null,
          toolBreakOwed: null,
          terminal: null,
          circumstanceId: 'poor',
        },
        entry: {
          attempt: 1,
          sessionNumber: 1,
          actionId: 'work',
          check: null,
          rolls: [],
          paid: [],
          changed: [],
          everySession: [],
          statusChanges: [{ statusId: 'molten', change: 'ended', remaining: 1, stacks: 2 }],
          circumstance: {
            id: 'normal',
            checkBonus: 0,
            rolls: [{ kind: 'roll', total: 20_001 }],
            nextId: 'poor',
          },
        },
        terminal: null,
      },
      requested: [100],
    },
  ],
  'every-session one snapshot and skips': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 13 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 1, stacks: 1 }],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [
          { everySessionId: 's1', counterId: 'ember', delta: 3, rolled: null },
          { everySessionId: 's2', counterId: 'ember', delta: 5, rolled: null },
        ],
        statusChanges: [],
        circumstance: null,
      },
      terminal: null,
    },
    requested: [],
  },
  'every-session invalid expression refuses': {
    result: {
      ok: false,
      reason: 'expression-invalid',
      detail: { entryId: 's1', expressionReason: 'invalid' },
    },
    requested: [],
  },
  'every-session reclamp ends the step': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 9 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: { kind: 'failure', attempt: 1, resultGroupId: 'g-slag' },
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [{ everySessionId: 's1', counterId: 'ember', delta: 4, rolled: null }],
        statusChanges: [],
        circumstance: null,
      },
      terminal: {
        kind: 'failure',
        attempt: 1,
        resultGroupId: 'g-slag',
        rules: [{ source: 'counter', counterId: 'ember', op: '>=', value: 8 }],
      },
    },
    requested: [],
  },
  'terminal success skips every-session': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 7 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: { kind: 'success', attempt: 1, resultGroupId: 'g-plain' },
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [{ counterId: 'heat', delta: 5 }],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: {
        kind: 'success',
        attempt: 1,
        resultGroupId: 'g-plain',
        rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 4 }],
      },
    },
    requested: [],
  },
  'terminal success wins over failure and routes group': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 7 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: { kind: 'success', attempt: 1, resultGroupId: 'g-plain' },
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [{ counterId: 'heat', delta: 5 }],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: {
        kind: 'success',
        attempt: 1,
        resultGroupId: 'g-plain',
        rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 4 }],
      },
    },
    requested: [],
  },
  'terminal failure routes failure group': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 7 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: { kind: 'failure', attempt: 1, resultGroupId: 'g-slag' },
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [{ counterId: 'heat', delta: 5 }],
        everySession: [],
        statusChanges: [],
        circumstance: null,
      },
      terminal: {
        kind: 'failure',
        attempt: 1,
        resultGroupId: 'g-slag',
        rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 4 }],
      },
    },
    requested: [],
  },
  'terminal returned object equals but is not persisted': {
    terminal: {
      kind: 'success',
      attempt: 1,
      resultGroupId: 'g-plain',
      rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 4 }],
    },
    same: false,
  },
  'ended at reclamp keeps the countdown running': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 9 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 2, stacks: 1 }],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: { kind: 'failure', attempt: 1, resultGroupId: 'g-slag' },
        circumstanceId: null,
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [{ everySessionId: 's1', counterId: 'ember', delta: 4, rolled: null }],
        statusChanges: [],
        circumstance: null,
      },
      terminal: {
        kind: 'failure',
        attempt: 1,
        resultGroupId: 'g-slag',
        rules: [{ source: 'counter', counterId: 'ember', op: '>=', value: 8 }],
      },
    },
    requested: [],
  },
  'ended at reclamp does not advance the circumstance': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 9 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 2, stacks: 1 }],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: { kind: 'failure', attempt: 1, resultGroupId: 'g-slag' },
        circumstanceId: 'normal',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [{ everySessionId: 's1', counterId: 'ember', delta: 4, rolled: null }],
        statusChanges: [],
        circumstance: { id: 'normal', checkBonus: 0, rolls: [], nextId: null },
      },
      terminal: {
        kind: 'failure',
        attempt: 1,
        resultGroupId: 'g-slag',
        rules: [{ source: 'counter', counterId: 'ember', op: '>=', value: 8 }],
      },
    },
    requested: [],
  },
  'preflight refusal': {
    result: {
      ok: false,
      reason: 'cost-unaffordable',
      detail: { entryId: 'c1', counterId: 'ember', amount: 9, value: 5 },
    },
    requested: [],
  },
  'check mismatch refusal': {
    result: { ok: false, reason: 'check-mismatch', detail: { actionId: 'work' } },
    requested: [],
  },
  'effect expression refusal': {
    result: { ok: false, reason: 'roll-unavailable', detail: { entryId: 'e2' } },
    requested: [6, 4],
  },
  'leakage across two calls': {
    first: { id: 'normal', checkBonus: 0, rolls: [{ kind: 'roll', total: 95 }], nextId: 'poor' },
    second: { id: 'normal', checkBonus: 0, rolls: [], nextId: null },
    shared: false,
    requested: [100],
  },
  'combined dice order': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 8 },
          { counterId: 'ember', value: 12 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 3, stacks: 1 }],
        attemptCount: 1,
        sessionCount: 1,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'poor',
      },
      entry: {
        attempt: 1,
        sessionNumber: 1,
        actionId: 'work',
        check: null,
        rolls: [
          { effectId: 'e1', total: 6 },
          { effectId: 'a1', total: 3 },
        ],
        paid: [],
        changed: [{ counterId: 'heat', delta: 6 }],
        everySession: [{ everySessionId: 's1', counterId: 'ember', delta: 7, rolled: 7 }],
        statusChanges: [{ statusId: 'molten', change: 'applied', remaining: 3, stacks: 1 }],
        circumstance: {
          id: 'good',
          checkBonus: 0,
          rolls: [
            { kind: 'follow', total: 5 },
            { kind: 'roll', total: 91 },
          ],
          nextId: 'poor',
        },
      },
      terminal: null,
    },
    requested: [6, 4, 8, 6, 100],
  },
  'roots at ctx.roots effect amount status duration and counter read from before': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 312_538_131 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [
          { statusId: 'molten', remaining: 8, stacks: 2 },
          { statusId: 'steady', remaining: 312_538_122, stacks: 1 },
        ],
        attemptCount: 1,
        sessionCount: 4,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'good',
      },
      entry: {
        attempt: 1,
        sessionNumber: 4,
        actionId: 'work',
        check: { success: true, outcomeId: 'hit', value: 5 },
        rolls: [],
        paid: [],
        changed: [{ counterId: 'ember', delta: 312_538_129 }],
        everySession: [],
        statusChanges: [
          { statusId: 'steady', change: 'applied', remaining: 312_538_122, stacks: 1 },
        ],
        circumstance: { id: 'good', checkBonus: 0, rolls: [], nextId: null },
      },
      terminal: null,
    },
    requested: [],
  },
  'roots at preflight price cost and cost adjustment': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 94_375 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 8, stacks: 2 }],
        attemptCount: 1,
        sessionCount: 4,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'good',
      },
      entry: {
        attempt: 1,
        sessionNumber: 4,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [{ counterId: 'ember', delta: -5624 }],
        changed: [],
        adjustments: [{ kind: 'cost', entryId: 'c1', adjustmentIds: ['m1'] }],
        everySession: [],
        statusChanges: [],
        circumstance: { id: 'good', checkBonus: 0, rolls: [], nextId: null },
      },
      terminal: null,
    },
    requested: [],
  },
  'roots at every-session snapshot rows': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 18 },
          { counterId: 'ember', value: 4 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 8, stacks: 2 }],
        attemptCount: 1,
        sessionCount: 4,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'good',
      },
      entry: {
        attempt: 1,
        sessionNumber: 4,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [],
        everySession: [
          { everySessionId: 's1', counterId: 'ember', delta: 2, rolled: null },
          { everySessionId: 's2', counterId: 'heat', delta: 4122, rolled: null },
        ],
        statusChanges: [],
        circumstance: { id: 'good', checkBonus: 0, rolls: [], nextId: null },
      },
      terminal: null,
    },
    requested: [],
  },
  'roots at circumstance advance roll and follower roll': {
    result: {
      ok: true,
      next: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 3 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 8, stacks: 2 }],
        attemptCount: 1,
        sessionCount: 4,
        startedWith: [],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        circumstanceId: 'poor',
      },
      entry: {
        attempt: 1,
        sessionNumber: 4,
        actionId: 'work',
        check: null,
        rolls: [],
        paid: [],
        changed: [{ counterId: 'ember', delta: 1 }],
        everySession: [],
        statusChanges: [],
        circumstance: {
          id: 'good',
          checkBonus: 0,
          rolls: [
            { kind: 'follow', total: 2_010_403 },
            { kind: 'roll', total: 2_010_403 },
          ],
          nextId: 'poor',
        },
      },
      terminal: null,
    },
    requested: [],
  },
  'start step 0 plain': {
    result: {
      state: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 2 },
          { counterId: 'ember', value: 5 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [],
        attemptCount: 0,
        sessionCount: 0,
        startedWith: [
          { counterId: 'heat', value: 2, formulaValue: null, rolls: [], clamped: false },
          { counterId: 'ember', value: 5, formulaValue: null, rolls: [], clamped: false },
          { counterId: 'fuel', value: 3, formulaValue: null, rolls: [], clamped: false },
        ],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        rest: null,
        circumstanceId: null,
      },
    },
    requested: [],
  },
  'start step 0 formula clamped and unclamped': {
    result: {
      state: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 18 },
          { counterId: 'ember', value: 7 },
        ],
        statuses: [],
        attemptCount: 0,
        sessionCount: 0,
        startedWith: [
          { counterId: 'heat', value: 18, formulaValue: 20, rolls: [20], clamped: true },
          { counterId: 'ember', value: 7, formulaValue: 7, rolls: [7], clamped: false },
        ],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        rest: null,
        circumstanceId: null,
      },
    },
    requested: [20, 4, 4],
  },
  'start formula reads min max target and recipe': {
    result: {
      state: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 90_000 },
          { counterId: 'ember', value: 5 },
        ],
        statuses: [],
        attemptCount: 0,
        sessionCount: 0,
        startedWith: [
          { counterId: 'heat', value: 90_000, formulaValue: 905_201, rolls: [], clamped: true },
          { counterId: 'ember', value: 5, formulaValue: null, rolls: [], clamped: false },
        ],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        rest: null,
        circumstanceId: null,
      },
    },
    requested: [],
  },
  'start formula failing refuses with draws counted': {
    result: {
      refusal: { success: false, reason: 'roll-unavailable', detail: { entryId: 'ember' } },
    },
    requested: [6, 6],
  },
  'start non-finite raw start without formula': {
    result: {
      refusal: {
        success: false,
        reason: 'invalid-entry',
        detail: { entryId: 'ember', kind: 'instance' },
      },
    },
    requested: [],
  },
  'start version unsupported': {
    result: {
      refusal: { success: false, reason: 'version-unsupported', detail: { libraryVersion: 99 } },
    },
    requested: [],
  },
  'start limit fault': {
    result: {
      refusal: {
        success: false,
        reason: 'invalid-entry',
        detail: { entryId: 'heat', kind: 'counter' },
      },
    },
    requested: [],
  },
  'start state fails to read at later step': {
    result: { refusal: { success: false, reason: 'invalid-entry', detail: { kind: 'state' } } },
    requested: [],
  },
  'start newer state version at later step': {
    result: { refusal: { success: false, reason: 'version-unsupported', detail: {} } },
    requested: [],
  },
  'start carried at later step': {
    result: {
      state: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 5 },
          { counterId: 'ember', value: 6 },
          { counterId: 'fuel', value: 3 },
        ],
        statuses: [{ statusId: 'molten', remaining: 2, stacks: 1 }],
        attemptCount: 0,
        sessionCount: 0,
        startedWith: [
          { counterId: 'heat', value: 5, formulaValue: null, rolls: [], clamped: false },
          { counterId: 'ember', value: 6, formulaValue: null, rolls: [], clamped: false },
          { counterId: 'fuel', value: 3, formulaValue: null, rolls: [], clamped: false },
        ],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        rest: null,
        circumstanceId: 'good',
      },
    },
    requested: [],
  },
  'start run without iterative terms': { result: null, requested: [] },
  'start contributions read recipe min max target and keep dice order': {
    result: {
      state: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 15 },
          { counterId: 'ember', value: 2766 },
        ],
        statuses: [],
        attemptCount: 0,
        sessionCount: 0,
        startedWith: [
          {
            counterId: 'heat',
            value: 15,
            formulaValue: 3,
            rolls: [3],
            clamped: false,
            contributions: [
              {
                componentId: 'ore',
                ruleId: 'r1',
                source: 'component',
                units: 2,
                delta: 12,
                rolls: [2],
              },
            ],
          },
          {
            counterId: 'ember',
            value: 2766,
            formulaValue: 4,
            rolls: [4],
            clamped: false,
            contributions: [
              {
                componentId: 'ore',
                ruleId: 'r2',
                source: 'component',
                units: 2,
                delta: 2762,
                rolls: [],
              },
            ],
          },
        ],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        rest: null,
        circumstanceId: null,
      },
    },
    requested: [6, 6, 4],
  },
  'start contributions draw dice on both instances in authored order': {
    result: {
      state: {
        version: 4,
        counters: [
          { counterId: 'heat', value: 7 },
          { counterId: 'ember', value: 14 },
        ],
        statuses: [],
        attemptCount: 0,
        sessionCount: 0,
        startedWith: [
          {
            counterId: 'heat',
            value: 7,
            formulaValue: 3,
            rolls: [3],
            clamped: false,
            contributions: [
              {
                componentId: 'ore',
                ruleId: 'r1',
                source: 'component',
                units: 2,
                delta: 4,
                rolls: [2],
              },
            ],
          },
          {
            counterId: 'ember',
            value: 14,
            formulaValue: 4,
            rolls: [4],
            clamped: false,
            contributions: [
              {
                componentId: 'ore',
                ruleId: 'r2',
                source: 'component',
                units: 2,
                delta: 10,
                rolls: [5],
              },
            ],
          },
        ],
        log: [],
        compacted: null,
        labels: null,
        toolBreakOwed: null,
        terminal: null,
        rest: null,
        circumstanceId: null,
      },
    },
    requested: [6, 6, 4, 8],
  },
  'ending rules': {
    success: {
      kind: 'success',
      rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
    },
    failure: {
      kind: 'failure',
      rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 5 }],
    },
    none: null,
    empty: null,
  },
  'comparison truth table through when.value': {
    rows: {
      '>=': [0, 1, 1],
      '<=': [1, 1, 0],
      '>': [0, 0, 1],
      '<': [1, 0, 0],
      '=': [0, 1, 0],
    },
    odd: {
      0: [1, 1, 0, 1],
      5: [1, 0, 0, 1],
      ' 5 ': [1, 0, 0, 1],
      '': [0, 0, 0, 0],
      abc: [0, 0, 0, 0],
      NaN: [0, 0, 0, 0],
      Infinity: [0, 0, 0, 0],
    },
    zeroPresent: 0,
    falsePresent: 0,
    extraKeys: 1,
    invalidOp: 0,
    stringCheck: 0,
    nullCheck: 0,
  },
  'comparison truth table through counter rules': {
    rows: {
      '>=': [
        [false, false, 0],
        [true, true, 1],
        [true, true, 1],
      ],
      '<=': [
        [true, true, 1],
        [true, true, 1],
        [false, false, 0],
      ],
      '>': [
        [false, false, 0],
        [false, false, 0],
        [true, true, 1],
      ],
      '<': [
        [true, true, 1],
        [false, false, 0],
        [false, false, 0],
      ],
      '=': [
        [false, false, 0],
        [true, true, 1],
        [false, false, 0],
      ],
    },
    missing: null,
  },
};

describe('the resolver state pin', () => {
  for (const [name, run] of Object.entries({ ...CASES, ...START, ...TABLE })) {
    it(name, () => assert.deepStrictEqual(run(), WANT[name]));
  }
});
