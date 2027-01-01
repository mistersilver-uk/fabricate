/**
 * The recipe details header's facts and actions: where the recipe is filed, a status worded as its
 * library row words it, Favourite and Add to shopping list, and the shortfall notice that takes
 * Add over while something is missing.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { craftability, recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-header-actions-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const CRAFTING = 'FABRICATE.App.Crafting';
const FILED = {
  systemName: 'Smithing',
  category: 'Hafted',
  categoryLabel: 'Hafted',
  categoryParent: 'Weapons',
};
const STEEL = { kind: 'component', count: 1, name: 'Steel Ingot', quantity: 1, almost: true };
const FORGE = { kind: 'tool', count: 1, name: 'Forge', quantity: 0, almost: false };

function short(gap) {
  const blocked = recipe({
    ...FILED,
    browseStatus: 'missingMaterials',
    blockingReasons: ['missing'],
  });
  return {
    recipe: blocked,
    selectedSetId: blocked.defaultSetId,
    craftability: craftability({ canCraft: false }),
    requirementGap: gap,
  };
}

function withActions(props) {
  const calls = { added: [], toggled: [] };
  return {
    calls,
    props: {
      ...props,
      onAddToShoppingList: (id) => {
        calls.added.push(id);
      },
      onToggleFavourite: (id) => {
        calls.toggled.push(id);
      },
    },
  };
}

const ready = () => ({
  recipe: recipe(FILED),
  selectedSetId: recipe().defaultSetId,
  craftability: craftability(),
});

const header = (target) => target.querySelector(':scope [data-recipe-header]');
const text = (node) => node?.textContent.replaceAll(/\s+/g, ' ').trim() ?? '';
const press = (node) => {
  node.focus();
  node.click();
  flushSync();
};

describe('RecipeDetail header facts and actions (mounted)', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('draws one heading for the recipe, at the level beneath the window title', async () => {
    const target = await harness.mount(ready());
    const headings = header(target).querySelectorAll(
      ':scope h1, :scope h2, :scope h3, :scope h4, :scope h5, :scope h6'
    );
    assert.equal(headings.length, 1);
    assert.equal(headings[0].tagName, 'H2');
    assert.equal(text(headings[0]), recipe().name);
  });

  it('names the system and category path, and words the status as the library row does', async () => {
    const target = await harness.mount(short(STEEL));
    const path = localized(`${CRAFTING}.Detail.CategoryPath`, {
      parent: FILED.categoryParent,
      category: FILED.categoryLabel,
    });
    const filed = localized(`${CRAFTING}.Detail.Filed`, {
      system: FILED.systemName,
      category: path,
    });
    assert.equal(text(header(target).querySelector(':scope [data-recipe-filed]')), filed);
    const chip = header(target).querySelector(
      ':scope .player-detail-header-meta [data-crafting-status]'
    );
    assert.equal(
      text(chip),
      localized(`${CRAFTING}.RequirementGap.NeedsComponent`, {
        quantity: STEEL.quantity,
        name: STEEL.name,
      })
    );
  });

  it('names the shortfall and offers Add in its notice alone, keeping focus there', async () => {
    const { calls, props } = withActions(short(STEEL));
    const target = await harness.mount(props);
    const notice = header(target).querySelector(':scope [data-recipe-blocking]');
    assert.equal(
      text(notice.querySelector(':scope .fab-notice-title')),
      localized(`${CRAFTING}.Shortfall.Component`, { quantity: STEEL.quantity, name: STEEL.name })
    );
    assert.ok(!target.querySelector('[data-recipe-add-to-list]'), 'Add is not offered twice');
    const add = notice.querySelector(':scope [data-notice-action]');
    assert.equal(text(add), localized(`${CRAFTING}.Shopping.AddToList`));
    press(add);
    assert.deepEqual(calls.added, [recipe().id]);
    const held = target.ownerDocument.activeElement === add && add.isConnected;
    assert.ok(held, 'focus stays on the action it pressed');
  });

  it('offers no Add for a missing Tool, which is found or borrowed', async () => {
    const { props } = withActions(short(FORGE));
    const target = await harness.mount(props);
    const notice = header(target).querySelector(':scope [data-recipe-blocking]');
    assert.equal(
      text(notice.querySelector(':scope .fab-notice-title')),
      localized(`${CRAFTING}.Shortfall.Tool`, { name: FORGE.name })
    );
    assert.ok(!notice.querySelector(':scope [data-notice-action]'), 'no Add in the notice');
    assert.ok(!target.querySelector('[data-recipe-add-to-list]'), 'and none in the action row');
  });

  it('keeps the generic reason, with Add, for a shortfall only the live reading found', async () => {
    const { calls, props } = withActions({
      ...ready(),
      requirementGap: STEEL,
      craftability: craftability({ canCraft: false }),
    });
    const target = await harness.mount(props);
    const notice = header(target).querySelector(':scope [data-recipe-blocking]');
    assert.equal(
      text(notice.querySelector(':scope .fab-notice-title')),
      localized(`${CRAFTING}.Blocking.MissingMaterials`)
    );
    press(notice.querySelector(':scope [data-notice-action]'));
    assert.deepEqual(calls.added, [recipe().id]);
  });

  it('offers Favourite and Add in the action row while nothing is missing', async () => {
    const { calls, props } = withActions(ready());
    const target = await harness.mount(props);
    assert.ok(!target.querySelector('[data-recipe-blocking]'), 'no notice');
    const add = target.querySelector(':scope [data-recipe-actions] [data-recipe-add-to-list]');
    press(add);
    assert.deepEqual(calls.added, [recipe().id]);
    const favourite = target.querySelector(':scope [data-recipe-actions] [data-recipe-favourite]');
    assert.equal(text(favourite), localized(`${CRAFTING}.Detail.Favourite`));
    assert.equal(favourite.getAttribute('aria-pressed'), 'false');
    press(favourite);
    assert.deepEqual(calls.toggled, [recipe().id]);
    await harness.setProps({ favourite: true });
    assert.equal(favourite.getAttribute('aria-pressed'), 'true', 'the same button reads pressed');
    assert.ok(target.ownerDocument.activeElement === favourite, 'and keeps focus');
  });

  it('keeps a locked Favourite focusable, says why, and changes nothing', async () => {
    const { calls, props } = withActions({ ...ready(), favourite: true, favouriteLocked: true });
    const target = await harness.mount(props);
    const favourite = target.querySelector(':scope [data-recipe-favourite]');
    assert.equal(favourite.getAttribute('aria-disabled'), 'true');
    assert.equal(favourite.getAttribute('aria-pressed'), 'true');
    assert.ok(!favourite.disabled, 'it keeps its tab stop');
    assert.ok(text(favourite).includes(localized(`${CRAFTING}.Browser.FavouriteNotOwner`)));
    press(favourite);
    assert.deepEqual(calls.toggled, []);
  });

  it('gives a teaser no action, no shortfall and only the row’s Check with your GM', async () => {
    const { props } = withActions({
      recipe: recipe({
        redaction: { redacted: true, hiddenFields: ['ingredients', 'results', 'description'] },
        browseStatus: 'discovery',
        flavor: '',
        ingredientSets: [],
        defaultSetId: null,
      }),
      craftability: null,
      requirementGap: STEEL,
    });
    const target = await harness.mount(props);
    assert.ok(!target.querySelector('[data-recipe-actions]'), 'no action row');
    assert.ok(!target.querySelector('[data-notice-action]'), 'no Add anywhere');
    assert.ok(!target.querySelector('[data-recipe-blocking]'), 'no shortfall notice');
    const chip = header(target).querySelector(
      ':scope .player-detail-header-meta [data-crafting-status]'
    );
    assert.equal(text(chip), localized(`${CRAFTING}.RequirementGap.CheckWithGm`));
  });
});
