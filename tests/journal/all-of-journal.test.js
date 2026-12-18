/** The run journal's reading of an All-of Alternative: option presentation, claims and history. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

Object.assign(globalThis, { foundry: { utils: { randomID: () => crypto.randomUUID() } } });

const { IngredientGroup } = await import('../../src/models/IngredientGroup.js');
const { presentIngredientOption } =
  await import('../../src/ui/presenters/runJournalOptionPresentation.js');
const { choiceAvailability } =
  await import('../../src/ui/presenters/runJournalChoiceAvailability.js');
const { historicalOptionName, historicalRequirement } =
  await import('../../src/ui/svelte/apps/journal/historyPresentation.js');
const { ALL_OF_GLYPH } = await import('../../src/ui/presenters/allOfLabel.js');

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n?.());

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const group = () =>
  IngredientGroup.fromJSON({
    id: 'g1',
    options: [{ allOf: [component('oak'), component('leather')] }, component('bone')],
  });
const joined = (left, right) => localized('FABRICATE.Labels.AllOfJoin', { left, right });

const seams = {
  getComponent: (_systemId, id) => ({ name: id.toUpperCase(), img: `${id}.webp` }),
  matchItem: () => false,
};

describe('presenting an All-of option to the journal', () => {
  it('joins the part names and keeps each part as its own presentation', () => {
    const [bundle] = group().options;
    const presented = presentIngredientOption(seams, {
      group: group(),
      option: bundle,
      index: 0,
      available: false,
      recipe: { craftingSystemId: 's1' },
      items: [],
      system: {},
    });

    assert.equal(presented.kind, 'allOf');
    assert.equal(presented.name, joined('OAK', 'LEATHER'));
    assert.equal(presented.available, false);
    assert.deepEqual(
      presented.parts.map((part) => [part.kind, part.name]),
      [
        ['component', 'OAK'],
        ['component', 'LEATHER'],
      ]
    );
  });
});

describe('the availability of an All-of option', () => {
  it('offers no held-stack pick and reads as its parts once it can be funded', () => {
    const ingredientGroup = group();
    const [bundle] = ingredientGroup.options;
    const items = [
      { uuid: 'oak-1', name: 'Oak', system: { quantity: 1 } },
      { uuid: 'leather-1', name: 'Leather', system: { quantity: 1 } },
    ];
    const heldSeams = {
      ...seams,
      matchItem: (_recipe, option, item) => item.uuid.startsWith(option.match?.componentId),
    };
    const resolve = () => ({ success: true, missingGroups: [], plan: [] });
    const present = (option, index, available) =>
      presentIngredientOption(heldSeams, {
        group: ingredientGroup,
        option,
        index,
        available,
        recipe: { craftingSystemId: 's1' },
        items,
        system: {},
      });

    const result = choiceAvailability({
      group: ingredientGroup,
      ingredientSet: { ingredientGroups: [ingredientGroup] },
      optionOverrides: {},
      selection: { selectedIngredients: [bundle] },
      resolve,
      present,
    });
    const [bundleOption] = result.options;

    assert.equal(result.selectedOptionIndex, 0);
    assert.equal(bundleOption.kind, 'allOf');
    assert.deepEqual(bundleOption.candidates, []);
    assert.equal(bundleOption.need, bundle.parts.length);
    assert.equal(bundleOption.held, bundleOption.need);
    assert.deepEqual(
      bundleOption.parts.map((part) => part.candidates.map((item) => item.itemId)),
      [['oak-1'], ['leather-1']]
    );
  });
});

describe('a recorded All-of option in the history', () => {
  it('names its parts through the shared label and never throws on a bare part', () => {
    const name = historicalOptionName(
      { allOf: [{ componentId: 'oak' }, { name: 'Leather' }, {}] },
      0
    );
    assert.equal(name, joined(joined('oak', 'Leather'), '#3'));
    assert.equal(historicalOptionName({ name: 'Bone' }, 1), 'Bone');
  });

  it('reads a recorded All-of choice as one option needing its parts, with no held-item pick', () => {
    const recorded = {
      id: 'g1',
      name: 'Grip',
      options: [{ name: 'Bone' }, { allOf: [{ name: 'Oak' }, { name: 'Leather' }] }],
    };
    const overrides = { g1: { optionIndex: 1, heldItemId: 'stale-pick' } };
    const requirement = historicalRequirement(recorded, 0, { overrides, localize: (key) => key });

    assert.equal(requirement.selectedOptionIndex, 1);
    assert.equal(requirement.selectedItemId, null);
    assert.deepEqual(
      [requirement.option.kind, requirement.option.icon, requirement.option.need],
      ['allOf', ALL_OF_GLYPH, 2]
    );
    assert.equal(requirement.option.name, joined('Oak', 'Leather'));

    const plain = historicalRequirement(recorded, 0, {
      overrides: { g1: { optionIndex: 0, heldItemId: 'bone-1' } },
      localize: (key) => key,
    });
    assert.deepEqual([plain.option.kind, plain.selectedItemId], ['component', 'bone-1']);
  });
});
