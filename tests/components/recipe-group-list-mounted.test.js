/**
 * The library's Sort and group panel and its grouped list: headings in order with their counts,
 * folding, Up and Down across headings and past a folded group, drawing in batches over headings
 * and recipes alike, opening a folded group to reveal a recipe, and a teaser's place. Then each
 * sort's order over names that disagree with it, a row's filing under a system heading, and the
 * panel's Escape.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { tick } from '../../node_modules/svelte/src/index-client.js';
import { FIRST_BATCH } from '../../src/ui/svelte/apps/crafting/recipeListWindow.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import {
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-group-list-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeBrowser.svelte',
  rootClass: 'fabricate-app',
});

const CRAFTABLE = { browseStatus: 'available' };
const ALMOST = {
  browseStatus: 'missingMaterials',
  requirementGap: { kind: 'component', almost: true },
};
const SHORT = {
  browseStatus: 'missingMaterials',
  requirementGap: { kind: 'components', almost: false },
};
const TEASER = { browseStatus: 'available', redaction: { redacted: true, hiddenFields: [] } };

const named = (id, fields) => recipe({ id, name: id, ...fields });
const SMALL = [
  named('a-craft', CRAFTABLE),
  named('b-craft', CRAFTABLE),
  named('c-almost', ALMOST),
  named('d-short', SHORT),
  named('e-short', SHORT),
];

/** A plain arrangement the test drives; a fold is applied as a new prop, as the store would. */
function arrangementOf(group, folds = [], sort = 'name') {
  const calls = [];
  return {
    sort,
    group,
    folds,
    calls,
    setSort: (value) => {
      calls.push(['sort', value]);
    },
    setGroup: (value) => {
      calls.push(['group', value]);
    },
    setFolded: (key, folded) => {
      calls.push(['fold', key, folded]);
    },
  };
}

const mountGrouped = (recipes, arrangement, extra = {}) =>
  harness.mount({ recipes, totalCount: recipes.length, arrangement, ...extra });
const headings = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-group]')].map(
    (node) => node.dataset.craftingGroup
  );
const rowIds = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-browser-list] [data-recipe-id]')].map(
    (node) => node.dataset.recipeId
  );
const headButton = (target, key) =>
  target.querySelector(`:scope [data-crafting-group="${key}"] .fabricate-disclosure-head`);
const rowButton = (target, id) =>
  target.querySelector(`:scope [data-recipe-id="${id}"] .crafting-recipe-row-main`);
const press = (element, key) => {
  element.focus();
  const event = new globalThis.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
};
const settle = async () => {
  await tick();
  await tick();
};
const focusedStop = () => {
  const active = document.activeElement;
  const row = active?.closest?.('[data-recipe-id]');
  if (row) return row.dataset.recipeId;
  return active?.closest?.('[data-crafting-group]')?.dataset.craftingGroup ?? null;
};

describe('RecipeBrowser groups', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('heads each readiness group in order, a fold button with its counts, rows in sort order', async () => {
    const target = await mountGrouped(SMALL, arrangementOf('readiness'));
    assert.deepEqual(headings(target), [
      'readiness:craftable',
      'readiness:almost',
      'readiness:short',
    ]);
    assert.deepEqual(
      rowIds(target),
      SMALL.map((item) => item.id)
    );
    const head = headButton(target, 'readiness:craftable');
    assert.equal(head.getAttribute('aria-expanded'), 'true');
    const count = target.querySelector(':scope [data-crafting-group-count]');
    const shorthand = count.querySelector(':scope > [aria-hidden="true"]').textContent;
    const spoken = count.querySelector(':scope > .visually-hidden').textContent;
    assert.match(shorthand, /CountCraftable:/);
    assert.match(spoken, /CountCraftableLabel/, 'a screen reader hears the count in full');
    assert.match(spoken, /"craftable":2/);
    const lists = target.querySelectorAll(':scope [data-crafting-group] [role="list"]');
    assert.equal(lists.length, 3, 'one labelled list per group');
    assert.ok([...lists].every((list) => list.getAttribute('aria-label')));
  });

  it('asks to fold a group from its heading, and draws a folded group as its heading alone', async () => {
    const arrangement = arrangementOf('readiness');
    const target = await mountGrouped(SMALL, arrangement);
    headButton(target, 'readiness:craftable').click();
    assert.deepEqual(arrangement.calls, [['fold', 'readiness:craftable', true]]);
    await harness.setProps({ arrangement: arrangementOf('readiness', ['readiness:craftable']) });
    assert.equal(headButton(target, 'readiness:craftable').getAttribute('aria-expanded'), 'false');
    assert.deepEqual(rowIds(target), ['c-almost', 'd-short', 'e-short']);
  });

  it('steps through headings and recipes in reading order, past a folded group', async () => {
    const target = await mountGrouped(SMALL, arrangementOf('readiness', ['readiness:almost']));
    press(rowButton(target, 'b-craft'), 'ArrowDown');
    await settle();
    assert.equal(focusedStop(), 'readiness:almost', 'the next heading is the next stop');
    press(document.activeElement, 'ArrowDown');
    await settle();
    assert.equal(focusedStop(), 'readiness:short', 'a folded group has no recipes to stop on');
    press(document.activeElement, 'ArrowDown');
    await settle();
    assert.equal(focusedStop(), 'd-short');
    press(document.activeElement, 'ArrowUp');
    await settle();
    assert.equal(focusedStop(), 'readiness:short');
  });

  it('returns to the search from the first heading, and enters the list at it', async () => {
    const target = await mountGrouped(SMALL, arrangementOf('readiness'));
    const input = target.querySelector(':scope .crafting-browser-search input');
    press(input, 'ArrowDown');
    await settle();
    assert.equal(focusedStop(), 'readiness:craftable');
    press(document.activeElement, 'ArrowUp');
    await settle();
    assert.ok(document.activeElement === input, 'Up from the first heading is the search');
  });

  it('draws hundreds of grouped recipes in batches counted over headings and rows', async () => {
    const many = Array.from({ length: 600 }, (_, index) =>
      named(`r${String(index).padStart(3, '0')}`, [CRAFTABLE, ALMOST, SHORT][index % 3])
    );
    const target = await mountGrouped(many, arrangementOf('readiness'));
    const drawn = headings(target).length + rowIds(target).length;
    assert.equal(drawn, FIRST_BATCH, 'the first batch holds headings and rows together');
    harness.remount();
    const back = await mountGrouped(many, arrangementOf('readiness'), { renderedRows: 250 });
    assert.equal(headings(back).length + rowIds(back).length, 250, 'a return draws as many');
  });

  it('opens a folded group to reveal a recipe asked for by its place in the list', async () => {
    const many = Array.from({ length: 300 }, (_, index) =>
      named(`r${String(index).padStart(3, '0')}`, index < 299 ? CRAFTABLE : SHORT)
    );
    const arrangement = arrangementOf('readiness', ['readiness:short']);
    const target = await mountGrouped(many, arrangement);
    harness.component.ensureRendered(299);
    assert.deepEqual(arrangement.calls, [['fold', 'readiness:short', false]]);
    await harness.setProps({ arrangement: arrangementOf('readiness') });
    assert.ok(Boolean(target.querySelector(':scope [data-recipe-id="r299"]')), 'drawn once asked');
  });

  it('heads a teaser under Check with your GM and never counts it craftable', async () => {
    const target = await mountGrouped(
      [named('t-teaser', TEASER), ...SMALL.slice(0, 1)],
      arrangementOf('readiness')
    );
    assert.deepEqual(headings(target), ['readiness:craftable', 'readiness:check']);
    const counts = [...target.querySelectorAll(':scope [data-crafting-group-count]')];
    assert.match(counts[1].textContent, /"craftable":0/);
  });

  it('offers four sorts and the groups, keeps the panel open while trying them', async () => {
    const arrangement = arrangementOf('auto');
    const target = await mountGrouped(SMALL, arrangement, {
      tagSystems: [{ id: 'system-1', name: 'Alchemy' }],
    });
    target.querySelector(':scope [data-crafting-arrange]').click();
    await settle();
    const sorts = [...document.querySelectorAll('[data-crafting-arrange-sort] input')];
    const groups = [...document.querySelectorAll('[data-crafting-arrange-group] input')];
    assert.equal(sorts.length, 4);
    assert.equal(groups.length, 4, 'Crafting system waits for a second system');
    sorts[2].click();
    groups[2].click();
    await settle();
    assert.deepEqual(arrangement.calls, [
      ['sort', 'favourites'],
      ['group', 'readiness'],
    ]);
    assert.ok(Boolean(document.querySelector('[data-crafting-arrange-panel]')), 'still open');
  });

  it('draws one ungrouped list for No groups, as the library always has', async () => {
    const target = await mountGrouped(SMALL, arrangementOf('none', [], 'craftable'));
    assert.equal(headings(target).length, 0);
    const list = target.querySelector(':scope [data-crafting-browser-list]');
    assert.equal(list.getAttribute('role'), 'list');
    assert.deepEqual(rowIds(target), ['a-craft', 'b-craft', 'c-almost', 'd-short', 'e-short']);
  });
});

describe('RecipeBrowser sorts and its panel', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  const ungrouped = (recipes, sort, extra = {}) =>
    mountGrouped(recipes, arrangementOf('none', [], sort), extra);
  const timed = (target, id) =>
    Boolean(target.querySelector(`:scope [data-recipe-id="${id}"] [data-recipe-time]`));

  it('ranks by how close under Craftable first, whatever the names say', async () => {
    const recipes = [
      named('a-short', SHORT),
      named('b-almost', ALMOST),
      named('c-craft', CRAFTABLE),
    ];
    const target = await ungrouped(recipes, 'craftable');
    assert.deepEqual(rowIds(target), ['c-craft', 'b-almost', 'a-short']);
  });

  it('puts the favourites first under Favourites first, A to Z within each', async () => {
    const recipes = [named('a', CRAFTABLE), named('b', CRAFTABLE), named('c', CRAFTABLE)];
    const target = await ungrouped(recipes, 'favourites', { favouriteIds: ['c', 'b'] });
    assert.deepEqual(rowIds(target), ['b', 'c', 'a']);
  });

  it('states the time under Shortest first, quickest first, and never on a teaser', async () => {
    const recipes = [
      named('a-long', { ...CRAFTABLE, durationMinutes: 60 }),
      named('b-quick', { ...CRAFTABLE, durationMinutes: 5 }),
      named('c-teaser', { ...TEASER, durationMinutes: 1 }),
    ];
    const target = await ungrouped(recipes, 'shortest');
    assert.deepEqual(rowIds(target), ['b-quick', 'a-long', 'c-teaser']);
    assert.deepEqual(
      ['b-quick', 'a-long', 'c-teaser'].map((id) => timed(target, id)),
      [true, true, false]
    );
  });

  it('states no time under A to Z', async () => {
    const target = await ungrouped([named('a', { ...CRAFTABLE, durationMinutes: 5 })], 'name');
    assert.equal(timed(target, 'a'), false);
  });

  const SYSTEMS = [
    { id: 'system-1', name: 'Alchemy' },
    { id: 'system-2', name: 'Smithing' },
  ];

  it('files a row by its category under a system heading, and a General row by nothing', async () => {
    const recipes = [
      named('a-general', CRAFTABLE),
      named('b-blade', {
        ...CRAFTABLE,
        systemId: 'system-2',
        systemName: 'Smithing',
        category: 'blades',
        categoryLabel: 'Blades',
      }),
    ];
    const target = await mountGrouped(recipes, arrangementOf('system'), { tagSystems: SYSTEMS });
    assert.deepEqual(headings(target), ['system:system-1', 'system:system-2']);
    const filing = (id) =>
      target.querySelector(`:scope [data-recipe-id="${id}"] [data-recipe-filed]`);
    assert.equal(filing('a-general').hidden, true, 'the heading is its filing');
    assert.equal(filing('b-blade').hidden, false);
    assert.match(filing('b-blade').textContent, /Blades/);
  });

  it('draws no lone system heading when the recipes shown come from one system', async () => {
    const arrangement = arrangementOf('system');
    const recipes = [named('a', CRAFTABLE), named('b', ALMOST)];
    const target = await mountGrouped(recipes, arrangement, { tagSystems: SYSTEMS });
    assert.equal(headings(target).length, 0);
    target.querySelector(':scope [data-crafting-arrange]').click();
    await settle();
    const groups = document.querySelectorAll('[data-crafting-arrange-group] input');
    assert.equal(groups.length, 5, 'the player still has two systems to group by');
  });

  it('returns focus to its button when Escape closes the panel', async () => {
    const target = await mountGrouped(SMALL, arrangementOf('auto'));
    target.querySelector(':scope [data-crafting-arrange]').click();
    await settle();
    const option = document.querySelector('[data-crafting-arrange-sort] input');
    press(option, 'Escape');
    await settle();
    assert.equal(Boolean(document.querySelector('[data-crafting-arrange-panel]')), false);
    assert.equal(
      document.activeElement?.hasAttribute?.('data-crafting-arrange') === true,
      true,
      'focus is back on the Sort and group button'
    );
  });
});
