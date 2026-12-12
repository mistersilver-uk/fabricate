import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { managerText, withKeyedI18n } from '../helpers/recipeEditCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-item-tabs-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    // The strip's severity names localize through the app root's context.
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    // The manager's one chip. A `.svelte` the tree renders but the harness
    // omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    // The promoted tab-strip primitive. This is a dependency declaration.
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/apps/manager/recipe-item/RecipeItemEditorTabs.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/recipe-item/RecipeItemEditorTabs.svelte'
});

withKeyedI18n(harness);
before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

function tabButtons(root) {
  return [...root.querySelectorAll('[role="tab"]')];
}

describe('RecipeItemEditorTabs (mounted)', () => {
  it('renders the four editor tabs in order', async () => {
    const root = await harness.mount({ activeTab: 'overview' });
    const ids = tabButtons(root).map(b => b.getAttribute('data-recipe-item-tab-button'));
    assert.deepEqual(ids, ['overview', 'contents', 'limits', 'validation']);
  });

  it('marks the active tab selected with a roving tabindex', async () => {
    const root = await harness.mount({ activeTab: 'limits' });
    const buttons = tabButtons(root);
    const active = buttons.find(b => b.getAttribute('data-recipe-item-tab-button') === 'limits');
    assert.equal(active.getAttribute('aria-selected'), 'true');
    assert.equal(active.getAttribute('tabindex'), '0');
    const others = buttons.filter(b => b !== active);
    assert.ok(others.every(b => b.getAttribute('tabindex') === '-1'));
  });

  it('renders the Contents count as a bare record count, not a chip', async () => {
    const root = await harness.mount({
      activeTab: 'overview',
      badges: { contents: { vehicle: 'count', label: 3 } },
    });
    const count = root.querySelector('[data-recipe-item-tab-count="contents"]');
    assert.ok(count, 'expected a contents count');
    assert.equal(count.textContent.trim(), '3');
    assert.ok(count.classList.contains('manager-editor-tab-count'));
    assert.ok(!count.classList.contains('manager-chip'), 'a record count is never a chip');
    const contents = root.querySelector('[data-recipe-item-tab-button="contents"]');
    assert.ok(!contents.querySelector('.manager-chip'));
    assert.equal(
      contents.getAttribute('aria-label'),
      `${managerText('RecipeItem.Tabs.Contents')}, ${managerText('TabCounts.LinkedRecipesOther', { count: 3 })}`
    );
  });

  it('omits the contents count when the count is zero or empty', async () => {
    for (const label of [0, '']) {
      const root = await harness.mount({
        activeTab: 'overview',
        badges: { contents: { vehicle: 'count', label } },
      });
      assert.ok(
        !root
          .querySelector('[data-recipe-item-tab-button="contents"]')
          .querySelector('.manager-editor-tab-count'),
        `no count for ${JSON.stringify(label)}`
      );
      harness.remount();
    }
  });

  it('renders a neutral check badge when validation passes', async () => {
    const root = await harness.mount({ activeTab: 'overview', badges: { validation: [{ label: '✓', tone: 'neutral' }] } });
    const badge = root.querySelector('[data-recipe-item-tab-badge="validation"]');
    assert.ok(badge);
    assert.equal(badge.textContent.trim(), '✓');
    assert.ok(badge.classList.contains('is-neutral'), 'a pass asks for no attention');
    const button = root.querySelector('[data-recipe-item-tab-button="validation"]');
    assert.ok(!button.classList.contains('is-danger'));
  });

  it('turns the validation tab danger when the badge is a failing count', async () => {
    const root = await harness.mount({ activeTab: 'overview', badges: { validation: [{ label: '2', tone: 'danger' }] } });
    const badge = root.querySelector('[data-recipe-item-tab-badge="validation"]');
    assert.equal(badge.textContent.trim(), '2');
    assert.ok(badge.classList.contains('is-danger'));
    const button = root.querySelector('[data-recipe-item-tab-button="validation"]');
    assert.ok(button.classList.contains('is-danger'), 'the validation tab button carries the danger tone');
  });

  it('fires onSelect when a tab is clicked', async () => {
    const calls = [];
    const root = await harness.mount({ activeTab: 'overview', onSelect: (id) => calls.push(id) });
    root.querySelector('[data-recipe-item-tab-button="contents"]').click();
    assert.deepEqual(calls, ['contents']);
  });

  it('moves selection with arrow keys (wrapping)', async () => {
    const calls = [];
    const root = await harness.mount({ activeTab: 'overview', onSelect: (id) => calls.push(id) });
    const overview = root.querySelector('[data-recipe-item-tab-button="overview"]');
    overview.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    overview.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    assert.deepEqual(calls, ['contents', 'validation']);
  });
});
