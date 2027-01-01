import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { enrichShoppingEntries } from '../src/ui/svelte/apps/crafting/craftingViewStates.js';
import { buildShoppingPlan } from '../src/ui/svelte/apps/crafting/shoppingRows.js';

const localize = (key) => `[${key}]`;

describe('the rows of the shopping page', () => {
  it('carries the listing through, and names a recipe it no longer holds without its id', () => {
    const listing = [{ id: 'r', name: 'Rope', img: 'rope.webp', browseStatus: 'available' }];
    const queue = [
      { recipeId: 'gone', quantity: 2 },
      { recipeId: 'r', quantity: 1 },
    ];
    assert.deepEqual(enrichShoppingEntries(queue, listing, localize), [
      {
        recipeId: 'gone',
        quantity: 2,
        name: localize('FABRICATE.App.Crafting.Shopping.RecipeMissing'),
        img: null,
        status: '',
        requirementGap: null,
        redacted: false,
        missing: true,
      },
      {
        recipeId: 'r',
        quantity: 1,
        name: 'Rope',
        img: 'rope.webp',
        status: 'available',
        requirementGap: null,
        redacted: false,
        missing: false,
      },
    ]);
    assert.deepEqual(enrichShoppingEntries(null, listing, localize), []);

    const gap = { kind: 'tool', name: 'Anvil' };
    const [short, hidden] = enrichShoppingEntries(
      [
        { recipeId: 's', quantity: 1 },
        { recipeId: 'h', quantity: 1 },
      ],
      [
        { id: 's', name: 'Spade', requirementGap: gap },
        { id: 'h', name: 'Hidden', redaction: { redacted: true } },
      ],
      localize
    );
    assert.deepEqual([short.requirementGap, short.redacted], [gap, false]);
    assert.deepEqual([hidden.requirementGap, hidden.redacted], [null, true]);
  });

  it('lists a cost the character can afford in neither section', () => {
    const cost = {
      key: 'cur:5 gp',
      name: '5 gp',
      isCurrency: true,
      satisfied: true,
      affordabilityChecked: true,
      totalNeed: 5,
      have: 0,
    };
    const plan = buildShoppingPlan({ ingredients: [cost] });
    assert.deepEqual([plan.still.length, plan.inHand.length, plan.toFindCount], [0, 0, 0]);
  });
});
