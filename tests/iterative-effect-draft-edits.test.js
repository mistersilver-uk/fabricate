/** The updaters and readers `EffectBody` edits its staged effect through. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  effectTarget,
  effectTargetOptions,
  retargetEffect,
  setEffectAmount,
  setEffectDescription,
  setEffectOp,
  setEffectWhen,
  successWhen,
  toggledOutcomes,
} from '../src/ui/svelte/apps/manager/iterative/effectDraftEdits.js';

const text = (_key, fallback) => fallback;
const counterEffect = (extra = {}) => ({
  id: 'e',
  target: { kind: 'counter', counterId: 'heat' },
  op: 'add',
  amount: '2',
  ...extra,
});
const statusEffect = (extra = {}) => ({
  id: 'e',
  target: { kind: 'status', statusId: 'roaring' },
  op: 'apply',
  amount: '3',
  ...extra,
});
const edit = (entry, update) => {
  const held = structuredClone(entry);
  update(held);
  return held;
};

test('retargetEffect restarts op and amount only when the kind changes', () => {
  assert.deepStrictEqual(edit(counterEffect(), retargetEffect('status:roaring')), {
    id: 'e',
    target: { kind: 'status', statusId: 'roaring' },
    op: 'apply',
    amount: '3',
  });
  assert.deepStrictEqual(edit(statusEffect({ amount: '9' }), retargetEffect('status:sealed')), {
    id: 'e',
    target: { kind: 'status', statusId: 'sealed' },
    op: 'apply',
    amount: '9',
  });
  assert.deepStrictEqual(
    edit(statusEffect(), retargetEffect('counter:heat')),
    counterEffect({ amount: '1' })
  );
  assert.deepStrictEqual(
    edit(counterEffect({ op: 'set' }), retargetEffect('counter:wear')),
    counterEffect({ op: 'set', target: { kind: 'counter', counterId: 'wear' } })
  );
});

test('setEffectOp clears a status amount on Remove only', () => {
  assert.deepStrictEqual(
    edit(statusEffect(), setEffectOp('remove')),
    statusEffect({ op: 'remove', amount: '' })
  );
  assert.deepStrictEqual(edit(counterEffect(), setEffectOp('set')), counterEffect({ op: 'set' }));
  assert.deepStrictEqual(edit(statusEffect(), setEffectOp('apply')), statusEffect());
});

test('setEffectWhen creates when, writes a key, and deletes an emptied one', () => {
  assert.deepStrictEqual(
    edit(counterEffect(), setEffectWhen('success', false)),
    counterEffect({ when: { combine: 'all', success: false } })
  );
  const held = counterEffect({ when: { combine: 'any', checkOutcomeIds: ['hit'], success: true } });
  assert.deepStrictEqual(
    edit(held, setEffectWhen('checkOutcomeIds', [])),
    counterEffect({ when: { combine: 'any', success: true } })
  );
  assert.deepStrictEqual(
    edit(held, setEffectWhen('success', undefined)),
    counterEffect({ when: { combine: 'any', checkOutcomeIds: ['hit'] } })
  );
  assert.deepStrictEqual(
    edit(counterEffect(), setEffectWhen('rules', [])),
    counterEffect({ when: { combine: 'all' } })
  );
  assert.deepStrictEqual(
    edit(counterEffect({ when: { combine: 'all', rules: [1] } }), setEffectWhen('rules', [2])),
    counterEffect({ when: { combine: 'all', rules: [2] } })
  );
});

test('setEffectDescription deletes the key for a blank description', () => {
  assert.deepStrictEqual(
    edit(counterEffect(), setEffectDescription('Hot')),
    counterEffect({ description: 'Hot' })
  );
  assert.deepStrictEqual(
    edit(counterEffect({ description: 'Hot' }), setEffectDescription('  ')),
    counterEffect()
  );
});

test('setEffectAmount stores a blank status duration as an empty string, a counter amount as typed', () => {
  assert.deepStrictEqual(
    edit(statusEffect(), setEffectAmount('  ', true)),
    statusEffect({ amount: '' })
  );
  assert.deepStrictEqual(
    edit(statusEffect(), setEffectAmount(' 4', true)),
    statusEffect({ amount: ' 4' })
  );
  assert.deepStrictEqual(
    edit(counterEffect(), setEffectAmount('  ', false)),
    counterEffect({ amount: '  ' })
  );
});

test('toggledOutcomes adds a tick and removes an untick', () => {
  assert.deepEqual(toggledOutcomes(['a'], 'b', true), ['a', 'b']);
  assert.deepEqual(toggledOutcomes(['a', 'b'], 'a', false), ['b']);
  assert.deepEqual(toggledOutcomes(['a'], 'a', false), []);
});

test('successWhen maps Either to undefined and Succeeded or Failed to a boolean', () => {
  assert.equal(successWhen('any'), undefined);
  assert.equal(successWhen('yes'), true);
  assert.equal(successWhen('no'), false);
});

test('effectTarget reads the kind, value, absence and status label', () => {
  const lists = {
    counters: [{ id: 'heat', label: 'Heat' }],
    statuses: [{ id: 'roaring', label: 'Roaring' }],
  };
  assert.deepEqual(effectTarget(counterEffect(), lists), {
    isStatus: false,
    value: 'counter:heat',
    missing: false,
    statusLabel: '',
  });
  assert.deepEqual(effectTarget(statusEffect(), lists), {
    isStatus: true,
    value: 'status:roaring',
    missing: false,
    statusLabel: 'Roaring',
  });
  const gone = effectTarget(statusEffect({ target: { kind: 'status', statusId: 'ghost' } }), lists);
  assert.deepEqual([gone.missing, gone.statusLabel], [true, 'ghost']);
  assert.equal(
    effectTarget(counterEffect({ target: { kind: 'counter', counterId: 'x' } }), lists).missing,
    true
  );
  const unset = effectTarget(counterEffect({ target: { kind: 'counter' } }), lists);
  assert.deepEqual([unset.value, unset.missing], ['counter:', false]);
});

test('effectTargetOptions lists counters then statuses, and keeps a stored target the lists lack', () => {
  const lists = {
    counters: [{ id: 'heat', label: 'Heat' }],
    statuses: [{ id: 'roaring', label: 'Roaring' }],
  };
  const values = (value) =>
    effectTargetOptions({ ...lists, value }, text).map((option) => option.value);
  assert.deepEqual(values('counter:heat'), ['counter:heat', 'status:roaring']);
  assert.deepEqual(values('counter:'), ['counter:heat', 'status:roaring']);
  assert.deepEqual(values('status:'), ['counter:heat', 'status:roaring']);
  assert.deepEqual(values('counter:gone'), ['counter:heat', 'status:roaring', 'counter:gone']);
  const kept = effectTargetOptions({ ...lists, value: 'status:ghost' }, text).at(-1);
  assert.deepEqual(kept, { value: 'status:ghost', label: 'ghost' });
  const [first, second] = effectTargetOptions({ ...lists, value: 'counter:heat' }, text);
  assert.deepEqual([first.hint, second.hint], ['counter', 'status']);
});
