/** Workpiece Statuses in the Iterative Attempt resolver: applying and removing statuses, the countdown and `@status`. */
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

const { expressionRoots } = await import('../src/systems/iterative/stepTerms.js');
const { COUNTDOWN_STEPS, resolveAttempt } =
  await import('../src/systems/iterative/resolveAttempt.js');

const STATUSES = Object.freeze([
  { id: 'molten', label: 'Molten', maxStacks: 3 },
  { id: 'brittle', label: 'Brittle', maxStacks: 1 },
  { id: 'gilded', label: 'Gilded', maxStacks: 2 },
]);

const OPEN = Object.freeze({ success: [atLeast('heat', 99)] });

const apply = (id, statusId, amount, when = { combine: 'all' }) => ({
  id,
  when,
  target: { kind: 'status', statusId },
  op: 'apply',
  amount,
});
const remove = (id, statusId) => ({ ...apply(id, statusId, ''), op: 'remove' });
const held = (statusId, remaining, stacks = 1) => ({ statusId, remaining, stacks });
const statusIn = (...statusIds) => ({ source: 'status', op: 'in', statusIds });

/** Resolves one attempt on frozen inputs with a scripted die. */
function resolve({
  costs = [],
  effects = [],
  statuses = [],
  usesSession = true,
  stepExtra = OPEN,
  script = [],
  libraryExtra = {},
  rollDie,
} = {}) {
  const inputs = deepFreeze({
    state: state({ statuses }),
    action: {
      id: 'work',
      label: 'Work',
      categories: [],
      usesSession,
      availability: { combine: 'all', rules: [] },
      costs,
      check: 'none',
      effects,
    },
    stepTerms: library({
      statuses: structuredClone(STATUSES),
      step: step(stepExtra),
      ...libraryExtra,
    }),
    rollData: {},
    check: null,
  });
  const die = scriptedRollDie(script);
  const result = resolveAttempt({ ...inputs, rollDie: rollDie ?? die.rollDie });
  return { result, die };
}

function resolved(options) {
  const { result, die } = resolve(options);
  assert.equal(result.ok, true, `refused as ${result.reason} ${JSON.stringify(result.detail)}`);
  return { ...result, die };
}

describe('the apply step applies a status', () => {
  it('starts an inactive status at its duration and one stack, and records the change', () => {
    const { next, entry } = resolved({ effects: [apply('a', 'molten', '3')] });
    assert.deepEqual(next.statuses, [held('molten', 3)]);
    assert.deepEqual(entry.statusChanges, [{ ...held('molten', 3), change: 'applied' }]);
  });

  it('adds a stack to an active status up to maxStacks, the longer duration winning', () => {
    const shorter = resolved({
      effects: [apply('a', 'molten', '1')],
      statuses: [held('molten', 4, 1)],
    });
    assert.deepEqual(shorter.next.statuses, [held('molten', 4, 2)]);
    assert.deepEqual(shorter.entry.statusChanges, [{ ...held('molten', 4, 2), change: 'applied' }]);
    const longer = resolved({
      effects: [apply('a', 'molten', '6')],
      statuses: [held('molten', 2, 3)],
    });
    assert.deepEqual(longer.next.statuses, [held('molten', 6, 3)]);
  });

  it('keeps the held duration and stacks when a re-apply at its cap is no longer', () => {
    const { next, entry } = resolved({
      effects: [apply('a', 'molten', '1')],
      statuses: [held('molten', 4, 3)],
    });
    assert.deepEqual(next.statuses, [held('molten', 4, 3)]);
    assert.deepEqual(entry.statusChanges, [{ ...held('molten', 4, 3), change: 'applied' }]);
  });

  it('holds a status the library gives no maxStacks at one stack', () => {
    const { next } = resolved({
      effects: [apply('a', 'plain', '2')],
      statuses: [held('plain', 2)],
      libraryExtra: { statuses: [...structuredClone(STATUSES), { id: 'plain', label: 'Plain' }] },
    });
    assert.deepEqual(next.statuses, [held('plain', 2, 1)]);
  });

  it('never shortens a status that lasts until removed, and a blank duration lasts until removed', () => {
    const timed = resolved({
      effects: [apply('a', 'molten', '4')],
      statuses: [held('molten', null)],
    });
    assert.deepEqual(timed.next.statuses, [held('molten', null, 2)]);
    const blank = resolved({ effects: [apply('a', 'molten', '')], statuses: [held('molten', 2)] });
    assert.deepEqual(blank.next.statuses, [held('molten', null, 2)]);
  });

  it('rounds a duration and applies nothing below 1, adding no stack to an active status', () => {
    assert.deepEqual(resolved({ effects: [apply('a', 'molten', '0.6')] }).next.statuses, [
      held('molten', 1),
    ]);
    const none = resolved({ effects: [apply('a', 'molten', '0.4')] });
    assert.deepEqual(none.next.statuses, []);
    assert.deepEqual(none.entry.statusChanges, []);
    const active = resolved({
      effects: [apply('a', 'molten', '0.4')],
      statuses: [held('molten', null, 1)],
    });
    assert.deepEqual(active.next.statuses, [held('molten', null, 1)]);
    assert.deepEqual(active.entry.statusChanges, []);
  });

  it('records a dice duration in rolls, in authored order with counter effects', () => {
    const { next, entry, die } = resolved({
      effects: [effect('w', 'ember', 'add', '1d6'), apply('a', 'molten', '1d4 + 1')],
      script: [5, 3],
    });
    assert.deepEqual(die.requested, [6, 4]);
    assert.deepEqual(entry.rolls, [
      { effectId: 'w', total: 5 },
      { effectId: 'a', total: 3 },
    ]);
    assert.deepEqual(next.statuses, [held('molten', 4)]);
  });

  it('keeps the first-application order across a re-apply', () => {
    const { next } = resolved({
      effects: [apply('a', 'gilded', '2'), apply('b', 'molten', '2')],
      statuses: [held('molten', null), held('brittle', null)],
    });
    assert.deepEqual(
      next.statuses.map((row) => row.statusId),
      ['molten', 'brittle', 'gilded']
    );
  });

  it('applies on a locked counter, which only counter effects skip', () => {
    const { next } = resolved({
      effects: [apply('a', 'molten', '2')],
      stepExtra: { ...OPEN, lockedCounterIds: ['heat', 'ember', 'fuel'] },
    });
    assert.deepEqual(next.statuses, [held('molten', 2)]);
  });

  it("judges a status effect's when against the state before the attempt", () => {
    const { next } = resolved({
      effects: [
        apply('a', 'molten', ''),
        apply('b', 'brittle', '', { combine: 'all', rules: [statusIn('molten')] }),
      ],
    });
    assert.deepEqual(next.statuses, [held('molten', null)]);
  });

  it('refuses a duration whose die cannot answer, changing nothing', () => {
    const { result } = resolve({
      effects: [apply('a', 'molten', '1d4')],
      rollDie: () => {
        throw new Error('no die');
      },
    });
    assert.deepEqual(result, { ok: false, reason: 'roll-unavailable', detail: { entryId: 'a' } });
  });
});

describe('the remove step removes a status', () => {
  it('clears every stack, recording the values the status held', () => {
    const { next, entry } = resolved({
      effects: [remove('r', 'molten')],
      statuses: [held('molten', 2, 3), held('brittle', null)],
    });
    assert.deepEqual(next.statuses, [held('brittle', null)]);
    assert.deepEqual(entry.statusChanges, [{ ...held('molten', 2, 3), change: 'removed' }]);
  });

  it('does nothing for an inactive status', () => {
    const { next, entry } = resolved({ effects: [remove('r', 'molten')] });
    assert.deepEqual(next.statuses, []);
    assert.deepEqual(entry.statusChanges, []);
  });
});

describe('the countdown step counts statuses down', () => {
  it('is frozen, the status countdown first', () => {
    assert.equal(COUNTDOWN_STEPS[0].name, 'countDownStatuses', 'the status countdown runs first');
    assert.ok(Object.isFrozen(COUNTDOWN_STEPS));
  });

  it('takes one from each timed status, ending it at 0 with the values it held', () => {
    const { next, entry } = resolved({
      statuses: [held('molten', 3, 2), held('brittle', 1), held('gilded', null)],
    });
    assert.deepEqual(next.statuses, [held('molten', 2, 2), held('gilded', null)]);
    assert.deepEqual(entry.statusChanges, [{ ...held('brittle', 1), change: 'ended' }]);
  });

  it('never counts down a status applied in this attempt', () => {
    const { next } = resolved({
      effects: [apply('a', 'molten', '2'), apply('b', 'brittle', '1')],
      statuses: [held('molten', 1)],
    });
    assert.deepEqual(next.statuses, [held('molten', 2, 2), held('brittle', 1)]);
  });

  it('counts nothing down on a free action, which still applies', () => {
    const { next, entry } = resolved({
      usesSession: false,
      effects: [apply('a', 'gilded', '2')],
      statuses: [held('molten', 1)],
    });
    assert.deepEqual(next.statuses, [held('molten', 1), held('gilded', 2)]);
    assert.deepEqual(entry.statusChanges, [{ ...held('gilded', 2), change: 'applied' }]);
  });

  it('counts down on the session that ends the step', () => {
    const { next, terminal } = resolved({
      stepExtra: { success: [atLeast('heat', 2)] },
      statuses: [held('molten', 2)],
    });
    assert.equal(terminal.kind, 'success');
    assert.deepEqual(next.statuses, [held('molten', 1)]);
  });

  it('ends the statuses the end was judged on, after routing, before the countdown', () => {
    const resultGroups = [
      { id: 'g-brittle', producedWhen: [{ end: 'success', rules: [atLeast('heat', 2)] }] },
      { id: 'g-plain', producedWhen: [{ end: 'success', rules: [] }] },
    ];
    const { next, terminal, entry } = resolved({
      stepExtra: { success: [atLeast('heat', 2), statusIn('brittle')] },
      statuses: [held('brittle', 1)],
      libraryExtra: { resultGroups },
    });
    assert.equal(terminal.resultGroupId, 'g-brittle');
    assert.deepEqual(next.statuses, []);
    assert.deepEqual(entry.statusChanges, [{ ...held('brittle', 1), change: 'ended' }]);
  });
});

describe('@status', () => {
  it("reads an active status's stacks, and 0 for an inactive one", () => {
    const { next } = resolved({
      effects: [
        effect('a', 'ember', 'add', '@status.molten * 10'),
        effect('b', 'ember', 'add', '@status.brittle + 1'),
      ],
      statuses: [held('molten', null, 2)],
    });
    assert.equal(next.counters.find((row) => row.counterId === 'ember').value, 26);
  });

  it('prices a cost reading @status from the stacks held before the attempt', () => {
    const pay = [cost('pay', 'ember', '@status.molten')];
    const active = resolved({ costs: pay, statuses: [held('molten', null, 2)] });
    assert.deepEqual(active.entry.paid, [{ counterId: 'ember', delta: -2 }]);
    const inactive = resolved({ costs: pay });
    assert.deepEqual(inactive.entry.paid, []);
  });

  it('holds every terms status, and no unknown one, which reads unresolved', () => {
    const roots = expressionRoots(
      { statuses: STATUSES, instances: [] },
      {
        counters: new Map(),
        sessionCount: 0,
        checkValue: null,
        statuses: new Map([['molten', { remaining: 1, stacks: 2 }]]),
      }
    );
    assert.deepEqual(
      [...roots.statuses],
      [
        ['molten', 2],
        ['brittle', 0],
        ['gilded', 0],
      ]
    );
    assert.equal(roots.statuses.has('ghost'), false);
  });

  it('is read by a status rule in availability, which holds with in and notIn', () => {
    const rules = (op) => ({
      combine: 'all',
      rules: [{ source: 'status', op, statusIds: ['molten'] }],
    });
    const inputs = (op, statuses) => ({
      state: state({ statuses }),
      action: {
        id: 'work',
        label: 'Work',
        categories: [],
        usesSession: true,
        availability: rules(op),
        costs: [],
        check: 'none',
        effects: [],
      },
      stepTerms: library({ statuses: structuredClone(STATUSES), step: step(OPEN) }),
      rollDie: () => 1,
    });
    assert.equal(resolveAttempt(inputs('in', [held('molten', 2)])).ok, true);
    assert.equal(resolveAttempt(inputs('in', [])).reason, 'action-unavailable');
    assert.equal(resolveAttempt(inputs('notIn', [])).ok, true);
    assert.equal(resolveAttempt(inputs('notIn', [held('molten', 2)])).reason, 'action-unavailable');
  });
});

describe('status faults', () => {
  const refusal = (options) => {
    const { result } = resolve(options);
    assert.equal(result.ok, false);
    return { reason: result.reason, detail: result.detail };
  };

  it('refuses a status named by a rule, a read or a state row that the terms lack', () => {
    const invalid = (entryId) => ({ reason: 'invalid-entry', detail: { entryId, kind: 'status' } });
    assert.deepEqual(refusal({ statuses: [held('ghost', 1)] }), invalid('ghost'));
    assert.deepEqual(
      refusal({ effects: [effect('a', 'ember', 'add', '@status.ghost')] }),
      invalid('ghost')
    );
    assert.deepEqual(refusal({ stepExtra: { success: [statusIn('ghost')] } }), invalid('ghost'));
    assert.deepEqual(refusal({ costs: [cost('pay', 'ember', '@status.ghost')] }), invalid('ghost'));
    assert.deepEqual(
      refusal({ effects: [apply('a', 'molten', '@status.ghost')] }),
      invalid('ghost')
    );
  });

  it('refuses a status kept as authored, and a status list that is not a list', () => {
    const badStack = [{ id: 'molten', label: 'Molten', maxStacks: 0 }];
    assert.deepEqual(
      refusal({ effects: [apply('a', 'molten', '1')], libraryExtra: { statuses: badStack } }),
      { reason: 'invalid-entry', detail: { entryId: 'molten', kind: 'status' } }
    );
    assert.deepEqual(
      refusal({ effects: [apply('a', 'molten', '1')], libraryExtra: { statuses: 'molten' } }),
      { reason: 'invalid-entry', detail: { entryId: 'molten', kind: 'status' } }
    );
    assert.equal(resolve({ libraryExtra: { statuses: 'molten' } }).result.ok, true);
  });

  it('refuses a state row without an id, positive remaining or positive stacks', () => {
    for (const row of [
      { remaining: 1, stacks: 1 },
      held('molten', 0),
      held('molten', 1.5),
      held('molten', 1, 0),
    ]) {
      assert.equal(refusal({ statuses: [row] }).detail.kind, 'state', JSON.stringify(row));
    }
  });
});
