/**
 * The d100 rail's reading of a settled attempt, case by case: a rule that hits only on a 100, a
 * task modifier read as an attempt reads it, a rule's own modifier in its chance and its face, a
 * failed roll's award worded with its amounts and coins, and why no chance tops the failure cap.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { numericModifier } from '../src/systems/gatheringRichStateInternals.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';
import {
  d100AuthoredChances,
  d100CapNote,
  d100TryReading,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringD100TryModel.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);
const COMPONENTS = [{ id: 'ore', name: 'Silver Ore' }];
const UNITS = [{ id: 'gp', label: 'Gold', abbreviation: 'gp' }];
const none = { gatheringCraftingCheck: { d100: { failureRule: 'none' } } };
const natural1 = { gatheringCraftingCheck: { d100: { failureRule: 'natural1' } } };

/** A settled row: its final chance, its own modifier, and the face it needs. */
const row = (rate, extra = {}) => ({
  id: 'a',
  componentId: 'ore',
  dropRate: rate,
  finalDropRate: rate,
  modifier: 0,
  threshold: 101 - rate,
  dropped: false,
  resultRowId: 'a:0',
  ...extra,
});
const attempt = (face, rows) => ({
  outcome: {
    status: 'succeeded',
    resultGroups: [],
    checkResult: { provider: 'd100', roll: face, itemRows: rows, items: [] },
  },
  awards: true,
});
const read = (system, result) =>
  d100TryReading({ system, result, components: COMPONENTS, currencyUnits: UNITS, text });

describe('the d100 reading of one settled rule', () => {
  it('reads a rule that hits only on a 100 as needing a 100', () => {
    const [rule] = read(none, attempt(50, [row(1)])).rules;
    assert.equal(rule.needs, 100);
    assert.equal(rule.percent, 1);
  });

  it("reads the rule's own modifier into its chance and the face it needs", () => {
    const [rule] = read(none, attempt(50, [row(40, { modifier: 5 })])).rules;
    assert.deepEqual([rule.percent, rule.needs], [45, 56]);
  });
});

describe("a d100 draft's chances before a roll", () => {
  const task = (gatheringModifier) => ({
    dropRows: [{ id: 'a', componentId: 'ore', dropRate: 40, enabled: true }],
    gatheringModifier,
  });
  const percent = (gatheringModifier) =>
    d100AuthoredChances({ task: task(gatheringModifier), system: none, components: COMPONENTS })[0]
      .percent;

  it("adds the task's modifier once, read from its provider as an attempt reads it", () => {
    assert.equal(percent({ provider: 'flat', value: 10 }), 50);
    assert.equal(percent({ provider: 'flat', value: -5 }), 35);
  });

  it('reads each provider as the task an attempt runs carries it', () => {
    const service = new GatheringRichStateService({});
    const providers = [{ value: 10 }, { formula: '5' }, { value: 'x', formula: '5' }, 10, null];
    for (const provider of providers) {
      const runtime = service._libraryTaskToRuntimeTask(task(provider), null, {});
      assert.equal(percent(provider), 40 + numericModifier(runtime.gatheringModifier));
    }
  });

  it('reads a bare number as no modifier, as the task library keeps none', () => {
    assert.equal(percent(10), 40);
  });
});

describe("a failed d100 roll's award", () => {
  it('words every result with its amount, a coin by its unit, a rolled one by its formula', () => {
    const results = [
      { id: 'r1', componentId: 'ore', quantity: 3 },
      { id: 'r2', kind: 'currency', unit: 'gp', quantity: 5 },
      { id: 'r3', kind: 'currency', unit: 'gp', quantity: 0, quantityFormula: '1d6' },
    ];
    const failed = attempt(1, [row(40)]);
    failed.outcome.status = 'failed';
    failed.outcome.resultGroups = [{ id: 'f', role: 'failure', results }];
    failed.outcome.checkResult.failedBy = { rule: 'natural1', below: 2, face: 1 };
    const names = [
      `${KEY}ResultAmount|{"amount":3,"name":"Silver Ore"}`,
      `${KEY}ResultCurrency|{"amount":5,"unit":"gp"}`,
      `${KEY}ResultCurrency|{"amount":"1d6","unit":"gp"}`,
    ].join(', ');
    assert.equal(
      read(natural1, failed).note,
      `${KEY}D100FailedNatural1 ${KEY}D100FailedAwards|${JSON.stringify({ names })}`
    );
  });
});

describe('why no d100 chance tops the cap', () => {
  it('names the failing faces once a rule is capped by them', () => {
    const reading = read(natural1, attempt(50, [row(100, { threshold: 1 })]));
    assert.equal(reading.rules[0].percent, 99);
    assert.equal(reading.capNote, `${KEY}CapNatural1`);
  });

  it('says nothing while no rule reaches the cap', () => {
    assert.equal(read(natural1, attempt(50, [row(40)])).capNote, '');
  });

  it('gives the bar and the cap under a threshold rule', () => {
    const below = {
      gatheringCraftingCheck: { d100: { failureRule: 'threshold', failureBelow: 11 } },
    };
    assert.equal(d100CapNote(below, text), `${KEY}CapBelow|{"below":11,"cap":90}`);
    assert.equal(d100CapNote(none, text), '');
  });
});
