/**
 * The Tags & Categories route: the two category trees and the tag panel on one screen, the rail
 * count and each tree's own writes. The trees' own behaviour is
 * `category-tree-manager-mounted.test.js`'s.
 */

import { afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { flushSync, tick, unmount } from 'svelte';
import { get } from 'svelte/store';
import { createKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { act, createManagerQueries, setInputValue } from '../helpers/manager/managerQueries.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { chooseSelectOption } from '../helpers/select-control.js';
import {
  managerComponents,
  settleBetweenTests,
  titledIconButtons,
  assertNoTitledIconButton,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

let Component;
let mounted;
let target;

// The locators read `target` through a getter rather than a captured element.
const queries = createManagerQueries(() => target);
const { craftingParent, navButton } = queries;

// Keyed copy filling slots, for the next mount; the suite's `afterEach` restores the identity.
const useKeyedCopy = () => useKeyedLocalization(createKeyedI18n({ fillSlots: true }));
const COPY = 'FABRICATE.Admin.Manager.TagsCategories';
/** The element whose accessible name is exactly `name`. */
const named = (name) =>
  [...target.querySelectorAll('[aria-label]')].find(
    (node) => node.getAttribute('aria-label') === name
  );
/** One vocabulary panel's subtree. Three are mounted at once, so nothing is asked of `target`. */
const panelFor = (kind) => target.querySelector(`[data-vocabulary-panel="${kind}"]`);

/** Submit one panel's add form, exactly as pressing Enter in its field does. */
function submitAddForm(kind) {
  panelFor(kind)
    .querySelector('form')
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}
const { mountManager, openTagsScreen } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: () => {},
});

/** Register this route’s cases in `manager-mounted.test.js`’s one describe. */
export function registerTagsCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('routes to two category trees above the tag panel, with no tabs and no inspector rail', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls);
    navButton(localized('FABRICATE.Admin.Manager.Nav.TagsCategories')).click();
    await tick();
    flushSync();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'tags');
    const trees = [...target.querySelectorAll('[data-category-tree]')];
    assert.deepEqual(
      trees.map((tree) => tree.dataset.categoryTree),
      ['recipe', 'component'],
      'recipes first, then components, then the tag panel'
    );
    assert.ok(
      trees[1].compareDocumentPosition(panelFor('componentTags')) & Node.DOCUMENT_POSITION_FOLLOWING
    );
    assert.equal(target.querySelectorAll('[role="tablist"], [role="tab"]').length, 0);
    assert.ok(!target.querySelector('.manager-inspector'), 'the route renders no inspector rail');
    assert.ok(!target.querySelector('[data-vocabulary-panel="recipeCategories"]'));

    // Each tree writes through its own vocabulary's actions.
    const potions = [...trees[0].querySelectorAll('[data-tree-table-row]')].find(
      (row) => row.dataset.treeTableRow === 'potions'
    );
    potions.querySelector('[data-tree-table-control] input').click();
    flushSync();
    assert.deepEqual(calls.at(-1), ['recipeCategoryTree.setEnabled', 'potions', false]);
    assert.ok(!calls.some(([name]) => String(name).startsWith('componentCategoryTree.')));
  });

  it('carries a recipe category rename into the recipe library filter', async () => {
    const renamed = { ok: true, key: 'brews', fromSpellings: ['potions'] };
    await openTagsScreen([], { recipeCategoryTree: { rename: Promise.resolve(renamed) } });
    const filter = () => target.querySelector('[data-recipe-category-filter]');
    craftingParent().click();
    await tick();
    flushSync();
    chooseSelectOption(target, '[data-recipe-category-filter]', 'potions');
    target.querySelector('#manager-nav-tags').click();
    await tick();
    flushSync();
    target.querySelector('[data-category-tree="recipe"] [data-tree-table-row="potions"]').click();
    flushSync();
    const name = target.querySelector('[data-category-tree="recipe"] [data-category-name] input');
    setInputValue(name, 'Brews');
    name.dispatchEvent(new Event('change', { bubbles: true }));
    await act();
    craftingParent().click();
    await tick();
    flushSync();
    assert.ok(!filter().textContent.includes('potions'), 'the filter left the old name');
  });

  it('keeps the tag panel: lowercase preview, a confirmed referenced delete and a one-click unused one', async () => {
    useKeyedCopy();
    const calls = [];
    await openTagsScreen(calls);

    const tagInput = target.querySelector('#manager-tag-add');
    setInputValue(tagInput, 'SPICE');
    await tick();
    flushSync();
    assert.equal(
      panelFor('componentTags')
        .querySelector('.manager-vocabulary-hint.is-info')
        .textContent.trim(),
      rendered(`${COPY}.TagLowercasePreview`, { name: 'spice' })
    );
    submitAddForm('componentTags');
    await tick();
    await tick();
    flushSync();
    assert.ok(calls.some((call) => call[0] === 'addTag' && call[1] === 'spice'));
    assert.equal(tagInput.value, '');
    assert.ok(
      panelFor('componentTags').querySelector(
        '[data-tag-id="ore"] .manager-vocabulary-icon.is-decorative i.fa-hashtag'
      ),
      'a tag row wears the tag vocabulary’s own decorative glyph'
    );

    named(rendered(`${COPY}.RemoveTagNamed`, { name: 'herb' })).click();
    await tick();
    flushSync();
    assert.ok(
      !target.querySelector('[data-vocabulary-confirm="herb"]'),
      'unused: no confirm strip'
    );
    assert.ok(calls.some((call) => call[0] === 'removeTag' && call[1] === 'herb'));
  });

  it('counts each tree with General, plus the tags, in the rail badge', async () => {
    const badge = () =>
      target.querySelector('#manager-nav-tags .manager-nav-count').textContent.trim();
    // One custom category in each tree plus General, and three tags: 2 + 2 + 3.
    await openTagsScreen();
    assert.equal(badge(), '7');
    unmount(mounted);
    mounted = null;
    target.remove();
    await openTagsScreen([], {
      selectedSystemOverrides: {
        categories: ['General', 'potions', 'Potions'],
        componentCategories: [],
      },
    });
    assert.equal(badge(), '6', 'a stored General and a case variant count once each: 2 + 1 + 3');
  });

  it('commits a component category icon through the component tree alone', async () => {
    const calls = [];
    await openTagsScreen(calls);
    const tree = target.querySelector('[data-category-tree="component"]');
    [...tree.querySelectorAll('[data-tree-table-row]')]
      .find((row) => row.dataset.treeTableRow === 'reagent')
      .click();
    flushSync();
    tree.querySelector('[data-category-icon] .essence-icon-picker-trigger').click();
    await tick();
    flushSync();
    const popover = target.querySelector('.essence-icon-picker-popover');
    setInputValue(popover.querySelector('.essence-icon-picker-search input'), 'vial');
    await tick();
    flushSync();
    popover.querySelector('.essence-icon-picker-option').click();
    await tick();
    flushSync();
    assert.deepEqual(
      calls.find((call) => String(call[0]).endsWith('.setIcon')),
      ['componentCategoryTree.setIcon', 'reagent', 'fas fa-vial']
    );
  });

  it('keeps the tag add input when the store add fails', async () => {
    useKeyedCopy();
    const calls = [];
    mountManager(calls, { addTagReject: true });
    navButton(localized('FABRICATE.Admin.Manager.Nav.TagsCategories')).click();
    await tick();
    flushSync();
    const tagInput = target.querySelector('#manager-tag-add');
    setInputValue(tagInput, 'spice');
    await tick();
    flushSync();
    submitAddForm('componentTags');
    await tick();
    await tick();
    flushSync();
    assert.equal(tagInput.value, 'spice');
    assert.ok(document.activeElement === tagInput, 'focus is on the tag input');
    assert.equal(
      panelFor('componentTags').querySelector('.manager-form-warning').textContent.trim(),
      rendered(`${COPY}.TagAddFailedFeedback`)
    );
  });

  it('renders one tag row per normalized key and names the spellings behind it', async () => {
    await openTagsScreen([], {
      selectedSystemOverrides: { itemTags: ['general', 'herb', 'HERB'] },
    });
    const rows = [...panelFor('componentTags').querySelectorAll('[data-tag-id]')];
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-tag-id')),
      ['general', 'herb'],
      'a `general` tag is an ordinary tag, and the case pair is one row'
    );
    const main = (id) =>
      panelFor('componentTags').querySelector(`[data-tag-id="${id}"] .manager-vocabulary-main`);
    assert.equal(main('herb').getAttribute('title'), 'herb, HERB');
    assert.ok(!main('general').hasAttribute('title'));
  });

  // ── The nav badge reads the pre-counted tag placeholders ────────────────
  describe('the Tags & Categories badge reads pre-counted placeholders', () => {
    /** A projected recipe row whose detail-tier fields are COUNTING getters. */
    function countingRecipeRow(reads) {
      const ingredientSets = [
        {
          id: 'set-any-herb',
          name: 'Any herb',
          ingredientGroups: [
            {
              id: 'group-any-herb',
              options: [{ match: { type: 'tags', tags: ['herb'] }, quantity: 1 }],
            },
          ],
        },
      ];
      const row = {
        id: 'r-placeholder',
        name: 'Any Herb Tincture',
        img: 'icons/consumables/potions/potion-bottle-corked-red.webp',
        description: 'Accepts any herb.',
        category: 'potions',
        enabled: true,
        locked: false,
        isSimple: true,
        structureLabel: 'Simple',
        stepCount: 1,
        resultGroupCount: 1,
        ingredientCount: 1,
        toolCount: 0,
        requirementsPreview: [],
        visibilitySummary: 'All players',
        ingredients: new Array(1),
        tools: [],
      };
      for (const [field, value] of [
        ['ingredientSets', ingredientSets],
        ['steps', []],
      ]) {
        Object.defineProperty(row, field, {
          enumerable: true,
          configurable: true,
          get() {
            reads[field] += 1;
            return value;
          },
        });
      }
      return row;
    }

    it('renders the reference without reading the detail tier, and CAN read it', async () => {
      const reads = { ingredientSets: 0, steps: 0 };
      const row = countingRecipeRow(reads);
      useKeyedCopy();
      mountManager([], {
        recipes: [row],
        // As the real store publishes it, on every one of its publishes.
        recipeTagPlaceholderCounts: { herb: 1 },
      });

      // THE PERF LEG. The badge has already rendered — it is a sibling of every view.
      assert.equal(
        target.querySelectorAll('[data-tag-id]').length,
        0,
        'pre-condition: the Tags & Categories screen is not the mounted route'
      );
      assert.deepEqual(
        reads,
        { ingredientSets: 0, steps: 0 },
        'the always-mounted badge answered from the published record and walked nothing'
      );

      // THE CORRECTNESS LEG, same fixture. `herb` is referenced ONLY as a recipe ingredient
      // tag-placeholder. Reading it as unused would render the Unused chip and make it
      // deletable in one click with no confirm strip, breaking ingredient matching in every
      // recipe whose placeholder named it.
      await act(target.querySelector('#manager-nav-tags'));

      const herbRow = panelFor('componentTags').querySelector('[data-tag-id="herb"]');
      assert.ok(Boolean(herbRow), 'pre-condition: the tag panel lists `herb`');
      assert.ok(
        !herbRow.querySelector('.manager-vocabulary-chip-unused'),
        'a tag used only as a recipe ingredient placeholder is NOT unused'
      );
      assert.ok(
        herbRow.textContent.includes(rendered(`${COPY}.UsageCountSingular`)),
        'and the row reports that one reference'
      );
      assert.deepEqual(
        reads,
        { ingredientSets: 0, steps: 0 },
        'reaching the screen that renders the number still walked nothing'
      );

      // POSITIVE CONTROL, same fixture and the same counters: the getters are live.
      void row.ingredientSets;
      void row.steps;
      assert.deepEqual(
        reads,
        { ingredientSets: 1, steps: 1 },
        'the counters CAN go up — reading either field is what does it'
      );
    });
  });
}
