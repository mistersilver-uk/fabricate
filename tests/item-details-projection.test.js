import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { itemDetailsKey, resultDetailsKey } from '../src/ui/presenters/itemDetailsKeys.js';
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
};

const build = (steps, { veiled = () => false } = {}) =>
  buildItemDetails({
    recipe: RECIPE,
    system: SYSTEM,
    steps,
    veiled,
    discovered: () => false,
    owned: (componentId) => (componentId === 'ore' ? 4 : 0),
    localize: localized,
  });

describe('itemDetailsKey', () => {
  it('keys results, ingredient options and parts, and tools, prefixed by step only when asked', () => {
    assert.equal(itemDetailsKey({ kind: 'result', id: 'r' }), 'result:r');
    assert.equal(
      itemDetailsKey({ kind: 'ingredient', setId: 'a', id: 'g', optionIndex: 0 }),
      'ingredient:a:g:0'
    );
    assert.equal(
      itemDetailsKey({ kind: 'ingredient', setId: 'a', id: 'g', optionIndex: 1, partIndex: 0 }),
      'ingredient:a:g:1:0'
    );
    assert.equal(itemDetailsKey({ stepId: 's2', kind: 'tool', id: 't' }), 'step:s2:tool:t');
  });
});

describe('buildItemDetails', () => {
  it('opens each component row, All-of part and Tool of a one-step recipe', () => {
    const { itemDetails, keyOf } = build([step('s1')]);
    assert.deepEqual(
      Object.keys(itemDetails).toSorted((a, b) => a.localeCompare(b)),
      ['ingredient:set:grp:0', 'ingredient:set:grp:1:0', 'result:res', 'tool:anvil', 'tool:tongs']
    );
    assert.equal(keyOf({ id: 'res' }), 'result:res');
    assert.equal(keyOf({ id: 'none' }), null);
    assert.deepEqual(itemDetails['ingredient:set:grp:0'], {
      kind: 'ingredient',
      veiled: false,
      discovered: false,
      name: 'Ore',
      img: 'ore.webp',
      tags: ['metal'],
      owned: 4,
      description: { mode: 'component', paragraphs: ['Raw.'] },
      hint: '',
      componentId: 'ore',
    });
  });

  it('names the component of an ingredient and of a shown result, and none for a veiled result', () => {
    const { itemDetails } = build([step('s1')]);
    assert.equal(itemDetails['ingredient:set:grp:1:0'].componentId, 'ore');
    assert.equal(itemDetails['result:res'].componentId, 'ore');
    const veiled = build([step('s1')], { veiled: () => true }).itemDetails;
    assert.ok(!veiled['result:res'].componentId, 'a veiled result names no component');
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

  it('keeps a hidden result’s description back though a line shows it by default', () => {
    const hidden = { id: 'res', componentId: 'ore', quantity: 1, disclosure: { hidden: true } };
    const steps = [step('s1', { resultGroups: [{ id: 'g', results: [hidden] }] })];
    const read = (veiled) => build(steps, { veiled: () => veiled }).itemDetails['result:res'];
    assert.deepEqual(read(true).description, { mode: 'none', paragraphs: [] });
    assert.doesNotMatch(JSON.stringify(read(true)), /Raw|Ore|ore/);
    assert.deepEqual(read(false).description, { mode: 'component', paragraphs: ['Raw.'] });
  });

  it('prefixes every key by its step where the recipe has several', () => {
    const { itemDetails, keyOf } = build([step('s1'), step('s2', { toolIds: [] })]);
    assert.ok(Object.hasOwn(itemDetails, 'step:s1:result:res'));
    assert.ok(Object.hasOwn(itemDetails, 'step:s2:ingredient:set:grp:1:0'));
    assert.ok(Object.hasOwn(itemDetails, 'step:s2:tool:tongs'));
    assert.equal(keyOf({ id: 'res' }), 'step:s2:result:res');
  });

  it("keys two sets that share a group id apart, so one set never reads the other's words", () => {
    const shared = {
      id: 's1',
      ingredientSets: ['a', 'b'].map((id, index) => ({
        id,
        ingredientGroups: [
          {
            id: 'grp',
            options: [{ ...oreOption, disclosure: index ? null : { description: 'none' } }],
          },
        ],
      })),
      resultGroups: [],
    };
    const { itemDetails } = build([shared]);
    assert.equal(itemDetails['ingredient:a:grp:0'].description.mode, 'none');
    assert.equal(itemDetails['ingredient:b:grp:0'].description.mode, 'component');
  });

  it('answers one key for a result id two steps share, by the component a discovery names', () => {
    const first = step('s1', {
      resultGroups: [{ id: 'g', results: [{ id: 'res', componentId: 'tongs-c', quantity: 1 }] }],
    });
    const { itemDetails, keyOf } = build([first, step('s2')]);
    assert.equal(keyOf({ id: 'res' }), 'step:s2:result:res', 'a row reads the step it is drawn in');
    assert.equal(resultDetailsKey(itemDetails, 'res', 'tongs-c'), 'step:s1:result:res');
    assert.equal(resultDetailsKey(itemDetails, 'res', 'ore'), 'step:s2:result:res');
    assert.equal(resultDetailsKey(itemDetails, 'res', 'other'), 'step:s2:result:res');
    assert.equal(resultDetailsKey(itemDetails, 'none'), '');
  });
});
