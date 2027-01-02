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
const SEVERAL = { kind: 'components', count: 2, almost: false };

const held = (name, have, need, extra = {}) => ({
  name,
  have,
  need,
  satisfied: have >= need,
  ...extra,
});
const live = ({ ingredients = [held('Steel Ingot', 1, 2)], tools = [] } = {}) =>
  craftability({ canCraft: false, ingredientStates: ingredients, toolStates: tools });
const FORGE_MISSING = [{ toolId: 't-forge', name: 'Forge', available: false }];

function short(gap, reading = live()) {
  const blocked = recipe({
    ...FILED,
    browseStatus: 'missingMaterials',
    blockingReasons: ['missing'],
  });
  return {
    recipe: blocked,
    selectedSetId: blocked.defaultSetId,
    craftability: reading,
    summary: { id: blocked.id, requirementGap: gap },
  };
}

function withActions(props) {
  const calls = { added: [], toggled: [], opened: 0 };
  return {
    calls,
    props: {
      ...props,
      onAddToShoppingList: (id) => {
        calls.added.push(id);
      },
      onOpenShoppingList: () => {
        calls.opened += 1;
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
const notice = (target) => target.querySelector(':scope [data-recipe-blocking]');
const noticeText = (target, part) =>
  text(notice(target)?.querySelector(`:scope .fab-notice-${part}`));
const statusChip = (target) =>
  header(target).querySelector(':scope .player-detail-header-meta [data-crafting-status]');
const hasIcon = (node, icon) => Boolean(node?.querySelector(`:scope i.${icon}`));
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
    const chip = statusChip(target);
    assert.equal(
      text(chip),
      localized(`${CRAFTING}.RequirementGap.NeedsComponent`, {
        quantity: STEEL.quantity,
        name: STEEL.name,
      })
    );
    assert.equal(chip.dataset.statusKind, 'near');
    assert.ok(hasIcon(chip, 'fa-puzzle-piece'), 'the row kind’s glyph');
    assert.ok(chip.classList.contains('is-warning'), 'in the row kind’s tone');
    const tile = header(target).querySelector(':scope .player-detail-header-tile');
    assert.ok(
      !tile.querySelector(':scope [data-crafting-status]'),
      'no pip while the chip says it'
    );
  });

  it('names one shortfall from the live figures and offers Add in its notice alone', async () => {
    const { calls, props } = withActions(short(STEEL));
    const target = await harness.mount(props);
    assert.equal(
      noticeText(target, 'title'),
      localized(`${CRAFTING}.Shortfall.Component`, { quantity: 1, name: STEEL.name })
    );
    assert.equal(
      noticeText(target, 'detail'),
      localized(`${CRAFTING}.Shortfall.HaveOf`, { have: 1, need: 2 })
    );
    assert.ok(notice(target).classList.contains('is-warning'), 'one short is a warning');
    assert.ok(hasIcon(notice(target), 'fa-puzzle-piece'));
    assert.ok(!target.querySelector('[data-recipe-add-to-list]'), 'Add is not offered twice');
    const add = notice(target).querySelector(':scope [data-notice-action]');
    assert.equal(text(add), localized(`${CRAFTING}.Shopping.AddToList`));
    assert.ok(hasIcon(add, 'fa-cart-plus'), 'Add carries the cart');
    press(add);
    assert.deepEqual(calls.added, [recipe().id]);
    const kept = target.ownerDocument.activeElement === add && add.isConnected;
    assert.ok(kept, 'focus stays on the action it pressed');
    await harness.setProps({ inShoppingList: true });
    const same = notice(target).querySelector(':scope [data-notice-action]') === add;
    assert.ok(same, 'the same button turns into On your list');
    assert.equal(text(add), localized(`${CRAFTING}.Detail.OnList`));
    assert.ok(hasIcon(add, 'fa-check'));
    assert.ok(target.ownerDocument.activeElement === add, 'and keeps focus');
    press(add);
    assert.equal(calls.opened, 1, 'On your list opens the list');
    assert.deepEqual(calls.added, [recipe().id], 'and adds nothing more');
  });

  it('lists several shortfalls, naming a choice group by its group, in the muted kind', async () => {
    const reading = live({
      ingredients: [
        held('Iron', 0, 2, { hasChoice: true, groupId: 'metal', description: '2x Iron' }),
        held('Coal', 0, 1),
        held('Spring Water', 2, 2),
      ],
    });
    reading.ingredientChoices = [
      { kind: 'option', groupId: 'metal', groupName: 'Any metal', options: [] },
    ];
    const target = await harness.mount(short(SEVERAL, reading));
    assert.equal(
      noticeText(target, 'title'),
      localized(`${CRAFTING}.Shortfall.Components`, { count: 2 })
    );
    const items = [
      localized(`${CRAFTING}.Shortfall.Item`, { count: 2, name: 'Any metal' }),
      localized(`${CRAFTING}.Shortfall.Item`, { count: 1, name: 'Coal' }),
    ].join(', ');
    assert.equal(noticeText(target, 'detail'), localized(`${CRAFTING}.Shortfall.List`, { items }));
    assert.ok(notice(target).classList.contains('is-info'), 'Notice has no muted tone');
    assert.ok(hasIcon(notice(target), 'fa-cube'));
    assert.equal(statusChip(target).dataset.statusKind, 'short');
  });

  it('states no figure the live reading cannot give', async () => {
    const reading = {
      ...live({ ingredients: [held('Coal', 0, 1), held('Iron', 0, 2)] }),
      essenceStates: [{ name: 'Radiant', need: 4, have: 2, satisfied: false }],
    };
    const target = await harness.mount(short(SEVERAL, reading));
    assert.equal(noticeText(target, 'detail'), '', 'no list beside an essence it cannot count');
  });

  it('offers no Add for a Tool alone, and asks the GM about it', async () => {
    const { props } = withActions(short(FORGE, live({ ingredients: [], tools: FORGE_MISSING })));
    const target = await harness.mount(props);
    assert.equal(
      noticeText(target, 'title'),
      localized(`${CRAFTING}.Shortfall.Tool`, { name: FORGE.name })
    );
    assert.equal(noticeText(target, 'detail'), localized(`${CRAFTING}.Shortfall.AskForTool`));
    assert.ok(notice(target).classList.contains('is-danger'));
    assert.ok(hasIcon(notice(target), 'fa-wrench'));
    assert.ok(!notice(target).querySelector(':scope [data-notice-action]'), 'no Add in the notice');
    assert.ok(!target.querySelector('[data-recipe-add-to-list]'), 'and none in the action row');
  });

  it('offers Add for a Tool shortfall also short of components, and says what else', async () => {
    const reading = live({ ingredients: [held('Coal', 0, 1)], tools: FORGE_MISSING });
    const { calls, props } = withActions(short(FORGE, reading));
    const target = await harness.mount(props);
    const items = localized(`${CRAFTING}.Shortfall.Item`, { count: 1, name: 'Coal' });
    assert.equal(
      noticeText(target, 'detail'),
      localized(`${CRAFTING}.Shortfall.AlsoShort`, { items })
    );
    press(notice(target).querySelector(':scope [data-notice-action]'));
    assert.deepEqual(calls.added, [recipe().id]);
  });

  it('keeps the generic reason, with Add, for a shortfall only the live reading found', async () => {
    const { calls, props } = withActions({
      ...ready(),
      summary: { id: recipe().id, requirementGap: STEEL },
      craftability: craftability({ canCraft: false }),
    });
    const target = await harness.mount(props);
    assert.equal(noticeText(target, 'title'), localized(`${CRAFTING}.Blocking.MissingMaterials`));
    const tile = header(target).querySelector(':scope .player-detail-header-tile');
    assert.ok(
      tile.querySelector(':scope [data-crafting-status]'),
      'the tile marks what no chip says'
    );
    press(notice(target).querySelector(':scope [data-notice-action]'));
    assert.deepEqual(calls.added, [recipe().id]);
  });

  it('reads Instantaneous for a revealed recipe known to take no time, and only then', async () => {
    const duration = (target) =>
      text(header(target).querySelector(':scope [data-recipe-duration]'));
    const instant = await harness.mount({ ...ready(), recipe: recipe({ instant: true }) });
    assert.equal(duration(instant), localized(`${CRAFTING}.Detail.Instantaneous`));
    harness.remount();
    const unknown = await harness.mount({ ...ready(), recipe: recipe({ instant: false }) });
    assert.equal(duration(unknown), '', 'an unread time draws nothing');
  });

  it('says how long ago a recipe still New was learned', async () => {
    const day = 86_400;
    const props = {
      ...ready(),
      summary: { id: recipe().id, learnedAtWorld: 0 },
      worldClock: { now: 3 * day + 5, secondsPerDay: day },
    };
    const target = await harness.mount(props);
    const chip = header(target).querySelector(':scope [data-recipe-learned]');
    assert.equal(text(chip), localized(`${CRAFTING}.Detail.LearnedDaysAgo`, { count: 3 }));
    await harness.setProps({ worldClock: { now: 15 * day, secondsPerDay: day } });
    assert.ok(!header(target).querySelector(':scope [data-recipe-learned]'), 'no longer New');
  });

  it('offers Favourite and Add in the action row while nothing is missing', async () => {
    const { calls, props } = withActions(ready());
    const target = await harness.mount(props);
    assert.ok(!target.querySelector('[data-recipe-blocking]'), 'no notice');
    const add = target.querySelector(':scope [data-recipe-actions] [data-recipe-add-to-list]');
    assert.ok(hasIcon(add, 'fa-cart-plus'), 'Add carries the cart');
    press(add);
    assert.deepEqual(calls.added, [recipe().id]);
    await harness.setProps({ inShoppingList: true });
    assert.equal(text(add), localized(`${CRAFTING}.Detail.OnList`), 'the same button reads queued');
    press(add);
    assert.equal(calls.opened, 1);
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

  it('gives a teaser Favourite and an unavailable Craft, no shortfall and only the row’s Check with your GM', async () => {
    const { props } = withActions({
      recipe: recipe({
        redaction: { redacted: true, hiddenFields: ['ingredients', 'results', 'description'] },
        instant: true,
        browseStatus: 'discovery',
        flavor: '',
        ingredientSets: [],
        defaultSetId: null,
      }),
      craftability: null,
      summary: { id: recipe().id, requirementGap: STEEL, learnedAtWorld: 0 },
      worldClock: { now: 10, secondsPerDay: 86_400 },
    });
    const target = await harness.mount(props);
    assert.ok(target.querySelector(':scope [data-recipe-favourite]'), 'Favourite');
    assert.ok(!target.querySelector(':scope [data-recipe-add-to-list]'), 'no Add to shopping list');
    assert.equal(
      target.querySelector(':scope [data-crafting-craft]')?.getAttribute('aria-disabled'),
      'true',
      'Craft is unavailable'
    );
    assert.ok(!target.querySelector('[data-notice-action]'), 'no Add anywhere');
    assert.ok(!target.querySelector('[data-recipe-blocking]'), 'no shortfall notice');
    assert.ok(!target.querySelector('[data-recipe-learned]'), 'no learn time');
    assert.ok(!target.querySelector('[data-recipe-duration]'), 'and no time, even an instant one');
    assert.equal(text(statusChip(target)), localized(`${CRAFTING}.RequirementGap.CheckWithGm`));
  });
});
