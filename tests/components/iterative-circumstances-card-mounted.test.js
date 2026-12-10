/**
 * The Sessions screen's Circumstances card, mounted over the real route model and
 * library section: the switch and its seed, the start and the roll, each row control, add, move
 * and the confirmed delete, the seeded odds, a block kept as authored and the rail count.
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
import { buildCraftingNavItems } from '../../src/ui/svelte/apps/manager/crafting/craftingNav.js';
import {
  CIRCUMSTANCE_ODDS_SEED,
  ODDS_SAMPLES,
} from '../../src/ui/svelte/apps/manager/iterative/circumstanceOdds.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';
import { LAB_CIRCUMSTANCE_STATES } from '../view-lab/world/labIterativeCircumstances.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/SessionsView.svelte';
const CARD = 'src/ui/svelte/apps/manager/iterative/CircumstancesCard.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const text = (key) => game.i18n.localize(key);
const ITERATIVE_COPY = 'FABRICATE.Admin.Manager.Iterative';
const CIRCUMSTANCE_COPY = `${ITERATIVE_COPY}.Circumstances`;

const entry = (id, label, extra = {}) => ({
  id,
  label,
  tint: null,
  range: null,
  next: null,
  checkBonus: 0,
  ...extra,
});
const CIRCUMSTANCES = Object.freeze({
  enabled: true,
  startId: 'normal',
  roll: '1d100',
  list: [
    entry('normal', 'Normal', { tint: 'mist', range: { min: 1, max: 75 } }),
    entry('good', 'Good', {
      tint: 'sage',
      range: { min: 76, max: 100 },
      checkBonus: 2,
      next: { circumstanceId: 'normal', always: true, roll: '1d100', range: { min: 1, max: 100 } },
    }),
    entry('poor', 'Poor', { checkBonus: -2 }),
  ],
});
const library = (circumstances) => ({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
  actions: [
    {
      id: 'planish',
      label: 'Planish',
      categories: [],
      usesSession: true,
      availability: {
        combine: 'all',
        rules: [{ source: 'circumstance', op: 'in', circumstanceIds: ['normal'] }],
      },
      costs: [],
      check: 'none',
      effects: [],
    },
  ],
  sessionSupply: { mode: 'none' },
  ...(circumstances && { circumstances }),
});

let View;
let Card;
let createRoute;
let mounted = null;
let target = null;
let ctx = null;

function makeContext({
  circumstances = CIRCUMSTANCES,
  confirmed = true,
  state = null,
  recipes = [],
} = {}) {
  const authored = state ? state(library(null)) : library(circumstances);
  const calls = { updates: [], dialogs: [] };
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'ironworks',
        name: 'Ironworks',
        resolutionMode: 'iterative',
        ...iterativeLibraryEntry(structuredClone(authored)),
      },
    ],
  ]);
  const services = {
    notify: { error: () => {} },
    getRecipeManager: () => ({ getRecipes: () => recipes }),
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

/** Builds the context, then mounts `component` over its route with the props `propsOf` reads from it. */
async function mountOver(options, component, propsOf) {
  ctx = makeContext(options);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(component, { target, props: propsOf(ctx.route) });
  await settle();
  return ctx;
}

const open = (options = {}) => mountOver(options, View, (route) => ({ route, text }));

/** The card's narrow props, read live from the real route and bound to its real handlers. */
function cardProps(route, extra) {
  const props = {
    onEnable: route.setCircumstancesEnabled,
    onUpdateBlock: route.updateCircumstances,
    onAdd: route.addCircumstance,
    onUpdate: route.updateCircumstance,
    onReorder: route.reorderCircumstances,
    onDelete: route.deleteCircumstance,
    text,
    ...extra,
  };
  for (const [name, read] of Object.entries({
    block: () => route.circumstances,
    library: () => route.library,
    counters: () => route.counters,
  })) {
    Object.defineProperty(props, name, { get: read, enumerable: true });
  }
  return props;
}

const openCard = (options, extra) => mountOver(options, Card, (route) => cardProps(route, extra));

const $ = (selector) => target.querySelector(selector);
const $$ = (selector) => [...target.querySelectorAll(selector)];
/** The use lines of the first confirm dialog, read back from its HTML body. */
function deleteLines() {
  const body = document.createElement('div');
  body.innerHTML = ctx.calls.dialogs[0].content;
  return [...body.querySelectorAll(':scope [data-iterative-delete-uses] li')].map(
    (li) => li.textContent
  );
}
const lastBlock = () => ctx.calls.updates.at(-1)[1].iterative.circumstances;
const ROW = (id) => `[data-iterative-circumstance-row="${id}"]`;
const rowIds = () =>
  $$('[data-iterative-circumstance-row]').map((row) =>
    row.getAttribute('data-iterative-circumstance-row')
  );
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

describe('the Sessions screen: Circumstances', () => {
  let restoreI18n;
  before(async () => {
    View = await managerComponent(VIEW);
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

  it('sits between Session supply and Every session', async () => {
    await open();
    const order = $$(
      '[data-iterative-supply-card], [data-iterative-circumstances], [data-iterative-every-session-card]'
    ).map((card) =>
      card
        .getAttributeNames()
        .find((name) => name.startsWith('data-iterative-') && name !== 'data-enabled')
    );
    assert.deepEqual(order, [
      'data-iterative-supply-card',
      'data-iterative-circumstances',
      'data-iterative-every-session-card',
    ]);
  });

  describe('the switch', () => {
    it('is a switch that writes once, and seeds Normal and Good when turned on with none', async () => {
      await open({ circumstances: null });
      const toggle = $('[data-iterative-circumstances-switch]');
      assert.equal(toggle.getAttribute('role'), 'switch');
      assert.equal(toggle.getAttribute('aria-checked'), 'false');
      assert.ok(!toggle.hasAttribute('aria-pressed'), 'not a pressed toggle');
      assert.ok(
        Boolean($('[data-iterative-circumstances]:not([data-enabled]) .manager-empty.is-inline'))
      );
      await press('[data-iterative-circumstances-switch]');
      assert.equal(ctx.calls.updates.length, 1, 'one write');
      const block = lastBlock();
      assert.equal(block.enabled, true);
      assert.equal(block.startId, 'normal');
      assert.deepEqual(
        block.list.map(({ id, tint, range, checkBonus }) => ({ id, tint, range, checkBonus })),
        [
          { id: 'normal', tint: 'mist', range: { min: 1, max: 75 }, checkBonus: 0 },
          { id: 'good', tint: 'sage', range: { min: 76, max: 100 }, checkBonus: 2 },
        ]
      );
      assert.equal(block.list[1].next.circumstanceId, 'normal');
      assert.equal(block.list[1].next.always, true);
      assert.ok(Boolean($('[data-iterative-circumstances][data-enabled]')));
      assert.deepEqual(rowIds(), ['normal', 'good']);
    });

    it('turns off keeping the list, which the rail then stops counting', async () => {
      await open();
      assert.equal(ctx.route.navCounts.sessionsCount, 3, 'three circumstances while on');
      await press('[data-iterative-circumstances-switch]');
      assert.equal(lastBlock().enabled, false);
      assert.equal(lastBlock().list.length, 3, 'the list is kept');
      assert.equal(ctx.route.navCounts.sessionsCount, 0, 'nothing counted while off');
    });

    it('never raises the Crafting badge with the circumstances it counts', async () => {
      await open();
      const items = buildCraftingNavItems({
        visibilityMode: 'global',
        resolutionMode: 'iterative',
        recipeCount: 1,
        ...ctx.route.navCounts,
      });
      const sessions = items.find((item) => item.id === 'sessions');
      assert.equal(sessions.count, 3);
      assert.equal(sessions.parentBadge, false);
    });
  });

  it('chooses the first session, and marks a missing one', async () => {
    await open({ circumstances: { ...CIRCUMSTANCES, startId: 'gone' } });
    assert.ok(
      Boolean(
        $('[data-iterative-circumstances] [data-issue-code="iterativeCircumstanceStartMissing"]')
      )
    );
    await choose('[data-iterative-circumstance-start]', 'good');
    assert.equal(lastBlock().startId, 'good');
    assert.ok(!$('[data-issue-code="iterativeCircumstanceStartMissing"]'));
  });

  it('draws the circumstance roll bare, and marks one that does not work', async () => {
    await open();
    assert.ok(
      !$('[data-iterative-circumstances] [data-expr-input-reading]'),
      'no summary chip explains the roll'
    );
    const field = $('[data-iterative-amount="circumstanceRoll"]').closest(
      '.manager-iterative-circumstances-field'
    );
    const tokens = [
      ...field.querySelectorAll(':scope .fab-expr-token, :scope [role="group"] button'),
    ].map((token) => token.textContent.trim());
    assert.deepEqual(tokens, [], 'no quick-add property buttons sit under it');
    await change('[data-iterative-amount="circumstanceRoll"]', '2d6');
    assert.equal(lastBlock().roll, '2d6');
    await change('[data-iterative-amount="circumstanceRoll"]', '1d100 +');
    assert.ok(Boolean($('[data-issue-code="iterativeCircumstanceRollInvalid"]')));
  });

  it('states each range’s exact odds, and Follow-up only for none', async () => {
    await open();
    const odds = (id) => $(`${ROW(id)} [data-iterative-circumstance-odds]`).textContent.trim();
    assert.deepEqual(['normal', 'good', 'poor'].map(odds), [
      rendered(`${CIRCUMSTANCE_COPY}.OddsExact`, { percent: 75 }),
      rendered(`${CIRCUMSTANCE_COPY}.OddsExact`, { percent: 25 }),
      localized(`${CIRCUMSTANCE_COPY}.FollowOnly`),
    ]);
  });

  it('draws every row open, with no disclosure', async () => {
    await open();
    assert.equal($$('[data-iterative-circumstance-row]').length, 3);
    assert.equal($$('[data-sortable-disclosure]').length, 0);
    assert.equal($$('.fabricate-sortable-list-body[hidden]').length, 0);
    assert.ok(
      Boolean($(`${ROW('good')} [data-iterative-circumstance-follow="always"]`)),
      'the body shows'
    );
  });

  it('puts each control of a row under its own visible label, in prototype order', async () => {
    await open();
    const captions = (id) =>
      $$(`${ROW(id)} .fabricate-field > span:first-child`).map((span) => span.textContent.trim());
    assert.deepEqual(captions('normal').slice(0, 4), [
      localized(`${CIRCUMSTANCE_COPY}.NameField`),
      localized(`${CIRCUMSTANCE_COPY}.Colour`),
      localized(`${CIRCUMSTANCE_COPY}.Roll`),
      localized(`${CIRCUMSTANCE_COPY}.Bonus`),
    ]);
    const field = (name) => $(`${ROW('normal')} [data-iterative-circumstance-field="${name}"]`);
    assert.ok(field('roll').contains($(`${ROW('normal')} [data-iterative-circumstance-min]`)));
    assert.ok(field('roll').contains($(`${ROW('normal')} [data-iterative-circumstance-max]`)));
    assert.ok(field('roll').contains($(`${ROW('normal')} [data-iterative-circumstance-odds]`)));
    assert.ok(field('bonus').contains($(`${ROW('normal')} [data-iterative-circumstance-bonus]`)));
    assert.ok(field('colour').contains($(`${ROW('normal')} .manager-color-picker-trigger`)));
    const rollGroup = field('roll');
    assert.equal(rollGroup.getAttribute('role'), 'group', 'the two range ends form one group');
    const namedBy = document.querySelector(`#${rollGroup.getAttribute('aria-labelledby')}`);
    assert.equal(
      namedBy?.textContent.trim(),
      localized(`${CIRCUMSTANCE_COPY}.Roll`),
      'named by its visible caption'
    );
  });

  it('closes a Roll again follower with its roll tail, and only then', async () => {
    await open();
    const tail = (id) =>
      mentions(
        $(`${ROW(id)} [data-iterative-circumstance-follow]`).textContent,
        `${CIRCUMSTANCE_COPY}.RollAgainTail`
      );
    assert.ok(tail('normal'), 'Roll again');
    await choose(`${ROW('normal')} [data-iterative-circumstance-next]`, 'poor');
    assert.ok(!tail('normal'), 'another circumstance');
  });

  it('renames a row without touching its id, and refuses a name another holds', async () => {
    await open();
    await change('[data-iterative-circumstance-name="good"]', 'Great');
    const good = lastBlock().list.find((item) => item.id === 'good');
    assert.equal(good.label, 'Great');
    assert.deepEqual(rowIds(), ['normal', 'good', 'poor']);
    const writes = ctx.calls.updates.length;
    await change('[data-iterative-circumstance-name="good"]', 'normal');
    assert.equal(ctx.calls.updates.length, writes, 'a repeated name is not written');
    assert.ok(Boolean($(`${ROW('good')} [data-iterative-name-error="duplicate"]`)));
  });

  it('picks a tint from the popover', async () => {
    await open();
    await press(`${ROW('poor')} .manager-color-picker-trigger`);
    assert.equal(
      $(`${ROW('poor')} .manager-color-picker-trigger`).getAttribute('aria-expanded'),
      'true'
    );
    const tile = document.querySelector('[data-manager-color-token="rose"]');
    assert.ok(Boolean(tile), 'the palette offers rose');
    tile.click();
    await settle();
    assert.equal(lastBlock().list.find((item) => item.id === 'poor').tint, 'rose');
  });

  it('writes each range end, a blank one as no end rather than 0', async () => {
    await open();
    await change(`${ROW('normal')} [data-iterative-circumstance-min]`, '5');
    assert.deepEqual(lastBlock().list[0].range, { min: 5, max: 75 });
    await change(`${ROW('normal')} [data-iterative-circumstance-max]`, '');
    assert.deepEqual(lastBlock().list[0].range, { min: 5, max: null });
    await change(`${ROW('normal')} [data-iterative-circumstance-min]`, '');
    assert.equal(lastBlock().list[0].range, null, 'both ends blank is no range');
  });

  it('writes the check bonus', async () => {
    await open();
    const input = $(`${ROW('normal')} [data-iterative-circumstance-bonus]`);
    input.value = '+3';
    input.dispatchEvent(new Event('blur'));
    await settle();
    assert.equal(lastBlock().list[0].checkBonus, 3);
  });

  it('sets what follows: Poor, then only on a roll, then always, keeping the roll', async () => {
    await open();
    await choose(`${ROW('normal')} [data-iterative-circumstance-next]`, 'poor');
    assert.deepEqual(lastBlock().list[0].next, {
      circumstanceId: 'poor',
      always: true,
      roll: '1d100',
      range: { min: 1, max: 100 },
    });
    await press(`${ROW('normal')} [data-iterative-circumstance-follow-mode="rolled"]`);
    assert.equal(lastBlock().list[0].next.always, false);
    assert.ok(Boolean($(`${ROW('normal')} [data-iterative-circumstance-follow="rolled"]`)));
    await change(`${ROW('normal')} [data-iterative-amount="circumstanceFollowRoll"]`, '1d20');
    await press(`${ROW('normal')} [data-iterative-circumstance-follow-mode="always"]`);
    assert.deepEqual(lastBlock().list[0].next, {
      circumstanceId: 'poor',
      always: true,
      roll: '1d20',
      range: { min: 1, max: 100 },
    });
    await choose(`${ROW('normal')} [data-iterative-circumstance-next]`, ':roll');
    assert.equal(lastBlock().list[0].next, null);
  });

  it('adds a lavender, unranged circumstance through the dashed adder', async () => {
    await open();
    assert.ok(!$('[data-iterative-circumstances] [data-recipe-add]'), 'not a KindAdder');
    const adder = $('[data-iterative-add-circumstance]');
    assert.ok(adder.classList.contains('is-dashed') || adder.className.includes('dashed'));
    await press('[data-iterative-add-circumstance]');
    const added = lastBlock().list.at(-1);
    assert.deepEqual(
      { id: added.id, label: added.label, tint: added.tint, range: added.range },
      { id: 'newCircumstance', label: 'New circumstance', tint: 'lavender', range: null }
    );
    assert.deepEqual(rowIds(), ['normal', 'good', 'poor', 'newCircumstance']);
  });

  it('moves a row', async () => {
    await open();
    await press(`${ROW('poor')} [data-sortable-move="up"]`);
    assert.deepEqual(
      lastBlock().list.map((item) => item.id),
      ['normal', 'poor', 'good']
    );
  });

  it('confirms a delete naming where it is used, and Cancel keeps the row', async () => {
    await open({ confirmed: false });
    await press('[data-iterative-circumstance-delete="normal"]');
    assert.equal(ctx.calls.dialogs.length, 1, 'asked first');
    const [, good] = CIRCUMSTANCES.list;
    const [planish] = library(CIRCUMSTANCES).actions;
    assert.deepEqual(deleteLines(), [
      rendered(`${ITERATIVE_COPY}.UseRule`, { name: planish.label }),
      localized(`${CIRCUMSTANCE_COPY}.UseStart`),
      rendered(`${CIRCUMSTANCE_COPY}.UseFollow`, { name: good.label }),
    ]);
    assert.equal(ctx.calls.updates.length, 0);
    assert.deepEqual(rowIds(), ['normal', 'good', 'poor']);
  });

  it('removes a row once confirmed', async () => {
    await open();
    await press('[data-iterative-circumstance-delete="poor"]');
    assert.equal(ctx.calls.dialogs.length, 1);
    assert.deepEqual(
      lastBlock().list.map((item) => item.id),
      ['normal', 'good']
    );
  });

  it('marks an empty list while on', async () => {
    await open({ circumstances: { ...CIRCUMSTANCES, startId: null, list: [] } });
    const line = $(
      '[data-iterative-circumstances][data-enabled] [data-issue-code="iterativeCircumstancesEmpty"]'
    );
    assert.equal(line.textContent.trim(), localized(`${CIRCUMSTANCE_COPY}.EmptyList`));
    await press('[data-iterative-add-circumstance]');
    assert.equal(lastBlock().startId, 'newCircumstance', 'the first one added is the start');
  });

  it('keeps an unreadable block as authored, read only', async () => {
    await open({ circumstances: { enabled: true, list: 'Normal' } });
    assert.ok(
      Boolean(
        $(
          '[data-iterative-circumstances] [data-iterative-blocking-notice][data-issue-code="iterativeCircumstancesInvalid"]'
        )
      )
    );
    assert.ok(!$('[data-iterative-circumstances-switch]'));
    assert.ok(!$('[data-iterative-circumstance-list]'));
    assert.equal(ctx.calls.updates.length, 0);
  });

  it('samples a roll that is not exact through one seeded Twister, drawn 4000 times', async () => {
    const built = [];
    let draws = 0;
    // A scripted stream: three in four draws face 5 (total 10), the fourth face 45 (total 90).
    const stream = [0.9, 0.9, 0.1, 0.9];
    class CountingTwister {
      constructor(seed) {
        built.push(seed);
      }
      random() {
        const u = stream[draws % stream.length];
        draws += 1;
        return u;
      }
    }
    await openCard(
      { circumstances: { ...CIRCUMSTANCES, roll: '1d50 * 2' } },
      { Twister: CountingTwister }
    );
    assert.deepEqual(built, [CIRCUMSTANCE_ODDS_SEED], 'built once with the seed');
    assert.equal(draws, ODDS_SAMPLES);
    assert.equal(ODDS_SAMPLES, 4000);
    const odds = (id) => $(`${ROW(id)} [data-iterative-circumstance-odds]`).textContent.trim();
    assert.deepEqual(
      [odds('normal'), odds('good')],
      [
        rendered(`${CIRCUMSTANCE_COPY}.OddsSampled`, { percent: 75 }),
        rendered(`${CIRCUMSTANCE_COPY}.OddsSampled`, { percent: 25 }),
      ]
    );
    assert.ok(
      !$('[data-iterative-circumstances] [data-expr-input-reading]'),
      'a roll that is not exact draws no summary either'
    );
  });

  describe('the card’s expression reads, delete confirms and row controls', () => {
    const reads = (amount, extra = {}) => ({ amount, when: { combine: 'all' }, ...extra });
    /** A library naming Good only through expressions: a cost, two effects, a Modifier, an every-session amount and both rolls. */
    const expressionState = (base) => ({
      ...base,
      counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
      statuses: [{ id: 'blessed', label: 'Blessed', maxStacks: 1 }],
      actions: [
        {
          ...base.actions[0],
          id: 'tap',
          label: 'Tap',
          availability: { combine: 'all', rules: [] },
          costs: [
            { id: 'pay', counterId: 'heat', amount: '@circumstance.good', needsEnough: false },
          ],
        },
        {
          ...base.actions[0],
          id: 'warm',
          label: 'Warm',
          availability: { combine: 'all', rules: [] },
          effects: [
            {
              id: 'gain',
              op: 'add',
              target: { kind: 'counter', counterId: 'heat' },
              ...reads('1 + @circumstance.good'),
            },
          ],
        },
        {
          ...base.actions[0],
          id: 'bless',
          label: 'Bless',
          availability: { combine: 'all', rules: [] },
          effects: [
            {
              id: 'grant',
              op: 'apply',
              target: { kind: 'status', statusId: 'blessed' },
              ...reads('@circumstance.good'),
            },
          ],
        },
      ],
      actionAdjustments: [
        {
          id: 'luck',
          name: 'Luck',
          op: 'add',
          target: 'increase',
          counterId: 'heat',
          from: { kind: 'all' },
          ...reads('@circumstance.good'),
          when: { combine: 'all', rules: [] },
        },
      ],
      everySession: [
        {
          id: 'drift',
          description: 'Drift',
          op: 'subtract',
          target: { kind: 'counter', counterId: 'heat' },
          ...reads('@circumstance.good'),
        },
      ],
      circumstances: {
        ...CIRCUMSTANCES,
        roll: '1d100 + @circumstance.good',
        list: CIRCUMSTANCES.list.map((item) =>
          item.id === 'poor'
            ? {
                ...item,
                next: {
                  circumstanceId: 'normal',
                  always: false,
                  roll: '1d20 + @circumstance.good',
                  range: { min: 1, max: 10 },
                },
              }
            : item
        ),
      },
    });

    it('lists every expression that reads the circumstance in its delete confirm', async () => {
      await open({ state: expressionState, confirmed: false });
      await press('[data-iterative-circumstance-delete="good"]');
      const lines = deleteLines();
      const { actions, actionAdjustments, everySession } = expressionState(library(null));
      const [tap, warm, bless] = actions;
      const use = (kind, name) => rendered(`${ITERATIVE_COPY}.${kind}`, { name });
      const expected = [
        use('UseCost', tap.label),
        use('UseEffect', warm.label),
        use('UseEffect', bless.label),
        use('UseAdjustment', actionAdjustments[0].name),
        use('UseEverySession', everySession[0].description),
        localized(`${CIRCUMSTANCE_COPY}.UseRoll`),
        rendered(`${CIRCUMSTANCE_COPY}.UseFollowRoll`, { name: CIRCUMSTANCES.list[2].label }),
      ];
      for (const line of expected) assert.ok(lines.includes(line), `${line} is listed`);
    });

    it('lists the step lists that allow the circumstance in its delete confirm', async () => {
      const recipes = [
        {
          id: 'r-blade',
          name: 'Blade',
          craftingSystemId: 'ironworks',
          iterative: {
            counters: [],
            step: { circumstances: { mode: 'only', circumstanceIds: ['normal'] } },
          },
        },
      ];
      await open({ confirmed: false, recipes });
      await press('[data-iterative-circumstance-delete="normal"]');
      const lines = deleteLines();
      const stepOne = rendered(`${ITERATIVE_COPY}.UseStepFallback`, { number: 1 });
      assert.ok(
        lines.includes(
          rendered(`${ITERATIVE_COPY}.UseStep`, { recipe: recipes[0].name, step: stepOne })
        ),
        'the step list'
      );
      assert.ok(
        lines.includes(
          rendered(`${CIRCUMSTANCE_COPY}.UseFollow`, { name: CIRCUMSTANCES.list[1].label })
        )
      );
    });

    it('turns off and on again with a list, keeping it unseeded', async () => {
      await open();
      await press('[data-iterative-circumstances-switch]');
      await press('[data-iterative-circumstances-switch]');
      assert.equal(lastBlock().enabled, true);
      assert.deepEqual(
        lastBlock().list.map((item) => item.id),
        ['normal', 'good', 'poor']
      );
    });

    it('marks the missing start once the start circumstance is removed', async () => {
      await open();
      assert.ok(!$('[data-issue-code="iterativeCircumstanceStartMissing"]'));
      await press('[data-iterative-circumstance-delete="normal"]');
      assert.ok(Boolean($('[data-issue-code="iterativeCircumstanceStartMissing"]')));
    });

    it('announces a delete through the card’s live region', async () => {
      await open();
      await press('[data-iterative-circumstance-delete="poor"]');
      assert.equal(
        $('[data-iterative-circumstances-status]').textContent.trim(),
        rendered(`${CIRCUMSTANCE_COPY}.Deleted`, { name: CIRCUMSTANCES.list[2].label })
      );
      assert.equal($('[data-iterative-circumstances-status]').getAttribute('aria-live'), 'polite');
    });

    it('moves focus to the next remove control after a delete', async () => {
      await open();
      await press('[data-iterative-circumstance-delete="good"]');
      assert.ok(
        document.activeElement === $('[data-iterative-circumstance-delete="poor"]'),
        'the next row’s remove control has focus'
      );
    });

    it('focuses and selects the added row’s name', async () => {
      await open();
      await press('[data-iterative-add-circumstance]');
      const input = $('[data-iterative-circumstance-name="newCircumstance"]');
      assert.ok(document.activeElement === input, 'the new name has focus');
      assert.equal(input.selectionStart, 0);
      assert.equal(input.selectionEnd, input.value.length);
    });

    it('marks both range ends of an overlapping row, which the odds describe, with no row hidden', async () => {
      const list = CIRCUMSTANCES.list.map((item) =>
        item.id === 'normal' ? { ...item, range: { min: 1, max: 80 } } : item
      );
      await open({ circumstances: { ...CIRCUMSTANCES, list } });
      assert.equal($$('[data-sortable-disclosure]').length, 0);
      assert.equal($$('.fabricate-sortable-list-body[hidden]').length, 0);
      for (const end of ['min', 'max']) {
        const input = $(`${ROW('good')} [data-iterative-circumstance-${end}]`);
        assert.equal(input.getAttribute('aria-invalid'), 'true');
        const ids = input.getAttribute('aria-describedby').split(' ');
        assert.ok(ids.includes('iterative-circumstance-odds-good'));
        const fault = target.querySelector(`[id="${ids.find((id) => id.includes('faults'))}"]`);
        assert.equal(fault?.getAttribute('data-issue-code'), 'iterativeCircumstanceRangesOverlap');
      }
      const normalMin = $(`${ROW('normal')} [data-iterative-circumstance-min]`);
      assert.ok(!normalMin.hasAttribute('aria-invalid'));
      assert.equal(
        normalMin.getAttribute('aria-describedby'),
        'iterative-circumstance-odds-normal'
      );
    });
  });

  describe('each Circumstances View Lab case reaches its selector over its lab state', () => {
    const CARD_CASES = VIEW_LAB_CASES.filter(
      (viewCase) =>
        viewCase.id.startsWith('manager-iterative-sessions-circumstances') &&
        viewCase.query?.dialog !== 'open'
    );
    it('covers the card’s seven frames', () => assert.equal(CARD_CASES.length, 7));
    for (const viewCase of CARD_CASES) {
      it(viewCase.id, async () => {
        await open({ state: LAB_CIRCUMSTANCE_STATES[viewCase.query.iterative] });
        const clicks = viewCase.steps.filter(
          (step) => typeof step === 'object' && !step.scroll && !step.selector.startsWith('#')
        );
        for (const step of clicks) await press(step.selector);
        assert.ok(Boolean($(viewCase.expectSelector)), viewCase.expectSelector);
      });
    }
  });
});
