/** The persisted Session Supply policy and Post-goal Rest (`data-models` CraftingSystem 37). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeStepIterative } = await import('../src/models/iterativeStepConfig.js');
const { ITERATIVE_LIBRARY_VERSION, normalizeIterativeLibrary } =
  await import('../src/systems/normalize/iterativeLibrary.js');
const { normalizeSessionSupply, SESSION_SUPPLY_DEFAULTS, sessionSupplyFault } =
  await import('../src/systems/normalize/iterativeSessionSupply.js');

const POLICY = { mode: 'both', start: 2, every: 6, unit: 'days', bankLimited: false, bankLimit: 4 };
const library = (sessionSupply) => ({ version: 2, counters: [], actions: [], sessionSupply });

describe('the session supply policy', () => {
  it('reads version 2 as this version with no policy, which emits no key', () => {
    for (const absent of [undefined, null]) {
      assert.deepEqual(normalizeIterativeLibrary(library(absent)), {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: [],
        actions: [],
      });
    }
  });

  it('keeps an authored policy in its fixed key order, dropping unknown keys', () => {
    const shuffled = { bankLimit: 4, junk: 1, ...POLICY };
    assert.deepEqual(normalizeIterativeLibrary(library(shuffled)).sessionSupply, POLICY);
    assert.deepEqual(Object.keys(normalizeSessionSupply(shuffled)), Object.keys(POLICY));
  });

  it('gives each absent field its default', () => {
    assert.deepEqual(normalizeSessionSupply({}), SESSION_SUPPLY_DEFAULTS);
    assert.deepEqual(SESSION_SUPPLY_DEFAULTS, {
      mode: 'none',
      start: 3,
      every: 8,
      unit: 'hours',
      bankLimited: true,
      bankLimit: 5,
    });
    assert.deepEqual(normalizeSessionSupply({ mode: 'gm', bankLimited: false }), {
      ...SESSION_SUPPLY_DEFAULTS,
      mode: 'gm',
      bankLimited: false,
    });
  });

  const OUT_OF_RANGE = [
    ['mode', 'sometimes'],
    ['mode', null],
    ['start', -1],
    ['start', 1.5],
    ['start', '3'],
    ['every', 0],
    ['every', -8],
    ['every', 2.5],
    ['unit', 'Days'],
    ['unit', 'minutes'],
    ['bankLimited', 'yes'],
    ['bankLimit', 0],
    ['bankLimit', NaN],
    ['start', 2 ** 53],
    ['every', 2 ** 53],
    ['bankLimit', 2 ** 53],
  ];
  for (const [field, value] of OUT_OF_RANGE) {
    it(`keeps the whole policy as authored when ${field} is ${String(value)}`, () => {
      const authored = { ...POLICY, junk: true, [field]: value };
      const kept = normalizeIterativeLibrary(library(authored)).sessionSupply;
      assert.equal(sessionSupplyFault(authored), field);
      assert.deepEqual(kept, JSON.parse(JSON.stringify(authored)), 'nothing is coerced');
      assert.deepEqual(normalizeSessionSupply(kept), kept, 'a second pass changes nothing');
    });
  }

  it('faults a count that is not finite', () => {
    for (const field of ['start', 'every', 'bankLimit']) {
      for (const value of [Infinity, -Infinity]) {
        assert.equal(sessionSupplyFault({ [field]: value }), field, `${field}: ${value}`);
      }
    }
  });

  it('reads the smallest value in each range as readable', () => {
    const smallest = { mode: 'time', start: 0, every: 1, unit: 'hours', bankLimited: true };
    const readable = { ...smallest, bankLimit: 1 };
    assert.equal(sessionSupplyFault(readable), null);
    assert.deepEqual(normalizeSessionSupply(readable), readable);
  });

  it('never coerces every: 0 to an interval, so it hands out no sessions', () => {
    const authored = { mode: 'time', every: 0 };
    assert.deepEqual(
      normalizeSessionSupply(authored),
      authored,
      'no default fills the kept policy'
    );
    assert.equal(sessionSupplyFault(authored), 'every');
  });

  it('keeps a non-object policy as authored and faults it', () => {
    for (const raw of ['time', 3, ['time'], true]) {
      assert.equal(sessionSupplyFault(raw), 'sessionSupply');
      assert.deepEqual(normalizeIterativeLibrary(library(raw)).sessionSupply, raw);
    }
  });

  it('keeps a newer library verbatim, its policy untouched', () => {
    const newer = {
      version: ITERATIVE_LIBRARY_VERSION + 1,
      counters: [],
      actions: [],
      sessionSupply: { mode: 'later' },
    };
    assert.deepEqual(normalizeIterativeLibrary(newer), newer);
  });

  it('normalizes a second time to the same library', () => {
    const once = normalizeIterativeLibrary(library({ mode: 'time' }));
    assert.deepEqual(normalizeIterativeLibrary(once), once);
  });
});

const STEP = { actions: { mode: 'all', actionIds: [] }, success: [], failure: [] };
const ZERO = { years: 0, months: 0, days: 0, hours: 0, minutes: 0 };

describe("a step's Post-goal Rest", () => {
  it('coerces each unit to a non-negative integer and trims the copy', () => {
    const rest = {
      time: { days: '2', hours: 3.9, minutes: -5, years: 'soon', junk: 4 },
      label: '  Quench  ',
      description: 7,
      junk: true,
    };
    assert.deepEqual(normalizeStepIterative({ ...STEP, rest }).rest, {
      time: { ...ZERO, days: 2, hours: 3 },
      label: 'Quench',
      description: '',
    });
  });

  it('reads a unit that is not finite as zero, so no rest is endless', () => {
    const rest = { time: { hours: Infinity, minutes: 'Infinity', months: -Infinity, days: 1 } };
    assert.deepEqual(normalizeStepIterative({ ...STEP, rest }).rest.time, { ...ZERO, days: 1 });
  });

  it('emits no key for a rest whose units sum to zero, or a non-object one', () => {
    for (const rest of [undefined, null, 'long', { time: ZERO, label: 'Cool' }, { label: 'x' }]) {
      const step = normalizeStepIterative({ ...STEP, rest });
      assert.equal(Object.hasOwn(step, 'rest'), false, JSON.stringify(rest));
    }
  });

  it('rides Recipe.toJSON, so a begun workpiece keeps the rest it started with', () => {
    const rest = { time: { ...ZERO, hours: 8 }, label: 'Cool', description: '' };
    const json = new Recipe({
      id: 'r',
      name: 'Blade',
      iterative: { counters: [], step: { ...STEP, rest } },
    }).toJSON();
    assert.deepEqual(json.iterative.step.rest, rest);
  });

  it('normalizes a second time to the same rest', () => {
    const once = normalizeStepIterative({ ...STEP, rest: { time: { hours: 8 }, label: 'Cool' } });
    assert.deepEqual(normalizeStepIterative(once), once);
  });
});
