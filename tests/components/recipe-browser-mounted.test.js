import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';

import { CATEGORY_PATH_SEPARATOR } from '../../src/ui/model/categoryTreeOptions.js';
import { matchesCategory, playerCategoryOptions } from '../../src/ui/model/playerCategoryFilter.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import { chipToneOf } from '../helpers/chipTone.js';
import { NON_PHRASING_CONTENT } from '../helpers/listRowContract.js';
import {
  chooseSelectOption,
  closeSelectPanel,
  openSelectPanel,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-browser-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeBrowser.svelte',
  // The player root is load-bearing rather than cosmetic. The harness
  // defaults its mount target to `fabricate-manager`, and `SearchablePopover` PORTALS the panel
  // its two converted filters open to the nearest Fabricate application root. This component's
  // production host is the player window, so without the real root every panel here would land
  // on `<body>` and `select-control.js` would find nothing to click.
  rootClass: 'fabricate-app',
});

/**
 * A rect literal in the shape `getBoundingClientRect` returns.
 *
 * @param {number} width
 * @returns {DOMRect} enough of one for the layout to read.
 */
function rectOf(width) {
  return { left: 0, top: 0, width, height: 30, right: width, bottom: 30 };
}

/**
 * Stub the two boxes `anchoredPopover` measures, BEFORE the panel opens.
 *
 * @param {HTMLElement} root The mount target, which is the overlay host.
 * @param {string} triggerSelector
 * @param {number} triggerWidth
 * @returns {void}
 */
function stubPopoverGeometry(root, triggerSelector, triggerWidth) {
  const trigger = root.querySelector(triggerSelector);
  assert.ok(Boolean(trigger), `no converted select trigger matches ${triggerSelector}`);
  trigger.getBoundingClientRect = () => rectOf(triggerWidth);
  root.getBoundingClientRect = () => rectOf(triggerWidth + 32);
}

// The column's filters, which the browser no longer draws.
const filters = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-filters-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingFilters.svelte',
  rootClass: 'fabricate-app',
});

describe('RecipeBrowser mounted behavior', () => {
  before(() => {
    harness.setup();
    filters.setup();
  });
  after(() => {
    harness.teardown();
    filters.teardown();
  });
  afterEach(() => {
    harness.remount();
    filters.remount();
  });

  it('renders a status-badged row per recipe and marks the selected one', async () => {
    const recipes = [
      recipe({ id: 'r1', name: 'Healing Potion' }),
      recipe({ id: 'r2', name: 'Antitoxin', browseStatus: 'missingMaterials' }),
    ];
    const target = await harness.mount({
      recipes,
      totalCount: recipes.length,
      selectedRecipeId: 'r2',
    });

    assert.equal(target.querySelectorAll('[data-recipe-id]').length, 2, 'one row per recipe');
    assert.ok(
      target.querySelector('[data-recipe-id="r1"] [data-crafting-status]'),
      'row carries a status badge'
    );
    const selected = target.querySelector('[data-recipe-id="r2"]');
    assert.equal(selected.getAttribute('data-selected'), 'true', 'selected row marked');
    assert.equal(
      target.querySelector('[data-recipe-id="r2"][data-recipe-status="missingMaterials"]') != null,
      true,
      'row exposes its browse status'
    );
  });

  it('states an in-progress recipe as its own kind, with no danger ground or pip', async () => {
    const recipes = [
      recipe({
        id: 'r1',
        name: 'Forge a Longsword',
        browseStatus: 'missingMaterials',
        inProgress: true,
      }),
    ];
    const target = await harness.mount({ recipes, totalCount: recipes.length });
    const row = target.querySelector('[data-recipe-id="r1"]');
    assert.ok(!row.classList.contains('is-danger'), 'no danger tone');
    assert.ok(!row.querySelector('.crafting-recipe-row-pip'), 'no pip');
    const chip = row.querySelector('[data-crafting-status]');
    assert.equal(chip.getAttribute('data-status-kind'), 'in-progress');
    assert.equal(chipToneOf(chip), 'info');
    assert.equal(chip.textContent.trim(), 'FABRICATE.App.Crafting.Iterative.InProgressBare');
  });

  const STATUS_KINDS = [
    ['craftable', {}, 'positive', 'fa-circle-check'],
    ['tool', { requirementGap: { kind: 'tool', name: 'Anvil' } }, 'danger', 'fa-wrench'],
    ['tool', { requirementGap: { kind: 'tools', count: 2 } }, 'danger', 'fa-wrench'],
    [
      'near',
      { requirementGap: { kind: 'component', name: 'Iron', quantity: 2, almost: true } },
      'warning',
      'fa-puzzle-piece',
    ],
    ['short', { requirementGap: { kind: 'components', count: 3 } }, 'neutral', 'fa-cube'],
    ['short', { requirementGap: { kind: 'mixed' } }, 'neutral', 'fa-cube'],
  ];

  for (const [kind, gap, tone, glyph] of STATUS_KINDS) {
    it(`states a ${kind} recipe as a ${tone} glyph with plain text on a neutral row`, async () => {
      const status = kind === 'craftable' ? {} : { browseStatus: 'missingMaterials' };
      const target = await harness.mount({
        recipes: [recipe({ id: 'r1', ...status, ...gap })],
        totalCount: 1,
      });
      const row = target.querySelector('[data-recipe-id="r1"]');
      assert.ok(!row.classList.contains('is-danger'), 'the row keeps the neutral tone');
      assert.ok(
        row.querySelector('.crafting-recipe-row-pip, .crafting-recipe-row-thumb-scrim') === null,
        'no pip or scrim'
      );
      const chip = row.querySelector('.crafting-recipe-row-meta [data-crafting-status]');
      assert.equal(chip.getAttribute('data-status-kind'), kind);
      assert.ok(chip.classList.contains('is-list') && chip.classList.contains('is-plain'));
      assert.equal(chipToneOf(chip), tone);
      assert.ok(chip.querySelector('i').classList.contains(glyph), `the ${glyph} glyph`);
      assert.ok(chip.textContent.trim() !== '', 'and the words say it too');
    });
  }

  it('shows a redacted row the teaser status alone, with no controls or New mark', async () => {
    const target = await harness.mount({
      recipes: [
        recipe({
          id: 'r1',
          browseStatus: 'discovery',
          inProgress: true,
          requirementGap: { kind: 'tool', name: 'Secret Anvil' },
          learnedAtWorld: 1,
          redaction: { redacted: true },
        }),
      ],
      totalCount: 1,
      worldClock: { now: 2, secondsPerDay: 86_400 },
    });
    const row = target.querySelector('[data-recipe-id="r1"]');
    const chip = row.querySelector('[data-crafting-status]');
    assert.equal(chip.getAttribute('data-status-kind'), 'redacted');
    assert.equal(chip.textContent.trim(), 'FABRICATE.App.Crafting.RequirementGap.CheckWithGm');
    assert.ok(row.querySelector('.crafting-recipe-row-add, .crafting-recipe-row-fav') === null);
    assert.ok(row.querySelector('[data-recipe-new]') === null);
    assert.ok(!row.innerHTML.includes('Secret Anvil'));
  });

  it('sets the New chip beside the name, and not after the status', async () => {
    const target = await harness.mount({
      recipes: [recipe({ id: 'r1', learnedAtWorld: 1 })],
      totalCount: 1,
      worldClock: { now: 2, secondsPerDay: 86_400 },
    });
    const row = target.querySelector('[data-recipe-id="r1"]');
    const mark = row.querySelector('[data-recipe-new]');
    assert.ok(mark.closest('.fabricate-list-row-head'), 'in the name line');
    assert.ok(row.querySelector('.fabricate-list-row-meta [data-recipe-new]') === null);
  });

  it('draws the cart as pressed once listed, and removes through the caller', async () => {
    const calls = [];
    const target = await harness.mount({
      recipes: [recipe({ id: 'r1' }), recipe({ id: 'r2' })],
      totalCount: 2,
      shoppingIds: ['r1'],
      onAddToShoppingList: (id) => {
        calls.push(['add', id]);
      },
      onRemoveFromShoppingList: (id) => {
        calls.push(['remove', id]);
      },
    });
    const cart = (id) => target.querySelector(`[data-recipe-id="${id}"] .crafting-recipe-row-add`);
    assert.equal(cart('r1').getAttribute('aria-pressed'), 'true');
    assert.ok(cart('r1').querySelector('.fa-cart-shopping'), 'the in-list glyph');
    assert.equal(cart('r2').getAttribute('aria-pressed'), 'false');
    assert.notEqual(cart('r1').getAttribute('aria-label'), cart('r2').getAttribute('aria-label'));
    cart('r1').click();
    cart('r2').click();
    flushSync();
    assert.deepEqual(calls, [
      ['remove', 'r1'],
      ['add', 'r2'],
    ]);
  });

  it('forwards search input to onSearch', async () => {
    const searches = [];
    const target = await harness.mount({
      recipes: [recipe()],
      totalCount: 1,
      onSearch: (value) => searches.push(value),
    });

    const input = target.querySelector('.crafting-browser-search input');
    assert.ok(input.closest('.fabricate-search'), 'the shared search field');
    input.value = 'heal';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.deepEqual(searches, ['heal'], 'onSearch called with the typed value');
  });

  it('selects a recipe on row click', async () => {
    const selected = [];
    const target = await harness.mount({
      recipes: [recipe({ id: 'r1' }), recipe({ id: 'r2', name: 'Antitoxin' })],
      totalCount: 2,
      onSelect: (id) => selected.push(id),
    });

    target.querySelector('[data-recipe-id="r2"] .crafting-recipe-row-main').click();
    flushSync();
    assert.deepEqual(selected, ['r2'], 'onSelect called with the clicked recipe id');
  });

  it('adds a recipe to the shopping list via the row cart button', async () => {
    const added = [];
    const target = await harness.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      onAddToShoppingList: (id) => added.push(id),
    });

    target.querySelector('[data-recipe-id="r1"] .crafting-recipe-row-add').click();
    flushSync();
    assert.deepEqual(added, ['r1'], 'onAddToShoppingList called with the recipe id');
  });

  it('renders the favourites/craftable toggles and reflects their active state', async () => {
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      favouritesOnly: true,
      craftableOnly: false,
    });

    const fav = target.querySelector('[data-filter="favourites"]');
    const craft = target.querySelector('[data-filter="craftable"]');
    assert.ok(fav && craft, 'both filter toggles render on one row');
    assert.ok(fav.classList.contains('is-active'), 'favourites toggle reflects the active filter');
    assert.equal(fav.getAttribute('aria-pressed'), 'true');
    assert.equal(craft.classList.contains('is-active'), false, 'craftable toggle is inactive');
  });

  it('forwards the filter toggle and system-change callbacks', async () => {
    let favToggles = 0;
    let craftToggles = 0;
    const systems = [];
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      systems: [
        { id: 'sys-a', name: 'Smithing' },
        { id: 'sys-b', name: 'Armoury' },
      ],
      onToggleFavourites: () => (favToggles += 1),
      onToggleCraftable: () => (craftToggles += 1),
      onSystemChange: (id) => systems.push(id),
    });

    target.querySelector('[data-filter="favourites"]').click();
    target.querySelector('[data-filter="craftable"]').click();
    flushSync();
    assert.equal(favToggles, 1, 'favourites toggle callback fired');
    assert.equal(craftToggles, 1, 'craftable toggle callback fired');

    // Driven the way a player drives it.
    const trigger = '[data-crafting-system-filter]';
    assert.deepEqual(
      selectOptionValues(target, trigger),
      ['__unchanged__', 'sys-a', 'sys-b'],
      'all-systems sentinel plus one row per system, the sentinel addressable by its own handle'
    );
    chooseSelectOption(target, trigger, 'sys-b');
    assert.deepEqual(systems, ['sys-b'], 'system change forwards the selected id');
  });

  it('marks favourited rows and forwards the row favourite toggle without selecting', async () => {
    const toggled = [];
    const selected = [];
    const target = await harness.mount({
      recipes: [recipe({ id: 'r1' }), recipe({ id: 'r2', name: 'Antitoxin' })],
      totalCount: 2,
      favouriteIds: ['r2'],
      onSelect: (id) => {
        selected.push(id);
      },
      onToggleFavourite: (id) => {
        toggled.push(id);
      },
    });

    const r1Fav = target.querySelector('[data-recipe-id="r1"] .crafting-recipe-row-fav');
    const r2Fav = target.querySelector('[data-recipe-id="r2"] .crafting-recipe-row-fav');
    assert.equal(
      r1Fav.getAttribute('aria-pressed'),
      'false',
      'unfavourited row star is not pressed'
    );
    assert.equal(r2Fav.getAttribute('aria-pressed'), 'true', 'favourited row star is pressed');
    assert.ok(r2Fav.querySelector('i.fas') !== null, 'and solid');
    assert.ok(r1Fav.querySelector('i.far') !== null, 'while the other is an outline');

    // The star sits beside the row's button, so its click reaches no row handler.
    assert.ok(!r1Fav.closest('.crafting-recipe-row-main'), 'the star is not inside the row button');
    r1Fav.click();
    flushSync();
    assert.deepEqual(toggled, ['r1'], 'row star forwards onToggleFavourite with the recipe id');
    assert.deepEqual(selected, [], 'and does not select the row');
  });

  it('explains a locked star and forwards nothing when it is pressed', async () => {
    const toggled = [];
    const target = await harness.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      favouritesLocked: true,
      onToggleFavourite: (id) => {
        toggled.push(id);
      },
    });
    const star = target.querySelector('.crafting-recipe-row-fav');
    assert.equal(star.getAttribute('aria-disabled'), 'true');
    assert.equal(
      star.getAttribute('aria-label'),
      'FABRICATE.App.Crafting.Browser.FavouriteNotOwner',
      'the harness localizer echoes the key'
    );
    star.click();
    flushSync();
    assert.deepEqual(toggled, []);
  });

  it('keeps Enter and Space on the favourite and cart controls from selecting the row', async () => {
    // A key on a trailing control reaches no row handler, so it does not select the recipe.
    const selected = [];
    const target = await harness.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      onSelect: (id) => {
        selected.push(id);
      },
    });

    for (const control of ['.crafting-recipe-row-fav', '.crafting-recipe-row-add']) {
      const button = target.querySelector(`:scope [data-recipe-id="r1"] ${control}`);
      // Declared, so Foundry's keyboard manager leaves Space to the button rather than pausing.
      assert.equal(button.getAttribute('data-keyboard-focus'), 'true', `${control} declares focus`);
      for (const key of ['Enter', ' ']) {
        button.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key, bubbles: true }));
      }
    }
    flushSync();
    assert.deepEqual(selected, [], 'a key on a trailing control selected the row');
  });

  it('draws each recipe as one list-row button, named by the recipe, its status and its system', async () => {
    const selected = [];
    const target = await harness.mount({
      recipes: [
        recipe({ id: 'r1', name: 'Healing Potion' }),
        recipe({ id: 'r2', name: 'Antitoxin', browseStatus: 'missingMaterials' }),
      ],
      totalCount: 2,
      selectedRecipeId: 'r2',
      onSelect: (id) => {
        selected.push(id);
      },
    });

    const row = target.querySelector('[data-recipe-id="r2"]');
    assert.ok(row.matches('.fabricate-list-row[role="listitem"]'), 'the row root is the listitem');
    assert.ok(!row.classList.contains('is-danger'), 'an uncraftable row stays neutral');
    assert.ok(
      !target.querySelector('[data-recipe-id="r1"]').classList.contains('is-danger'),
      'a craftable row does not'
    );
    const buttons = row.querySelectorAll(':scope > button');
    assert.equal(buttons.length, 1, 'one control per row');
    const [control] = buttons;
    assert.ok(control.classList.contains('crafting-recipe-row-main'), 'the control keeps its hook');
    assert.equal(control.getAttribute('aria-pressed'), 'true', 'pressed while selected');
    assert.equal(
      target
        .querySelector(':scope [data-recipe-id="r1"] .crafting-recipe-row-main')
        .getAttribute('aria-pressed'),
      'false'
    );
    assert.equal(
      control.getAttribute('aria-label'),
      'Antitoxin, FABRICATE.App.Crafting.Status.MissingMaterials, Alchemy',
      'the name, then the status the row only draws as a glyph'
    );
    assert.equal(
      target
        .querySelector(':scope [data-recipe-id="r1"] .crafting-recipe-row-main')
        .getAttribute('aria-label'),
      'Healing Potion, FABRICATE.App.Crafting.RequirementGap.Craftable, Alchemy',
      'a craftable row is named by its status too'
    );
    assert.ok(
      !control.querySelector('[role="button"], button'),
      'no control nests inside the row button'
    );
    assert.deepEqual(
      [...control.querySelectorAll(NON_PHRASING_CONTENT)].map((node) => node.tagName),
      [],
      'the row button holds phrasing content only'
    );
    assert.equal(target.querySelectorAll(':scope [role="button"]').length, 0, 'no role=button');

    // A click on the root lands on its button, which covers the row.
    control.click();
    flushSync();
    assert.deepEqual(selected, ['r2'], 'the button opens the recipe');
  });

  it('gives a redacted row its button alone, and an unredacted row its favourite and cart', async () => {
    const target = await harness.mount({
      recipes: [
        recipe({ id: 'r1', name: 'Healing Potion' }),
        recipe({ id: 'r2', name: 'Antitoxin', redaction: { redacted: true, hiddenFields: [] } }),
      ],
      totalCount: 2,
    });

    const stops = (id) =>
      [...target.querySelectorAll(`:scope [data-recipe-id="${id}"] button`)]
        .filter((button) => button.tabIndex >= 0 && !button.disabled)
        .map((button) => button.className.match(/crafting-recipe-row-\w+/)?.[0]);
    assert.deepEqual(
      stops('r1'),
      ['crafting-recipe-row-main', 'crafting-recipe-row-add', 'crafting-recipe-row-fav'],
      'three Tab stops on an unredacted row'
    );
    assert.deepEqual(stops('r2'), ['crafting-recipe-row-main'], 'one on a redacted row');
  });

  it('hides the system dropdown when no systems are supplied', async () => {
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      systems: [],
    });
    assert.ok(
      target.querySelector('.crafting-browser-filter-system') === null,
      'no system dropdown without systems'
    );
  });

  const filedText = (target, id) =>
    target.querySelector(`[data-recipe-id="${id}"] [data-recipe-filed]`).textContent.trim();

  it('files a child-category recipe as Parent › Child, and names its system for assistive technology', async () => {
    const target = await harness.mount({
      recipes: [
        recipe({
          id: 'r1',
          category: 'protection',
          categoryLabel: 'Protection',
          categoryParent: 'Potions',
          systemName: 'Alchemy',
        }),
      ],
      totalCount: 1,
    });
    const filed = target.querySelector(':scope [data-recipe-id="r1"] [data-recipe-filed]');
    assert.ok(filedText(target, 'r1').includes('Potions › Protection'));
    const button = target.querySelector(':scope [data-recipe-id="r1"] .crafting-recipe-row-main');
    assert.match(button.getAttribute('aria-label'), /, Potions › Protection, Alchemy$/);
    assert.equal(
      filed.querySelector('.crafting-recipe-row-system').getAttribute('title'),
      'Alchemy',
      'and is the glyph title'
    );
  });

  it('files a top-level category under its own name', async () => {
    const target = await harness.mount({
      recipes: [
        recipe({ id: 'r1', category: 'weapons', categoryLabel: 'Weapons', systemName: 'Smithing' }),
      ],
      totalCount: 1,
    });
    assert.ok(filedText(target, 'r1').includes('Weapons'));
    assert.ok(!filedText(target, 'r1').includes('›'), 'no parent, no separator');
  });

  it('files a general or uncategorised recipe under its crafting system, so no row is unfiled', async () => {
    const target = await harness.mount({
      recipes: [
        recipe({ id: 'r1', category: 'general', categoryLabel: 'General', systemName: 'Smithing' }),
        recipe({ id: 'r2', category: '', categoryLabel: '', systemName: 'Alchemy' }),
        recipe({ id: 'r3', category: 'weapons', categoryLabel: '', systemName: 'Forge' }),
      ],
      totalCount: 3,
    });
    assert.equal(filedText(target, 'r1'), 'Smithing');
    assert.equal(filedText(target, 'r2'), 'Alchemy');
    assert.equal(filedText(target, 'r3'), 'Forge', 'a category with no label is never a blank');
  });

  it('files the uncraftable row the same way', async () => {
    const target = await harness.mount({
      recipes: [
        recipe({
          id: 'r1',
          browseStatus: 'missingMaterials',
          category: 'weapons',
          categoryLabel: 'Weapons',
        }),
      ],
      totalCount: 1,
    });
    const row = target.querySelector('[data-recipe-id="r1"]');
    assert.ok(!row.classList.contains('is-danger'), 'row stays neutral');
    assert.ok(filedText(target, 'r1').includes('Weapons'));
  });

  it('renders the category dropdown with an all-categories option and forwards the change', async () => {
    const chosen = [];
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      categories: [
        { id: 'armor', name: 'Armor' },
        { id: 'weapons', name: 'Weapons' },
      ],
      onCategoryChange: (id) => chosen.push(id),
    });

    const trigger = '[data-crafting-category-filter]';
    const values = selectOptionValues(target, trigger);
    assert.equal(values.length, 3, 'all-categories + one row per distinct category');
    assert.equal(
      values[0],
      '__unchanged__',
      'the leading row is the empty-value all-categories sentinel, which the primitive gives a ' +
        'non-empty handle so it is addressable at all'
    );

    chooseSelectOption(target, trigger, 'weapons');
    assert.deepEqual(chosen, ['weapons'], 'category change forwards the selected id');
  });

  it('nests a child under its parent, and choosing the parent lists the child’s recipe', async () => {
    const filed = (id, category, categoryParent, categoryRank) =>
      recipe({ id, category, categoryLabel: category, categoryParent, categoryRank });
    const summaries = [
      filed('r-blade', 'Blades', 'Smithing', 1),
      filed('r-salve', 'Salves', '', 2),
    ];
    const chosen = [];
    const choose = (key) => {
      chosen.push(key);
      return filters.setProps({ categoryFilter: key });
    };
    const trigger = '[data-crafting-category-filter]';
    const target = await filters.mount({
      categories: playerCategoryOptions(summaries),
      onCategoryChange: choose,
    });

    const panel = openSelectPanel(target, trigger);
    const child = panel.querySelector('[data-popover-option="blades"]');
    assert.ok(child.hasAttribute('aria-describedby'), 'the child is listed under its parent');
    closeSelectPanel(target, trigger);

    chooseSelectOption(target, trigger, 'smithing');
    await Promise.resolve();
    assert.deepEqual(chosen, ['smithing']);
    const listed = summaries.filter((summary) => matchesCategory(summary, chosen[0]));
    assert.deepEqual(
      listed.map((summary) => summary.id),
      ['r-blade']
    );

    chooseSelectOption(target, trigger, 'blades');
    await Promise.resolve();
    assert.equal(
      selectTriggerText(target, trigger),
      `Smithing${CATEGORY_PATH_SEPARATOR}Blades`,
      'a chosen child reads as its path'
    );
  });

  it('hides the category dropdown when no categories are supplied', async () => {
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      categories: [],
    });
    assert.ok(
      target.querySelector('.crafting-browser-filter-category') === null,
      'no category dropdown without categories'
    );
  });

  it('shows a no-matches message while searching with no results', async () => {
    const target = await harness.mount({ recipes: [], totalCount: 0, search: 'zzz' });
    const empty = target.querySelector('[data-crafting-browser-empty]');
    assert.ok(empty, 'empty message rendered');
    assert.match(empty.textContent, /NoMatches/, 'uses the no-matches localization key');
  });

  it('shows a generic empty message when not searching and there are no recipes', async () => {
    const target = await harness.mount({ recipes: [], totalCount: 0, search: '' });
    const empty = target.querySelector('[data-crafting-browser-empty]');
    assert.ok(empty, 'empty message rendered');
    assert.match(empty.textContent, /Browser\.Empty/, 'uses the generic empty localization key');
  });
  it('names each converted filter by the caption it renders, not by a duplicated string', async () => {
    // THE `aria-label` BOTH FILTERS CARRIED IS GONE.
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      systems: [{ id: 'sys-a', name: 'Alchemy' }],
      categories: [{ id: 'armor', name: 'Armor' }],
    });

    for (const [hook, captionClass] of [
      ['[data-crafting-category-filter]', '.crafting-browser-filter-category'],
      ['[data-crafting-system-filter]', '.crafting-browser-filter-system'],
    ]) {
      const trigger = target.querySelector(hook);
      assert.ok(Boolean(trigger), `${hook} renders a trigger`);
      assert.ok(!trigger.getAttribute('aria-label'), `${hook} carries no duplicated aria-label`);
      const caption = target.querySelector(`${captionClass} .crafting-browser-filter-label`);
      assert.ok(Boolean(caption), `${captionClass} still draws its own caption`);
      assert.equal(
        trigger.getAttribute('aria-labelledby'),
        caption.id,
        `${hook} is named by the caption its wrapper renders`
      );
      assert.ok(caption.id, 'the caption carries a minted id rather than an empty string');
      assert.ok(
        caption.textContent.trim().length > 0,
        'and the caption it points at has text, which an aria-labelledby to an empty node ' +
          'would not — and the primitive would not warn about'
      );
    }
  });

  it('demotes each filter wrapper to a span that keeps its class', async () => {
    // The cost and the mechanism in one assertion. A `<label>` forwards a caption
    // click into the control it wraps; the control is a `<button>` toggling a portaled panel
    // whose dismissal listens on `mousedown` while open, so from the OPEN state the caption's
    // own mousedown dismissed the list and the forwarded click re-opened it. The class survives
    // because the wrapper's column layout and its scoped width rule both hang off it.
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      systems: [{ id: 'sys-a', name: 'Alchemy' }],
      categories: [{ id: 'armor', name: 'Armor' }],
    });

    for (const wrapper of [
      '.crafting-browser-filter-category',
      '.crafting-browser-filter-system',
    ]) {
      const element = target.querySelector(wrapper);
      assert.ok(Boolean(element), `${wrapper} still renders`);
      assert.equal(element.tagName, 'SPAN', `${wrapper} is a span rather than a label`);
    }
    assert.ok(
      !target.querySelector('label.crafting-browser-filter-category'),
      'no label wrapper survives the conversion'
    );
  });

  it('opens each filter’s panel at the trigger’s own width, not the inline rung’s 240px ceiling', async () => {
    // The wiring proof for `maxWidth`. `select-popover-width.test.js`
    // measures what the sheet does to a band in Chromium and never reads this component; this is
    // the half that says THIS caller's prop reaches the layout. Without the `maxWidth` the
    // `inline` rung's own 240 ceiling clamps a 280px trigger's panel to 240, so the figures below
    // differ with and without it.
    const target = await filters.mount({
      recipes: [recipe({ id: 'r1' })],
      totalCount: 1,
      systems: [{ id: 'sys-a', name: 'Alchemy' }],
      categories: [{ id: 'armor', name: 'Armor' }],
    });

    for (const [hook, width] of [
      ['[data-crafting-category-filter]', 280],
      ['[data-crafting-system-filter]', 906],
    ]) {
      stubPopoverGeometry(target, hook, width);
      const panel = openSelectPanel(target, hook);
      const style = panel.getAttribute('style') ?? '';
      for (const property of ['width', 'min-width', 'max-width']) {
        assert.ok(
          style.includes(`${property}: ${width}px`),
          `${hook} opened a panel whose ${property} is not the trigger's own ${width}px. ` +
            `Style written: "${style}"`
        );
      }
      target.querySelector(hook).click();
      flushSync();
    }
  });

  it('keeps both filters full-width by restating it, since a trigger hugs its value', async () => {
    // THE REFUSAL HALF of the width axis.
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/crafting/CraftingFilters.svelte'),
      'utf8'
    );
    for (const wrapper of [
      '.crafting-browser-filter-category',
      '.crafting-browser-filter-system',
    ]) {
      assert.ok(
        source.includes(`${wrapper} :global(.fabricate-select-trigger)`),
        `${wrapper} no longer qualifies its :global() trigger rule by its own wrapper class`
      );
    }
    assert.ok(
      !/^\s*:global\(\.fabricate-select-trigger\)/mu.test(source),
      'a leading bare :global() rule reaches every trigger in the document, including the ' +
        'pager one row below that refuses a width floor'
    );
    // THE DECLARATIONS ARE READ FROM THE BLOCK.
    const blockStart = source.indexOf('.crafting-browser-filter-category :global(');
    assert.ok(blockStart !== -1, 'the category filter no longer opens a scoped :global() block');
    const block = source.slice(blockStart, source.indexOf('}', blockStart) + 1);
    assert.ok(
      block.includes('.crafting-browser-filter-system :global(.fabricate-select-trigger)'),
      'the two filters no longer share one trigger block, so this clause is reading the ' +
        `category filter's alone. It reads: ${block}`
    );
    for (const declaration of ['width: 100%;', 'background: var(--fab-surface);']) {
      assert.ok(
        block.includes(declaration),
        `the filters' own trigger block no longer declares \`${declaration}\` — the two ` +
          'properties this call site keeps are the width core used to supply and the column ' +
          `fill the pager beside it restates. The block reads: ${block}`
      );
    }
  });
});
