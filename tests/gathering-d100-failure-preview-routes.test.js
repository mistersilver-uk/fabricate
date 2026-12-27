/**
 * The Failure rail's facts in full: every route that fails an attempt, why a failure awards
 * nothing, a rolled coin amount, and a tie to a switched-off event, which stays listed.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { d100FailurePreview } from '../src/ui/svelte/apps/manager/gathering-task/gatheringD100FailurePreview.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);
const trigger = {
  id: 'trip',
  condition: { type: 'd100Face', operator: '<=', value: 5 },
  outcome: 'failure',
};
const d100 = (extra) => ({ gatheringCraftingCheck: { d100: extra } });
const failureSet = (results) => [{ id: 'f', role: 'failure', results }];
const preview = (options) =>
  d100FailurePreview({
    task: { id: 't', resultGroups: failureSet([]), failureEvents: [] },
    system: d100({ failureRule: 'natural1' }),
    rules: {},
    events: [],
    awards: true,
    components: [],
    currencyUnits: [{ id: 'gp', abbreviation: 'gp' }],
    text,
    ...options,
  });

describe("the Failure rail's routes and awards", () => {
  it('names every route that fails the attempt, not the first alone', () => {
    const system = d100({ failureRule: 'natural1', checkBreakage: { triggers: [trigger] } });
    const both = preview({ system, rules: { eventPolicy: 'failureWithEvent' } });
    assert.deepEqual(both.failsOn, [
      `${KEY}FailsNatural1, `,
      `${KEY}FailsTrigger, `,
      `${KEY}FailsEvent`,
    ]);
  });

  it('says why a failure awards nothing', () => {
    assert.deepEqual(preview({ awards: false }).awards, [`${KEY}NothingPolicy`]);
    assert.deepEqual(preview({}).awards, [`${KEY}NothingEmpty`]);
  });

  it('words a rolled coin amount by its formula', () => {
    const coin = { id: 'c', kind: 'currency', unit: 'gp', quantity: 0, quantityFormula: '2d4' };
    const task = { id: 't', resultGroups: failureSet([coin]), failureEvents: [] };
    assert.deepEqual(preview({ task }).awards, [
      `${KEY}ResultCurrency|{"amount":"2d4","unit":"gp"}`,
    ]);
  });
});

describe("the Failure rail's ties", () => {
  it('keeps a tie to a switched-off event listed, marked off, at its own chance', () => {
    const events = [{ id: 'pack', name: 'Pack', dropRate: 30, enabled: false }];
    const task = {
      id: 't',
      resultGroups: [],
      failureEvents: [{ id: 'tie', eventId: 'pack', mode: 'forced' }],
    };
    assert.deepEqual(preview({ task, events }).ties, [
      { id: 'tie', name: 'Pack', base: 30, after: 30, forced: false, off: true },
    ]);
  });
});
