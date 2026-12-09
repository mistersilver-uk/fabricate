/**
 * Action Adjustments, the GM's "Modifiers", at attempt time: which
 * adjustments match, their order and floor, what they never touch, their evidence on the entry,
 * and how they compose with Workpiece Statuses and circumstances.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  atLeast,
  cost,
  deepFreeze,
  effect,
  library,
  state,
  step,
} from './helpers/iterativeAttemptFixtures.js';
import { scriptedRollDie } from './helpers/scriptedRollDie.js';

const { adjustAmount } = await import('../src/systems/iterative/actionAdjustments.js');
const { stateFacts } = await import('../src/systems/iterative/stepTerms.js');
const { appendAttemptEntry } = await import('../src/systems/iterative/iterativeStepState.js');
const { preflightAttempt } = await import('../src/systems/iterative/preflightAttempt.js');
const { resolveAttempt } = await import('../src/systems/iterative/resolveAttempt.js');

const OPEN = Object.freeze({ success: [atLeast('heat', 99)] });
const HIT = Object.freeze({ success: true, outcomeId: 'hit', value: 14 });

/**
 * The status every adjustment here applies while, active in every attempt `resolve` makes, since an
 * adjustment no status owns applies to nothing.
 */
const KINDLED = Object.freeze({ id: 'kindled', label: 'Kindled', maxStacks: 1 });
const KINDLED_ROW = Object.freeze({ statusId: 'kindled', remaining: null, stacks: 1 });
const TIE = Object.freeze({ source: 'status', op: 'in', statusIds: ['kindled'] });
const owned = (when = {}) => ({ combine: 'all', ...when, rules: [TIE, ...(when.rules ?? [])] });

/** A well-formed adjustment Kindled owns; `extra` overrides any key, and its While keeps the tie. */
function modifier(id, op, target, amount, extra = {}) {
  const entry = {
    id,
    name: id,
    op,
    target,
    counterId: null,
    from: { kind: 'all' },
    amount,
    when: { combine: 'all', rules: [] },
    ...extra,
  };
  return { ...entry, when: owned(entry.when) };
}

/** Resolves one attempt of `work` on frozen inputs; `actionExtra` and `libraryExtra` override keys. */
function resolve({
  costs = [],
  effects = [],
  adjustments = [],
  actionExtra = {},
  libraryExtra = {},
  stateExtra = {},
  stepExtra = {},
  check = null,
  script = [],
  rollDie,
} = {}) {
  const inputs = deepFreeze({
    state: state({ ...stateExtra, statuses: [KINDLED_ROW, ...(stateExtra.statuses ?? [])] }),
    action: {
      id: 'work',
      label: 'Work',
      categories: ['smithing'],
      usesSession: true,
      availability: { combine: 'all', rules: [] },
      costs,
      check: check ? 'roll' : 'none',
      effects,
      ...actionExtra,
    },
    stepTerms: library({
      actionAdjustments: adjustments,
      step: step({ ...OPEN, ...stepExtra }),
      ...libraryExtra,
      statuses: [KINDLED, ...(libraryExtra.statuses ?? [])],
    }),
    rollData: {},
    check,
  });
  const die = scriptedRollDie(script);
  return { result: resolveAttempt({ ...inputs, rollDie: rollDie ?? die.rollDie }), die, inputs };
}

function resolved(options) {
  const { result, die } = resolve(options);
  assert.equal(result.ok, true, `refused as ${result.reason} ${JSON.stringify(result.detail)}`);
  return { ...result, die };
}

const paidOf = (result, counterId) =>
  result.entry.paid.find((row) => row.counterId === counterId)?.delta ?? 0;
const changedOf = (result, counterId) =>
  result.entry.changed.find((row) => row.counterId === counterId)?.delta ?? 0;
const valueOf = (result, counterId) =>
  result.next.counters.find((row) => row.counterId === counterId).value;

/** The fuel `work` pays for a cost of `amount` under `adjustments`. */
const fuelPaid = (amount, adjustments, options = {}) =>
  0 - paidOf(resolved({ costs: [cost('burn', 'fuel', amount)], adjustments, ...options }), 'fuel');

describe('which adjustments match', () => {
  const halve = (from) => modifier('half', 'multiply', 'cost', '0.5', { from });

  it('matches every action, a category the action holds and the action id', () => {
    assert.equal(fuelPaid('2', [halve({ kind: 'all' })]), 1);
    assert.equal(fuelPaid('2', [halve({ kind: 'category', category: 'smithing' })]), 1);
    assert.equal(fuelPaid('2', [halve({ kind: 'action', actionId: 'work' })]), 1);
  });

  it('matches a category the action files in another case or with surrounding space', () => {
    for (const held of [['smithing'], [' smithing '], ['SMITHING']]) {
      const adjustments = [halve({ kind: 'category', category: 'Smithing' })];
      assert.equal(fuelPaid('2', adjustments, { actionExtra: { categories: held } }), 1);
    }
    const near = [halve({ kind: 'category', category: 'Smithing' })];
    assert.equal(fuelPaid('2', near, { actionExtra: { categories: ['Smith'] } }), 2);
    assert.equal(fuelPaid('2', near, { actionExtra: { categories: ['smith ing'] } }), 2);
  });

  it('applies a category Modifier once for categories that fold together', () => {
    const add = modifier('plus', 'add', 'cost', '1', {
      from: { kind: 'category', category: 'Fire' },
    });
    const options = { actionExtra: { categories: ['Fire', 'fire', ' FIRE '] } };
    assert.equal(fuelPaid('2', [add], options), 3);
  });

  it('skips a category the action lacks and another action id', () => {
    assert.equal(fuelPaid('2', [halve({ kind: 'category', category: 'brewing' })]), 2);
    assert.equal(fuelPaid('2', [halve({ kind: 'action', actionId: 'rest' })]), 2);
  });

  it('matches every counter when its counter is null, else only its own', () => {
    const costs = [cost('burn', 'fuel', '2'), cost('cool', 'ember', '2')];
    const every = resolved({ costs, adjustments: [modifier('m', 'add', 'cost', '1')] });
    assert.deepEqual([paidOf(every, 'fuel'), paidOf(every, 'ember')], [-3, -3]);
    const fuelOnly = modifier('m', 'add', 'cost', '1', { counterId: 'ember' });
    const one = resolved({ costs, adjustments: [fuelOnly] });
    assert.deepEqual([paidOf(one, 'fuel'), paidOf(one, 'ember')], [-2, -3]);
  });

  it('matches its target kind only: a cost Modifier leaves an increase alone', () => {
    const result = resolved({
      effects: [effect('warm', 'ember', 'add', '2')],
      adjustments: [modifier('m', 'add', 'cost', '5')],
    });
    assert.equal(changedOf(result, 'ember'), 2);
    assert.equal(result.entry.adjustments, undefined);
  });

  it('applies while its rules hold against the starting state, and not while they fail', () => {
    const when = (value) => ({ combine: 'all', rules: [atLeast('heat', value)] });
    assert.equal(fuelPaid('2', [modifier('m', 'add', 'cost', '1', { when: when(2) })]), 3);
    assert.equal(fuelPaid('2', [modifier('m', 'add', 'cost', '1', { when: when(3) })]), 2);
  });

  it('judges its rules on the state before the attempt, not after its own effects', () => {
    const result = resolved({
      effects: [effect('warm', 'heat', 'add', '5'), effect('fan', 'ember', 'add', '1')],
      adjustments: [
        modifier('hot', 'add', 'increase', '10', {
          counterId: 'ember',
          when: { combine: 'all', rules: [atLeast('heat', 5)] },
        }),
      ],
    });
    assert.equal(changedOf(result, 'ember'), 1, 'heat 2 at the start, so the While fails');
  });
});

describe('the order and the floor', () => {
  it('adds and subtracts in authored order, then multiplies, whatever the authored order', () => {
    const adjustments = [
      modifier('double', 'multiply', 'cost', '2'),
      modifier('plus', 'add', 'cost', '1'),
    ];
    assert.equal(fuelPaid('1', adjustments, { stateExtra: { values: { fuel: 9 } } }), 4);
  });

  it('applies two multiplies and two adds each in authored order', () => {
    const adjustments = [
      modifier('a', 'add', 'increase', '1'),
      modifier('x', 'multiply', 'increase', '3'),
      modifier('s', 'subtract', 'increase', '2'),
      modifier('y', 'multiply', 'increase', '0.5'),
    ];
    const result = resolved({ effects: [effect('warm', 'ember', 'add', '3')], adjustments });
    assert.equal(changedOf(result, 'ember'), 3, '(3 + 1 - 2) × 3 × 0.5');
    assert.deepEqual(result.entry.adjustments, [
      { kind: 'effect', entryId: 'warm', adjustmentIds: ['a', 's', 'x', 'y'] },
    ]);
  });

  it('pays 0, not a refusal, for a positive cost of 3 minus 5', () => {
    assert.equal(fuelPaid('3', [modifier('m', 'subtract', 'cost', '5')]), 0);
  });

  it('still refuses an authored -1 cost a +5 Modifier would rescue', () => {
    const { result } = resolve({
      costs: [cost('burn', 'fuel', '0 - 1')],
      adjustments: [modifier('m', 'add', 'cost', '5')],
    });
    assert.equal(result.reason, 'expression-invalid');
    assert.deepEqual(result.detail, { entryId: 'burn', expressionReason: 'negative-cost' });
  });

  it('floors an adjusted increase at 0, but never an amount no adjustment matched', () => {
    const effects = [effect('cool', 'ember', 'add', '0 - 2')];
    const unmatched = modifier('m', 'add', 'increase', '1', { counterId: 'heat' });
    assert.equal(changedOf(resolved({ effects, adjustments: [unmatched] }), 'ember'), -2);
    const matched = modifier('m', 'add', 'increase', '1');
    assert.equal(changedOf(resolved({ effects, adjustments: [matched] }), 'ember'), 0);
  });

  it('is the identity with no matching adjustment', () => {
    const ctx = { action: { id: 'work' }, stepTerms: { actionAdjustments: [] }, before: {} };
    assert.deepEqual(adjustAmount(ctx, { kind: 'cost', counterId: 'fuel' }, -7), {
      ok: true,
      value: -7,
      adjustmentIds: [],
    });
  });
});

describe('what adjustments never touch', () => {
  it('leaves a set effect alone', () => {
    const result = resolved({
      effects: [effect('fix', 'ember', 'set', '7')],
      adjustments: [
        modifier('up', 'add', 'increase', '3'),
        modifier('down', 'subtract', 'reduction', '3'),
        modifier('x', 'multiply', 'increase', '2'),
      ],
    });
    assert.equal(valueOf(result, 'ember'), 7);
    assert.equal(result.entry.adjustments, undefined);
  });

  it('adjusts a subtract effect as a reduction, and an add as an increase', () => {
    const result = resolved({
      effects: [effect('cool', 'ember', 'subtract', '2'), effect('warm', 'heat', 'add', '2')],
      adjustments: [modifier('more', 'add', 'reduction', '1')],
    });
    assert.deepEqual([changedOf(result, 'ember'), changedOf(result, 'heat')], [-3, 2]);
  });

  it('never reaches a locked counter', () => {
    const result = resolved({
      costs: [cost('burn', 'fuel', '1')],
      effects: [effect('warm', 'fuel', 'add', '1')],
      adjustments: [modifier('m', 'add', 'cost', '1'), modifier('n', 'add', 'increase', '1')],
      stepExtra: { lockedCounterIds: ['fuel'] },
    });
    assert.deepEqual(result.entry.paid, []);
    assert.deepEqual(result.entry.changed, []);
    assert.equal(result.entry.adjustments, undefined);
  });

  it('draws no die of its own, and refuses an adjustment amount with dice', () => {
    const effects = [effect('warm', 'ember', 'add', '1d4')];
    const plain = resolved({
      effects,
      adjustments: [modifier('m', 'add', 'increase', '2')],
      script: [3],
    });
    assert.deepEqual(plain.die.requested, [4]);
    assert.equal(changedOf(plain, 'ember'), 5);
    const { result, die } = resolve({
      effects,
      adjustments: [modifier('m', 'add', 'increase', '1d6')],
      script: [3],
    });
    assert.deepEqual(die.requested, [4], 'only the effect drew');
    assert.equal(result.reason, 'expression-invalid');
    assert.deepEqual(result.detail, { entryId: 'm', expressionReason: 'dice' });
  });
});

describe('the check in Action Adjustment amounts', () => {
  const byCheck = modifier('skill', 'add', 'increase', '@check.value - 10');

  it('skips an increase reading @check on an attempt with no check, drawing nothing', () => {
    const result = resolved({
      effects: [effect('warm', 'ember', 'add', '1')],
      adjustments: [byCheck],
    });
    assert.equal(changedOf(result, 'ember'), 1);
    assert.equal(result.entry.adjustments, undefined);
  });

  it('skips it on a landed attempt, whose check has no value', () => {
    const landed = { success: true, outcomeId: 'hit', value: null, landed: true };
    const result = resolved({
      effects: [effect('warm', 'ember', 'add', '1')],
      adjustments: [byCheck],
      check: landed,
      libraryExtra: { check: { enabled: false, landingOutcomeId: 'hit' } },
    });
    assert.equal(changedOf(result, 'ember'), 1);
  });

  it('applies it with the rolled check value', () => {
    const result = resolved({
      effects: [effect('warm', 'ember', 'add', '1')],
      adjustments: [byCheck],
      check: HIT,
    });
    assert.equal(changedOf(result, 'ember'), 5);
  });

  it('refuses a cost Modifier reading @check, because costs are priced before the check', () => {
    const { result } = resolve({
      costs: [cost('burn', 'fuel', '1')],
      adjustments: [modifier('m', 'add', 'cost', '@check.value')],
      check: HIT,
    });
    assert.equal(result.reason, 'expression-invalid');
    assert.equal(result.detail.entryId, 'm');
  });
});

describe('the evidence of Action Adjustments', () => {
  it('names each adjusted cost and effect by kind, the same id in both lists kept apart', () => {
    const result = resolved({
      costs: [cost('x', 'fuel', '1')],
      effects: [effect('x', 'ember', 'add', '1'), effect('y', 'heat', 'add', '1')],
      adjustments: [
        modifier('cheap', 'subtract', 'cost', '1'),
        modifier('strong', 'add', 'increase', '1', { counterId: 'ember' }),
      ],
    });
    assert.deepEqual(result.entry.adjustments, [
      { kind: 'cost', entryId: 'x', adjustmentIds: ['cheap'] },
      { kind: 'effect', entryId: 'x', adjustmentIds: ['strong'] },
    ]);
    const stored = appendAttemptEntry(result.next, result.entry, 'a-1');
    assert.deepEqual(stored.log.at(-1).adjustments, result.entry.adjustments);
  });

  it('writes no adjustments key when none applied, and folds it away on compaction', () => {
    const plain = resolved({ costs: [cost('burn', 'fuel', '1')] });
    assert.equal(Object.hasOwn(plain.entry, 'adjustments'), false);
    assert.equal(
      Object.hasOwn(appendAttemptEntry(plain.next, plain.entry, 'a').log[0], 'adjustments'),
      false
    );
    const adjusted = resolved({
      costs: [cost('burn', 'fuel', '1')],
      adjustments: [modifier('m', 'add', 'cost', '1')],
    });
    let folded = appendAttemptEntry(adjusted.next, adjusted.entry, 'a-1');
    for (let n = 2; n <= 26; n += 1) folded = appendAttemptEntry(folded, plain.entry, `a-${n}`);
    assert.equal(folded.compacted.attempts, 1);
    assert.deepEqual(folded.compacted.paid, [{ counterId: 'fuel', total: -2 }]);
    assert.equal(Object.hasOwn(folded.compacted, 'adjustments'), false);
  });

  it('prices preflight at the adjusted amount, as the cards read it', () => {
    const outcome = preflightAttempt({
      state: state({ statuses: [KINDLED_ROW] }),
      action: { ...resolve().inputs.action, costs: [cost('burn', 'fuel', '2')] },
      stepTerms: library({
        statuses: [KINDLED],
        actionAdjustments: [modifier('m', 'multiply', 'cost', '0.5')],
      }),
    });
    assert.deepEqual(outcome, {
      ok: true,
      costs: [{ costId: 'burn', counterId: 'fuel', amount: 1 }],
      adjustments: [{ kind: 'cost', entryId: 'burn', adjustmentIds: ['m'] }],
    });
  });

  it('prices preflight at the adjusted amount for a category held in another case', () => {
    const outcome = preflightAttempt({
      state: state({ statuses: [KINDLED_ROW] }),
      action: {
        ...resolve().inputs.action,
        categories: ['smithing'],
        costs: [cost('burn', 'fuel', '2')],
      },
      stepTerms: library({
        statuses: [KINDLED],
        actionAdjustments: [
          modifier('m', 'multiply', 'cost', '0.5', {
            from: { kind: 'category', category: 'Smithing' },
          }),
        ],
      }),
    });
    assert.deepEqual(outcome.costs, [{ costId: 'burn', counterId: 'fuel', amount: 1 }]);
  });

  it('refuses invalid-entry for an adjustment a status owns kept as authored', () => {
    const { result } = resolve({ adjustments: [{ id: 'half', op: 'halve', when: owned() }] });
    assert.equal(result.reason, 'invalid-entry');
    assert.deepEqual(result.detail, { entryId: 'half', kind: 'actionAdjustment' });
  });

  it('ignores an adjustment no status owns, however it is authored', () => {
    const orphan = { ...modifier('m', 'add', 'cost', '5'), when: { combine: 'all', rules: [] } };
    assert.equal(fuelPaid('2', [orphan]), 2, 'it never applies');
    const { result } = resolve({ adjustments: [{ id: 'half', op: 'halve' }] });
    assert.equal(result.ok, true, 'and an unreadable one refuses nothing');
    const notIn = { ...orphan, when: { combine: 'all', rules: [{ ...TIE, op: 'notIn' }] } };
    assert.equal(fuelPaid('2', [notIn]), 2, 'a notIn status rule owns nothing');
  });

  it('reads @counter in its amount', () => {
    const result = resolved({
      costs: [cost('burn', 'fuel', '1')],
      adjustments: [modifier('m', 'add', 'cost', '1 + @counter.heat')],
      stateExtra: { values: { fuel: 9 } },
    });
    assert.equal(paidOf(result, 'fuel'), -4);
  });
});

const STATUSES = Object.freeze([
  { id: 'molten', label: 'Molten', maxStacks: 3 },
  { id: 'brittle', label: 'Brittle', maxStacks: 1 },
]);
const statusIn = (...statusIds) => ({ source: 'status', op: 'in', statusIds });
const applyStatus = (id, statusId, amount) => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'status', statusId },
  op: 'apply',
  amount,
});
const withStatuses = (statuses = []) => ({
  libraryExtra: { statuses: structuredClone(STATUSES) },
  stateExtra: { statuses },
});

// Cross tests of Modifiers with Workpiece Statuses.
describe('Modifiers with Workpiece Statuses', () => {
  const halveWhileMolten = modifier('molten', 'multiply', 'cost', '0.5', {
    when: { combine: 'all', rules: [statusIn('molten')] },
  });

  it('halves a cost while its While reads an active status, and not while it is inactive', () => {
    const active = withStatuses([{ statusId: 'molten', remaining: 2, stacks: 1 }]);
    assert.equal(fuelPaid('2', [halveWhileMolten], active), 1);
    assert.equal(fuelPaid('2', [halveWhileMolten], withStatuses()), 2);
  });

  it('reads the statuses the attempt started with, not one its own effect applies', () => {
    const result = resolved({
      ...withStatuses(),
      costs: [cost('burn', 'fuel', '2')],
      effects: [applyStatus('melt', 'molten', '2'), effect('warm', 'ember', 'add', '4')],
      adjustments: [
        halveWhileMolten,
        modifier('hot', 'multiply', 'increase', '0.5', {
          when: { combine: 'all', rules: [statusIn('molten')] },
        }),
      ],
    });
    assert.equal(paidOf(result, 'fuel'), -2);
    assert.equal(changedOf(result, 'ember'), 4);
    assert.deepEqual(
      result.next.statuses.filter((row) => row.statusId !== KINDLED.id),
      [{ statusId: 'molten', remaining: 2, stacks: 1 }]
    );
    assert.equal(result.entry.adjustments, undefined);
  });

  it('adjusts a cost and an effect beside an applied status, whose duration it never adjusts', () => {
    const result = resolved({
      ...withStatuses([{ statusId: 'molten', remaining: 3, stacks: 2 }]),
      costs: [cost('burn', 'fuel', '2')],
      effects: [applyStatus('crack', 'brittle', '2'), effect('warm', 'ember', 'add', '1')],
      adjustments: [
        halveWhileMolten,
        modifier('stack', 'add', 'increase', '@status.molten'),
        modifier('long', 'multiply', 'increase', '10'),
      ],
    });
    assert.equal(paidOf(result, 'fuel'), -1);
    assert.equal(changedOf(result, 'ember'), 30, '(1 + 2 stacks) × 10');
    const brittle = result.next.statuses.find((row) => row.statusId === 'brittle');
    assert.equal(brittle.remaining, 2, 'applied for 2 this attempt; never × 10');
    assert.deepEqual(result.entry.adjustments, [
      { kind: 'cost', entryId: 'burn', adjustmentIds: ['molten'] },
      { kind: 'effect', entryId: 'warm', adjustmentIds: ['stack', 'long'] },
    ]);
  });

  it('never adjusts an every-session effect, which runs after the effects phase', () => {
    const result = resolved({
      adjustments: [modifier('m', 'multiply', 'increase', '10')],
      libraryExtra: {
        everySession: [
          {
            id: 'drift',
            when: { combine: 'all' },
            target: { kind: 'counter', counterId: 'ember' },
            op: 'add',
            amount: '1',
          },
        ],
      },
    });
    assert.equal(result.entry.everySession[0].delta, 1);
    assert.equal(result.entry.adjustments, undefined);
  });
});

// Cross tests of Modifiers with circumstances.
describe('Modifiers with circumstances', () => {
  const inStorm = modifier('storm', 'add', 'cost', '1', {
    when: {
      combine: 'all',
      rules: [{ source: 'circumstance', op: 'in', circumstanceIds: ['storm'] }],
    },
  });

  it('applies while its While reads the circumstance in force, and not in another', () => {
    const row = (id, min, max) => ({
      id,
      label: id,
      tint: null,
      range: { min, max },
      next: null,
      checkBonus: 0,
    });
    const circumstances = {
      enabled: true,
      startId: 'calm',
      roll: '1d100',
      list: [row('storm', 1, 50), row('calm', 51, null)],
    };
    // A free action advances no circumstance, so no circumstance die is drawn.
    const at = (circumstanceId) => ({
      stateExtra: { circumstanceId },
      libraryExtra: { circumstances },
      actionExtra: { usesSession: false },
    });
    assert.equal(fuelPaid('1', [inStorm], at('storm')), 2);
    assert.equal(fuelPaid('1', [inStorm], at('calm')), 1);
  });

  it('judges the While on the facts stateFacts reads', () => {
    const before = stateFacts(state({ circumstanceId: 'storm', statuses: [KINDLED_ROW] }));
    const ctx = { action: { id: 'work' }, stepTerms: { actionAdjustments: [inStorm] }, before };
    assert.deepEqual(adjustAmount(ctx, { kind: 'cost', counterId: 'fuel' }, 1).adjustmentIds, [
      'storm',
    ]);
  });
});
