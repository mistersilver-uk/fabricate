/**
 * The save paths behind the duration field: a recipe whose duration, or a step's, the field steps
 * up and back saves through `RecipeManager.updateRecipe` with the same `timeRequirement` byte for
 * byte, because `Recipe`'s normalizer rebuilds it; an iterative step's rest stepped up and back
 * keeps its stored `rest.time`, because `restEntry` rebuilds that; a field stepped to zero saves no
 * duration. Beside them, the field's own value rules: the units it draws, a count read as a whole
 * number of zero or more, the null rule, and what a right-click clears.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  countsDrawn,
  durationUnits,
  isEmptyDuration,
  unitCount,
  wholeCount,
  withUnit,
  withoutUnits,
} from '../src/ui/svelte/components/durationFieldValue.js';

let idCounter = 0;
const quiet = () => {};
// `Reflect.set` rather than assignment: the manager reads Foundry's globals, so a node run supplies them.
Reflect.set(globalThis, 'foundry', {
  utils: { randomID: () => `random-${++idCounter}`, getProperty: () => undefined },
});
Reflect.set(globalThis, 'game', { user: { isGM: false }, time: { worldTime: 0 }, actors: [] });
Reflect.set(globalThis, 'ui', { notifications: { info: quiet, warn: quiet, error: quiet } });
Reflect.set(globalThis, 'ChatMessage', { create: quiet, getSpeaker: () => ({}) });

const { Recipe } = await import('../src/models/Recipe.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { stepConfigOf, withRestTime } =
  await import('../src/ui/svelte/apps/manager/recipe/iterative/iterativeStepConfig.js');

const STORED = Object.freeze({ minutes: 30, hours: 2, days: 0, months: 0, years: 0 });
const SAVE = Object.freeze({
  allowIncomplete: true,
  persist: false,
  notify: false,
  emitChange: false,
});

/** A manager holding `recipe`, its GM check stubbed and nothing persisted. */
function managerWith(recipe) {
  const manager = new RecipeManager();
  manager.initialized = true;
  manager._assertGM = () => {};
  manager.save = async () => {};
  manager._validateEssenceReferences = () => ({ valid: true, errors: [] });
  manager._validateTagPlaceholders = () => ({ valid: true, errors: [] });
  manager._validateResolutionMode = () => ({ valid: true, errors: [] });
  manager.recipes.set(recipe.id, recipe);
  return manager;
}

/** `recipe` saved with `updates` through the manager's own `updateRecipe`. */
async function saved(recipe, updates) {
  const updated = await managerWith(recipe).updateRecipe(recipe.id, updates, SAVE);
  return updated.toJSON();
}

/** The value after the field steps `unit` up by one and back down, as two clicks report it. */
function steppedAndBack(value, unit, units = null) {
  const count = unitCount(value, unit);
  return withUnit(withUnit(value, units, unit, count + 1), units, unit, count);
}

const fixture = () =>
  new Recipe({
    id: 'r-tonic',
    name: 'Moonpetal tonic',
    craftingSystemId: 'sys-alchemy',
    timeRequirement: { ...STORED },
    steps: [
      { id: 'step-steep', name: 'Steep', timeRequirement: { hours: 1, minutes: 0 } },
      { id: 'step-bottle', name: 'Bottle' },
    ],
  });

describe('a recipe saved through the duration field', () => {
  it('keeps its timeRequirement byte for byte after a step and a step back', async () => {
    const recipe = fixture();
    const before = recipe.toJSON();
    const after = await saved(recipe, {
      timeRequirement: steppedAndBack(recipe.timeRequirement, 'hours'),
    });
    assert.deepStrictEqual(after.timeRequirement, before.timeRequirement);
    assert.equal(JSON.stringify(after.timeRequirement), JSON.stringify(STORED));
    assert.equal(JSON.stringify(after), JSON.stringify(before), 'and nothing else moves');
  });

  it('keeps a step’s timeRequirement byte for byte the same way', async () => {
    const recipe = fixture();
    const before = recipe.toJSON();
    const steps = before.steps.map((step) =>
      step.id === 'step-steep'
        ? { ...step, timeRequirement: steppedAndBack(step.timeRequirement, 'minutes') }
        : step
    );
    const after = await saved(recipe, { steps });
    assert.deepStrictEqual(after.steps, before.steps);
    assert.equal(JSON.stringify(after), JSON.stringify(before));
  });

  it('saves a first duration from none as the recipe normalizer writes it', async () => {
    const emitted = withUnit(null, undefined, 'days', 1);
    const recipe = new Recipe({ id: 'r-new', name: 'New', craftingSystemId: 'sys-alchemy' });
    const after = await saved(recipe, { timeRequirement: emitted });
    assert.deepStrictEqual(after.timeRequirement, emitted);
  });

  it('saves no duration once the field reports null', async () => {
    const cleared = withUnit({ hours: 1 }, undefined, 'hours', 0);
    assert.equal(cleared, null);
    const after = await saved(fixture(), { timeRequirement: cleared });
    assert.equal(after.timeRequirement ?? null, null, 'no duration is written');
  });
});

describe('an iterative step’s rest saved through the duration field', () => {
  it('keeps its stored rest.time after a step and a step back', () => {
    const config = stepConfigOf({
      rest: { time: { days: 1, hours: 3 }, label: 'Tempering', description: 'Left to cool.' },
    });
    const stored = JSON.stringify(config.rest.time);
    const edited = withRestTime(config, steppedAndBack(config.rest.time, 'hours'));
    const after = stepConfigOf(edited);
    assert.deepStrictEqual(after.rest, config.rest);
    assert.equal(JSON.stringify(after.rest.time), stored);
  });

  it('drops the rest once the field reports null', () => {
    const config = stepConfigOf({ rest: { time: { hours: 1 }, label: 'Tempering' } });
    const after = stepConfigOf(
      withRestTime(config, withUnit(config.rest.time, undefined, 'hours', 0))
    );
    assert.equal(after.rest, undefined);
  });
});

describe('the duration field’s value rules', () => {
  it('draws core’s five units by default, weeks only where named, in descending order', () => {
    assert.deepEqual(durationUnits(undefined), ['years', 'months', 'days', 'hours', 'minutes']);
    assert.deepEqual(durationUnits(['hours', 'weeks', 'nope']), ['weeks', 'hours']);
    assert.deepEqual(durationUnits(['nope']), ['years', 'months', 'days', 'hours', 'minutes']);
  });

  it('reads a count as a whole, finite number of zero or more', () => {
    for (const [given, read] of [
      [3, 3],
      ['4', 4],
      [1.5, 1],
      [-2, 0],
      [-0.5, 0],
      [NaN, 0],
      [Infinity, 0],
      ['x', 0],
      [null, 0],
      [undefined, 0],
    ]) {
      assert.equal(wholeCount(given), read, `${String(given)} reads ${read}`);
      assert.equal(unitCount({ hours: given }, 'hours'), read);
    }
    assert.equal(unitCount(null, 'hours'), 0);
  });

  it('steps a fractional count from its whole part, and writes the count it is given as one', () => {
    assert.deepStrictEqual(withUnit({ hours: 1.5 }, ['hours'], 'hours', 2), { hours: 2 });
    assert.deepStrictEqual(withUnit({ hours: -3, days: 1 }, ['days', 'hours'], 'days', 2.7), {
      hours: 0,
      days: 2,
    });
    assert.equal(withUnit({ hours: 1 }, ['hours'], 'hours', -4), null);
  });

  it('writes every drawn unit, an existing one keeping its place, a missing one appended ascending', () => {
    const next = withUnit({ hours: 2, note: 'x' }, undefined, 'days', 1);
    assert.deepEqual(Object.keys(next), ['hours', 'note', 'minutes', 'days', 'months', 'years']);
    assert.deepStrictEqual(withUnit({ hours: 2 }, ['hours'], 'hours', 2), { hours: 2 });
  });

  it('counts a non-zero key outside the drawn units, so the value is not empty', () => {
    assert.equal(isEmptyDuration({ weeks: 1 }), false);
    assert.deepStrictEqual(withUnit({ weeks: 1 }, ['days'], 'days', 0), { weeks: 1, days: 0 });
  });

  it('is null only once every unit counts zero and no key outside the duration units remains', () => {
    assert.equal(withUnit({ hours: 1 }, undefined, 'hours', 0), null);
    assert.deepStrictEqual(withUnit({ hours: 1, seconds: 30 }, ['hours'], 'hours', 0), {
      hours: 0,
      seconds: 30,
    });
    assert.deepStrictEqual(withUnit({ hours: 1, note: '' }, ['hours'], 'hours', 0), {
      hours: 0,
      note: '',
    });
  });

  it('never converts a count into another unit', () => {
    assert.deepStrictEqual(withUnit({ minutes: 59 }, ['hours', 'minutes'], 'minutes', 60), {
      minutes: 60,
      hours: 0,
    });
  });

  it('clears only the drawn units, keeping every other key, and has nothing to clear when none counts', () => {
    assert.equal(withoutUnits({ hours: 6 }, null), null);
    assert.deepStrictEqual(withoutUnits({ hours: 6, weeks: 2 }, ['hours']), { hours: 0, weeks: 2 });
    assert.deepStrictEqual(withoutUnits({ hours: 6, note: 'x' }, ['hours']), {
      hours: 0,
      note: 'x',
    });
    assert.equal(countsDrawn(null, null), false);
    assert.equal(countsDrawn({ weeks: 2 }, null), false, 'weeks is not drawn');
    assert.equal(countsDrawn({ weeks: 2 }, ['weeks']), true);
  });
});
