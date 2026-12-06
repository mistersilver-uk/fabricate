import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import { itResolvesTheRecipesOwnImage } from '../helpers/recipeOwnImageCases.js';
// Both toolbar filters are shared `<Select>`s.
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  selectOptionLabels,
  selectTriggerText,
} from '../helpers/select-control.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-access-tab-',
  rawModules: [
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    // The one implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
    'src/utils/recipeCategories.js'
  ],
  compiledModules: [
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    ...PAGINATION_COMPILED_MODULES,
    // The shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/FilterBar.svelte',
    'src/ui/svelte/apps/manager/AccessTabView.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/AccessTabView.svelte'
});

function makeRecipe(overrides = {}) {
  const characterCount = overrides.characterCount ?? 0;
  const playerCount = overrides.playerCount ?? 0;
  return {
    id: overrides.id || 'r1',
    name: overrides.name || 'Alloy Bronze',
    img: 'icons/svg/book.svg',
    category: overrides.category || 'smithing',
    accessSummary: { characterCount, playerCount },
    ...overrides
  };
}

function grantChipText(root, id) {
  return root.querySelector(`[data-access-grant="${id}"] span`).textContent.trim();
}

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('AccessTabView (mounted)', () => {
  it('renders a row per recipe with name, category, and grant chip', async () => {
    const root = await harness.mount({
      recipes: [
        makeRecipe({ id: 'alloy', name: 'Alloy Bronze', characterCount: 2, playerCount: 0 }),
        makeRecipe({ id: 'soul', name: 'Soul-Ash', characterCount: 0, playerCount: 1 })
      ],
      selectedSystemName: 'Mythwright'
    });

    assert.equal(root.querySelectorAll('[data-access-row]').length, 2);
    assert.equal(grantChipText(root, 'alloy'), '2 char · 0 player');
    assert.equal(grantChipText(root, 'soul'), '0 char · 1 player');
  });

  it('renders the danger "No access" chip when no one is granted', async () => {
    const root = await harness.mount({
      recipes: [makeRecipe({ id: 'longsword', name: 'Longsword', characterCount: 0, playerCount: 0 })]
    });
    const chip = root.querySelector('[data-access-grant="longsword"]');
    assert.equal(chip.querySelector('span').textContent.trim(), 'No access');
    assert.ok(chip.classList.contains('is-danger'));
  });

  it('filters by access state (granted / none)', async () => {
    const root = await harness.mount({
      recipes: [
        makeRecipe({ id: 'granted', name: 'Granted One', characterCount: 1, playerCount: 0 }),
        makeRecipe({ id: 'open', name: 'Open One', characterCount: 0, playerCount: 0 })
      ]
    });
    assert.equal(root.querySelectorAll('[data-access-row]').length, 2);

    const filter = '[data-access-filter]';
    // THE NAME IS THE `aria-label` THE SELECT CARRIED, not the demoted caption: the wrapper was
    // never this control's accessible name.
    assert.equal(assertSelectHasResolvedName(root, filter), 'Filter recipes by access');
    assert.deepEqual(selectOptionLabels(root, filter), ['All recipes', 'Granted', 'No access']);

    chooseSelectOption(root, filter, 'none');
    flushSync();
    assert.equal(selectTriggerText(root, filter), 'No access');

    const rows = root.querySelectorAll('[data-access-row]');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].getAttribute('data-access-row'), 'open');
  });

  it('filters by recipe category, and the category rows keep their counted labels', async () => {
    const root = await harness.mount({
      recipes: [
        makeRecipe({ id: 'alloy', name: 'Alloy Bronze', category: 'Smithing', characterCount: 1 }),
        makeRecipe({ id: 'tincture', name: 'Tincture', category: 'Alchemy', playerCount: 1 })
      ],
      recipeCategories: [
        { name: 'Smithing', count: 1 },
        { name: 'Alchemy', count: 1 }
      ]
    });

    const filter = '[data-access-category-filter]';
    assert.equal(assertSelectHasResolvedName(root, filter), 'Filter recipes by category');
    // The `name (count)` join is the `<option>` text the conversion carried over verbatim.
    assert.deepEqual(selectOptionLabels(root, filter), [
      'All categories',
      'Smithing (1)',
      'Alchemy (1)'
    ]);

    chooseSelectOption(root, filter, 'Alchemy');
    flushSync();
    const rows = root.querySelectorAll('[data-access-row]');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].getAttribute('data-access-row'), 'tincture');
  });

  // The demotion's accepted cost, at the one shape this view renders it in.
  it('renders each filter caption as a span rather than a label around the trigger', async () => {
    const root = await harness.mount({ recipes: [makeRecipe({ id: 'alloy' })] });

    for (const hook of ['[data-access-category-filter]', '[data-access-filter]']) {
      const trigger = root.querySelector(hook);
      assert.ok(Boolean(trigger), `${hook} renders no converted trigger`);
      assert.ok(
        !trigger.closest('label'),
        `${hook} sits inside a caller-rendered <label>, whose caption click would dismiss the ` +
          'panel and then re-open it'
      );
      assert.equal(trigger.closest('.manager-filter').tagName, 'SPAN');
    }
  });

  it('marks the selected row and fires onSelectRecipe on click', async () => {
    let selected = null;
    const root = await harness.mount({
      recipes: [makeRecipe({ id: 'alloy', name: 'Alloy Bronze', characterCount: 1, playerCount: 0 })],
      selectedRecipeId: 'alloy',
      onSelectRecipe: (id) => { selected = id; }
    });

    const row = root.querySelector('[data-access-row="alloy"]');
    assert.ok(row.classList.contains('is-selected'));
    assert.ok(
      row.parentElement.classList.contains('is-tone-accent'),
      'the selected row keeps a toned face'
    );
    row.click();
    assert.equal(selected, 'alloy');
  });

  it('renders the empty state when there are no recipes', async () => {
    const root = await harness.mount({ recipes: [] });
    assert.ok(root.querySelector('.manager-empty'));
    assert.equal(root.querySelectorAll('[data-access-row]').length, 0);
  });

  // The access list is a real `ul` of `li` items, never a `<div role="list">` of `<button role="listitem">`.
  it('renders the access list as a real ul/li with the button inside the item', async () => {
    const root = await harness.mount({
      recipes: [makeRecipe({ id: 'alloy', name: 'Alloy Bronze', characterCount: 1 })]
    });

    const list = root.querySelector('.manager-access-list');
    assert.equal(list.tagName, 'UL', 'the list is a real ul');
    // Not restated, because it is the element's implicit role. The compiler does NOT
    // report it — `a11y_no_redundant_roles` exempts `<ul role="list">` (that redundancy is
    // a documented Safari/VoiceOver workaround) even though it fires for
    // `<nav role="navigation">` — so this assertion, not the gate, is what holds it.
    assert.equal(list.getAttribute('role'), null, 'role="list" must not be restated');

    const row = root.querySelector('[data-access-row="alloy"]');
    assert.equal(row.tagName, 'BUTTON', 'data-access-row stays on the clickable element');
    assert.equal(row.getAttribute('role'), null, 'the button keeps its own implicit role');
    const well = row.parentElement;
    assert.ok(well.classList.contains('fab-well'), 'each row button sits in a well');
    assert.equal(well.parentElement.tagName, 'LI', 'and the well in its own list item');
    assert.equal(well.parentElement.parentElement, list, 'and each item sits in the ul');
    assert.ok(!well.parentElement.closest('.fab-well'), 'a well never holds a well');
  });

  // `aria-pressed` described an independent toggle: a row cannot be un-pressed.
  it('marks the selected row with aria-current and omits the attribute otherwise', async () => {
    const root = await harness.mount({
      recipes: [
        makeRecipe({ id: 'alloy', name: 'Alloy Bronze', characterCount: 1 }),
        makeRecipe({ id: 'soul', name: 'Soul-Ash', playerCount: 1 })
      ],
      selectedRecipeId: 'alloy'
    });

    const selected = root.querySelector('[data-access-row="alloy"]');
    const other = root.querySelector('[data-access-row="soul"]');
    assert.equal(selected.getAttribute('aria-current'), 'true');
    assert.equal(selected.getAttribute('aria-pressed'), null, 'aria-pressed must not return');
    assert.equal(
      other.getAttribute('aria-current'),
      null,
      'an unselected row omits the attribute entirely rather than saying aria-current="false"'
    );
  });

  // The loud failure mode on this surface, and the one nothing photographic can catch.
  it('resets the ul so Foundry draws no bullets or indent on it', () => {
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/manager/AccessTabView.svelte'),
      'utf8'
    );
    const block = source.match(/\.manager-access-list\s*{([^}]*)}/)?.[1];
    assert.ok(block, 'the list must declare its own scoped block');
    for (const declaration of ['list-style: none', 'margin: 0', 'padding: 0']) {
      assert.ok(
        block.includes(declaration),
        `.manager-access-list must declare "${declaration}" against Foundry's ul rule`
      );
    }
    assert.match(
      source,
      /\.manager-access-row-item\s*{[^}]*display:\s*flex/,
      'the li wrapper must be a flex block so the 100%-width row button fills it'
    );
  });

  // The row thumbnail is the recipe's own icon.
  itResolvesTheRecipesOwnImage({
    harness,
    mountProps: (imageOverrides) => ({ recipes: [makeRecipe({ id: 'alloy', ...imageOverrides })] }),
    selectImg: (root) =>
      root
        .querySelector('[data-access-row="alloy"] [data-medallion] img')
        .getAttribute('src')
  });
});
