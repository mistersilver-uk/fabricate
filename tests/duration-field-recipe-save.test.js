/**
 * The recipe save path through the duration field's own value rules: a recipe whose duration the
 * field edits and steps back to the counts it held saves the same `timeRequirement`, key for key
 * and in the same order, and so does a step's; a field that starts from no duration emits the keys
 * in the order the recipe normalizer and the editors the field replaced wrote them; and a field
 * stepped to zero saves no duration. The merge is `RecipeManager.updateRecipe`'s, run on the model
 * without the manager's persistence.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  durationUnits,
  isEmptyDuration,
  withUnit,
} from '../src/ui/svelte/components/durationFieldValue.js';

let idCounter = 0;
// `Reflect.set` rather than assignment: the model reads Foundry's globals, so a node run supplies them.
Reflect.set(globalThis, 'foundry', {
  utils: { randomID: () => `random-${++idCounter}`, getProperty: () => undefined },
});
Reflect.set(globalThis, 'game', {});

const { Recipe } = await import('../src/models/Recipe.js');

const STORED = Object.freeze({ minutes: 30, hours: 2, days: 0, months: 0, years: 0 });

/** A recipe saved with `updates`, as `RecipeManager.updateRecipe` merges them over its JSON. */
const saved = (recipe, updates) =>
  Recipe.fromJSON({ ...recipe.toJSON(), ...updates, id: recipe.id }).toJSON();

/** The value after the field steps `unit` up by one and back down, as two clicks report it. */
function steppedAndBack(value, unit) {
  const up = withUnit(value, undefined, unit, (value?.[unit] ?? 0) + 1);
  return withUnit(up, undefined, unit, value?.[unit] ?? 0);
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
  it('keeps its timeRequirement byte for byte after a step and a step back', () => {
    const recipe = fixture();
    const before = recipe.toJSON();
    const after = saved(recipe, {
      timeRequirement: steppedAndBack(recipe.timeRequirement, 'hours'),
    });
    assert.deepStrictEqual(after.timeRequirement, before.timeRequirement);
    assert.equal(JSON.stringify(after.timeRequirement), JSON.stringify(STORED));
    assert.equal(JSON.stringify(after), JSON.stringify(before), 'and nothing else moves');
  });

  it('keeps a step’s timeRequirement byte for byte the same way', () => {
    const recipe = fixture();
    const before = recipe.toJSON();
    const steps = before.steps.map((step) =>
      step.id === 'step-steep'
        ? { ...step, timeRequirement: steppedAndBack(step.timeRequirement, 'minutes') }
        : step
    );
    const after = saved(recipe, { steps });
    assert.deepStrictEqual(after.steps, before.steps);
    assert.equal(JSON.stringify(after), JSON.stringify(before));
  });

  it('emits a duration from none in the order the recipe normalizer writes, so a first save is the same', () => {
    const emitted = withUnit(null, undefined, 'days', 1);
    assert.deepStrictEqual(Object.keys(emitted), ['minutes', 'hours', 'days', 'months', 'years']);
    const recipe = new Recipe({ id: 'r-new', name: 'New', craftingSystemId: 'sys-alchemy' });
    const after = saved(recipe, { timeRequirement: emitted });
    assert.equal(JSON.stringify(after.timeRequirement), JSON.stringify(emitted));
  });

  it('saves no duration once the field reports null', () => {
    const recipe = fixture();
    const cleared = withUnit({ hours: 1 }, undefined, 'hours', 0);
    assert.equal(cleared, null);
    const after = saved(recipe, { timeRequirement: cleared });
    assert.equal(after.timeRequirement ?? null, null, 'no duration is written');
  });
});

describe('the duration field’s value rules', () => {
  it('draws core’s five units by default, weeks only where named, in descending order', () => {
    assert.deepEqual(durationUnits(undefined), ['years', 'months', 'days', 'hours', 'minutes']);
    assert.deepEqual(durationUnits(['hours', 'weeks', 'nope']), ['weeks', 'hours']);
    assert.deepEqual(durationUnits(['nope']), ['years', 'months', 'days', 'hours', 'minutes']);
  });

  it('counts a non-zero key outside the drawn units, so the value is not empty', () => {
    assert.equal(isEmptyDuration({ weeks: 1 }), false);
    assert.deepStrictEqual(withUnit({ weeks: 1 }, ['days'], 'days', 0), { weeks: 1, days: 0 });
  });

  it('never converts a count into another unit', () => {
    assert.deepStrictEqual(withUnit({ minutes: 59 }, ['hours', 'minutes'], 'minutes', 60), {
      minutes: 60,
      hours: 0,
    });
  });
});
