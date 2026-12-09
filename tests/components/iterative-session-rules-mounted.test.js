/**
 * The Sessions screen's Every session and Statuses cards, mounted over the real route
 * model and library section: writes as they are made, the name rule and the argument list `commit`
 * forwards, the warned delete, the empty states and a library newer than this build.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it, mock } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { craftingAction } from '../helpers/iterativeAttemptFixtures.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption, selectOptionValues } from '../helpers/select-control.js';
import { LAB_CIRCUMSTANCE_STATES } from '../view-lab/world/labIterativeCircumstances.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/SessionsView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const text = (key) => game.i18n.localize(key);
const ITERATIVE = 'FABRICATE.Admin.Manager.Iterative';
const COOL_NOTE = 'The piece cools.';

const counter = (id, label) => ({ id, label, limit: 'none' });
const effect = (id, extra = {}) => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'counter', counterId: 'heat' },
  op: 'subtract',
  amount: '1',
  ...extra,
});
const applies = (id, statusId, op = 'apply') => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'status', statusId },
  op,
  amount: op === 'apply' ? '2' : '',
});
const action = (id, label, effects = []) => craftingAction(id, label, { effects });
const LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [counter('heat', 'Heat'), counter('integrity', 'Integrity')],
  actions: [
    action('stoke', 'Stoke', [applies('kindle', 'roaring')]),
    action('douse', 'Douse', [applies('quench', 'roaring', 'remove')]),
  ],
  sessionSupply: { mode: 'none' },
  statuses: [
    { id: 'roaring', label: 'Roaring', maxStacks: 1 },
    { id: 'veneration', label: 'Veneration', description: 'Blessed.', maxStacks: 2 },
  ],
  everySession: [
    effect('cool'),
    effect('draw', {
      target: { kind: 'counter', counterId: 'integrity' },
      op: 'subtract',
      amount: '2',
      when: {
        combine: 'all',
        rules: [{ source: 'status', op: 'in', statusIds: ['roaring'] }],
      },
    }),
  ],
});
const BARE = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: LIBRARY.counters,
  actions: [],
  sessionSupply: { mode: 'none' },
});

let View;
let createRoute;
let mounted = null;
let target = null;
let ctx = null;

function makeContext({ library = LIBRARY, confirmed = true, hold = null, fail = false } = {}) {
  const calls = { updates: [], dialogs: [] };
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'ironworks',
        name: 'Ironworks',
        resolutionMode: 'iterative',
        iterative: structuredClone(library),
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
        await hold;
        if (fail) throw new Error('refused');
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

async function open(options = {}) {
  ctx = makeContext(options);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, { target, props: { route: ctx.route, text } });
  await settle();
  return ctx;
}

const $ = (selector) => target.querySelector(selector);
const $$ = (selector) => [...target.querySelectorAll(selector)];
const lastLibrary = () => ctx.calls.updates.at(-1)[1].iterative;
const persisted = () => ctx.live.get('system').iterative;
const EFFECT = (id) => `[data-iterative-every-session="${id}"]`;
const STATUS = (id) => `[data-iterative-status="${id}"]`;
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
/** A confirm dialog's HTML body read back as its lead line, its use lines and its closing line. */
function bodyOf(dialog) {
  const body = document.createElement('div');
  body.innerHTML = dialog.content;
  const paragraphs = [...body.querySelectorAll(':scope > p')].map((p) => p.textContent);
  return {
    lead: paragraphs[0],
    uses: [...body.querySelectorAll('li')].map((li) => li.textContent),
    consequence: paragraphs[1] ?? null,
  };
}
const rowIds = (attribute) => $$(`[${attribute}]`).map((row) => row.getAttribute(attribute));

describe('the Sessions screen: Every session and Statuses', () => {
  let restoreI18n;
  before(async () => {
    View = await managerComponent(VIEW);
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

  it('draws Session supply, then Every session, then Statuses', async () => {
    await open();
    const order = $$(
      '[data-iterative-supply-card], [data-iterative-every-session-card], [data-iterative-statuses-card]'
    ).map((card) => card.getAttributeNames().find((name) => name.endsWith('-card')));
    assert.deepEqual(order, [
      'data-iterative-supply-card',
      'data-iterative-every-session-card',
      'data-iterative-statuses-card',
    ]);
    assert.equal(ctx.route.navCounts.sessionsCount, 4, 'two effects and two statuses');
  });

  describe('Every session', () => {
    it('draws always-open ordinal rows with no disclosure and no summary', async () => {
      await open();
      assert.deepEqual(rowIds('data-iterative-every-session'), ['cool', 'draw']);
      assert.equal($$('[data-iterative-every-session] [data-sortable-disclosure]').length, 0);
      assert.equal(
        $$('[data-iterative-every-session] .fabricate-sortable-list-body[hidden]').length,
        0,
        'every body is open'
      );
      assert.equal($(`${EFFECT('draw')} [data-counter-rule="0"]`) !== null, true);
      assert.ok(!$('[data-iterative-every-session-empty]'));
    });

    it('adds an effect that decrements the first counter, and removes it with no confirm', async () => {
      await open();
      await press('[data-iterative-add-every-session]');
      assert.equal(lastLibrary().everySession.at(-1).id, 'everySession');
      assert.deepEqual(lastLibrary().everySession.at(-1).target, {
        kind: 'counter',
        counterId: 'heat',
      });
      assert.deepEqual(rowIds('data-iterative-every-session'), ['cool', 'draw', 'everySession']);
      await press('[data-iterative-every-session-remove="everySession"]');
      assert.deepEqual(rowIds('data-iterative-every-session'), ['cool', 'draw']);
      assert.deepEqual(ctx.calls.dialogs, [], 'an effect needs no confirm');
    });

    it('names a row by its description, else its change in words, never its id', async () => {
      await open();
      const label = (id) => $(`${EFFECT(id)} [data-sortable-remove]`).getAttribute('aria-label');
      const [heat] = LIBRARY.counters;
      const [cool] = LIBRARY.everySession;
      assert.ok(
        label(cool.id).includes(
          rendered(`${ITERATIVE}.EffectSummarySubtract`, {
            counter: heat.label,
            amount: cool.amount,
          })
        ),
        'the change in words'
      );
      assert.ok(!label(cool.id).includes(cool.id), 'the stored id is not shown');
      const system = ctx.live.get('system');
      ctx.live.set('system', {
        ...system,
        iterative: {
          ...system.iterative,
          everySession: system.iterative.everySession.map((entry) =>
            entry.id === 'cool' ? { ...entry, description: COOL_NOTE } : entry
          ),
        },
      });
      await settle();
      assert.ok(label('cool').includes(COOL_NOTE));
      assert.ok(!mentions(label('cool'), `${ITERATIVE}.EffectSummarySubtract`), 'in place of it');
    });

    it('announces a delete and hands focus to the next row, the previous, then the adder', async () => {
      await open();
      await press('[data-iterative-every-session-remove="cool"]');
      assert.deepEqual(rowIds('data-iterative-every-session'), ['draw']);
      const [heat] = LIBRARY.counters;
      const [cool] = LIBRARY.everySession;
      assert.equal(
        $('[data-iterative-every-session-status]').textContent.trim(),
        rendered(`${ITERATIVE}.EverySession.Deleted`, {
          name: rendered(`${ITERATIVE}.EffectSummarySubtract`, {
            counter: heat.label,
            amount: cool.amount,
          }),
        })
      );
      assert.equal($('[data-iterative-every-session-status]').getAttribute('aria-live'), 'polite');
      assert.ok(
        document.activeElement === $(`${EFFECT('draw')} [data-sortable-remove]`),
        'focus lands on the next row'
      );
      await press('[data-iterative-every-session-remove="draw"]');
      assert.ok(
        document.activeElement === $('[data-iterative-add-every-session]'),
        'focus lands on the adder'
      );
    });

    it('hands focus to the row before when the last effect is deleted', async () => {
      await open();
      await press('[data-iterative-every-session-remove="draw"]');
      assert.ok(document.activeElement === $(`${EFFECT('cool')} [data-sortable-remove]`));
    });

    it('edits the operation, the counter and the amount, each through one write', async () => {
      await open();
      const radio = $(`${EFFECT('cool')} [data-iterative-every-session-op="set"] input`);
      radio.checked = true;
      radio.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
      assert.equal(persisted().everySession[0].op, 'set');
      chooseSelectOption(
        target,
        `${EFFECT('cool')} [data-iterative-every-session-counter]`,
        'integrity'
      );
      await settle();
      assert.deepEqual(persisted().everySession[0].target, {
        kind: 'counter',
        counterId: 'integrity',
      });
      await change(`${EFFECT('cool')} [data-iterative-amount]`, '3');
      assert.equal(persisted().everySession[0].amount, '3');
      assert.equal(ctx.calls.updates.length, 3);
      assert.equal(
        $(`${EFFECT('cool')} [data-iterative-amount]`).value,
        '3',
        'the field reads what was typed'
      );
    });

    it('adds an Only when rule and switches All and Any', async () => {
      await open();
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      assert.deepEqual(persisted().everySession[0].when.rules, [
        { source: 'counter', counterId: 'heat', op: '>=', value: 0 },
      ]);
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      const any = $(`${EFFECT('cool')} [data-counter-rules-combine="any"] input`);
      any.checked = true;
      any.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
      assert.equal(persisted().everySession[0].when.combine, 'any');
      await press(`${EFFECT('cool')} [data-counter-rule="1"] [data-rule-row-remove]`);
      await press(`${EFFECT('cool')} [data-counter-rule="0"] [data-rule-row-remove]`);
      assert.deepEqual(
        lastLibrary().everySession[0].when,
        { combine: 'any' },
        'an emptied Only when sends no rules key'
      );
    });

    it('offers Active status in an Only when rule, writes it, and marks no known status', async () => {
      await open();
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      const source = `${EFFECT('cool')} [data-counter-rule="0"] [data-counter-rule-source]`;
      assert.ok(selectOptionValues(target, source).includes('status'), 'Active status is offered');
      chooseSelectOption(target, source, 'status');
      await settle();
      $(`${EFFECT('cool')} [data-counter-rule-statuses]`).click();
      await settle();
      document
        .querySelector('.fabricate-set-picker-popover [role="option"][title="Roaring"]')
        .click();
      await settle();
      document.querySelector('[data-set-picker-apply]').click();
      await settle();
      assert.deepEqual(persisted().everySession[0].when.rules, [
        { source: 'status', op: 'in', statusIds: ['roaring'] },
      ]);
      assert.ok(
        !$(`${EFFECT('draw')} [data-issue-code]`),
        'a rule naming a known status is unmarked'
      );
    });

    it('offers the Circumstance source only while on, and no token buttons under the amount', async () => {
      const source = `${EFFECT('cool')} [data-counter-rule="0"] [data-counter-rule-source]`;
      await open({ library: LAB_CIRCUMSTANCE_STATES.circumstancesOn(structuredClone(LIBRARY)) });
      assert.deepEqual(
        $$(`${EFFECT('cool')} .fab-expr-token, ${EFFECT('cool')} [role="group"] button`),
        [],
        'the amount offers no quick-add tokens'
      );
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      assert.ok(selectOptionValues(target, source).includes('circumstance'));
      chooseSelectOption(target, source, 'circumstance');
      await settle();
      assert.deepEqual(persisted().everySession[0].when.rules, [
        { source: 'circumstance', op: 'in', circumstanceIds: [] },
      ]);
      assert.ok($(`${EFFECT('cool')} [data-counter-rule-circumstances]`));
    });

    it('offers no Circumstance source while off', async () => {
      const source = `${EFFECT('cool')} [data-counter-rule="0"] [data-counter-rule-source]`;
      await open({ library: LAB_CIRCUMSTANCE_STATES.circumstancesOff(structuredClone(LIBRARY)) });
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      assert.ok(!selectOptionValues(target, source).includes('circumstance'));
    });

    it('puts the description in the header line beside the number, above the effect', async () => {
      await open();
      const row = $(EFFECT('cool'));
      const description = row.querySelector('[data-iterative-every-session-description]');
      const effect = row.querySelector('[data-iterative-every-session-body]');
      assert.ok(Boolean(description));
      assert.ok(!effect.contains(description), 'it is not in the body');
      assert.ok(
        description.compareDocumentPosition(effect) & Node.DOCUMENT_POSITION_FOLLOWING,
        'it comes first'
      );
      assert.equal(
        description.closest('label').querySelector('span').textContent.trim(),
        'Description'
      );
    });

    it('writes the description', async () => {
      await open();
      await change(
        `[data-iterative-every-session-description="cool"]`,
        'The piece cools between sessions.'
      );
      assert.equal(persisted().everySession[0].description, 'The piece cools between sessions.');
    });

    it('keeps the typed amount while a save is in flight', async () => {
      let release;
      await open({ hold: new Promise((resolve) => (release = resolve)) });
      const field = `${EFFECT('cool')} [data-iterative-amount]`;
      await change(field, '3');
      assert.equal($(field).value, '3', 'the field reads what was typed before the save lands');
      const system = ctx.live.get('system');
      const everySession = system.iterative.everySession.map((entry) =>
        entry.id === 'cool' ? { ...entry, amount: '2' } : entry
      );
      ctx.live.set('system', { ...system, iterative: { ...system.iterative, everySession } });
      await settle();
      assert.equal($(field).value, '3', 'an older echo does not rewind the field');
      release();
      await settle();
      assert.equal($(field).value, '3');
    });

    it('gives the amount back to the library when the save fails', async () => {
      const quiet = mock.method(console, 'error', () => {});
      try {
        await open({ fail: true });
        const field = `${EFFECT('cool')} [data-iterative-amount]`;
        await change(field, '3');
        assert.equal($(field).value, '1', 'a refused write does not leave the typed text');
      } finally {
        quiet.mock.restore();
      }
    });

    it('reorders the effects', async () => {
      await open();
      await press(`${EFFECT('cool')} [data-sortable-move="down"]`);
      assert.deepEqual(
        persisted().everySession.map((entry) => entry.id),
        ['draw', 'cool']
      );
      assert.deepEqual(rowIds('data-iterative-every-session'), ['draw', 'cool']);
    });

    it('marks a malformed amount and a counter the library lacks', async () => {
      await open({
        library: {
          ...LIBRARY,
          everySession: [
            effect('cool', { amount: '1 +' }),
            effect('lost', { target: { kind: 'counter', counterId: 'ghost' } }),
          ],
        },
      });
      assert.ok(Boolean($(`${EFFECT('cool')} [aria-invalid="true"]`)));
      assert.ok(
        Boolean($(`${EFFECT('lost')} [data-issue-code="iterativeUnknownCounter"]`)),
        'the missing counter is named'
      );
    });

    it('marks an amount reading a circumstance the list lacks, under the amount', async () => {
      const library = LAB_CIRCUMSTANCE_STATES.circumstancesOn(structuredClone(LIBRARY));
      library.everySession = [effect('cool', { amount: '@circumstance.ghost' })];
      await open({ library });
      const mark = $(
        `${EFFECT('cool')} .manager-iterative-amount [data-issue-code="iterativeUnknownCircumstance"]`
      );
      assert.equal(mark.textContent.trim(), localized(`${ITERATIVE}.FaultUnknownCircumstance`));
      assert.equal(
        $(`${EFFECT('cool')} [data-iterative-amount]`).getAttribute('aria-invalid'),
        'true'
      );
    });

    it('says so when there is nothing, and offers no adder without a counter', async () => {
      await open({ library: { ...BARE, statuses: undefined, counters: [] } });
      assert.ok(Boolean($('[data-iterative-every-session-empty]')));
      assert.equal($('[data-iterative-add-every-session]').disabled, true);
    });

    it('says so with no effects and still offers the adder while a counter exists', async () => {
      await open({ library: BARE });
      assert.ok(Boolean($('[data-iterative-every-session-empty]')));
      assert.equal($('[data-iterative-add-every-session]').disabled, false);
    });
  });

  describe('Statuses', () => {
    const adjustment = (id, name, rules = []) => ({
      id,
      name,
      op: 'add',
      target: 'cost',
      counterId: null,
      from: { kind: 'all' },
      amount: '1',
      when: { combine: 'all', rules },
    });
    const whileActive = (statusId) => [{ source: 'status', op: 'in', statusIds: [statusId] }];
    const withAdjustments = () => ({
      ...LIBRARY,
      actionAdjustments: [
        adjustment('warm', 'Warm', whileActive('roaring')),
        adjustment('plain', 'Plain'),
      ],
    });

    it('draws a status’s adjustments inside it, and no Adjustments card', async () => {
      await open({ library: withAdjustments() });
      assert.deepEqual(
        $$(`${STATUS('roaring')} [data-iterative-adjustment]`).map((row) =>
          row.getAttribute('data-iterative-adjustment')
        ),
        ['warm']
      );
      assert.ok(!$(`${STATUS('veneration')} [data-iterative-adjustment]`));
      assert.ok(
        Boolean($(`${STATUS('veneration')} [data-iterative-status-adjustments-empty]`)),
        'a status with none says so'
      );
      assert.ok(!$('[data-iterative-adjustments-card]'), 'there is no card for the rest');
      assert.ok(
        !$('[data-iterative-adjustment="plain"]'),
        'one tied to no status is drawn nowhere'
      );
      assert.ok(
        !$(`${STATUS('roaring')} .fab-expr-input-token`),
        'the amount offers no quick-add buttons'
      );
    });

    it('puts the name at the top, and the description beside the max stacks', async () => {
      await open();
      const row = $(STATUS('roaring'));
      const name = row.querySelector('[data-iterative-status-name]');
      const description = row.querySelector('[data-iterative-status-description]');
      const stacks = row.querySelector('[data-iterative-status-stacks]');
      assert.ok(
        name.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING,
        'the name comes before the description'
      );
      assert.equal(
        description.closest('.manager-iterative-status-fields'),
        stacks.closest('.manager-iterative-status-fields'),
        'the description and max stacks share a line'
      );
      assert.ok(!name.closest('[data-iterative-status-body]'), 'the name is not in the body');
    });

    it('adds an adjustment that applies while this status is active, and removes it', async () => {
      await open({ library: withAdjustments() });
      await press(`[data-iterative-add-adjustment-to="veneration"]`);
      const added = persisted().actionAdjustments.at(-1);
      assert.deepEqual(added.when.rules, whileActive('veneration'));
      assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-adjustment="${added.id}"]`)));
      await press(`${STATUS('veneration')} [data-iterative-adjustment-remove="${added.id}"]`);
      assert.ok(persisted().actionAdjustments.every((entry) => entry.id !== added.id));
      assert.ok(!$(`${STATUS('veneration')} [data-iterative-adjustment]`));
    });

    it('draws an inside adjustment with no name, a bin on the Effect line and no status rule', async () => {
      await open({
        library: {
          ...LIBRARY,
          actionAdjustments: [
            adjustment('warm', 'Warm', [
              ...whileActive('roaring'),
              { source: 'counter', counterId: 'heat', op: 'gte', value: 3 },
            ]),
          ],
        },
      });
      const row = `${STATUS('roaring')} [data-iterative-adjustment="warm"]`;
      assert.ok(!$(`${row} [data-iterative-adjustment-name]`), 'it has no name field');
      const bin = $(`${row} [data-iterative-adjustment-effect] [data-iterative-adjustment-remove]`);
      assert.ok(Boolean(bin), 'the bin sits on the Effect line');
      assert.ok(bin.querySelector('.fa-trash'), 'it is a bin');
      assert.equal($$(`${row} [data-counter-rule]`).length, 1, 'the status rule is not listed');
      assert.ok(!$(`${row} [data-counter-rule-statuses]`), 'no status is chosen in a rule');
      await press(`${row} [data-counter-rules-add] [data-rule-row-preset]`);
      const kept = persisted().actionAdjustments[0].when.rules;
      assert.deepEqual(kept[0], whileActive('roaring')[0]);
      assert.equal(kept.length, 3, 'the tie is kept and the new rule added');
    });

    it('draws every status open, with no disclosure, no summary row and no stacks chip', async () => {
      await open();
      assert.equal($$('[data-iterative-status] [data-sortable-disclosure]').length, 0);
      assert.equal($$('[data-iterative-status] .fabricate-sortable-list-body[hidden]').length, 0);
      assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-status-stacks]`)), 'body shows');
      assert.ok(!$('[data-iterative-status-stacks-chip]'));
    });

    it('puts the name, description and max stacks under their own labels', async () => {
      await open();
      const captions = $$(`${STATUS('roaring')} .fabricate-field > span:first-child`).map((span) =>
        span.textContent.trim()
      );
      assert.deepEqual(captions, [
        localized(`${ITERATIVE}.Statuses.NameField`),
        localized(`${ITERATIVE}.StatusDescription`),
        localized(`${ITERATIVE}.StatusStacks`),
      ]);
    });

    it('lists the statuses in library order with their usage', async () => {
      await open();
      assert.deepEqual(rowIds('data-iterative-status'), ['roaring', 'veneration']);
      assert.equal(
        $(`${STATUS('roaring')} [data-iterative-status-usage]`).textContent.trim(),
        rendered(`${ITERATIVE}.StatusUsage`, { count: 2 })
      );
      assert.equal(
        $(`${STATUS('veneration')} [data-iterative-status-usage]`).textContent.trim(),
        localized(`${ITERATIVE}.StatusUsageNone`)
      );
    });

    it('words a status one action applies in the singular', async () => {
      await open({ library: { ...LIBRARY, actions: [LIBRARY.actions[0]] } });
      assert.equal(
        $(`${STATUS('roaring')} [data-iterative-status-usage]`).textContent.trim(),
        localized(`${ITERATIVE}.StatusUsageOne`)
      );
    });

    it('adds a status and focuses its name', async () => {
      await open();
      await press('[data-iterative-add-status]');
      assert.deepEqual(lastLibrary().statuses.at(-1), {
        id: 'newStatus',
        label: 'New status',
        maxStacks: 1,
      });
      assert.ok(Boolean($(`${STATUS('newStatus')} [data-iterative-status-stacks]`)), 'row is open');
      assert.ok(
        document.activeElement === $('[data-iterative-status-name="newStatus"]'),
        'focus lands there'
      );
    });

    it('renames a status, and refuses a duplicate or empty name without calling commit', async () => {
      await open();
      await change('[data-iterative-status-name="veneration"]', 'Blessing');
      assert.equal(ctx.calls.updates.length, 1);
      assert.equal(ctx.calls.updates[0][0], 'ironworks', 'commit forwards the system id');
      assert.deepEqual(lastLibrary().statuses, [
        { id: 'roaring', label: 'Roaring', maxStacks: 1 },
        { id: 'veneration', label: 'Blessing', description: 'Blessed.', maxStacks: 2 },
      ]);
      await change('[data-iterative-status-name="veneration"]', ' roaring ');
      assert.equal(ctx.calls.updates.length, 1, 'a duplicate writes nothing');
      assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-name-error="duplicate"]`)));
      assert.equal(
        $('[data-iterative-status-name="veneration"]').value,
        ' roaring ',
        'the text stays'
      );
      await change('[data-iterative-status-name="veneration"]', ' '.repeat(3));
      assert.equal(ctx.calls.updates.length, 1, 'an empty name writes nothing');
      assert.ok(Boolean($(`${STATUS('veneration')} [data-iterative-name-error="empty"]`)));
      assert.equal(persisted().statuses[1].label, 'Blessing');
    });

    it('sets the description and the max stacks', async () => {
      await open();
      await change('[data-iterative-status-description="roaring"]', 'The forge is lit.');
      assert.equal(persisted().statuses[0].description, 'The forge is lit.');
      await press(`${STATUS('roaring')} [data-stepper-increment]`);
      assert.equal(persisted().statuses[0].maxStacks, 2);
      assert.equal(
        $(`${STATUS('roaring')} [data-iterative-status-usage]`).textContent.trim(),
        rendered(`${ITERATIVE}.StatusUsage`, { count: 2 }),
        'the usage line stays'
      );
    });

    it('marks a persisted duplicate on both rows, each already open', async () => {
      await open({
        library: {
          ...LIBRARY,
          statuses: [...LIBRARY.statuses, { id: 'roaringAgain', label: 'Roaring', maxStacks: 1 }],
        },
      });
      assert.equal($$('[data-iterative-status] [data-iterative-name-error="duplicate"]').length, 2);
      assert.equal($$('[data-iterative-status] [data-sortable-disclosure]').length, 0);
      assert.equal($$('[data-iterative-status] .fabricate-sortable-list-body[hidden]').length, 0);
    });

    it('reorders the statuses', async () => {
      await open();
      await press(`${STATUS('roaring')} [data-sortable-move="down"]`);
      assert.deepEqual(
        persisted().statuses.map((entry) => entry.id),
        ['veneration', 'roaring']
      );
    });

    it('confirms a delete in use with every use named, and keeps the status when cancelled', async () => {
      await open({ confirmed: false });
      await press(`[data-iterative-status-delete="roaring"]`);
      assert.equal(ctx.calls.dialogs.length, 1, 'a delete in use asks first');
      const [dialog] = ctx.calls.dialogs;
      const [roaring] = LIBRARY.statuses;
      const [stoke, douse] = LIBRARY.actions;
      const [, draw] = LIBRARY.everySession;
      assert.deepEqual(bodyOf(dialog), {
        lead: rendered(`${ITERATIVE}.DeleteStatusUsed`, { name: roaring.label, count: 3 }),
        uses: [
          rendered(`${ITERATIVE}.UseEffect`, { name: stoke.label }),
          rendered(`${ITERATIVE}.UseEffect`, { name: douse.label }),
          rendered(`${ITERATIVE}.UseEverySession`, { name: draw.id }),
        ],
        consequence: localized(`${ITERATIVE}.DeleteStatusConsequence`),
      });
      assert.deepEqual(ctx.calls.updates, [], 'cancelling writes nothing');
      assert.deepEqual(rowIds('data-iterative-status'), ['roaring', 'veneration']);
    });

    it('words a delete with one use in the singular', async () => {
      const [stoke] = LIBRARY.actions;
      await open({
        confirmed: false,
        library: { ...LIBRARY, actions: [stoke], everySession: [effect('cool')] },
      });
      await press(`[data-iterative-status-delete="roaring"]`);
      assert.deepEqual(bodyOf(ctx.calls.dialogs[0]), {
        lead: rendered(`${ITERATIVE}.DeleteStatusUsedOne`, { name: LIBRARY.statuses[0].label }),
        uses: [rendered(`${ITERATIVE}.UseEffect`, { name: stoke.label })],
        consequence: localized(`${ITERATIVE}.DeleteStatusConsequence`),
      });
    });

    it('deletes once confirmed, announces it and moves focus to the next remove control', async () => {
      await open();
      await press(`[data-iterative-status-delete="roaring"]`);
      assert.deepEqual(rowIds('data-iterative-status'), ['veneration']);
      assert.equal(
        $('[data-iterative-statuses-status]').textContent.trim(),
        rendered(`${ITERATIVE}.StatusDeleted`, { name: LIBRARY.statuses[0].label })
      );
      assert.equal($('[data-iterative-statuses-status]').getAttribute('aria-live'), 'polite');
      assert.ok(
        document.activeElement === $('[data-iterative-status-delete="veneration"]'),
        'focus lands there'
      );
      assert.equal(ctx.route.navCounts.sessionsCount, 3);
      assert.ok(
        persisted().everySession[1].when.rules.length === 1,
        'the rule keeps naming it and will be marked'
      );
    });

    it('hands focus to the row before when the last row is deleted', async () => {
      await open();
      await press(`[data-iterative-status-delete="veneration"]`);
      assert.deepEqual(rowIds('data-iterative-status'), ['roaring']);
      assert.ok(
        document.activeElement === $('[data-iterative-status-delete="roaring"]'),
        'focus lands there'
      );
    });

    it('hands focus to the adder and announces when the only status is deleted', async () => {
      await open({
        library: { ...BARE, statuses: [{ id: 'roaring', label: 'Roaring', maxStacks: 1 }] },
      });
      await press(`[data-iterative-status-delete="roaring"]`);
      assert.ok(document.activeElement === $('[data-iterative-add-status]'), 'focus lands there');
      assert.equal(
        $('[data-iterative-statuses-status]').textContent.trim(),
        rendered(`${ITERATIVE}.StatusDeleted`, { name: LIBRARY.statuses[0].label })
      );
    });

    it('asks first even for an unused status', async () => {
      await open();
      await press(`[data-iterative-status-delete="veneration"]`);
      assert.equal(ctx.calls.dialogs.length, 1);
      assert.deepEqual(bodyOf(ctx.calls.dialogs[0]), {
        lead: rendered(`${ITERATIVE}.DeleteStatusUnused`, { name: LIBRARY.statuses[1].label }),
        uses: [],
        consequence: null,
      });
    });

    it('says so when there are none', async () => {
      await open({ library: BARE });
      assert.ok(Boolean($('[data-iterative-status-list-empty]')));
      assert.equal(ctx.route.navCounts.sessionsCount, 0);
      await press('[data-iterative-add-status]');
      assert.ok(!$('[data-iterative-status-list-empty]'));
    });
  });

  it('shows neither card for a library newer than this build, and writes nothing', async () => {
    await open({ library: { ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION + 1 } });
    assert.ok(!$('[data-iterative-every-session-card]'));
    assert.ok(!$('[data-iterative-statuses-card]'));
    assert.ok(Boolean($('[data-iterative-unsupported-notice]')));
    assert.equal(ctx.route.navCounts.sessionsCount, null, 'the rail draws no count for it');
    assert.deepEqual(ctx.calls.updates, []);
  });
});
