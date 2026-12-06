/**
 * Every-session Effects in the Iterative Attempt resolver: the every-session effects phase and
 * its snapshot.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  atLeast,
  counter,
  deepFreeze,
  effect,
  library,
  state,
  step,
} from './helpers/iterativeAttemptFixtures.js';
import { scriptedRollDie } from './helpers/scriptedRollDie.js';

const { appendAttemptEntry } = await import('../src/systems/iterative/iterativeStepState.js');
const { resolveAttempt } = await import('../src/systems/iterative/resolveAttempt.js');

const OPEN = Object.freeze({ success: [atLeast('heat', 99)] });
const STATUSES = Object.freeze([
  { id: 'molten', label: 'Molten', maxStacks: 1 },
  { id: 'brittle', label: 'Brittle', maxStacks: 1 },
]);

const every = (id, counterId, op, amount, rules = null) => ({
  id,
  when: { combine: 'all', ...(rules && { rules }) },
  target: { kind: 'counter', counterId },
  op,
  amount,
});
const applyStatus = (id, statusId, amount) => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'status', statusId },
  op: 'apply',
  amount,
});
const statusIn = (...statusIds) => ({ source: 'status', op: 'in', statusIds });

/** The fixture library with an untracked `slag` counter, the statuses and `everySession`. */
const libraryWith = (everySession, stepExtra = OPEN) =>
  library({
    counters: [...library().counters, counter('slag')],
    statuses: structuredClone(STATUSES),
    everySession,
    step: step(stepExtra),
  });

function resolve({
  everySession = [],
  effects = [],
  usesSession = true,
  stepExtra,
  values = {},
  stateExtra = {},
  script = [],
  rollDie,
  rollData = {},
} = {}) {
  const inputs = deepFreeze({
    state: state({ values, ...stateExtra }),
    action: {
      id: 'work',
      label: 'Work',
      categories: [],
      usesSession,
      availability: { combine: 'all', rules: [] },
      costs: [],
      check: 'none',
      effects,
    },
    stepTerms: libraryWith(everySession, stepExtra),
    rollData,
    check: null,
  });
  const die = scriptedRollDie(script);
  return { result: resolveAttempt({ ...inputs, rollDie: rollDie ?? die.rollDie }), die };
}

function resolved(options) {
  const { result, die } = resolve(options);
  assert.equal(result.ok, true, `refused as ${result.reason} ${JSON.stringify(result.detail)}`);
  return { ...result, die };
}

const valueOf = (next, counterId) => next.counters.find((row) => row.counterId === counterId).value;
const COOL = every('cool', 'ember', 'subtract', '1');

describe('when Every-session Effects run', () => {
  it('applies each effect after a Crafting Session that did not end the step', () => {
    const { next, entry } = resolved({ everySession: [COOL] });
    assert.equal(valueOf(next, 'ember'), 4);
    assert.deepEqual(entry.everySession, [
      { everySessionId: 'cool', counterId: 'ember', delta: -1, rolled: null },
    ]);
    assert.deepEqual(entry.changed, [], 'an every-session delta is kept out of changed');
  });

  it('never runs on a free action', () => {
    const { next, entry } = resolved({ everySession: [COOL], usesSession: false });
    assert.equal(valueOf(next, 'ember'), 5);
    assert.deepEqual(entry.everySession, []);
  });

  it('never runs on the session that ends the step', () => {
    const { next, entry, terminal } = resolved({
      everySession: [COOL],
      stepExtra: { success: [atLeast('heat', 2)] },
    });
    assert.equal(terminal.kind, 'success');
    assert.equal(valueOf(next, 'ember'), 5);
    assert.deepEqual(entry.everySession, []);
  });
});

describe('the post-effect snapshot', () => {
  it('reads the post-effect counters, this session, this action and the statuses it applied', () => {
    const { next, entry } = resolved({
      values: { heat: 0 },
      stateExtra: { sessionCount: 3 },
      effects: [effect('w', 'heat', 'add', '5'), applyStatus('m', 'molten', '2')],
      everySession: [
        every('glow', 'ember', 'add', '@counter.heat', [atLeast('heat', 5)]),
        every('tick', 'fuel', 'add', '@sessionCount', [
          { source: 'previousAction', actionIds: ['work'] },
          statusIn('molten'),
        ]),
      ],
    });
    assert.equal(valueOf(next, 'ember'), 10);
    assert.equal(valueOf(next, 'fuel'), 7);
    assert.deepEqual(
      entry.everySession.map((row) => row.delta),
      [5, 4]
    );
  });

  it('reads the post-clamp value', () => {
    const { next } = resolved({
      effects: [effect('w', 'heat', 'add', '30')],
      everySession: [every('glow', 'ember', 'add', '@counter.heat')],
    });
    assert.equal(valueOf(next, 'ember'), 23);
  });

  it('gives two effects on one counter the same snapshot value', () => {
    const { next, entry } = resolved({
      values: { ember: 5 },
      everySession: [
        every('a', 'ember', 'add', '@counter.ember'),
        every('b', 'ember', 'add', '@counter.ember'),
      ],
    });
    assert.equal(valueOf(next, 'ember'), 15);
    assert.deepEqual(
      entry.everySession.map((row) => row.delta),
      [5, 5]
    );
  });

  it('reads a status the countdown is about to end', () => {
    const { next, entry } = resolved({
      stateExtra: { statuses: [{ statusId: 'brittle', remaining: 1, stacks: 1 }] },
      everySession: [every('crack', 'ember', 'add', '@status.brittle', [statusIn('brittle')])],
    });
    assert.equal(valueOf(next, 'ember'), 6);
    assert.deepEqual(next.statuses, []);
    assert.deepEqual(
      entry.statusChanges.map((row) => row.change),
      ['ended']
    );
  });
});

describe('each entry', () => {
  it('skips, drawing nothing, a locked or untracked counter and a rule on an untracked one', () => {
    const { next, entry, die } = resolved({
      stepExtra: { ...OPEN, lockedCounterIds: ['heat'] },
      everySession: [
        every('a', 'heat', 'add', '1d6'),
        every('b', 'slag', 'add', '1d6'),
        every('c', 'ember', 'add', '1d6', [
          { source: 'counter', counterId: 'slag', op: '>=', value: 0 },
        ]),
      ],
    });
    assert.deepEqual(die.requested, []);
    assert.deepEqual(entry.everySession, []);
    assert.equal(valueOf(next, 'heat'), 2);
  });

  it('writes a row with delta 0, and the dice total as rolled', () => {
    const { entry } = resolved({
      everySession: [every('a', 'ember', 'add', '0'), every('b', 'ember', 'set', '1d4 + 1')],
      script: [3],
    });
    assert.deepEqual(entry.everySession, [
      { everySessionId: 'a', counterId: 'ember', delta: 0, rolled: null },
      { everySessionId: 'b', counterId: 'ember', delta: -1, rolled: 3 },
    ]);
  });

  it('is reclamped, and can end the step', () => {
    const { next, terminal, entry } = resolved({
      stepExtra: { success: [atLeast('heat', 12)] },
      everySession: [every('a', 'heat', 'add', '40')],
    });
    assert.equal(valueOf(next, 'heat'), 18);
    assert.equal(terminal.kind, 'success');
    assert.deepEqual(entry.everySession, [
      { everySessionId: 'a', counterId: 'heat', delta: 40, rolled: null },
    ]);
  });

  it('draws after the effects, in the frozen order', () => {
    const { die, entry } = resolved({
      effects: [effect('w', 'ember', 'add', '1d6'), applyStatus('m', 'molten', '1d4')],
      everySession: [every('a', 'ember', 'add', '1d8')],
      script: [6, 4, 8],
    });
    assert.deepEqual(die.requested, [6, 4, 8]);
    assert.deepEqual(entry.rolls, [
      { effectId: 'w', total: 6 },
      { effectId: 'm', total: 4 },
    ]);
    assert.equal(entry.everySession[0].rolled, 8);
  });
});

describe('refusals', () => {
  const MALFORMED = {
    id: 'bad',
    target: { kind: 'counter', counterId: 'ember' },
    op: 'mul',
    amount: '1',
  };

  it('refuses a malformed entry or list before any draw, but never a free action', () => {
    const effects = [effect('w', 'ember', 'add', '1d6')];
    const malformed = resolve({ everySession: [MALFORMED], effects });
    assert.deepEqual(malformed.result.detail, {
      entryId: 'bad',
      kind: 'everySession',
      fault: 'op',
    });
    assert.equal(malformed.result.reason, 'invalid-entry');
    assert.deepEqual(malformed.die.requested, []);
    const badRule = every('r', 'ember', 'add', '1', [{ source: 'counter', counterId: 'ember' }]);
    assert.equal(resolve({ everySession: [badRule] }).result.detail.fault, 'op');
    assert.equal(resolve({ everySession: 'cool' }).result.detail.kind, 'everySession');
    const free = resolved({ everySession: [MALFORMED], effects, usesSession: false, script: [2] });
    assert.equal(valueOf(free.next, 'ember'), 7);
  });

  it('refuses an unknown status in an entry on a Crafting Session only', () => {
    const ghost = every('g', 'ember', 'add', '1', [statusIn('ghost')]);
    assert.deepEqual(resolve({ everySession: [ghost] }).result.detail, {
      entryId: 'ghost',
      kind: 'status',
    });
    assert.equal(resolve({ everySession: [ghost], usesSession: false }).result.ok, true);
  });

  it('refuses an amount that fails at evaluation, naming the entry, with nothing spent', () => {
    const { result } = resolve({
      effects: [effect('w', 'ember', 'add', '1d6')],
      everySession: [every('a', 'ember', 'add', '1d8')],
      rollDie: (faces) => {
        if (faces === 8) throw new Error('no d8');
        return 3;
      },
    });
    assert.deepEqual(result, { ok: false, reason: 'roll-unavailable', detail: { entryId: 'a' } });
    const unread = resolve({ everySession: [every('b', 'ember', 'add', '@abilities.str')] });
    assert.deepEqual(unread.result, {
      ok: false,
      reason: 'expression-invalid',
      detail: { entryId: 'b', expressionReason: 'unresolved-path' },
    });
  });
});

describe('a long run', () => {
  it('logs and folds every row, so the log plus compacted equals the unbounded totals', () => {
    const lib = deepFreeze(libraryWith([every('a', 'ember', 'add', '1d3'), COOL]));
    const action = deepFreeze({
      id: 'work',
      label: 'Work',
      categories: [],
      usesSession: true,
      availability: { combine: 'all', rules: [] },
      costs: [],
      check: 'none',
      effects: [],
    });
    let current = state();
    let draws = 0;
    let unbounded = 0;
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      const result = resolveAttempt({
        state: current,
        action,
        stepTerms: lib,
        rollData: {},
        check: null,
        rollDie: () => (draws++ % 3) + 1,
      });
      assert.equal(result.ok, true);
      unbounded += result.entry.everySession.reduce((total, row) => total + row.delta, 0);
      current = appendAttemptEntry(result.next, result.entry, `req-${attempt}`);
    }
    const logged = current.log
      .flatMap((entry) => entry.everySession)
      .reduce((total, row) => total + row.delta, 0);
    const folded = current.compacted.everySession.find((row) => row.counterId === 'ember').total;
    assert.equal(logged + folded, unbounded);
    assert.equal(valueOf(current, 'ember'), 5 + unbounded);
  });
});
