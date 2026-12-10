/**
 * The component editor's Starting counters card, mounted over the real route model and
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
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const CARD = 'src/ui/svelte/apps/manager/component/IterativeStartingCountersCard.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const EDITS = 'src/ui/svelte/apps/manager/component/startRuleEdits.js';
/** The host's `text`: the localized string, as the editor hands it down. */
const text = (key) => game.i18n.localize(key);
let restoreI18n;
const RULES = 'FABRICATE.Admin.Manager.Component.StartRules';

const ORE = Object.freeze({ id: 'ore', name: 'Iron ore' });
const CAP = 6;
const GHOST = 'ghost';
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
  componentRules: [{ componentId: 'ore', rules: [rule('heatPerOre', { cap: CAP })] }],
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

const HEAT = LIBRARY.counters[0].label;
const QUALITY = LIBRARY.counters[1].label;
const oreOptions = (recipe) =>
  recipe.ingredientSets
    .flatMap((set) => set.ingredientGroups.flatMap((group) => group.options))
    .filter((entry) => entry.match.componentId === ORE.id);
const recipesUsing = (list) => list.filter((recipe) => oreOptions(recipe).length > 0).length;
const optionsUsing = (list) => list.flatMap(oreOptions);

let Card;
let createRoute;
let mounted = null;
let target = null;
let ctx = null;

function makeContext({ library = LIBRARY, resolutionMode = 'iterative', recipes = RECIPES } = {}) {
  const updates = [];
  const views = [];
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
    setView: (view) => {
      views.push(view);
    },
    services: () => services,
    text,
  });
  return { updates, views, live, route };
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
  mounted = mount(Card, {
    target,
    props: { iterative: ctx.route, component: ORE, text },
  });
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

describe('the component editor’s Starting counters card', () => {
  before(async () => {
    Card = await managerComponent(CARD);
    ({ createIterativeRouteModel: createRoute } = await managerModule(MODEL));
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(async () => {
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

  it('draws nothing in a system that does not resolve iteratively', async () => {
    await open({ resolutionMode: 'routedByCheck' });
    assert.ok(!$('[data-component-edit-section="starting-counters"]'), 'no card outside iterative');
    assert.equal(target.textContent.trim(), '');
  });

  it('draws the card, its info chip and note, and the stored rule', async () => {
    await open();
    const card = $('[data-component-edit-section="starting-counters"]');
    assert.ok(Boolean(card), 'the card is drawn in an iterative system');
    assert.ok(mentions(card.textContent, `${RULES}.Title`));
    assert.ok(
      mentions(
        card.querySelector('.fabricate-chip, .fab-chip, [class*="chip"]').textContent,
        `${RULES}.Iterative`
      )
    );
    assert.ok(mentions(card.textContent, `${RULES}.Note`));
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

  it('focuses the new rule’s amount once Add writes it', async () => {
    await open();
    await press('[data-start-rule-add]');
    const added = persistedRules().at(-1).id;
    const amount = $(`[data-start-rule="${added}"] [data-iterative-amount]`);
    assert.ok(Boolean(amount), 'the new rule draws an amount');
    assert.ok(document.activeElement === amount, 'focus lands on the new rule’s amount');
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

  it('floors a rule’s amount at 0 with a checkbox, writing the key only while it is set', async () => {
    await open();
    const floor = () => $(`${ROW} [data-start-rule-floor]`);
    assert.ok(Boolean(floor()), 'each rule offers Floor at 0');
    assert.equal(floor().checked, false);
    assert.ok(!('floorAtZero' in persistedRules()[0]), 'an unticked rule writes no key');
    await press(`${ROW} [data-start-rule-floor]`);
    assert.equal(persistedRules()[0].floorAtZero, true);
    assert.equal(floor().checked, true);
    await press(`${ROW} [data-start-rule-floor]`);
    assert.ok(!('floorAtZero' in persistedRules()[0]), 'unticking drops the key');
  });

  it('words the checkbox Floor at 0 under Add and Ceiling at 0 under Subtract', async () => {
    await open();
    const label = () => $(`${ROW} .manager-start-rule-floor-label`).textContent.trim();
    assert.equal(label(), localized('FABRICATE.Admin.Manager.Component.StartRules.Floor'));
    await pick(`${ROW} [data-start-rule-op="subtract"]`);
    assert.equal(label(), localized('FABRICATE.Admin.Manager.Component.StartRules.Ceiling'));
  });

  it('draws each rule as its own well, with the quiet ghost-danger cross and no reading', async () => {
    await open();
    const row = $(ROW);
    assert.ok(
      Boolean(
        row.querySelector('.fabricate-icon-button.is-ghost.is-danger[data-start-rule-remove]')
      )
    );
    assert.ok(
      !row.querySelector('[data-expr-input-reading]'),
      'no "=2" or "Resolves each attempt"'
    );
    await type(`${ROW} [data-iterative-amount]`, '1d6');
    assert.ok(!$(`${ROW} [data-expr-input-reading]`));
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
    const used = optionsUsing(RECIPES);
    const own = used.filter((entry) => !entry.startingCounterRules).length;
    assert.equal(value('recipes'), `${recipesUsing(RECIPES)} ${localized(`${RULES}.UsesRecipes`)}`);
    assert.equal(value('options'), `${used.length} ${localized(`${RULES}.UsesIngredients`)}`);
    assert.equal(value('component'), `${own} ${localized(`${RULES}.UsesOwn`)}`);
    assert.equal(value('override'), `${used.length - own} ${localized(`${RULES}.UsesOverride`)}`);
  });

  it('reads the recipes tile as a singular phrase for one recipe', async () => {
    await open({ recipes: [RECIPES[0]] });
    assert.equal(
      $('[data-start-rule-use="recipes"]').textContent.replaceAll(/\s+/g, ' ').trim(),
      `${recipesUsing([RECIPES[0]])} ${localized(`${RULES}.UsesRecipesOne`)}`
    );
  });

  it('says no recipe uses it when none names it', async () => {
    await open({ recipes: [RECIPES[2]] });
    assert.ok(Boolean($('[data-start-rule-uses-none]')));
    assert.ok(!$('[data-start-rule-uses]'));
  });

  it('marks a rule kept as authored and still writes the others and Add', async () => {
    const library = {
      ...LIBRARY,
      componentRules: [
        {
          componentId: 'ore',
          rules: [rule('heatPerOre'), rule('doubled', { op: 'multiply' })],
        },
      ],
    };
    await open({ library });
    assert.ok(
      Boolean($('[data-start-rule="doubled"] [data-issue-code="iterativeInvalidStartRule"]')),
      'the unreadable rule carries its own fault line'
    );
    assert.ok(!$(`${ROW} [data-issue-code="iterativeInvalidStartRule"]`), 'the good rule has none');
    await pick(`${ROW} [data-start-rule-op="subtract"]`);
    assert.equal(persistedRules()[0].op, 'subtract', 'editing the good rule persists');
    assert.equal(persistedRules()[1].op, 'multiply', 'the kept rule passes through unchanged');
    await press('[data-start-rule-add]');
    assert.equal(persistedRules().length, 3, 'Add persists beside the kept rule');
  });

  it('marks a rule whose counter the library no longer holds', async () => {
    const library = {
      ...LIBRARY,
      componentRules: [{ componentId: 'ore', rules: [rule('lost', { counterId: GHOST })] }],
    };
    await open({ library });
    const fault = $('[data-start-rule="lost"] [data-issue-code="iterativeUnknownCounter"]');
    assert.ok(Boolean(fault), 'the rule names its missing counter');
    assert.ok(
      fault.textContent.includes(
        rendered('FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownCounterNamed', {
          counter: GHOST,
        })
      )
    );
  });

  it('names the counter control by its value and each Remove by its place', async () => {
    const library = {
      ...LIBRARY,
      componentRules: [
        { componentId: 'ore', rules: [rule('heatPerOre'), rule('q', { counterId: 'quality' })] },
      ],
    };
    await open({ library });
    const trigger = $(`${ROW} [data-start-rule-counter]`);
    const named = trigger.getAttribute('aria-label') ?? '';
    assert.ok(
      named.startsWith(rendered(`${RULES}.CounterNamed`, { counter: HEAT })),
      `the counter control reads its value: ${named}`
    );
    assert.equal(
      $('[data-start-rule="q"] [data-start-rule-remove]').getAttribute('aria-label'),
      rendered(`${RULES}.RemoveNamed`, { n: 2, counter: QUALITY })
    );
    const labels = [...$('[data-start-rule="q"]').querySelectorAll('[aria-label]')].map((node) =>
      node.getAttribute('aria-label')
    );
    for (const key of ['OpNamed', 'AmountNamed', 'PerNamed', 'LimitNamed']) {
      assert.ok(
        labels.includes(rendered(`${RULES}.${key}`, { counter: QUALITY })),
        `the ${key} control names its counter`
      );
    }
  });

  it('hands focus to the next Remove, then the previous one, then Add', async () => {
    const library = {
      ...LIBRARY,
      componentRules: [
        {
          componentId: 'ore',
          rules: [rule('a'), rule('b', { counterId: 'quality' }), rule('c')],
        },
      ],
    };
    await open({ library });
    await press('[data-start-rule="a"] [data-start-rule-remove]');
    assert.ok(document.activeElement === $('[data-start-rule="b"] [data-start-rule-remove]'));
    await press('[data-start-rule="c"] [data-start-rule-remove]');
    assert.ok(document.activeElement === $('[data-start-rule="b"] [data-start-rule-remove]'));
    await press('[data-start-rule="b"] [data-start-rule-remove]');
    assert.ok(document.activeElement === $('[data-start-rule-add]'), 'the last falls back to Add');
  });

  it('offers Clear, and nothing else, for a rule list kept as something other than a list', async () => {
    const library = { ...LIBRARY, componentRules: [{ componentId: 'ore', rules: 'kept' }] };
    await open({ library });
    const notice = $('[data-start-rules-unreadable] .fab-notice.is-danger');
    assert.ok(Boolean(notice), 'a danger notice states the list cannot be read');
    assert.ok(!$('[data-start-rules-empty]'), 'no empty state');
    assert.ok(!$('[data-start-rule-add]'), 'no Add');
    await press('[data-start-rules-unreadable] .fab-notice-button');
    assert.equal(persistedRules(), undefined, 'Clear writes an empty list, dropping the entry');
    assert.ok(Boolean($('[data-start-rules-empty]')));
    assert.ok(document.activeElement === $('[data-start-rule-add]'), 'focus moves to Add');
  });

  it('says the system has no counters yet and opens Counters', async () => {
    const library = { ...LIBRARY, counters: [], componentRules: [] };
    const context = await open({ library });
    const empty = $('[data-start-rules-no-counters]');
    assert.ok(Boolean(empty), 'the no-counters state is drawn');
    assert.ok(mentions(empty.textContent, `${RULES}.NoCounters`));
    await press('[data-start-rules-open-counters]');
    assert.deepEqual(context.views, ['iterative-counters']);
  });

  it('parenthesises a signed amount in a summary clause and marks a blank one', async () => {
    const { startRuleClause: clause } = await managerModule(EDITS);
    const counters = [{ id: 'heat', label: HEAT }];
    const each = (amount) => rendered(`${RULES}.ClauseEach`, { counter: HEAT, amount });
    assert.equal(clause(rule('a', { amount: '-1' }), counters, text), each('+(-1)'));
    assert.equal(clause(rule('a', { amount: '' }), counters, text), each('+?'));
    assert.equal(clause(rule('a', { op: 'subtract' }), counters, text), each('−2'));
    assert.equal(
      clause(rule('a', { per: 'once' }), counters, text),
      rendered(`${RULES}.ClauseOnce`, { counter: HEAT, amount: '+2' })
    );
    assert.equal(
      clause(rule('a', { cap: CAP }), counters, text),
      rendered(`${RULES}.ClauseEachCapped`, { counter: HEAT, amount: '+2', cap: CAP })
    );
  });
});
