/**
 * The Sessions screen's status Adjustments, mounted over the real route model and library section:
 * every control writes as it changes, the grouped "from" popover, the While rules and their empty
 * line, the readiness marks, the amount tokens, and each View Lab case over its lab state.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import { VIEW_LAB_CASES } from '../../scripts/lib/viewLabCases.js';
import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { craftingAction as action } from '../helpers/iterativeAttemptFixtures.js';
import {
  BARE,
  LIBRARY,
  TIE,
  adjustment,
  counter,
} from '../helpers/iterativeSessionsModifiersFixtures.js';
import {
  installKeyedI18n,
  localized,
  localizedIn,
  mentions,
  rendered,
} from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';
import { LAB_CIRCUMSTANCE_STATES } from '../view-lab/world/labIterativeCircumstances.js';
import { LAB_MODIFIER_STATES } from '../view-lab/world/labIterativeModifiers.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/SessionsView.svelte';
const FIELD = 'src/ui/svelte/apps/manager/iterative/ActionExpressionField.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const text = (key) => game.i18n.localize(key);
const ITERATIVE = 'FABRICATE.Admin.Manager.Iterative';
const ADJUSTMENTS = `${ITERATIVE}.Adjustments`;
const STATUSES = `${ITERATIVE}.Statuses`;
const SENTENCE = `${ADJUSTMENTS}.Sentence`;

/** An Adjustment's sentence: its effect clause, then its While clause when it has one. */
const sentenceOf = (effect, whileClause) =>
  rendered(`${SENTENCE}.Frame`, {
    effect: [effect, whileClause && localized(`${SENTENCE}.Join`) + whileClause]
      .filter(Boolean)
      .join(''),
  });

const [HEAT, INTEGRITY] = LIBRARY.counters;
const [STOKE, PLANISH] = LIBRARY.actions;
const [HALVE, BONUS] = LIBRARY.actionAdjustments;
const HALVE_SENTENCE = sentenceOf(
  rendered(`${SENTENCE}.Multiply`, {
    amount: HALVE.amount,
    counter: HEAT.label,
    from: rendered(`${SENTENCE}.FromCategory`, { category: STOKE.categories[0] }),
    target: localized(`${SENTENCE}.TargetCost`),
  }),
  localized(`${SENTENCE}.WhileOne`)
);
const bonusEffect = (counter, from) =>
  rendered(`${SENTENCE}.Add`, {
    amount: '1',
    counter,
    from,
    target: localized(`${SENTENCE}.TargetCost`),
  });

let View;
let Field;
let createRoute;
let mounted = null;
let target = null;
let ctx = null;

function makeContext({ library = LIBRARY, confirmed = true } = {}) {
  const calls = { updates: [], dialogs: [] };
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
    confirmDialog: async (options) => {
      calls.dialogs.push(options);
      return confirmed ? options.yes.callback() : options.no.callback();
    },
    getCraftingSystemManager: () => ({
      getSystem: () => live.get('system'),
      updateSystem: async (id, patch) => {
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
  return { calls, live, route };
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

function host() {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  return target;
}

async function open({ localize = text, ...options } = {}) {
  ctx = makeContext(options);
  mounted = mount(View, { target: host(), props: { route: ctx.route, text: localize } });
  await settle();
  return ctx;
}

const $ = (selector) => target.querySelector(selector);
const $$ = (selector) => [...target.querySelectorAll(selector)];
const persisted = () => ctx.live.get('system').iterative;
const lastLibrary = () => ctx.calls.updates.at(-1)[1].iterative;
const MODIFIER = (id) => `[data-iterative-adjustment="${id}"]`;
const rowIds = (attribute) => $$(`[${attribute}]`).map((row) => row.getAttribute(attribute));

async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}
async function change(selector, value) {
  const input = $(selector);
  assert.ok(Boolean(input), `${selector} is not on the page`);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}
async function choose(selector, value) {
  chooseSelectOption(target, selector, value);
  await settle();
}

describe('the Sessions screen: Modifiers', () => {
  let restoreI18n;
  before(async () => {
    View = await managerComponent(VIEW);
    Field = await managerComponent(FIELD);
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

  it('draws Statuses last, with the Modifiers inside them, and counts the Modifiers', async () => {
    await open();
    const order = $$('[data-iterative-sessions] > *').map((card) =>
      card.getAttributeNames().find((name) => name.endsWith('-card'))
    );
    assert.deepEqual(order.slice(-1), ['data-iterative-statuses-card']);
    assert.ok(!$('[data-iterative-adjustments-card]'), 'adjustments have no card of their own');
    assert.equal(ctx.route.navCounts.sessionsCount, 3, 'a status and two Modifiers');
  });

  it('draws the adjustments under their status with their own heading, and draws no Save', async () => {
    await open();
    const section = $('[data-iterative-status-adjustments="roaring"]');
    assert.ok(mentions(section.textContent, `${STATUSES}.Adjustments`), 'the heading');
    const keys = localizedIn(section.textContent).map(({ key }) => key);
    assert.ok(
      keys.every((key) => key.startsWith(`${ITERATIVE}.`)),
      'the section draws only Iterative copy'
    );
    assert.ok(
      keys.every((key) => !/Modifier|ActionAdjustment/.test(key)),
      keys.join(',')
    );
    const buttons = [...section.querySelectorAll('button')].map((button) =>
      button.textContent.trim()
    );
    assert.ok(buttons.length > 0, 'the section draws its buttons');
    for (const key of ['Save', 'Discard']) {
      assert.ok(
        buttons.every((label) => !mentions(label, `${ITERATIVE}.Sessions.${key}`)),
        buttons.join(', ')
      );
    }
  });

  it('draws every Modifier row open, with no disclosure', async () => {
    await open();
    assert.deepEqual(rowIds('data-iterative-adjustment'), ['halve', 'bonus']);
    assert.equal($$('[data-iterative-adjustment] [data-sortable-disclosure]').length, 0);
    assert.equal($$('[data-iterative-adjustment] .fabricate-sortable-list-body[hidden]').length, 0);
    assert.ok(
      Boolean($(`${MODIFIER('bonus')} [data-iterative-adjustment-effect]`)),
      'the body shows'
    );
    assert.ok(!$(`${MODIFIER('bonus')} [data-iterative-adjustment-name]`), 'and has no name');
  });

  it('states each Modifier as a sentence', async () => {
    await open();
    assert.equal($(`${MODIFIER('halve')} [data-rule-sentence]`).textContent, HALVE_SENTENCE);
    assert.equal(
      $(`${MODIFIER('bonus')} [data-rule-sentence]`).textContent,
      sentenceOf(
        rendered(`${SENTENCE}.Add`, {
          amount: BONUS.amount,
          counter: INTEGRITY.label,
          from: rendered(`${SENTENCE}.FromAction`, { action: PLANISH.label }),
          target: localized(`${SENTENCE}.TargetIncrease`),
        }),
        ''
      )
    );
  });

  it('names "all" on the controls and in the summary by key, and counts its rules', async () => {
    const library = structuredClone(LIBRARY);
    library.actionAdjustments[1] = adjustment('bonus', 'Bonus', {
      when: {
        combine: 'all',
        rules: [
          { source: 'counter', counterId: 'heat', op: '>=', value: 1 },
          { source: 'counter', counterId: 'heat', op: '<=', value: 9 },
        ],
      },
    });
    await open({ library });
    const effect = bonusEffect(
      localized(`${SENTENCE}.AllCounters`),
      localized(`${SENTENCE}.FromAll`)
    );
    assert.equal(
      $(`${MODIFIER('bonus')} [data-rule-sentence]`).textContent,
      sentenceOf(effect, rendered(`${SENTENCE}.WhileAll`, { count: 2 }))
    );
    const from = $(`${MODIFIER('bonus')} [data-iterative-adjustment-from]`);
    assert.ok(mentions(from.textContent, `${ADJUSTMENTS}.FromAllActions`));
    assert.equal(
      from.getAttribute('aria-label'),
      rendered(`${ADJUSTMENTS}.FromNamed`, { value: localized(`${ADJUSTMENTS}.FromAllActions`) })
    );
    assert.ok(
      mentions(
        $(`${MODIFIER('bonus')} [data-iterative-adjustment-counter]`).textContent,
        `${ADJUSTMENTS}.AllCounters`
      )
    );
    assert.ok(
      !$(`${MODIFIER('bonus')} [data-counter-rules-combine]`),
      'inside a status every rule must hold, so there is no All or Any'
    );
  });

  it('states no summary for a Modifier that cannot be read', async () => {
    const library = structuredClone(LIBRARY);
    library.actionAdjustments.push(
      adjustment('broken', 'Broken', { op: 'divide' }),
      adjustment('stray', 'Stray', { from: { kind: 'everything' } })
    );
    await open({ library });
    for (const id of ['broken', 'stray']) {
      assert.ok(Boolean($(`${MODIFIER(id)} [data-issue-code="iterativeInvalidAdjustment"]`)), id);
      assert.ok(
        !$(`${MODIFIER(id)} [data-rule-sentence]`),
        `${id}: no sentence guesses its change`
      );
      assert.ok(!mentions($(MODIFIER(id)).textContent, `${SENTENCE}.Add`), id);
    }
  });

  it('words no sentence for an op or target outside its enum, rather than guessing one', async () => {
    const { actionAdjustmentSentence } = await managerModule(
      'src/ui/svelte/apps/manager/iterative/sessions/actionAdjustmentCopy.js'
    );
    const lists = { counters: [], actions: [] };
    assert.equal(actionAdjustmentSentence(adjustment('a', 'A', { op: 'divide' }), lists), null);
    assert.equal(actionAdjustmentSentence(adjustment('b', 'B', { target: 'set' }), lists), null);
    assert.ok(actionAdjustmentSentence(adjustment('c', 'C'), lists), 'a readable one is stated');
  });

  it('notes that increases and decreases apply before multipliers', async () => {
    await open();
    assert.ok(
      mentions($('[data-iterative-status-adjustments]').textContent, `${ADJUSTMENTS}.OrderNote`)
    );
  });

  it('writes each Select as it changes, "all counters" as a null counter', async () => {
    await open();
    await choose(`${MODIFIER('halve')} [data-iterative-adjustment-op]`, 'subtract');
    assert.equal(persisted().actionAdjustments[0].op, 'subtract');
    await choose(`${MODIFIER('halve')} [data-iterative-adjustment-target]`, 'reduction');
    assert.equal(persisted().actionAdjustments[0].target, 'reduction');
    await choose(`${MODIFIER('halve')} [data-iterative-adjustment-counter]`, '*');
    assert.equal(lastLibrary().actionAdjustments[0].counterId, null);
    assert.ok(
      ctx.calls.updates.every(([, patch]) =>
        patch.iterative.actionAdjustments.every((entry) => entry.counterId !== 'any')
      ),
      'no write names a stand-in counter'
    );
    await choose(`${MODIFIER('halve')} [data-iterative-adjustment-counter]`, 'integrity');
    assert.equal(persisted().actionAdjustments[0].counterId, 'integrity');
    assert.equal(ctx.calls.updates.length, 4, 'one write per change');
  });

  it('picks "from" in a grouped searchable popover with All actions first, not a set picker', async () => {
    await open();
    const effect = `${MODIFIER('halve')} [data-iterative-adjustment-effect]`;
    assert.ok(!$(`${effect} .fabricate-set-picker`), 'the from control is not a SetPicker');
    await press(`${MODIFIER('halve')} [data-iterative-adjustment-from]`);
    const groups = $$('.fabricate-picker-popover [data-popover-group]');
    assert.deepEqual(
      groups.map((group) => group.getAttribute('data-popover-group')),
      ['all', 'categories', 'actions']
    );
    const labels = (group) =>
      [...group.querySelectorAll('[role="option"]')].map((row) => row.textContent.trim());
    assert.deepEqual(labels(groups[0]), [localized(`${ADJUSTMENTS}.AllActions`)]);
    assert.deepEqual(labels(groups[1]), [STOKE.categories[0], PLANISH.categories[0]]);
    assert.deepEqual(labels(groups[2]), [STOKE.label, PLANISH.label]);
    await press('.fabricate-picker-popover [data-popover-option="action:stoke"]');
    assert.deepEqual(persisted().actionAdjustments[0].from, { kind: 'action', actionId: 'stoke' });
    await press(`${MODIFIER('halve')} [data-iterative-adjustment-from]`);
    await press('.fabricate-picker-popover [data-popover-option="all"]');
    assert.deepEqual(persisted().actionAdjustments[0].from, { kind: 'all' });
  });

  it('reads a stored category in another case as the listed one, offered once and selected', async () => {
    const folded = { kind: 'category', category: 'fire' };
    const [halve, ...rest] = LIBRARY.actionAdjustments;
    await open({
      library: { ...LIBRARY, actionAdjustments: [{ ...halve, from: folded }, ...rest] },
    });
    assert.equal(ctx.calls.updates.length, 0, 'mounting writes nothing');
    const trigger = `${MODIFIER('halve')} [data-iterative-adjustment-from]`;
    assert.match($(trigger).textContent, /Fire/);
    assert.doesNotMatch($(trigger).textContent, /fire/);
    await press(trigger);
    const fire = $$(
      '.fabricate-picker-popover [data-popover-group="categories"] [role="option"]'
    ).filter((row) => /fire/i.test(row.textContent));
    assert.deepEqual(
      fire.map((row) => row.getAttribute('data-popover-option')),
      ['category:Fire']
    );
    assert.equal(fire[0].getAttribute('aria-selected'), 'true');
    await press('.fabricate-picker-popover [data-popover-option="category:Fire"]');
    assert.deepEqual(persisted().actionAdjustments[0].from, { kind: 'category', category: 'Fire' });
  });

  it('names a stored category in another case as the listed one in its summary', async () => {
    const [halve, ...rest] = LIBRARY.actionAdjustments;
    const sentence = `${MODIFIER('halve')} [data-rule-sentence]`;
    for (const category of ['fire', ' fire ']) {
      if (mounted) unmount(mounted);
      target?.remove();
      await open({
        library: {
          ...LIBRARY,
          actionAdjustments: [{ ...halve, from: { kind: 'category', category } }, ...rest],
        },
      });
      assert.equal($(sentence).textContent, HALVE_SENTENCE, JSON.stringify(category));
    }
  });

  it('writes the amount as typed, offers no token buttons, and marks one that does not parse', async () => {
    await open();
    assert.deepEqual(
      $$(`${MODIFIER('bonus')} .fab-expr-input-token`),
      [],
      'no quick-add property buttons sit under the amount'
    );
    await change(`${MODIFIER('halve')} [data-iterative-amount]`, '1 +');
    assert.equal(persisted().actionAdjustments[0].amount, '1 +');
    assert.ok(Boolean($(`${MODIFIER('halve')} .manager-iterative-fault`)), 'its mark shows');
    assert.equal($(`${MODIFIER('halve')} [data-iterative-amount]`).value, '1 +');
  });

  it('marks an amount that reads a circumstance the list lacks, while circumstances are on', async () => {
    const library = structuredClone(LIBRARY);
    library.actionAdjustments[0].amount = '@circumstance.ghost';
    await open({ library: LAB_CIRCUMSTANCE_STATES.circumstancesOn(library) });
    const fault = `${MODIFIER('halve')} .manager-iterative-fault[data-issue-code="iterativeUnknownCircumstance"]`;
    assert.ok(Boolean($(fault)), 'an unlisted @circumstance id is a fault on the amount');
  });

  it('adds While rules beside the tie; an empty While is a line, not a fault', async () => {
    await open();
    const always = `${MODIFIER('bonus')} [data-iterative-adjustment-always]`;
    assert.ok(mentions($(always).textContent, `${ADJUSTMENTS}.AlwaysInStatus`));
    assert.ok(!$(`${always} .manager-iterative-fault`), 'the no-rule line is not a FaultLine');
    assert.ok(!$(`${MODIFIER('bonus')} .manager-iterative-fault`), 'the row draws no fault');
    await press(`${MODIFIER('bonus')} [data-counter-rules-add] [data-rule-row-preset]`);
    assert.deepEqual(persisted().actionAdjustments[1].when.rules, [
      TIE,
      { source: 'counter', counterId: 'heat', op: '>=', value: 0 },
    ]);
    assert.ok(!$(always), 'a rule replaces the line');
    assert.ok(
      !$(`${MODIFIER('bonus')} [data-counter-rule-statuses]`),
      'the tie is not drawn as a rule'
    );
  });

  it('removes a Modifier with no confirm, and adds one', async () => {
    await open();
    await press('[data-iterative-adjustment-remove="halve"]');
    assert.deepEqual(rowIds('data-iterative-adjustment'), ['bonus']);
    assert.deepEqual(ctx.calls.dialogs, []);
    await press('[data-iterative-add-adjustment-to="roaring"]');
    assert.deepEqual(rowIds('data-iterative-adjustment'), ['bonus', 'actionAdjustment']);
    const added = lastLibrary().actionAdjustments.at(-1);
    assert.equal(added.counterId, null);
    assert.equal(added.amount, '0', 'a new Modifier changes nothing');
    assert.deepEqual(added.when.rules, [TIE], 'it applies while its status does');
    assert.ok(
      document.activeElement ===
        $(`${MODIFIER('actionAdjustment')} [data-iterative-adjustment-op]`),
      "focus lands on the new Modifier's first control"
    );
  });

  it("marks each row's amount field as an adjustment amount", async () => {
    await open();
    for (const id of ['halve', 'bonus']) {
      const field = $(`${MODIFIER(id)} [data-iterative-amount]`);
      assert.equal(field?.getAttribute('data-iterative-amount'), 'adjustment', id);
    }
  });

  it('reads its Adjustments copy by key', async () => {
    const library = { ...LIBRARY, actionAdjustments: [adjustment('blank', '')] };
    const row = MODIFIER('blank');
    await open({ library });
    assert.equal(
      $('[data-iterative-add-adjustment-to]')?.textContent.trim(),
      localized(`${ADJUSTMENTS}.Add`)
    );
    assert.equal(
      $('[data-iterative-adjustment-remove="blank"]')?.getAttribute('aria-label'),
      localized(`${STATUSES}.AdjustmentRemove`)
    );
    assert.equal(
      $(`${row} [data-iterative-amount="adjustment"]`)?.getAttribute('aria-label'),
      localized(`${ADJUSTMENTS}.AmountLabel`)
    );
    assert.equal(
      $('[data-iterative-status-adjustments-note]')?.textContent.trim(),
      localized(`${ADJUSTMENTS}.OrderNote`)
    );
    assert.ok(
      mentions(
        $(`${row} [data-iterative-adjustment-always]`)?.textContent,
        `${ADJUSTMENTS}.AlwaysInStatus`
      ),
      'the no-rule line'
    );
    await press('[data-iterative-adjustment-remove="blank"]');
    assert.equal(
      $('[data-iterative-status-adjustments-empty]')?.textContent.trim(),
      localized(`${STATUSES}.AdjustmentsEmpty`)
    );
  });

  it('draws no adjustments card and counts nothing with no Modifier', async () => {
    await open({ library: BARE });
    assert.ok(
      !$('[data-iterative-adjustments-card]'),
      'no card while every adjustment is in a status'
    );
    assert.equal(ctx.route.navCounts.sessionsCount, 0, 'nothing to count');
  });

  describe('the amount tokens follow the field profile', () => {
    const tokensOf = async (profile) => {
      mounted = mount(Field, {
        target: host(),
        props: {
          profile,
          counters: [{ id: 'heat', label: 'Heat' }],
          text,
        },
      });
      await settle();
      const tokens = $$('.fab-expr-input-token').map((token) => token.textContent.trim());
      unmount(mounted);
      mounted = null;
      target.remove();
      return tokens;
    };

    it('never offers @counter or @sessionCount to a starting value', async () => {
      assert.deepEqual(await tokensOf('start'), []);
    });

    it('offers the check to an increase or reduction Modifier and not to a cost', async () => {
      assert.deepEqual(await tokensOf('actionAdjustment'), [
        '@check.value',
        '@sessionCount',
        '@counter.heat',
      ]);
      assert.deepEqual(await tokensOf('cost'), ['@sessionCount', '@counter.heat']);
    });
  });

  describe('each Modifiers View Lab case reaches its selector over its lab state', () => {
    const IRONWORKS = Object.freeze({
      version: ITERATIVE_LIBRARY_VERSION,
      counters: [counter('heat', 'Heat'), counter('temper', 'Temper'), counter('slag', 'Slag')],
      actions: [
        action('stoke', 'Stoke', { categories: ['Fire'] }),
        action('strike', 'Strike', {
          categories: ['Forging'],
          costs: [{ id: 'spend', counterId: 'heat', amount: '1', needsEnough: true }],
          effects: [
            {
              id: 'shape',
              when: { combine: 'all' },
              target: { kind: 'counter', counterId: 'temper' },
              op: 'add',
              amount: '1',
            },
          ],
        }),
      ],
      sessionSupply: { mode: 'none' },
      actionAdjustments: [
        adjustment('forgeBonus', 'Forge bonus', {
          target: 'increase',
          counterId: 'temper',
          from: { kind: 'action', actionId: 'strike' },
        }),
      ],
    });
    const CARD_CASES = VIEW_LAB_CASES.filter(
      (viewCase) =>
        viewCase.expectView === 'iterative-sessions' &&
        Object.hasOwn(LAB_MODIFIER_STATES, viewCase.query?.iterative ?? '') &&
        viewCase.query?.dialog !== 'open'
    );
    it('covers the cards’ six frames', () => assert.equal(CARD_CASES.length, 6));
    for (const viewCase of CARD_CASES) {
      it(viewCase.id, async () => {
        await open({ library: LAB_MODIFIER_STATES[viewCase.query.iterative](IRONWORKS) });
        const clicks = viewCase.steps.filter(
          (step) => typeof step === 'object' && !step.scroll && !step.selector.startsWith('#')
        );
        for (const step of clicks) await press(step.selector);
        const scope = viewCase.expectSelector.startsWith('[data-popover-group')
          ? document.body
          : target;
        assert.ok(Boolean(scope.querySelector(viewCase.expectSelector)), viewCase.expectSelector);
      });
    }
  });
});
