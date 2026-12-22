import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { itemDetailsKey } from '../src/ui/presenters/itemDetailsKeys.js';
import { buildItemDetails } from '../src/ui/presenters/itemDetailsProjection.js';

import { localized } from './helpers/localizedCopy.js';

const ORE = {
  id: 'ore',
  name: 'Ore',
  img: 'ore.webp',
  tags: ['metal'],
  description: '<p>Raw.</p>',
};
const TONGS = { id: 'tongs-c', name: 'Tongs', img: 'tongs.webp', description: 'Grips.' };
const SYSTEM = {
  id: 'sys-1',
  components: [ORE, TONGS],
  tools: [
    { id: 'tongs', componentId: 'tongs-c', breakage: { mode: 'limitedUses', maxUses: 3 } },
    { id: 'anvil', label: 'Anvil', description: 'Its own words.', breakage: {} },
  ],
};
const oreOption = { quantity: 1, match: { type: 'component', componentId: 'ore' } };
const step = (id, extra = {}) => ({
  id,
  ingredientSets: [
    {
      id: 'set',
      ingredientGroups: [
        { id: 'grp', options: [oreOption, { allOf: [oreOption, { match: { type: 'tags' } }] }] },
      ],
    },
  ],
  resultGroups: [{ id: 'g', results: [{ id: 'res', componentId: 'ore', quantity: 1 }] }],
  ...extra,
});
const RECIPE = {
  id: 'recipe-1',
  toolIds: ['tongs', 'anvil'],
  toolDisclosures: { anvil: { description: 'component' } },
};

const build = (steps) =>
  buildItemDetails({
    recipe: RECIPE,
    system: SYSTEM,
    steps,
    veiled: () => false,
    discovered: () => false,
    owned: (componentId) => (componentId === 'ore' ? 4 : 0),
    localize: localized,
  });

describe('itemDetailsKey', () => {
  it('keys results, ingredient options and parts, and tools, prefixed by step only when asked', () => {
    assert.equal(itemDetailsKey({ kind: 'result', id: 'r' }), 'result:r');
    assert.equal(itemDetailsKey({ kind: 'ingredient', id: 'g', optionIndex: 0 }), 'ingredient:g:0');
    assert.equal(
      itemDetailsKey({ kind: 'ingredient', id: 'g', optionIndex: 1, partIndex: 0 }),
      'ingredient:g:1:0'
    );
    assert.equal(itemDetailsKey({ stepId: 's2', kind: 'tool', id: 't' }), 'step:s2:tool:t');
  });
});

describe('buildItemDetails', () => {
  it('opens each component row, All-of part and Tool of a one-step recipe', () => {
    const { itemDetails, keyOf } = build([step('s1')]);
    assert.deepEqual(
      Object.keys(itemDetails).toSorted((a, b) => a.localeCompare(b)),
      ['ingredient:grp:0', 'ingredient:grp:1:0', 'result:res', 'tool:anvil', 'tool:tongs']
    );
    assert.equal(keyOf({ id: 'res' }), 'result:res');
    assert.equal(keyOf({ id: 'none' }), null);
    assert.deepEqual(itemDetails['ingredient:grp:0'], {
      kind: 'ingredient',
      veiled: false,
      discovered: false,
      name: 'Ore',
      img: 'ore.webp',
      tags: ['metal'],
      owned: 4,
      description: { mode: 'none', paragraphs: [] },
      hint: '',
    });
  });

  it('reads a Tool from its component, else its own words, and says whether it can break', () => {
    const { itemDetails } = build([step('s1')]);
    assert.equal(itemDetails['tool:tongs'].name, 'Tongs');
    assert.equal(itemDetails['tool:tongs'].breakable, true);
    assert.equal(itemDetails['tool:anvil'].name, 'Anvil');
    assert.equal(itemDetails['tool:anvil'].breakable, false);
    assert.equal(itemDetails['tool:anvil'].owned, null);
    assert.deepEqual(itemDetails['tool:anvil'].description, {
      mode: 'component',
      paragraphs: ['Its own words.'],
    });
  });

  it('prefixes every key by its step where the recipe has several', () => {
    const { itemDetails, keyOf } = build([step('s1'), step('s2', { toolIds: [] })]);
    assert.ok(Object.hasOwn(itemDetails, 'step:s1:result:res'));
    assert.ok(Object.hasOwn(itemDetails, 'step:s2:ingredient:grp:1:0'));
    assert.ok(Object.hasOwn(itemDetails, 'step:s2:tool:tongs'));
    assert.equal(keyOf({ id: 'res' }), 'step:s2:result:res');
  });
});
