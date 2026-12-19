/**
 * A Journal stage's Choose one band from the builder's own availability: an All-of option's parts,
 * a coin part judged on its own affordability, and an override naming a removed option.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
});

const { IngredientSet } = await import('../../src/models/IngredientSet.js');
const { RunJournalBuilder } = await import('../../src/ui/presenters/RunJournalBuilder.js');
const { stageBands } = await import('../../src/ui/svelte/apps/journal/stageRequirements.js');
const { choiceBandFrames } = await import('../../src/ui/presenters/choiceBandFrames.js');

const BAND = 'FABRICATE.App.Crafting.Band';
const RECIPE = { id: 'r', craftingSystemId: 's' };
const component = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
const coins = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'sp', amount } });
const tagged = (tag) => ({ quantity: 1, match: { type: 'tags', tags: [tag] } });
const held = (componentId, quantity, tags = []) => ({
  uuid: `Item.${componentId}`,
  name: componentId,
  componentId,
  tags,
  system: { quantity },
});
const matches = (option, item) =>
  option?.match?.type === 'tags'
    ? option.match.tags.every((tag) => item.tags.includes(tag))
    : option?.match?.componentId === item.componentId;

/** The stage's band choices as the builder derives them, for `overrides` over `items`, under
 * the `above` groups authored before the band. */
function stage(options, { items, overrides = {}, purse = 0, above = [] }) {
  const ingredientSet = IngredientSet.fromJSON({
    id: 'set',
    ingredientGroups: [...above, { id: 'g', name: 'Grip', options }],
  });
  const builder = new RunJournalBuilder({
    recipeManager: { ingredientMatchesItem: (_recipe, option, item) => matches(option, item) },
    getComponent: (_system, id) => ({ name: id, img: null }),
    affordCurrency: ({ match }) => purse >= Number(match.amount),
  });
  const args = { recipe: RECIPE, actor: null, items, optionOverrides: overrides, system: null };
  const selection = builder._resolveIngredientSelection({
    ...args,
    ingredientSet,
    editFeasibility: true,
  });
  const group = ingredientSet.ingredientGroups.find(({ id }) => id === 'g');
  const choice = builder._choiceAvailability({ ...args, group, ingredientSet, selection });
  const requirement = builder._requirementPresentation({ ...args, group, selection, choice });
  const [band] = stageBands({ choices: [choice], requirements: [requirement] });
  return { choice, band, frames: choiceBandFrames(band) };
}

describe('a Journal stage band read from the builder', () => {
  let restoreI18n;
  before(() => {
    restoreI18n = installKeyedI18n();
  });
  after(() => restoreI18n?.());

  it('reports each All-of part off its own held stock', () => {
    const { choice, frames } = stage(
      [{ allOf: [component('oak', 2), component('sinew')] }, component('bone')],
      { items: [held('oak', 1), held('sinew', 3), held('bone', 1)] }
    );
    assert.deepEqual(
      choice.report[0].map(({ have, need }) => [have, need]),
      [
        [1, 2],
        [3, 1],
      ]
    );
    assert.deepEqual(
      frames.frames[0].tiles.map((tile) => [tile.pip, tile.short]),
      [
        ['1/2', true],
        ['3/1', false],
      ]
    );
    assert.equal(frames.frames[0].foot, localized(`${BAND}.NeedMore`, { count: 1, name: 'oak' }));
  });

  it('judges a coin part on its own affordability, never on its short sibling', () => {
    const options = [{ allOf: [coins(5), component('oak', 2)] }, component('bone')];
    const items = [held('oak', 1), held('bone', 1)];
    const affordable = stage(options, { items, purse: 10 });
    assert.deepEqual(
      affordable.frames.frames[0].tiles.map((tile) => tile.short),
      [false, true]
    );
    assert.equal(
      affordable.frames.frames[0].foot,
      localized(`${BAND}.NeedMore`, { count: 1, name: 'oak' })
    );
    const broke = stage(options, { items, purse: 0 });
    assert.deepEqual(
      broke.frames.frames[0].tiles.map((tile) => tile.short),
      [true, true]
    );
  });

  it('reads an unchosen available option met where the chosen plan spends its stack above', () => {
    const { choice, frames } = stage([component('steel'), component('bone')], {
      items: [held('bone', 1, ['bone']), held('antler', 1, ['bone']), held('steel', 1)],
      above: [{ id: 'fixed', name: 'Bone', options: [tagged('bone')] }],
    });
    assert.equal(frames.chosenId, '0');
    assert.equal(choice.options[1].available, true, 'the solver funds the tag from the antler');
    assert.deepEqual(
      frames.frames[1].tiles.map((tile) => [tile.pip, tile.short]),
      [['1/1', false]]
    );
    assert.equal(frames.frames[1].short, false);
  });

  it('keeps an override naming a removed option chosen on its fallback, short and stale', () => {
    const { band, frames } = stage([component('oak'), component('bone')], {
      items: [held('oak', 1), held('bone', 1)],
      overrides: { g: { optionIndex: 7 } },
    });
    assert.equal(band.stale, true);
    assert.equal(frames.chosenId, '0');
    assert.equal(frames.frames[0].short, true);
    assert.equal(frames.frames[0].foot, localized(`${BAND}.Stale`));
    assert.equal(frames.frames[1].short, false);
  });
});
