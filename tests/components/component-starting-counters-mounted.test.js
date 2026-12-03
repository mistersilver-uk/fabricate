/**
 * The component editor's Starting counters card (issue 3088), mounted over the real route model and
 * library section: each control writes the library at once, the cap is offered only per unit, the
 * four "Where it is used" tiles count the system's recipes, and nothing is drawn outside an
 * iterative system.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { chooseSelectOption } from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const CARD = 'src/ui/svelte/apps/manager/component/IterativeStartingCountersCard.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const text = (_key, fallback) => fallback;

const ORE = Object.freeze({ id: 'ore', name: 'Iron ore' });
const rule = (id, extra = {}) => ({
  id,
  counterId: 'heat',
  op: 'add',
  amount: '2',
  per: 'unit',
  ...extra,
});
const LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [
    { id: 'heat', label: 'Heat', limit: 'none' },
    { id: 'quality', label: 'Quality', limit: 'none' },
  ],
  actions: [],
  componentRules: [{ componentId: 'ore', rules: [rule('heatPerOre', { cap: 6 })] }],
});
const option = (componentId, extra = {}) => ({
  quantity: 1,
  match: { type: 'component', componentId },
  ...extra,
});
const recipeNaming = (id, options) => ({
  id,
  name: id,
  ingredientSets: [{ id: `${id}-set`, ingredientGroups: [{ id: `${id}-g`, options }] }],
});
// Two recipes name the ore three times, once with its own override; a third names something else.
const RECIPES = Object.freeze([
  recipeNaming('sword', [option('ore'), option('ore', { startingCounterRules: [] })]),
  recipeNaming('nail', [option('ore')]),
  recipeNaming('rope', [option('hemp')]),
]);

let Card;
let createRoute;
let mounted = null;
let target = null;
let ctx = null;

function makeContext({ library = LIBRARY, resolutionMode = 'iterative', recipes = RECIPES } = {}) {
  const updates = [];
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'ironworks',
        name: 'Ironworks',
        resolutionMode,
        ...iterativeLibraryEntry(structuredClone(library)),
      },
    ],
  ]);
  const services = {
    notify: { error: () => {} },
    getRecipeManager: () => ({ getRecipes: () => recipes }),
    getCraftingSystemManager: () => ({
      getSystem: () => live.get('system'),
      updateSystem: async (id, patch) => {
        updates.push([id, structuredClone(patch)]);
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
    currentView: () => 'component-edit',
    viewState: () => ({}),
    setView: () => {},
    services: () => services,
    text,
  });
  return { updates, live, route };
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

async function open(options = {}) {
  ctx = makeContext(options);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(Card, { target, props: { iterative: ctx.route, component: ORE, text } });
  await settle();
  return ctx;
}

const $ = (selector) => target.querySelector(selector);
const $$ = (selector) => [...target.querySelectorAll(selector)];
const persistedRules = () =>
  ctx.live.get('system').iterative.componentRules?.find((entry) => entry.componentId === 'ore')
    ?.rules;
const ROW = '[data-start-rule="heatPerOre"]';

async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}
async function pick(selector) {
  const input = $(`${selector} input`);
  assert.ok(Boolean(input), `${selector} is not on the page`);
  input.checked = true;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}
async function type(selector, value) {
  const input = $(selector);
  assert.ok(Boolean(input), `${selector} is not on the page`);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

describe('the component editor’s Starting counters card (issue 3088)', () => {
  before(async () => {
    Card = await managerComponent(CARD);
    ({ createIterativeRouteModel: createRoute } = await managerModule(MODEL));
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settle();
  });

  after(disposeManagerSuite);

  it('draws nothing in a system that does not resolve iteratively', async () => {
    await open({ resolutionMode: 'routedByCheck' });
    assert.ok(!$('[data-component-edit-section="starting-counters"]'), 'no card outside iterative');
    assert.equal(target.textContent.trim(), '');
  });

  it('draws the card, its info chip and note, and the stored rule', async () => {
    await open();
    const card = $('[data-component-edit-section="starting-counters"]');
    assert.ok(Boolean(card), 'the card is drawn in an iterative system');
    assert.ok(card.textContent.includes('Starting counters'));
    assert.ok(
      card
        .querySelector('.fabricate-chip, .fab-chip, [class*="chip"]')
        .textContent.includes('Iterative')
    );
    assert.ok(card.textContent.includes('Changes save at once.'));
    assert.equal($$('[data-start-rule]').length, 1);
    assert.ok(Boolean($(`${ROW} [data-start-rule-cap]`)), 'the stored cap is drawn under Per unit');
  });

  it('adds a rule on the first counter and writes it at once', async () => {
    await open();
    await press('[data-start-rule-add]');
    assert.equal(ctx.updates.length, 1, 'Add writes the library immediately');
    const added = persistedRules().at(-1);
    assert.deepEqual(
      { counterId: added.counterId, op: added.op, amount: added.amount, per: added.per },
      { counterId: 'heat', op: 'add', amount: '1', per: 'unit' }
    );
    assert.equal($$('[data-start-rule]').length, 2);
  });

  it('writes the counter, the change and the amount, and marks an amount that does not parse', async () => {
    await open();
    chooseSelectOption(target, `${ROW} [data-start-rule-counter]`, 'quality');
    await settle();
    assert.equal(persistedRules()[0].counterId, 'quality');
    await pick(`${ROW} [data-start-rule-op="subtract"]`);
    assert.equal(persistedRules()[0].op, 'subtract');
    await type(`${ROW} [data-iterative-amount]`, '2 +');
    assert.equal(persistedRules()[0].amount, '2 +');
    assert.ok(
      Boolean($(`${ROW} .manager-iterative-fault[data-issue-code="iterativeInvalidExpression"]`)),
      'an amount that does not parse carries its fault line'
    );
  });

  it('offers the cap only per unit, and choosing Once drops a stored cap', async () => {
    await open();
    assert.ok(Boolean($(`${ROW} [data-start-rule-limit]`)), 'Per unit offers No limit / Up to');
    await pick(`${ROW} [data-start-rule-per="once"]`);
    assert.equal(persistedRules()[0].per, 'once');
    assert.ok(!('cap' in persistedRules()[0]), 'Once keeps no cap');
    assert.ok(!$(`${ROW} [data-start-rule-limit]`), 'no limit control under Once');
    assert.ok(!$(`${ROW} [data-start-rule-cap]`), 'no cap control under Once');
  });

  it('sets No limit and Up to with a cap in total', async () => {
    await open();
    await pick(`${ROW} [data-start-rule-limit="none"]`);
    assert.ok(!('cap' in persistedRules()[0]), 'No limit drops the cap');
    assert.ok(!$(`${ROW} [data-start-rule-cap]`));
    await pick(`${ROW} [data-start-rule-limit="capped"]`);
    assert.equal(persistedRules()[0].cap, 2, 'Up to starts at the amount');
    await type(`${ROW} [data-start-rule-cap]`, '5');
    $(`${ROW} [data-start-rule-cap]`).dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    assert.equal(persistedRules()[0].cap, 5);
  });

  it('removes the last rule, dropping the component’s entry, and shows the empty state', async () => {
    await open();
    await press(`${ROW} [data-start-rule-remove]`);
    assert.equal(persistedRules(), undefined, 'an empty list leaves no componentRules entry');
    assert.ok(Boolean($('[data-start-rules-empty]')), 'the empty state is drawn');
  });

  it('counts where the system’s recipes use the component in four stat tiles', async () => {
    await open();
    const tiles = $$('[data-start-rule-uses] .fab-stat-box');
    assert.equal(tiles.length, 4);
    const value = (id) =>
      $(`[data-start-rule-use="${id}"]`).textContent.replaceAll(/\s+/g, ' ').trim();
    assert.match(value('recipes'), /^2\b/);
    assert.match(value('options'), /^3\b/);
    assert.match(value('component'), /^2\b/);
    assert.match(value('override'), /^1\b/);
  });

  it('says no recipe uses it when none names it', async () => {
    await open({ recipes: [RECIPES[2]] });
    assert.ok(Boolean($('[data-start-rule-uses-none]')));
    assert.ok(!$('[data-start-rule-uses]'));
  });
});
