import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-item-page-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES],
  compiledModules: [
    // The manager's one chip. A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    // The manager's labelled push-button. The inspector renders its Edit
    // recipe item action through the primitive, so a `.svelte` omission HANGS this suite.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    // The figure box and the eyebrow it composes. The three stat tiles are
    // `<StatBox>`es and each renders a `<Kicker>` as its label, so `Kicker` is a leaf two
    // rungs down that nothing here names — and omitting either HANGS this suite
    // (# cancelled), which is how the assertions below would go quiet rather than fail.
    'src/ui/svelte/components/StatBox.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/apps/manager/ItemPageInspector.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/ItemPageInspector.svelte'
});

function makeItem(overrides = {}) {
  return {
    id: 'primer',
    resolvedName: "Journeyman's Primer",
    resolvedImg: 'icons/svg/book.svg',
    derivedType: 'Book',
    description: 'Starter recipes for every apprentice.',
    enabled: true,
    caps: { item: { limitUses: true, maxUses: 4 }, learn: { limitLearning: true, learningMode: 'once' } },
    recipes: [
      { id: 'r1', name: 'Smelt Copper', category: 'Smithing' },
      { id: 'r2', name: 'Forge Rivets', category: 'Smithing' },
      { id: 'r3', name: 'Basic Whetstone', category: 'Smithing' },
      { id: 'r4', name: 'Mend Tool', category: 'Smithing' },
      { id: 'r5', name: 'Render Tallow', category: 'Alchemy' }
    ],
    learnedByCount: 6,
    linkMissing: false,
    ...overrides
  };
}

const BOOKS = 'FABRICATE.Admin.Manager.BooksScrolls';
const books = (suffix, data = {}) => rendered(`${BOOKS}.${suffix}`, data);

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('ItemPageInspector (mounted)', () => {
  it('shows the three-stat grid with the middle stat switching by visibility mode', async () => {
    const itemMode = await harness.mount({ item: makeItem(), visibilityMode: 'item' });
    assert.equal(itemMode.querySelector('[data-item-page-recipe-count]').textContent.trim(), '5');
    assert.equal(itemMode.querySelector('[data-item-page-learned-by]').textContent.trim(), '6');
    assert.equal(itemMode.querySelector('[data-item-page-mid-label]').textContent.trim(), books('Uses'));
    assert.equal(itemMode.querySelector('[data-item-page-mid-value]').textContent.trim(), '4');

    // The middle figure is the accented one.
    assert.equal(
      itemMode.querySelector('[data-item-page-stat="uses"]').getAttribute('data-stat-tone'),
      'info',
      'the middle tile keeps the accented ink the caller used to paint with `is-accent`'
    );
    assert.equal(
      itemMode.querySelector('[data-item-page-stat="recipes"]').getAttribute('data-stat-tone'),
      'default',
      'and the tiles either side of it stay at the resting tone'
    );

    harness.remount();
    const knowledge = await harness.mount({ item: makeItem(), visibilityMode: 'knowledge' });
    assert.equal(knowledge.querySelector('[data-item-page-mid-label]').textContent.trim(), books('Learning'));
    assert.equal(knowledge.querySelector('[data-item-page-mid-value]').textContent.trim(), '1×');
    assert.equal(
      knowledge.querySelector('[data-item-page-stat="learning"]').getAttribute('data-stat-tone'),
      'info',
      'and it keeps that ink when the mode switch renames the tile'
    );
  });

  it('renders the name, type, description, and a "recipes inside" preview with a +N more line', async () => {
    const root = await harness.mount({ item: makeItem(), visibilityMode: 'knowledge' });
    assert.equal(root.querySelector('[data-item-page-name]').textContent.trim(), "Journeyman's Primer");
    // The pill names the recipe count for a multi-recipe item (5 in this fixture),
    // matching the Books & Scrolls library row and the Knowledge surface.
    assert.equal(root.querySelector('[data-item-page-type]').textContent.trim(),
      books('TypeRecipeBook', { count: makeItem().recipes.length })
    );
    assert.equal(root.querySelector('[data-item-page-desc]').textContent.trim(), 'Starter recipes for every apprentice.');

    // Only the first three recipes preview; the rest collapse into "+2 more".
    assert.equal(root.querySelectorAll('[data-item-page-recipe]').length, 3);
    assert.equal(
      root.querySelector('[data-item-page-more]').textContent.trim(),
      books('MoreRecipes', { n: makeItem().recipes.length - 3 })
    );
  });

  it('marks a recipe item with no linked recipes as an Incomplete (danger) type', async () => {
    const root = await harness.mount({
      item: makeItem({ derivedType: 'Incomplete', recipes: [] }),
      visibilityMode: 'knowledge'
    });
    const typePill = root.querySelector('[data-item-page-type]');
    assert.equal(typePill.textContent.trim(), books('TypeIncomplete'));
    assert.ok(typePill.classList.contains('is-danger'));
    assert.equal(root.querySelector('[data-item-page-recipe-count]').textContent.trim(), '0');
  });

  it('fires the edit, enable-toggle, and quick-limit callbacks', async () => {
    let edited = null;
    let toggled = null;
    let quickLimit = null;
    const root = await harness.mount({
      item: makeItem({ caps: { item: { limitUses: false }, learn: { limitLearning: false } } }),
      visibilityMode: 'item',
      onOpenRecipeItem: (id) => { edited = id; },
      onToggleEnabled: (id, enabled) => { toggled = { id, enabled }; },
      onToggleQuickLimit: (id, limited) => { quickLimit = { id, limited }; }
    });

    root.querySelector('[data-item-page-edit]').click();
    assert.equal(edited, 'primer');

    root.querySelector('[data-item-page-toggle]').click();
    assert.deepEqual(toggled, { id: 'primer', enabled: false });

    // Currently unlimited → toggling requests Limited use (limited: true).
    root.querySelector('[data-item-page-quick-limit-toggle]').click();
    assert.deepEqual(quickLimit, { id: 'primer', limited: true });
  });

  it('renders a placeholder when no item is selected', async () => {
    const root = await harness.mount({ item: null, visibilityMode: 'item' });
    const empty = root.querySelector('[data-item-page-empty]');
    assert.ok(Boolean(empty));
    assert.ok(empty.classList.contains('is-fill'));
    assert.equal(empty.querySelector('h3').textContent, books('SelectTitle'));
    assert.equal(empty.querySelector('p').textContent, books('SelectHint'));
    assert.ok(!root.querySelector('[data-item-page-stats]'));
  });

  it('reads the unlimited use value as the infinity glyph', async () => {
    const root = await harness.mount({
      item: makeItem({ caps: { item: { limitUses: false }, learn: {} } }),
      visibilityMode: 'item'
    });
    assert.equal(root.querySelector('[data-item-page-mid-value]').textContent.trim(), '∞');
  });
});
