/**
 * The five Sessions library cards, mounted through `SessionsView` over the real route
 * model: the focus and open row on add, the delete announcement and the focus after a delete, the
 * live region that outlives the list, and the seven hook attributes each card carries.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/SessionsView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const text = (key) => game.i18n.localize(key);
const ITERATIVE = 'FABRICATE.Admin.Manager.Iterative';
/** The announcement a card speaks once `name` is deleted. */
const deleted = (card, name) => rendered(card.deleted, { name });
const DISCLOSURE = '[data-sortable-disclosure]';
const REMOVE = '[data-sortable-remove]';
const OPEN_BODY = '.fabricate-sortable-list-body:not([hidden])';
const REFUSAL = 'refused';

const effect = (id, description) => ({
  id,
  description,
  when: { combine: 'all' },
  target: { kind: 'counter', counterId: 'heat' },
  op: 'subtract',
  amount: '1',
});
const adjustment = (id, name) => ({
  id,
  name,
  op: 'add',
  target: 'cost',
  counterId: null,
  from: { kind: 'all' },
  amount: '1',
  when: { combine: 'all', rules: [] },
});
const circumstance = (id, label) => ({
  id,
  label,
  tint: null,
  range: null,
  next: null,
  checkBonus: 0,
});
const LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
  actions: [],
  sessionSupply: { mode: 'none' },
  statuses: [
    { id: 'roaring', label: 'Roaring', maxStacks: 1 },
    { id: 'soaked', label: 'Soaked', maxStacks: 1 },
    { id: 'chilled', label: 'Chilled', maxStacks: 1 },
  ],
  everySession: [effect('cool', 'Cool'), effect('vent', 'Vent'), effect('settle', 'Settle')],
  actionAdjustments: [
    adjustment('halve', 'Halve'),
    adjustment('bonus', 'Bonus'),
    adjustment('tax', 'Tax'),
  ],
  recipeValues: [
    { id: 'quality', label: 'Quality', defaultValue: 2 },
    { id: 'purity', label: 'Purity', defaultValue: 1 },
    { id: 'weight', label: 'Weight', defaultValue: 3 },
  ],
  circumstances: {
    enabled: true,
    startId: 'normal',
    roll: '1d100',
    list: [
      circumstance('normal', 'Normal'),
      circumstance('good', 'Good'),
      circumstance('poor', 'Poor'),
    ],
  },
});

/** One card: its root, its hooks, its handle, and what an add does. */
const CARDS = [
  {
    title: 'Statuses',
    deleted: `${ITERATIVE}.StatusDeleted`,
    root: '[data-iterative-statuses-card]',
    hooks: {
      list: 'data-iterative-status-list',
      row: 'data-iterative-status',
      remove: 'data-iterative-status-delete',
      adder: 'data-iterative-add-status',
      empty: 'data-iterative-status-list-empty',
      status: 'data-iterative-statuses-status',
      name: 'data-iterative-status-name',
    },
    handle: REMOVE,
    opens: false,
    ids: ['roaring', 'soaked', 'chilled'],
    names: ['Roaring', 'Soaked', 'Chilled'],
  },
  {
    title: 'Every session',
    deleted: `${ITERATIVE}.EverySession.Deleted`,
    root: '[data-iterative-every-session-card]',
    hooks: {
      list: 'data-iterative-every-session-list',
      row: 'data-iterative-every-session',
      remove: 'data-iterative-every-session-remove',
      adder: 'data-iterative-add-every-session',
      empty: 'data-iterative-every-session-empty',
      status: 'data-iterative-every-session-status',
      name: null,
    },
    handle: REMOVE,
    opens: false,
    ids: ['cool', 'vent', 'settle'],
    names: ['Cool', 'Vent', 'Settle'],
  },
  {
    title: 'Adjustments',
    deleted: `${ITERATIVE}.Adjustments.Deleted`,
    root: '[data-iterative-adjustments-card]',
    hooks: {
      list: 'data-iterative-adjustment-list',
      row: 'data-iterative-adjustment',
      remove: 'data-iterative-adjustment-remove',
      adder: 'data-iterative-add-adjustment',
      empty: 'data-iterative-adjustments-empty',
      status: 'data-iterative-adjustments-status',
      name: 'data-iterative-adjustment-name',
    },
    handle: REMOVE,
    opens: false,
    ids: ['halve', 'bonus', 'tax'],
    names: ['Halve', 'Bonus', 'Tax'],
  },
  {
    title: 'Recipe values',
    deleted: `${ITERATIVE}.RecipeValues.Deleted`,
    root: '[data-iterative-recipe-values-card]',
    hooks: {
      list: 'data-iterative-recipe-value-list',
      row: 'data-iterative-recipe-value',
      remove: 'data-iterative-recipe-value-remove',
      adder: 'data-iterative-add-recipe-value',
      empty: 'data-iterative-recipe-values-empty',
      status: 'data-iterative-recipe-values-status',
      name: 'data-iterative-recipe-value-name',
    },
    handle: REMOVE,
    opens: false,
    ids: ['quality', 'purity', 'weight'],
    names: ['Quality', 'Purity', 'Weight'],
  },
  {
    title: 'Circumstances',
    deleted: `${ITERATIVE}.Circumstances.Deleted`,
    root: '[data-iterative-circumstances]',
    hooks: {
      list: 'data-iterative-circumstance-list',
      row: 'data-iterative-circumstance-row',
      remove: 'data-iterative-circumstance-delete',
      adder: 'data-iterative-add-circumstance',
      // the off state stands in for the empty state (deviation 1)
      empty: 'data-iterative-circumstances-off',
      status: 'data-iterative-circumstances-status',
      name: 'data-iterative-circumstance-name',
    },
    handle: REMOVE,
    opens: false,
    ids: ['normal', 'good', 'poor'],
    names: ['Normal', 'Good', 'Poor'],
  },
];

let View;
let createRoute;
let mounted = null;
let target = null;
let ctx = null;
let errors = [];

function makeContext(library) {
  const calls = { updates: [] };
  const state = { fail: false };
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'ironworks',
        name: 'Ironworks',
        resolutionMode: 'iterative',
        ...iterativeLibraryEntry(structuredClone(library)),
      },
    ],
  ]);
  const services = {
    notify: { error: () => {} },
    getRecipeManager: () => ({ getRecipes: () => [] }),
    getWorldTime: () => 0,
    getSessionSupplyRoster: () => [],
    confirmDialog: async (options) => options.yes.callback(),
    getCraftingSystemManager: () => ({
      getSystem: () => live.get('system'),
      updateSystem: async (id, patch) => {
        if (state.fail) throw new Error('refused');
        calls.updates.push([id, structuredClone(patch)]);
        live.set('system', { ...live.get('system'), ...iterativeLibraryEntry(patch.iterative) });
      },
    }),
  };
  const section = createIterativeLibrarySection({
    services,
    selectedSystemId: writable('ironworks'),
    refresh: async () => {},
    confirmDiscardDirty: async () => 'discard',
  });
  const route = createRoute({
    store: () => ({ iterative: section }),
    selectedSystem: () => live.get('system'),
    currentView: () => 'iterative-sessions',
    viewState: () => ({}),
    setView: () => {},
    services: () => services,
    text,
  });
  return { calls, state, live, route };
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

async function open(library = LIBRARY) {
  ctx = makeContext(library);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, { target, props: { route: ctx.route, text } });
  await settle();
}

const $ = (selector) => target.querySelector(selector);
async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}

/** The helpers one card's cases read through. */
function over(card) {
  const { hooks } = card;
  const root = () => $(card.root);
  const within = (selector) => root().querySelector(selector);
  const rowIds = () =>
    [...root().querySelectorAll(`[${hooks.row}]`)].map((row) => row.getAttribute(hooks.row));
  const handleOf = (id) => within(`[${hooks.row}="${id}"] ${card.handle}`);
  return {
    root,
    within,
    rowIds,
    handleOf,
    region: () => within(`[${hooks.status}]`),
    adder: () => within(`[${hooks.adder}]`),
    remove: (id) => press(`${card.root} [${hooks.remove}="${id}"]`),
    add: () => press(`${card.root} [${hooks.adder}]`),
    openBodies: () => root().querySelectorAll(OPEN_BODY).length,
    async addedId(before) {
      await over(card).add();
      return rowIds().find((id) => !before.includes(id));
    },
    async deleteAll() {
      for (const id of card.ids) {
        await press(`${card.root} [${hooks.remove}="${id}"]`);
      }
    },
  };
}

describe('the Sessions library cards', () => {
  let restoreI18n;
  before(async () => {
    View = await managerComponent(VIEW);
    ({ createIterativeRouteModel: createRoute } = await managerModule(MODEL));
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  beforeEach(() => {
    errors = [];
    mock.method(console, 'error', (...args) => {
      errors.push(args);
    });
  });

  afterEach(async () => {
    mock.restoreAll();
    const unexpected = errors.filter(
      (args) =>
        !(ctx?.state.fail && args.some((arg) => String(arg?.message ?? arg).includes(REFUSAL)))
    );
    errors = [];
    assert.deepEqual(unexpected, [], 'no unexpected console.error');
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settle();
  });

  after(() => {
    restoreI18n();
    disposeManagerSuite();
  });

  for (const card of CARDS) {
    const { hooks } = card;
    describe(card.title, () => {
      it('carries its seven hook attributes', async () => {
        await open();
        const read = over(card);
        assert.ok(Boolean(read.within(`[${hooks.list}]`)), 'the list hook');
        assert.deepEqual(read.rowIds(), card.ids, 'a row hook per entry, in order');
        for (const id of card.ids) {
          assert.ok(Boolean(read.within(`[${hooks.remove}="${id}"]`)), `the remove hook of ${id}`);
        }
        assert.ok(Boolean(read.adder()), 'the adder hook');
        assert.ok(!read.within(`[${hooks.empty}]`), 'no empty hook while the card has rows');
        const region = read.region();
        assert.equal(region.getAttribute('aria-live'), 'polite', 'the live region');
        assert.ok(region.classList.contains('visually-hidden'));
        const added = await read.addedId(card.ids);
        if (hooks.name) {
          assert.ok(Boolean(read.within(`[${hooks.name}="${added}"]`)), 'the name hook');
        }
        await read.deleteAll();
        await read.remove(added);
        if (card.title === 'Circumstances') {
          await press('[data-iterative-circumstances-switch]');
        }
        assert.ok(Boolean(read.within(`[${hooks.empty}]`)), 'the empty hook');
      });

      it('draws the list, then the live region, with the adder as the list’s footer', async () => {
        await open();
        const read = over(card);
        const list = read.within(`[${hooks.list}]`);
        const region = read.region();
        assert.ok(
          list.compareDocumentPosition(region) & 4,
          'the live region follows the list in the DOM'
        );
        assert.ok(
          list.compareDocumentPosition(read.adder()) & 16,
          'the adder is the list’s own footer'
        );
      });

      it('reorders a row down, and offers a grip on every row', async () => {
        await open();
        const read = over(card);
        const [first, second, third] = card.ids;
        for (const id of card.ids) {
          assert.ok(
            Boolean(read.within(`[${hooks.row}="${id}"] [data-sortable-grip]`)),
            `a grip on ${id}`
          );
        }
        await press(`${card.root} [${hooks.row}="${first}"] [data-sortable-move="down"]`);
        assert.deepEqual(read.rowIds(), [second, first, third]);
      });

      it('focuses and selects the added name, and opens the row where rows open', async () => {
        await open();
        const read = over(card);
        const before = document.activeElement;
        const id = await read.addedId(card.ids);
        assert.ok(Boolean(id), 'a row was added');
        if (!hooks.name) {
          assert.ok(document.activeElement === before, 'no focus moves');
          return;
        }
        const input = read.within(`[${hooks.name}="${id}"]`);
        assert.ok(document.activeElement === input, 'the new name has focus');
        assert.equal(input.selectionStart, 0);
        assert.equal(input.selectionEnd, input.value.length);
        if (card.handle === DISCLOSURE) {
          assert.ok(
            Boolean(read.within(`[${hooks.row}="${id}"] ${OPEN_BODY}`)),
            'the new row opens'
          );
        }
      });

      it('moves no focus and opens nothing when the add is refused', async () => {
        await open();
        const read = over(card);
        read.adder().focus();
        ctx.state.fail = true;
        await read.add();
        assert.deepEqual(read.rowIds(), card.ids, 'nothing was added');
        assert.ok(document.activeElement === read.adder(), 'focus stays on Add');
        if (card.handle === DISCLOSURE) assert.equal(read.openBodies(), 0, 'no row opened');
      });

      it('adds from the empty state', async () => {
        await open();
        const read = over(card);
        await read.deleteAll();
        assert.deepEqual(read.rowIds(), []);
        const id = await read.addedId([]);
        assert.ok(Boolean(id), 'a row was added');
        if (hooks.name) {
          assert.ok(document.activeElement === read.within(`[${hooks.name}="${id}"]`));
        }
      });

      it('announces each delete and hands focus to the next handle, the previous, then Add', async () => {
        await open();
        const read = over(card);
        const [first, second, third] = card.ids;
        const [firstName, secondName, thirdName] = card.names;
        await read.remove(second);
        assert.equal(read.region().textContent.trim(), deleted(card, secondName));
        assert.ok(document.activeElement === read.handleOf(third), 'the next row’s handle');
        await read.remove(third);
        assert.equal(read.region().textContent.trim(), deleted(card, thirdName));
        assert.ok(document.activeElement === read.handleOf(first), 'the previous row’s handle');
        await read.remove(first);
        assert.equal(read.region().textContent.trim(), deleted(card, firstName));
        assert.ok(document.activeElement === read.adder(), 'the adder once none is left');
      });

      it('uses the card’s own handle: disclosure where rows open, remove otherwise', async () => {
        await open();
        const read = over(card);
        await read.remove(card.ids[0]);
        const focused = document.activeElement;
        assert.ok(focused.matches(card.handle), `focus is on ${card.handle}`);
        assert.ok(
          !focused.matches(card.handle === DISCLOSURE ? REMOVE : DISCLOSURE),
          'and not on the other handle'
        );
      });

      it('keeps one live region, with its text, once the last row goes', async () => {
        await open();
        const read = over(card);
        const region = read.region();
        await read.deleteAll();
        assert.ok(read.region() === region, 'the same node outlives the list');
        assert.equal(region.getAttribute('aria-live'), 'polite');
        assert.equal(region.textContent.trim(), deleted(card, card.names.at(-1)));
      });

      it('clears the announcement before it speaks the next', async () => {
        await open();
        const read = over(card);
        const region = read.region();
        const history = [];
        const watch = new MutationObserver(() => {
          history.push(region.textContent.trim());
        });
        watch.observe(region, { childList: true, characterData: true, subtree: true });
        await read.remove(card.ids[0]);
        await read.remove(card.ids[1]);
        watch.disconnect();
        assert.deepEqual(
          history.filter((entry, index) => entry !== history[index - 1]),
          [deleted(card, card.names[0]), '', deleted(card, card.names[1])],
          'each announcement follows a cleared region'
        );
      });

      it('changes neither the announcement nor focus when the delete is refused', async () => {
        await open();
        const read = over(card);
        const handle = read.handleOf(card.ids[1]);
        handle.focus();
        ctx.state.fail = true;
        await read.remove(card.ids[1]);
        assert.deepEqual(read.rowIds(), card.ids, 'the row is kept');
        assert.equal(read.region().textContent.trim(), '', 'nothing is announced');
        assert.ok(document.activeElement === handle, 'focus stays where it was');
      });
    });
  }

  describe('Every session', () => {
    it('is offered no adder to press while the system has no counters', async () => {
      await open({ ...LIBRARY, counters: [], everySession: [] });
      assert.ok($('[data-iterative-add-every-session]').disabled, 'Add is off');
      assert.ok(Boolean($('[data-iterative-every-session-empty]')), 'the empty state shows');
    });
  });

  describe('Circumstances', () => {
    it('keeps its live region and text through the off state', async () => {
      await open();
      const read = over(CARDS[4]);
      const region = read.region();
      await read.remove('poor');
      assert.equal(region.textContent.trim(), deleted(CARDS[4], CARDS[4].names[2]));
      await press('[data-iterative-circumstances-switch]');
      assert.ok(!$('[data-iterative-circumstance-list]'), 'the list is gone while off');
      assert.ok(Boolean($('[data-iterative-circumstances-off]')), 'the off state stands in');
      assert.ok(read.region() === region, 'the same live region node');
      assert.equal(region.getAttribute('aria-live'), 'polite');
      assert.equal(region.textContent.trim(), deleted(CARDS[4], CARDS[4].names[2]));
    });

    it('keeps its live region after the last row, then with circumstances off', async () => {
      await open();
      const read = over(CARDS[4]);
      const region = read.region();
      await read.deleteAll();
      await press('[data-iterative-circumstances-switch]');
      assert.ok(read.region() === region, 'the same live region node');
      assert.equal(region.textContent.trim(), deleted(CARDS[4], CARDS[4].names[2]));
    });
  });
});
