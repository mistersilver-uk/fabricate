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
const { historicalOptionName } =
  await import('../../src/ui/svelte/apps/journal/historyPresentation.js');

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

describe('the claim filter over an All-of option', () => {
  it('does not count the All-of option\'s own parts as claimed elsewhere', () => {
    const ingredientGroup = group();
    const [bundle] = ingredientGroup.options;
    const [oak, leather] = bundle.parts;
    const ingredientSet = { ingredientGroups: [ingredientGroup] };
    const resolve = () => ({
      success: true,
      missingGroups: [],
      plan: [
        { ingredient: oak, item: { uuid: 'oak-1' }, quantity: 1 },
        { ingredient: leather, item: { uuid: 'leather-1' }, quantity: 1 },
      ],
    });
    const present = (_option, index, available) => ({
      index,
      kind: index === 0 ? 'allOf' : 'component',
      need: 1,
      available,
      candidates: [{ itemId: 'oak-1', held: 1 }],
    });

    const result = choiceAvailability({
      group: ingredientGroup,
      ingredientSet,
      optionOverrides: {},
      selection: { selectedIngredients: [bundle] },
      resolve,
      present,
    });
    const [bundleOption] = result.options;

    assert.equal(result.selectedOptionIndex, 0);
    assert.equal(bundleOption.candidates[0].claimed, 0);
    assert.equal(bundleOption.candidates[0].available, true);
    assert.equal(bundleOption.held, bundleOption.need);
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
});
