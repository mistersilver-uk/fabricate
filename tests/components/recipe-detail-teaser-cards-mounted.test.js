/**
 * A Discovery Mode teaser across the four recipe modes: no body draws a hidden name or count, a
 * false empty card, or a reorder handle, and its Favourite is the one action the details keep.
 * The results card also keeps its caption, members and glyph, and a rolled lone pick its well.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-teaser-cards-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const CHECK = {
  dc: 12,
  rollFormula: '1d20 + 5',
  skill: 'Smithing',
  optional: false,
  mandatory: true,
  usable: true,
};
const SECRET = 'Moonsilver Ingot';
const STAGE = { id: 's1', name: SECRET, complications: [] };

// What the listing builder gives a teaser: each field it hides is `null`, as the builder writes them.
function teaser(mode, hiddenFields) {
  const resultsHidden = hiddenFields.includes('results');
  const base = {
    modeToken: mode,
    redaction: { redacted: true, hiddenFields },
    browseStatus: 'discovery',
    ingredientSets: [],
    defaultSetId: null,
    check: resultsHidden ? null : CHECK,
    outcomeTiers: resultsHidden ? null : [],
    progressiveStages: resultsHidden ? null : [STAGE],
    result: resultsHidden ? null : { items: [{ name: SECRET, img: null, qty: 3 }] },
  };
  return recipe(mode === 'iterative' ? { ...base, iterative: { goal: null } } : base);
}

const MODES = ['routedByCheck', 'progressive', 'iterative', 'routedByIngredients'];
const HIDDEN = [[], ['results'], ['ingredients'], ['ingredients', 'results']];

describe('A teaser in every mode', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  for (const mode of MODES) {
    for (const hiddenFields of HIDDEN) {
      it(`${mode} hiding [${hiddenFields.join(', ')}] names nothing it hides`, async () => {
        const target = await harness.mount({
          recipe: teaser(mode, hiddenFields),
          progressiveStages: hiddenFields.includes('results') ? null : [STAGE],
          craftability: craftability(),
        });
        const resultsHidden = hiddenFields.includes('results');
        assert.ok(!target.querySelector('[data-outcome-empty]'), 'no empty tier');
        if (resultsHidden) {
          assert.ok(!target.textContent.includes(SECRET), 'no hidden name');
          assert.ok(!target.querySelector('[data-recipe-section="outcome-tiers"]'), 'no tiers');
          assert.ok(!target.querySelector('[data-recipe-section="progressive-stages"]'));
          assert.ok(!target.querySelector('[data-io-group="outputs"]'), 'no results card');
        }
        const undiscovered = target.querySelectorAll('[data-requirement-undiscovered]').length;
        assert.equal(undiscovered, hiddenFields.includes('ingredients') ? 1 : 0);
        assert.ok(!target.querySelector('[data-io-count], [data-requirement-count]'), 'no count');
        assert.equal(
          target.querySelector('[data-crafting-craft]')?.getAttribute('aria-disabled'),
          'true',
          'Craft is unavailable'
        );
      });
    }
  }

  it('states no empty outcomes for a routed teaser whose results are hidden, and keeps an empty list', async () => {
    const hidden = await harness.mount({ recipe: teaser('routedByCheck', ['results']) });
    assert.ok(!hidden.querySelector('[data-recipe-section="outcome-tiers"]'));
    harness.remount();

    const none = await harness.mount({ recipe: teaser('routedByCheck', []) });
    assert.ok(Boolean(none.querySelector('[data-recipe-section="outcome-tiers"]')));
    assert.ok(!none.querySelector('[data-outcome-tier]'), 'an empty list says so, with no tier');
  });

  it('never lets a teaser reorder its stages', async () => {
    const stages = [STAGE, { id: 's2', name: 'Second', complications: [] }];
    const open = await harness.mount({
      recipe: recipe({ modeToken: 'progressive', check: CHECK }),
      progressiveStages: stages,
      craftability: craftability(),
    });
    assert.ok(Boolean(open.querySelector('[data-progressive-stage-reorderable]')), 'the control');
    harness.remount();

    const locked = await harness.mount({
      recipe: teaser('progressive', []),
      progressiveStages: stages,
      craftability: craftability(),
    });
    assert.ok(Boolean(locked.querySelector('[data-recipe-section="progressive-stages"]')));
    assert.ok(!locked.querySelector('[data-progressive-stage-reorderable]'), 'no handle');
  });
});

describe('A teaser keeps Favourite', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('offers Favourite and an unavailable Craft, and no Add to shopping list', async () => {
    const toggled = [];
    const target = await harness.mount({
      recipe: teaser('routedByIngredients', ['ingredients', 'results']),
      favourite: true,
      onToggleFavourite: (id) => {
        toggled.push(id);
      },
      onAddToShoppingList: () => {
        toggled.push('added');
      },
    });
    const favourite = target.querySelector(':scope [data-recipe-favourite]');
    assert.equal(favourite.getAttribute('aria-pressed'), 'true');
    assert.ok(!target.querySelector('[data-recipe-add-to-list]'));
    assert.equal(
      target.querySelector('[data-crafting-craft]')?.getAttribute('aria-disabled'),
      'true'
    );
    favourite.click();
    flushSync();
    assert.deepEqual(toggled, [recipe().id]);
  });

  it('draws the dashed discovery line only where the ingredients are not the hidden thing', async () => {
    const shown = await harness.mount({ recipe: teaser('routedByIngredients', ['results']) });
    assert.ok(Boolean(shown.querySelector('[data-recipe-teaser]')));
    harness.remount();

    const callout = await harness.mount({ recipe: teaser('routedByIngredients', ['ingredients']) });
    assert.ok(!callout.querySelector('[data-recipe-teaser]'));
    assert.ok(Boolean(callout.querySelector('[data-recipe-undiscovered-note]')));
  });
});

describe('Results keep their caption, members and glyph', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  const tiers = (awardedResults) => [
    { id: 't-a', ids: ['t-a'], names: ['Masterwork'], success: true, awardedResults },
  ];
  const mountTier = (awardedResults) =>
    harness.mount({
      recipe: recipe({
        modeToken: 'routedByCheck',
        check: CHECK,
        result: { items: [], timeLabel: null, xp: null },
        outcomeTiers: tiers(awardedResults),
      }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability(),
    });
  const pick = (chooser, name = 'Choose one') => ({
    kind: 'group',
    chooser,
    strategy: 'anyOne',
    count: 1,
    name,
    img: null,
    qty: 1,
    members: [
      { name: 'Ruby', img: null, qty: 1 },
      { name: 'Opal', img: null, qty: 1 },
    ],
  });

  it('names a group well by its caption and draws a row per member', async () => {
    const target = await mountTier([{ name: 'Iron Sword', img: null, qty: 1 }, pick('rolled')]);
    const well = target.querySelector(':scope [data-award-kind="group"] .fab-well');
    assert.equal(well.querySelector('.fab-well-label').textContent.trim(), 'Choose one');
    const names = [...well.querySelectorAll('.crafting-io-output-name')].map((node) =>
      node.textContent.trim()
    );
    assert.deepEqual(names, ['Ruby', 'Opal']);
    assert.equal(well.querySelectorAll('li').length, 2, 'as a list');
  });

  it('draws an All-of pair with the layer glyph and a list of its parts', async () => {
    const target = await mountTier([
      {
        kind: 'allOf',
        name: 'Pair',
        img: null,
        qty: 1,
        parts: [
          { name: 'Belt', img: null, qty: 1 },
          { name: 'Leather', img: null, qty: 2 },
        ],
      },
    ]);
    const pair = target.querySelector(':scope [data-award-kind="allOf"]');
    assert.ok(Boolean(pair.querySelector('.fa-layer-group')), 'the glyph');
    assert.equal(pair.querySelectorAll('li').length, 2);
  });

  it('keeps a rolled lone group in its well, and heads a player choice without a tier name', async () => {
    const rolled = await mountTier([pick('rolled')]);
    const well = rolled.querySelector(':scope [data-outcome-tier="t-a"] .fab-well');
    assert.ok(Boolean(well), 'the well stays');
    assert.equal(well.querySelector('.fab-well-label').textContent.trim(), 'Choose one');
    harness.remount();

    const chosen = await harness.mount({
      recipe: recipe({
        modeToken: 'routedByCheck',
        check: CHECK,
        result: { items: [], timeLabel: null, xp: null },
        outcomeTiers: [
          {
            id: 't-a',
            ids: ['t-a'],
            names: [],
            success: true,
            awardedResults: [pick('playerChooses')],
          },
        ],
      }),
      selectedSetId: recipe().defaultSetId,
      craftability: craftability(),
    });
    const tier = chosen.querySelector('[data-outcome-tier="t-a"]');
    assert.equal(tier.querySelectorAll('.fab-well').length, 0);
    assert.equal(tier.querySelectorAll('[data-result-heading]').length, 1, 'the heading stays');
  });

  it('labels each tier by its name', async () => {
    const target = await mountTier([{ name: 'Sword', img: null, qty: 1 }]);
    const tier = target.querySelector('[data-outcome-tier="t-a"]');
    const label = target.querySelector(`#${tier.getAttribute('aria-labelledby')}`);
    assert.equal(label.textContent.trim(), 'Masterwork');
  });
});
