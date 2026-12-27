/**
 * A d100 task's Failure rail reading: how the system fails an attempt, what the Failure set awards
 * under the results-on-failure policy, and each tied event's authored chance before and after the
 * tie, under the system's Modifier mode as the engine reads a chance tie.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyDropModifierContributions } from '../src/systems/gatheringDropChance.js';
import { tieFailureEvents } from '../src/systems/gatheringFailureEventTies.js';
import { d100FailurePreview } from '../src/ui/svelte/apps/manager/gathering-task/gatheringD100FailurePreview.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);
const COMPONENTS = [
  { id: 'hide', name: 'Hide' },
  { id: 'bark', name: 'Bark' },
];
const UNITS = [{ id: 'cp', label: 'Copper', abbreviation: 'cp' }];
const EVENTS = [
  { id: 'wolves', name: 'Wolf Pack', dropRate: 20 },
  { id: 'storm', name: 'Storm', dropRate: 40 },
];
const natural1 = { gatheringCraftingCheck: { d100: { failureRule: 'natural1' } } };
const task = (extra = {}) => ({
  id: 't1',
  resultGroups: [
    {
      id: 'f',
      role: 'failure',
      results: [
        { id: 'r1', componentId: 'hide', quantity: 1 },
        { id: 'r2', componentId: 'bark', quantity: 1, quantityFormula: '1d3' },
        { id: 'r3', kind: 'currency', unit: 'cp', quantity: 5 },
      ],
    },
  ],
  failureEvents: [
    { id: 'tie-wolves', eventId: 'wolves', mode: 'forced' },
    { id: 'tie-storm', eventId: 'storm', mode: 'chance', value: 25 },
    { id: 'tie-gone', eventId: 'gone', mode: 'forced' },
  ],
  ...extra,
});
const preview = (options) =>
  d100FailurePreview({
    task: task(),
    system: natural1,
    rules: {},
    events: EVENTS,
    awards: true,
    components: COMPONENTS,
    currencyUnits: UNITS,
    text,
    ...options,
  });

describe("a d100 task's Failure rail", () => {
  it('reads nothing while the system cannot fail an attempt', () => {
    assert.ok(preview({ system: { gatheringCraftingCheck: { d100: {} } } }) === null);
  });

  it('says how it fails, in a word or two', () => {
    assert.deepEqual(preview({}).failsOn, [`${KEY}FailsNatural1`]);
    const below = {
      gatheringCraftingCheck: { d100: { failureRule: 'threshold', failureBelow: 9 } },
    };
    assert.deepEqual(preview({ system: below }).failsOn, [`${KEY}FailsBelow|{"below":9}`]);
    const events = { gatheringCraftingCheck: { d100: {} } };
    const only = preview({ system: events, rules: { eventPolicy: 'failureWithEvent' } });
    assert.deepEqual(only.failsOn, [`${KEY}FailsEvent`]);
  });

  it("names the Failure set's results with their amounts while the policy awards it", () => {
    assert.deepEqual(preview({}).awards, [
      'Hide, ',
      `${KEY}ResultAmount|{"amount":"1d3","name":"Bark"}, `,
      `${KEY}ResultCurrency|{"amount":5,"unit":"cp"}`,
    ]);
  });

  it('reads each tie whose event the system has, before and after it', () => {
    assert.deepEqual(preview({}).ties, [
      { id: 'tie-wolves', name: 'Wolf Pack', base: 20, after: 100, forced: true, off: false },
      {
        id: 'tie-storm',
        name: 'Storm',
        base: 40,
        after: 65,
        forced: false,
        off: false,
        shift: `${KEY}ShiftPoints|{"value":"+25"}`,
      },
    ]);
    assert.equal(preview({}).tiesRead, true);
  });

  it("reads a chance tie under the system's Modifier mode, as the engine adds it", () => {
    const rules = { dropModifierMode: 'multiplicative' };
    const [, storm] = preview({ rules }).ties;
    const tied = tieFailureEvents(
      { ties: task().failureEvents, triggerFailed: false },
      { rule: 'natural1' },
      [{ event: { id: 'storm' }, contributions: [] }],
      rules
    );
    const { finalRate } = applyDropModifierContributions(
      40,
      tied.eventContributions[0].contributions
    );
    assert.equal(storm.after, finalRate, "the engine's own chance once the tie applies");
    assert.equal(storm.after, 50);
    assert.equal(storm.shift, `${KEY}ShiftScale|{"value":"+25"}`);
  });

  it('says the ties are not read where only an event fails the attempt', () => {
    const system = { gatheringCraftingCheck: { d100: {} } };
    const only = preview({ system, rules: { eventPolicy: 'failureWithEvent' } });
    assert.equal(only.tiesRead, false);
  });
});
