/**
 * The Action Adjustment copy the Journal ledger and a counter's uses read: each call site
 * passes exactly the placeholders `lang/en.json` names, and the shipped text equals its fallback.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { attemptRows } from '../src/ui/presenters/iterative/iterativeAttempts.js';
import { counterUseLines } from '../src/ui/svelte/apps/manager/iterative/iterativeCounterCopy.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';
import { shippedString } from './helpers/manager/managerLocalization.js';

const ADJUSTED = 'FABRICATE.App.Journal.Iterative.Ledger.Adjusted';
const USE = 'FABRICATE.Admin.Manager.Iterative.UseAdjustment';

const placeholders = (key) =>
  [...shippedString(key).matchAll(/\{(\w+)\}/g)]
    .map(([, name]) => name)
    .toSorted((a, b) => a.localeCompare(b));
const format = (template, data = {}) =>
  template.replaceAll(/\{(\w+)\}/g, (whole, name) => (name in data ? String(data[name]) : whole));

/** A localizer over `en.json` that records each `(key, data)` it is asked for. */
function recordingLocalize() {
  const calls = [];
  const localize = (key, data) => {
    calls.push([key, data]);
    return format(shippedString(key), data);
  };
  return { calls, localize };
}

const LEDGER_STATE = {
  log: [
    {
      attempt: 1,
      actionId: 'stoke',
      paid: [],
      changed: [{ counterId: 'heat', delta: 25 }],
      adjustments: [{ kind: 'effect', entryId: 'e1', adjustmentIds: ['bellows'] }],
    },
  ],
};
const ledgerContext = (localize) => ({
  labels: {
    counter: (id) => ({ heat: 'Heat' })[id] ?? null,
    entryCounter: () => 'heat',
    adjustment: (id) => ({ bellows: 'Bellows' })[id] ?? null,
    action: (id) => ({ stoke: 'Stoke' })[id] ?? null,
  },
  actionRolls: () => false,
  outcomes: new Map(),
  localize,
});

test('the ledger names an adjusted delta "{delta} ({adjustments})" with exactly those placeholders', () => {
  const { calls, localize } = recordingLocalize();
  const [row] = attemptRows(LEDGER_STATE, ledgerContext(localize));
  const adjusted = calls.filter(([key]) => key === ADJUSTED);
  assert.equal(adjusted.length, 1, 'the adjusted chip asks for the ledger key once');
  assert.deepEqual(
    Object.keys(adjusted[0][1]).toSorted((a, b) => a.localeCompare(b)),
    placeholders(ADJUSTED)
  );
  assert.equal(row.changed[0].ledgerLabel, format(shippedString(ADJUSTED), adjusted[0][1]));
  assert.equal(row.changed[0].adjustments, 'Bellows');
});

test('a counter use by an Action Adjustment reads "{name} · adjustment", shipped or fallback', () => {
  const uses = { actions: [{ kind: 'actionAdjustment', label: 'Thrift' }], steps: [] };
  const shipped = counterUseLines(uses, (key, fallback) =>
    shippedString(key) === key ? fallback : shippedString(key)
  );
  const fallback = counterUseLines(uses, (_key, value) => value);
  const keyed = counterUseLines(uses, createKeyedI18n({ fillSlots: true }).localize);
  assert.deepEqual(placeholders(USE), ['name']);
  assert.deepEqual(keyed, [rendered(USE, { name: 'Thrift' })]);
  assert.deepEqual(fallback, shipped);
});
