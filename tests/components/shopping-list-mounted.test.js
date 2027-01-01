import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  aggregateShoppingList,
  MAX_SHOPPING_QUANTITY,
} from '../../src/ui/svelte/util/shoppingListAggregator.js';
import { chipGroundAlpha, themeTokens } from '../helpers/chipPaint.js';
import { chipToneOf } from '../helpers/chipTone.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const THEMES = themeTokens(readStylesheet());

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-shopping-list-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/ShoppingList.svelte',
});

const SHOPPING = 'FABRICATE.App.Crafting.Shopping';
const shopping = (suffix, data = {}) => rendered(`${SHOPPING}.${suffix}`, data);

const ingredient = (over) => ({
  componentId: 'c1',
  name: 'Spring Water',
  img: 'icons/water.webp',
  description: 'Spring Water',
  totalNeed: 4,
  have: 2,
  missing: 2,
  satisfied: false,
  ...over,
});

function aggregate(overrides = {}) {
  return {
    ingredients: [
      ingredient({}),
      ingredient({
        componentId: 'c2',
        name: 'Red Herb',
        totalNeed: 2,
        have: 3,
        missing: 0,
        satisfied: true,
      }),
    ],
    essences: [],
    tools: [],
    allSatisfied: false,
    totalRecipes: 1,
    totalQuantity: 2,
    ...overrides,
  };
}

const ENTRY = {
  recipeId: 'recipe-1',
  quantity: 2,
  name: 'Healing Potion',
  img: null,
  status: 'available',
};
const SECOND = {
  recipeId: 'recipe-2',
  quantity: 1,
  name: 'Fire Bomb',
  img: null,
  status: 'available',
};

const summaryCount = (target, kind) =>
  target.querySelector(`[data-summary="${kind}"] .fab-stat-box-value`).textContent.trim();
const summaryTone = (target, kind) =>
  target.querySelector(`[data-summary="${kind}"]`).getAttribute('data-stat-tone');
const names = (section) =>
  [...section.querySelectorAll('.fabricate-list-row-name')].map((node) => node.textContent.trim());
const chipText = (row) =>
  row.querySelector(':scope [data-shopping-chip] .visually-hidden').textContent.trim();
const spoken = (have, need) => shopping('HaveNeedSpoken', { have, need });
const press = (node) => {
  node.click();
  flushSync();
};

// A manager whose recipes each need the listed components, for the real aggregation.
function aggregateOf(entries, needsById, have) {
  return aggregateShoppingList(
    entries,
    {
      getRecipe: (id) => ({ id, name: id }),
      evaluateCraftability: (_actors, recipe) => ({
        ingredientStates: needsById[recipe.id].map((need) => ({ ...need, have })),
        essenceStates: [],
        toolStates: [],
      }),
    },
    [{ id: 'a', items: [] }]
  );
}

describe('ShoppingList page', () => {
  let restoreCopy;
  before(async () => {
    await harness.setup();
    restoreCopy = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreCopy?.();
    harness.teardown();
  });
  afterEach(harness.remount);

  it('draws an empty state that fills the page and leads back to the recipes', async () => {
    const browsed = [];
    const target = await harness.mount({
      aggregate: null,
      entries: [],
      onBrowse: () => browsed.push(1),
    });
    assert.equal(target.querySelectorAll('.fab-stat-box').length, 0, 'no totals to count');
    assert.equal(target.querySelector('h2.crafting-shopping-title').textContent, shopping('Title'));
    assert.equal(
      target.querySelector(':scope [data-crafting-shopping-empty] h3').textContent,
      shopping('EmptyTitle')
    );
    assert.ok(!target.querySelector('.crafting-shopping-clear'), 'nothing to clear');
    assert.ok(!target.querySelector('[data-shopping-recipes]'));
    assert.ok(
      target
        .querySelector(':scope [data-crafting-shopping-empty] .manager-empty')
        .classList.contains('is-fill'),
      'the panel fills the page'
    );
    const browse = target.querySelector('[data-shopping-browse]');
    assert.ok(!browse.classList.contains('is-primary'), 'an ordinary button, as the prototype');
    press(browse);
    assert.equal(browsed.length, 1);
  });

  it('labels the boxes and sections by key, in the prototype order', async () => {
    const target = await harness.mount({
      aggregate: aggregate({ tools: [{ componentId: 't', name: 'Hammer', available: false }] }),
      entries: [ENTRY],
    });
    for (const [kind, key] of [
      ['recipes', 'PlannedRecipes'],
      ['components', 'MissingComponents'],
      ['tools', 'UnavailableTools'],
    ]) {
      assert.equal(
        target.querySelector(`[data-summary="${kind}"] .fab-kicker`).textContent.trim(),
        shopping(key)
      );
    }
    const headings = [...target.querySelectorAll('h3.fab-kicker')].map((node) =>
      node.textContent.trim()
    );
    assert.deepEqual(headings, [
      shopping('RecipesTitle'),
      shopping('AcquireComponents'),
      shopping('AcquireTools'),
      shopping('InHand'),
    ]);
  });

  it('splits components into still to find and in hand, with counts and the gap', async () => {
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });
    const still = target.querySelector('[data-shopping-acquire-components]');
    const done = target.querySelector('[data-shopping-in-hand]');
    assert.deepEqual(names(still), ['Spring Water']);
    assert.deepEqual(names(done), ['Red Herb']);
    assert.equal(chipText(still), spoken(2, 4));
    assert.equal(chipText(done), spoken(3, 2));
    assert.ok(still.textContent.includes(shopping('GetMore', { count: 2 })), 'the gap');
    assert.ok(done.textContent.includes(shopping('Enough')));
    assert.equal(chipToneOf(still.querySelector('[data-shopping-chip]')), 'danger');
    assert.equal(chipToneOf(done.querySelector('[data-shopping-chip]')), 'positive');
    assert.equal(chipGroundAlpha(still.querySelector('[data-shopping-chip]'), THEMES), 1);
    assert.equal(summaryCount(target, 'components'), '1');
    assert.equal(summaryTone(target, 'components'), 'default', 'the totals are neutral');
  });

  it('announces the counts in words and hides the bare figures from assistive tech', async () => {
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });
    const chip = target.querySelector(
      ':scope [data-shopping-acquire-components] [data-shopping-chip]'
    );
    assert.equal(
      chip.querySelector('[aria-hidden="true"]').textContent.trim(),
      shopping('HaveNeed', { have: 2, need: 4 })
    );
    assert.equal(chip.querySelector('.visually-hidden').textContent.trim(), spoken(2, 4));
  });

  it('keeps a partly covered component under still to find and out of in hand', async () => {
    const partly = ingredient({ totalNeed: 3, have: 1, missing: 2 });
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [partly] }),
      entries: [ENTRY],
    });
    assert.deepEqual(names(target.querySelector('[data-shopping-acquire-components]')), [
      partly.name,
    ]);
    assert.ok(
      !target.querySelector('[data-shopping-in-hand]'),
      'nothing is in hand until the need is met'
    );
  });

  it('moves a component to in hand at exactly the need', async () => {
    const exact = ingredient({ totalNeed: 3, have: 3, missing: 0, satisfied: true });
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [exact] }),
      entries: [ENTRY],
    });
    assert.deepEqual(names(target.querySelector('[data-shopping-in-hand]')), [exact.name]);
    assert.ok(
      target.querySelector('[data-shopping-nothing-to-find]'),
      'and nothing is left to find'
    );
    assert.equal(summaryCount(target, 'components'), '0');
  });

  it('sums a shared component over recipes and quantities', async () => {
    const entries = [
      { recipeId: 'r-a', quantity: 3 },
      { recipeId: 'r-b', quantity: 2 },
    ];
    const water = { componentId: 'w', name: 'Water', description: 'Water' };
    const built = aggregateOf(
      entries,
      { 'r-a': [{ ...water, need: 2 }], 'r-b': [{ ...water, need: 1 }] },
      5
    );
    const target = await harness.mount({
      aggregate: built,
      entries: [ENTRY, SECOND],
    });
    // 2 x 3 + 1 x 2 = 8 needed against 5 held.
    assert.equal(
      chipText(target.querySelector('[data-shopping-acquire-components]')),
      spoken(5, 8)
    );
    assert.equal(
      target.querySelectorAll(':scope [data-shopping-acquire-components] .fabricate-list-row')
        .length,
      1
    );
    assert.equal(summaryCount(target, 'components'), '1');
  });

  it('counts each essence and tool once however many recipes name it', async () => {
    const built = aggregateShoppingList(
      [
        { recipeId: 'r-a', quantity: 2 },
        { recipeId: 'r-b', quantity: 1 },
      ],
      {
        getRecipe: (id) => ({ id, name: id }),
        evaluateCraftability: () => ({
          ingredientStates: [],
          essenceStates: [
            { type: 'fire', name: 'Fire', need: 2, have: 1, icon: 'fa-solid fa-fire' },
          ],
          toolStates: [{ componentId: 'h', name: 'Hammer', available: false }],
        }),
      },
      [{ id: 'a', items: [] }]
    );
    const target = await harness.mount({ aggregate: built, entries: [ENTRY, SECOND] });
    const still = target.querySelector('[data-shopping-acquire-components]');
    assert.equal(chipText(still), spoken(1, 6), 'essence need sums over the queue');
    assert.ok(
      still.querySelector(':scope [data-medallion="glyph"] i.fa-fire'),
      'the authored essence icon'
    );
    assert.equal(
      target.querySelectorAll(':scope [data-shopping-acquire-tools] .fabricate-list-row').length,
      1
    );
    assert.equal(summaryCount(target, 'tools'), '1');
    const strays = [...target.querySelectorAll(':scope [role="list"] > *')].filter(
      (row) => row.getAttribute('role') !== 'listitem'
    );
    assert.equal(strays.length, 0, 'every child of a list is a list item');
  });

  it('draws first-class essence shortages as glyphs and other shortages as images', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [
          ingredient({
            componentId: null,
            name: 'Aether essence',
            isEssence: true,
            icon: '',
            img: null,
          }),
          ingredient({ componentId: 'iron', name: 'Iron', img: 'icons/iron.webp' }),
        ],
      }),
      entries: [ENTRY],
    });
    const [glyph, image] = target.querySelectorAll(
      ':scope [data-shopping-acquire-components] .fabricate-list-row'
    );
    assert.ok(glyph.querySelector('i.fa-mortar-pestle'));
    assert.ok(!glyph.querySelector('img'));
    assert.equal(image.querySelector('img').getAttribute('src'), 'icons/iron.webp');
  });

  it('lists tools to get or repair, and leaves out the ones in hand', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        tools: [
          { componentId: 't1', name: 'Hammer', available: false, needsRepair: false },
          { componentId: 't2', name: 'Anvil', available: false, needsRepair: true },
          { componentId: 't3', name: 'Saw', available: true },
        ],
      }),
      entries: [ENTRY],
    });
    const card = target.querySelector('[data-shopping-acquire-tools]');
    assert.deepEqual(names(card), ['Hammer', 'Anvil']);
    assert.equal(
      card.querySelector('[data-shopping-tool-mode="acquire"]').textContent.trim(),
      shopping('ToolMissing')
    );
    assert.equal(
      card.querySelector('[data-shopping-tool-mode="repair"]').textContent.trim(),
      shopping('ToolBroken')
    );
    assert.equal(summaryCount(target, 'tools'), '2');
  });

  it('draws one recipe row per entry with its status line and an open button', async () => {
    const opened = [];
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [ENTRY, SECOND],
      onOpen: (id) => opened.push(id),
    });
    const rows = target.querySelectorAll(
      ':scope [data-shopping-recipes] .crafting-shopping-recipe'
    );
    assert.equal(rows.length, 2);
    assert.equal(summaryCount(target, 'recipes'), '2');
    const open = target.querySelector('[data-shopping-entry="recipe-1"]');
    assert.ok(open.classList.contains('crafting-shopping-open'));
    assert.equal(open.getAttribute('aria-label'), shopping('Open', { name: ENTRY.name }));
    press(open);
    assert.deepEqual(opened, ['recipe-1']);
  });

  it('reports a typed quantity and stops the stepper at one', async () => {
    const set = [];
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [{ ...ENTRY, quantity: 1 }],
      onQuantity: (id, quantity) => set.push([id, quantity]),
    });
    const [fewer, more] = target.querySelectorAll(
      ':scope .crafting-shopping-recipe .fab-stepper-adjunct'
    );
    assert.ok(fewer.disabled, 'one is the floor; Remove is the way out');
    press(more);
    assert.deepEqual(set, [['recipe-1', 2]]);
  });

  it('stops the stepper at the most a list plans for', async () => {
    const set = [];
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [{ ...ENTRY, quantity: MAX_SHOPPING_QUANTITY }],
      onQuantity: (id, quantity) => set.push(quantity),
    });
    const more = [
      ...target.querySelectorAll(':scope .crafting-shopping-recipe .fab-stepper-adjunct'),
    ].at(-1);
    press(more);
    assert.deepEqual(set, []);
  });

  it('names every control for the recipe it acts on', async () => {
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });
    const row = target.querySelector('.crafting-shopping-recipe');
    const labels = [...row.querySelectorAll(':scope button, input')].map((node) =>
      node.getAttribute('aria-label')
    );
    for (const key of ['Fewer', 'More', 'Remove', 'Quantity']) {
      assert.ok(labels.includes(shopping(key, { name: ENTRY.name })), key);
    }
  });

  it('offers a missing recipe only for removal', async () => {
    const gone = { ...SECOND, missing: true };
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY, gone] });
    const rows = [...target.querySelectorAll(':scope .crafting-shopping-recipe')];
    assert.deepEqual(
      rows.map((row) => row.querySelectorAll(':scope [data-shopping-entry]').length),
      [1, 0]
    );
    assert.ok(rows[1].textContent.includes(shopping('RecipeMissingHint')));
  });

  describe('focus', () => {
    // A parent that applies the callbacks to the queue, as the store does.
    async function mountQueue(entriesIn) {
      let entries = entriesIn;
      const set = (next) => {
        entries = next;
        return harness.setProps({ entries });
      };
      const target = await harness.mount({
        aggregate: aggregate(),
        entries,
        onRemove: (id) => set(entries.filter((entry) => entry.recipeId !== id)),
        onClear: () => set([]),
      });
      return target;
    }
    const settle = () => new Promise((done) => setTimeout(done, 0));
    const active = () => document.activeElement;

    it('moves to the next row when a row is removed', async () => {
      const target = await mountQueue([ENTRY, SECOND]);
      press(
        target
          .querySelector('[data-shopping-entry="recipe-1"]')
          .closest('.crafting-shopping-recipe')
          .querySelector('.crafting-shopping-remove')
      );
      await settle();
      assert.equal(active()?.dataset.shoppingEntry, 'recipe-2');
    });

    it('moves to the row before when the last row is removed', async () => {
      const target = await mountQueue([ENTRY, SECOND]);
      press(
        target
          .querySelector('[data-shopping-entry="recipe-2"]')
          .closest('.crafting-shopping-recipe')
          .querySelector('.crafting-shopping-remove')
      );
      await settle();
      assert.equal(active()?.dataset.shoppingEntry, 'recipe-1');
    });

    it('moves on, not back, when a middle row is removed', async () => {
      const target = await mountQueue([ENTRY, SECOND, { ...SECOND, recipeId: 'recipe-3' }]);
      press(target.querySelector('[data-shopping-remove="recipe-2"]'));
      await settle();
      assert.equal(active()?.dataset.shoppingEntry, 'recipe-3');
    });

    it('moves to Remove when the next row is a missing recipe', async () => {
      const target = await mountQueue([ENTRY, { ...SECOND, missing: true }]);
      press(target.querySelector('[data-shopping-remove="recipe-1"]'));
      await settle();
      assert.equal(active()?.dataset.shoppingRemove, 'recipe-2');
    });

    it('lands on Browse all recipes when the only row is removed', async () => {
      const target = await mountQueue([ENTRY]);
      press(target.querySelector('.crafting-shopping-remove'));
      await settle();
      assert.ok(active()?.hasAttribute('data-shopping-browse'));
    });

    it('lands on Browse all recipes after Clear list', async () => {
      const target = await mountQueue([ENTRY, SECOND]);
      press(target.querySelector('.crafting-shopping-clear'));
      await settle();
      assert.ok(active()?.hasAttribute('data-shopping-browse'));
    });
  });
});

// A currency row states its verdict, never a ratio.

const CURRENCY_ENTRY = Object.freeze({
  key: 'cur:100 gp',
  componentId: null,
  itemUuid: null,
  name: '100 gp',
  img: 'icons/commodities/currency/coin-embossed-cobalt.webp',
  description: '100 gp',
  isEssence: false,
  isCurrency: true,
  affordable: false,
  affordabilityChecked: true,
  costRepeats: 1,
  issue: '',
  totalNeed: 100,
  have: 0,
  missing: 0,
  satisfied: false,
});

const CURRENCY_REASON =
  'Currency configuration is invalid: Currency unit "Gold" is missing an actor data path.';

function chipIn(target) {
  return target.querySelector(':scope [data-shopping-acquire-components] [data-shopping-chip]');
}

describe('ShoppingList currency rows', () => {
  let restoreI18n = () => {};

  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(harness.remount);

  it('states the verdict on a currency row and reports neither balance nor price', async () => {
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [CURRENCY_ENTRY] }),
      entries: [ENTRY],
    });

    const row = target.querySelector(
      ':scope [data-shopping-acquire-components] .fabricate-list-row'
    );
    assert.ok(Boolean(row), 'an unaffordable cost still belongs on the acquire list');
    assert.equal(
      row.querySelector('.fabricate-list-row-name').textContent.trim(),
      CURRENCY_ENTRY.name,
      'the row NAME is the whole statement of the cost'
    );

    // Asserted on the CHIP ITSELF before any marker attribute.
    const chip = chipIn(target);
    assert.ok(Boolean(chip), 'the row still carries a chip');
    assert.equal(
      chip.textContent.trim(),
      shopping('CurrencyShort'),
      'the shipped copy, read by key'
    );
    assert.equal(chip.getAttribute('data-shopping-chip'), 'currency');
    assert.equal(chipToneOf(chip), 'danger', 'a real shortfall is a danger chip');
    assert.ok(!row.querySelector('[data-shopping-chip="ratio"]'), 'and never the ratio chip');
  });

  it('drops an affordable cost from the acquire list entirely', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [{ ...CURRENCY_ENTRY, affordable: true, satisfied: true }],
        allSatisfied: true,
      }),
      entries: [ENTRY],
    });
    assert.ok(
      !target.querySelector('[data-shopping-acquire-components]'),
      'a cost the player can pay is not something to go shopping for'
    );
    assert.equal(summaryCount(target, 'components'), '0');
  });

  it('still renders the have/need ratio chip for an ordinary component', async () => {
    // The control: the currency branch must not swallow the ordinary chip.
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });
    const chip = chipIn(target);
    assert.equal(chip.getAttribute('data-shopping-chip'), 'ratio');
    assert.equal(chipToneOf(chip), 'danger');
  });

  // A cost refused for a configuration reason. `RecipeManager` populates `issue` and the rail
  // consumes it, so the aggregate entry carries it: a player carrying 1000 gp against a cleared
  // `gp` actorPath must not read "100 gp — Can't afford" in red.

  it('names a configuration refusal as setup, in the warning tone, not as a shortfall', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [{ ...CURRENCY_ENTRY, issue: CURRENCY_REASON }],
      }),
      entries: [ENTRY],
    });

    const chip = chipIn(target);
    assert.equal(chip.textContent.trim(), shopping('CurrencyUnavailable'));
    assert.equal(
      chipToneOf(chip),
      'warning',
      "the world is misconfigured — that is not the player's fault, so it is not danger"
    );
    assert.equal(chip.getAttribute('data-shopping-chip'), 'currency-unavailable');
    assert.equal(chip.getAttribute('title'), CURRENCY_REASON, 'hovering names the reason');
  });

  it('keeps a configuration refusal out of the red missing-components count', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [{ ...CURRENCY_ENTRY, issue: CURRENCY_REASON }],
      }),
      entries: [ENTRY],
    });

    assert.ok(
      target.querySelector('[data-shopping-acquire-components]'),
      'the requirement stays VISIBLE — it is unresolved and the player must learn that'
    );
    assert.equal(
      summaryCount(target, 'components'),
      '0',
      'but nothing the player can buy clears a GM setup problem, so it is not their debt'
    );
    assert.equal(
      summaryTone(target, 'components'),
      'default',
      'and it must not redden the card that means "go and acquire these"'
    );
  });

  // A verdict that does not reach the aggregate.

  it('states how many times an unchecked cost recurs, with no verdict and no danger tone', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [
          {
            ...CURRENCY_ENTRY,
            affordable: true,
            affordabilityChecked: false,
            costRepeats: 5,
            totalNeed: 500,
          },
        ],
      }),
      entries: [ENTRY],
    });

    const chip = chipIn(target);
    assert.equal(
      chip.textContent.trim(),
      shopping('CurrencyRepeats', { count: 5 }),
      'the row states the repeat, not a verdict'
    );
    assert.equal(chipToneOf(chip), 'neutral');
    assert.equal(chip.getAttribute('data-shopping-chip'), 'currency-unchecked');
    assert.equal(
      chip.getAttribute('title'),
      shopping('CurrencyRepeatsHint', { count: 5 }),
      'and the hover says exactly what was and was not checked'
    );
    assert.equal(
      summaryCount(target, 'components'),
      '0',
      'an unanswered question is not a measured shortfall'
    );
  });

  it('counts a CHECKED currency shortfall toward the missing-components card', async () => {
    // The control for the two exclusions above: a real, measured shortfall still counts.
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [CURRENCY_ENTRY] }),
      entries: [ENTRY],
    });
    assert.equal(summaryCount(target, 'components'), '1');
    assert.equal(summaryTone(target, 'components'), 'default');
  });

  // The `{#each}` key.

  it('renders two same-description entries of different kinds without a duplicate key', async () => {
    const nameless = { description: 'Unknown ingredient', need: 4, have: 0, satisfied: false };
    const coin = {
      description: 'Unknown ingredient',
      name: 'Unknown ingredient',
      need: 100,
      have: 0,
      isCurrency: true,
      affordable: false,
      satisfied: false,
      issue: '',
    };
    const built = aggregateShoppingList(
      [{ recipeId: 'r-1', quantity: 1 }],
      {
        getRecipe: (id) => ({ id, name: 'Ambiguous Recipe' }),
        evaluateCraftability: () => ({
          ingredientStates: [coin, nameless],
          essenceStates: [],
          toolStates: [],
        }),
      },
      [{ id: 'a', items: [] }]
    );

    assert.equal(built.ingredients.length, 2, 'the aggregation split them; check the fixture');

    const target = await harness.mount({ aggregate: built, entries: [ENTRY] });
    const rows = target.querySelectorAll(
      ':scope [data-shopping-acquire-components] .fabricate-list-row'
    );
    assert.equal(rows.length, 2, 'both rows render, and mounting did not throw');
    assert.deepEqual(
      [...rows].map((row) =>
        row.querySelector('[data-shopping-chip]').getAttribute('data-shopping-chip')
      ),
      ['currency', 'ratio'],
      'each row keeps its own kind of chip'
    );
  });

  it('still renders a hand-built aggregate that carries no keys at all', async () => {
    // The positional fallback. It is not a second identity rule.
    const target = await harness.mount({
      aggregate: {
        ingredients: [
          {
            name: 'Iron',
            description: 'Iron',
            totalNeed: 2,
            have: 0,
            missing: 2,
            satisfied: false,
          },
          {
            name: 'Iron',
            description: 'Iron',
            totalNeed: 3,
            have: 0,
            missing: 3,
            satisfied: false,
          },
        ],
        essences: [
          { type: 'Iron', name: 'Iron', totalNeed: 1, have: 0, missing: 1, satisfied: false },
        ],
        tools: [],
        allSatisfied: false,
        totalRecipes: 1,
        totalQuantity: 1,
      },
      entries: [ENTRY],
    });
    assert.equal(
      target.querySelectorAll(':scope [data-shopping-acquire-components] .fabricate-list-row')
        .length,
      3
    );
  });

  /** The planner's empty state is a panel, not a one-line note. */
  it('draws the empty planner as the shared panel inside a caller-owned fill wrapper', async () => {
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [], essences: [], tools: [] }),
      entries: [],
    });

    const wrapper = target.querySelector('[data-crafting-shopping-empty]');
    assert.ok(Boolean(wrapper), 'the hook stays on the wrapper, the box it has always sat on');
    assert.equal(
      wrapper.getAttribute('data-crafting-shopping-empty'),
      '',
      'so it keeps rendering bare rather than the `="true"` `EmptyState` coerces a bare hook to'
    );
    const panel = wrapper.querySelector('.manager-empty');
    assert.ok(Boolean(panel), 'and the panel inside it is the shared primitive');
    assert.ok(
      !panel.classList.contains('is-note'),
      'the FULL panel, not the released one: `note` declares `place-items: start` and ' +
        '`text-align: left` on itself, so a caller cannot restore this pane`s centring'
    );
    assert.ok(
      Boolean(panel.querySelector('i.fa-cart-shopping')),
      'and the cart glyph is the panel`s own tile now rather than a bare 24px mark beside the line'
    );
    // THE PANEL FORM TAKES `title` AND THE `note` FORM DOES NOT.
    assert.ok(
      Boolean(panel.querySelector('h3')),
      'the panel heads with one <h3>, the same single heading the inventory inspector`s pane adds'
    );
  });
});
