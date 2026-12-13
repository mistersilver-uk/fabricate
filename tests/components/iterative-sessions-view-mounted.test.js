/**
 * The Sessions screen, mounted over the real route model and library section: the
 * policy writes, the character table's draft of deltas, its Save and both Retries, the refresh on
 * a supply-only `updateActor` and on a world-time tick, and the route-exit guard of unsaved rows.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { get, writable } from 'svelte/store';

import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import {
  buildRouteExitGuards,
  confirmRouteExitGuards,
  runRouteExitGuard,
} from '../../src/ui/svelte/apps/manager/routeExitGuards.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { SESSION_SAVE_IDLE } from '../../src/ui/svelte/stores/adminSessionSupplySection.js';
import { makeHooks } from '../helpers/foundryBridgeEnv.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/SessionsView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const HOUR = 3600;
const NOW = 100 * HOUR;
const BOTH = { mode: 'both', start: 3, every: 8, unit: 'hours', bankLimited: true, bankLimit: 5 };
const SESSIONS = 'FABRICATE.Admin.Manager.Iterative.Sessions';
const PAGINATION = 'FABRICATE.Admin.Manager.Pagination';
const text = (key) => game.i18n.localize(key);

/** Brenna and Idrin hold entries, Wren none (so `start`), and Idrin is played by Ana. */
const ACTORS = () =>
  new Map([
    [
      'brenna',
      { name: 'Brenna Ashfall', playerName: '', entry: { available: 2, accruedThrough: NOW } },
    ],
    [
      'idrin',
      { name: 'Idrin Vale', playerName: 'Ana', entry: { available: 4, accruedThrough: NOW } },
    ],
    ['wren', { name: 'Wren Ashby', playerName: '', entry: undefined }],
  ]);

const nameOf = (actorId) => ACTORS().get(actorId).name;

let View;
let createRoute;
let APP_LOCALIZER;
let mounted = null;
let target = null;
let ctx = null;
let hooks = null;

/** A recording `Hooks` for the world-time and roster subscriptions the screen makes. */
function installHooks() {
  // ratchet-exempt(lint): the screen's subscriptions read Foundry's `Hooks` global, as the shell does
  globalThis.Hooks = makeHooks();
  return globalThis.Hooks;
}

function makeContext({ policy = BOTH, answers = [], confirm = 'discard', roster } = {}) {
  const calls = { updates: [], sent: [], prompts: [] };
  const actors = roster ? new Map(roster) : ACTORS();
  const clock = { now: NOW };
  const queue = [...answers];
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'ironworks',
        name: 'Ironworks',
        resolutionMode: 'iterative',
        iterative: {
          version: ITERATIVE_LIBRARY_VERSION,
          counters: [],
          actions: [],
          sessionSupply: policy,
        },
      },
    ],
  ]);
  const selectedSystemId = writable('ironworks');
  const services = {
    notify: { error: () => {} },
    getRecipeManager: () => ({ getRecipes: () => [] }),
    getWorldTime: () => clock.now,
    getSessionSupplyRoster: () =>
      [...actors].map(([actorId, row]) => ({ actorId, img: '', derived: null, ...row })),
    adjustCraftingSessions: async (request) => {
      calls.sent.push(structuredClone(request));
      const answer = queue.shift();
      if (answer instanceof Error) throw answer;
      return answer ? answer(request) : applyAll(request);
    },
    getCraftingSystemManager: () => ({
      getSystem: () => live.get('system'),
      updateSystem: async (id, patch) => {
        calls.updates.push(structuredClone(patch.iterative));
        live.set('system', { ...live.get('system'), ...iterativeLibraryEntry(patch.iterative) });
      },
    }),
  };
  /** The elected GM's own answer: every row applied to the fake actors as a delta. */
  function applyAll(request) {
    const results = request.adjustments.map(({ actorId, delta }) => {
      const row = actors.get(actorId);
      const available = Math.max(0, (row.entry?.available ?? 3) + delta);
      row.entry = { available, accruedThrough: clock.now };
      return { actorId, success: true, available };
    });
    return { success: true, results };
  }
  const section = createIterativeLibrarySection({
    services,
    selectedSystemId,
    refresh: async () => {},
    confirmDiscardDirty: async (key) => {
      calls.prompts.push(key);
      return confirm;
    },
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
  return { calls, actors, clock, section, route, live, selectedSystemId };
}

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

async function open(options = {}) {
  ctx = makeContext(options);
  ctx.route.watchRuns('iterative-sessions');
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  const context = new Map([[APP_LOCALIZER, text]]);
  mounted = mount(View, { target, props: { route: ctx.route, text }, context });
  await settle();
  return ctx;
}

const $ = (selector) => target.querySelector(selector);
const rowOf = (id) => $(`[data-iterative-supply-row="${id}"]`);
const countOf = (id) => Number($(`[data-iterative-supply-count="${id}"]`).value);
const dirtyText = () => $('[data-iterative-supply-dirty]').textContent.trim();
async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}
async function choose(attribute, value) {
  const radio = $(`[${attribute}="${value}"] input`);
  assert.ok(Boolean(radio), `${attribute}=${value} is not on the page`);
  radio.checked = true;
  radio.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}
async function search(term) {
  const input = $('[data-iterative-supply-search]');
  input.value = term;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}
/** `total` characters, the first `matching` of them named "Forge Smith n" and the rest "Char n". */
const rosterOf = (total, matching = 0) =>
  Array.from({ length: total }, (_unused, index) => [
    `c${index}`,
    {
      name: index < matching ? `Forge Smith ${index}` : `Char ${index}`,
      playerName: '',
      entry: { available: 1, accruedThrough: NOW },
    },
  ]);
const captionOf = () =>
  $('[data-iterative-supply-table] .fabricate-data-table-count').textContent.trim();
const stepUp = (id) => press(`[data-iterative-supply-row="${id}"] [data-stepper-increment]`);

describe('the Sessions screen', () => {
  let restoreI18n;
  before(async () => {
    View = await managerComponent(VIEW);
    ({ createIterativeRouteModel: createRoute } = await managerModule(MODEL));
    ({ APP_LOCALIZER } = await managerModule('src/ui/svelte/util/appLocalizer.js'));
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    delete globalThis.Hooks;
    hooks = null;
    await new Promise((resolve) => setImmediate(resolve));
  });

  after(() => {
    restoreI18n();
    disposeManagerSuite();
  });

  it('draws one supply card with the source, the Game time well and the table, and no page header', async () => {
    await open();
    assert.ok(!$('header'), 'the shell draws the header; the screen draws none');
    assert.ok(!$('h1'));
    assert.ok($('[data-iterative-supply-mode="both"]').classList.contains('is-active'));
    assert.equal(
      $('[data-iterative-supply-summary]').textContent.trim(),
      rendered(`${SESSIONS}.SummaryBothBanked`, {
        every: BOTH.every,
        unit: localized(`${SESSIONS}.UnitHours`),
        bankLimit: BOTH.bankLimit,
      })
    );
    assert.ok(Boolean($('[data-iterative-supply-card] .fab-well [data-iterative-supply-every]')));
    assert.deepEqual([countOf('brenna'), countOf('idrin'), countOf('wren')], [2, 4, 3]);
    assert.ok(
      rowOf('idrin').textContent.includes(
        rendered(`${SESSIONS}.PlayedBy`, { player: ACTORS().get('idrin').playerName })
      )
    );
    assert.ok(!mentions(rowOf('brenna').textContent, `${SESSIONS}.PlayedBy`), 'no player, no line');
    assert.equal(dirtyText(), rendered(`${SESSIONS}.NoChanges`));
    assert.equal(
      $('[data-iterative-supply-table] .fabricate-data-table-count').textContent.trim(),
      rendered(`${SESSIONS}.TableCount`, { shown: 3, total: 3 }),
      'the rows shown are counted once, in the caption'
    );
    assert.equal($('[data-iterative-supply-table] .fabricate-search-count').textContent, '');
  });

  it('words each source and its bank limit in the summary, one unit in the singular', async () => {
    const unit = (name) => localized(`${SESSIONS}.${name}`);
    const cases = [
      [{ mode: 'none' }, rendered(`${SESSIONS}.SummaryNone`)],
      [{ mode: 'gm' }, rendered(`${SESSIONS}.SummaryGm`)],
      [
        { mode: 'time', every: 6, unit: 'hours', bankLimited: true, bankLimit: 7 },
        rendered(`${SESSIONS}.SummaryTimeBanked`, {
          every: 6,
          unit: unit('UnitHours'),
          bankLimit: 7,
        }),
      ],
      [
        { mode: 'time', every: 1, unit: 'hours', bankLimited: false, bankLimit: 7 },
        rendered(`${SESSIONS}.SummaryTime`, { every: 1, unit: unit('UnitHour') }),
      ],
      [
        { mode: 'both', every: 3, unit: 'days', bankLimited: false, bankLimit: 7 },
        rendered(`${SESSIONS}.SummaryBoth`, { every: 3, unit: unit('UnitDays') }),
      ],
      [
        { mode: 'both', every: 1, unit: 'days', bankLimited: true, bankLimit: 7 },
        rendered(`${SESSIONS}.SummaryBothBanked`, {
          every: 1,
          unit: unit('UnitDay'),
          bankLimit: 7,
        }),
      ],
    ];
    for (const [policy, expected] of cases) {
      await open({ policy });
      assert.equal($('[data-iterative-supply-summary]').textContent.trim(), expected, policy.mode);
      unmount(mounted);
      mounted = null;
      target.remove();
    }
  });

  it('reads the rows a search matches over the whole roster, in the caption only', async () => {
    await open({ roster: rosterOf(36, 4) });
    const caption = (shown) => rendered(`${SESSIONS}.TableCount`, { shown, total: 36 });
    assert.equal(captionOf(), caption(36));
    await search('forge');
    assert.equal(captionOf(), caption(4));
    await search('nobody');
    assert.equal(captionOf(), caption(0));
    await search('');
    assert.equal(target.textContent.split(caption(36)).length - 1, 1, 'stated once');
  });

  it('reads a roster of one in the singular and an empty roster with no search', async () => {
    await open({ roster: rosterOf(1) });
    assert.equal(captionOf(), rendered(`${SESSIONS}.TableCountOne`, { shown: 1 }));
    await search('nobody');
    assert.equal(captionOf(), rendered(`${SESSIONS}.TableCountOne`, { shown: 0 }));
    await search('');
    unmount(mounted);
    mounted = null;
    target.remove();
    await open({ roster: [] });
    assert.equal(captionOf(), rendered(`${SESSIONS}.TableCount`, { shown: 0, total: 0 }));
    assert.ok(!$('[data-iterative-supply-search]'), 'no search on an empty roster');
  });

  it('writes each source as it is chosen, and turns the starting count off under No limit', async () => {
    const { calls } = await open();
    for (const mode of ['none', 'time', 'gm', 'both']) {
      await choose('data-iterative-supply-mode', mode);
      assert.deepEqual(calls.updates.at(-1).sessionSupply, { ...BOTH, mode }, mode);
    }
    await choose('data-iterative-supply-mode', 'none');
    assert.equal($('[data-iterative-supply-start] input').disabled, true);
    assert.equal($('[data-iterative-supply-every]').disabled, true, 'the well is off too');
    assert.equal($('[data-iterative-supply-count="brenna"]').disabled, true, 'and the counts');
    assert.equal($('[data-iterative-supply-add-all]').disabled, true);
    const table = $('[data-iterative-supply-table]');
    assert.ok(!table.hasAttribute('aria-disabled'), 'the table itself stays readable');
    await search('idrin');
    assert.deepEqual(
      [...target.querySelectorAll('[data-iterative-supply-row]')].map(
        (row) => row.dataset.iterativeSupplyRow
      ),
      ['idrin'],
      'and searchable'
    );
  });

  it('turns the bank limit off with its No limit segment', async () => {
    const { calls } = await open({ policy: { ...BOTH, mode: 'time' } });
    await choose('data-iterative-supply-bank', 'none');
    assert.equal(calls.updates.at(-1).sessionSupply.bankLimited, false);
    assert.equal($('[data-iterative-supply-bank-limit] input').disabled, true);
    assert.equal($('[data-iterative-supply-count="brenna"]').disabled, true, 'no grants by hand');
  });

  it('holds a stepped row as a change with its Undo, and undoes it', async () => {
    await open();
    await stepUp('brenna');
    assert.equal(countOf('brenna'), 3);
    assert.ok(rowOf('brenna').hasAttribute('data-dirty'));
    assert.ok(rowOf('brenna').classList.contains('is-tone-info'), "DataTable's info tone");
    assert.ok(!rowOf('idrin').classList.contains('is-tone-info'));
    const undo = rowOf('brenna').querySelector('[data-iterative-supply-undo]');
    assert.equal(undo.disabled, false);
    assert.equal(
      undo.getAttribute('aria-label'),
      rendered(`${SESSIONS}.Undo`, { name: nameOf('brenna'), count: 2 })
    );
    assert.equal(dirtyText(), rendered(`${SESSIONS}.Unsaved`, { count: 1 }));
    assert.equal(
      rowOf('idrin').querySelector('[data-iterative-supply-undo]').getAttribute('aria-label'),
      rendered(`${SESSIONS}.NoUndo`, { name: nameOf('idrin') })
    );
    await press('[data-iterative-supply-row="brenna"] [data-iterative-supply-undo]');
    assert.equal(countOf('brenna'), 2);
    assert.ok(!rowOf('brenna').hasAttribute('data-dirty'));
    assert.ok(!rowOf('brenna').classList.contains('is-tone-info'));
  });

  it('adds one to the rows a search shows, then discards every change', async () => {
    await open();
    await search('ash');
    const add = $('[data-iterative-supply-add-all]');
    assert.equal(add.textContent.trim(), rendered(`${SESSIONS}.AddShown`, { count: 2 }));
    assert.equal(captionOf(), rendered(`${SESSIONS}.TableCount`, { shown: 2, total: 3 }));
    await press('[data-iterative-supply-add-all]');
    await search('');
    assert.deepEqual([countOf('brenna'), countOf('idrin'), countOf('wren')], [3, 4, 4]);
    assert.equal(dirtyText(), rendered(`${SESSIONS}.Unsaved`, { count: 2 }));
    await press('[data-iterative-supply-discard]');
    assert.deepEqual([countOf('brenna'), countOf('wren')], [2, 3]);
    await search('zz');
    assert.equal($('[data-iterative-supply-table]').dataset.iterativeSupplyEmpty, 'search');
  });

  it('saves the changes as deltas under one requestId, and keeps a refused row unsaved', async () => {
    const partly = (request) => ({
      success: false,
      results: [
        { actorId: 'brenna', success: true, available: 4 },
        { actorId: 'idrin', success: false, reason: 'actor-not-found' },
      ],
      retry: { ...request, requestId: 'fresh', adjustments: [request.adjustments[1]] },
    });
    const { calls } = await open({ answers: [partly] });
    await stepUp('brenna');
    await stepUp('brenna');
    await stepUp('idrin');
    await press('[data-iterative-supply-save]');
    assert.equal(calls.sent.length, 1);
    assert.deepEqual(calls.sent[0].adjustments, [
      { actorId: 'brenna', delta: 2 },
      { actorId: 'idrin', delta: 1 },
    ]);
    assert.ok(!rowOf('brenna').hasAttribute('data-dirty'));
    assert.ok(rowOf('idrin').hasAttribute('data-dirty'), 'the refused row stays unsaved');
    assert.ok(rowOf('idrin').classList.contains('is-tone-danger'), "in DataTable's danger tone");
    const notice = $('[data-iterative-supply-failed="actor-not-found"]');
    assert.ok(notice?.classList.contains('is-danger'), 'under a danger Notice naming the reason');
    assert.equal(notice.getAttribute('role'), 'alert', 'assertive: it reports a failed Save');
    assert.ok(
      notice.textContent.includes(
        rendered(`${SESSIONS}.FailedNamedOne`, { name: nameOf('idrin') })
      ),
      'naming the row'
    );
    assert.equal(
      notice.nextElementSibling,
      $('[data-iterative-supply-table]'),
      'above the table, not under its pager'
    );
    await press('[data-iterative-supply-failed] [data-notice-action]');
    assert.notEqual(calls.sent[1].requestId, calls.sent[0].requestId, 'answered rows: a fresh id');
    assert.deepEqual(calls.sent[1].adjustments, [{ actorId: 'idrin', delta: 1 }]);
    assert.ok(!rowOf('idrin').hasAttribute('data-dirty'));
  });

  it('retries a Save that got no answer under its own requestId', async () => {
    const { calls } = await open({ answers: [new Error('socket closed')] });
    await stepUp('wren');
    await press('[data-iterative-supply-save]');
    assert.ok(rowOf('wren').hasAttribute('data-dirty'));
    assert.equal($('[data-iterative-supply-count="wren"]').disabled, true, 'held for the Retry');
    await press('[data-iterative-supply-failed] [data-notice-action]');
    assert.equal(calls.sent[1].requestId, calls.sent[0].requestId);
    assert.deepEqual(calls.sent[1].adjustments, calls.sent[0].adjustments);
  });

  it('shows the Save busy while it is in flight', async () => {
    await open({ answers: [() => new Promise(() => {})] });
    await stepUp('brenna');
    await press('[data-iterative-supply-save]');
    assert.equal($('[data-iterative-supply-save]').getAttribute('aria-busy'), 'true');
    assert.equal(
      $('[data-iterative-supply-save]').textContent.trim(),
      localized(`${SESSIONS}.Saving`)
    );
    assert.ok(!mentions($('[data-iterative-supply-save]').textContent, `${SESSIONS}.Save`));
  });

  it('names every character a Save left unsaved', async () => {
    await open({ answers: [new Error('socket closed')] });
    await stepUp('brenna');
    await stepUp('wren');
    await press('[data-iterative-supply-save]');
    const names = game.i18n
      .getListFormatter({ style: 'long', type: 'conjunction' })
      .format([nameOf('brenna'), nameOf('wren')]);
    assert.ok(
      $('[data-iterative-supply-failed]').textContent.includes(
        rendered(`${SESSIONS}.FailedNamed`, { count: 2, names })
      )
    );
  });

  it('counts the characters a Save left unsaved when the roster no longer holds them', async () => {
    const { actors, section } = await open({ answers: [new Error('socket closed')] });
    await stepUp('brenna');
    await press('[data-iterative-supply-save]');
    actors.delete('brenna');
    section.refreshSessionRoster();
    await settle();
    const failed = () => $('[data-iterative-supply-failed]').textContent;
    assert.ok(failed().includes(localized(`${SESSIONS}.FailedOne`)), 'one character');
    assert.ok(!mentions(failed(), `${SESSIONS}.FailedNamedOne`), 'no name to give');
  });

  it('counts several unsaved characters the roster no longer holds, naming none', async () => {
    const { actors, section } = await open({ answers: [new Error('socket closed')] });
    await stepUp('brenna');
    await stepUp('wren');
    await press('[data-iterative-supply-save]');
    actors.delete('brenna');
    actors.delete('wren');
    section.refreshSessionRoster();
    await settle();
    const failed = $('[data-iterative-supply-failed]').textContent;
    assert.ok(failed.includes(rendered(`${SESSIONS}.Failed`, { count: 2 })));
    assert.ok(!mentions(failed, `${SESSIONS}.FailedNamed`), 'no names to list');
  });

  it('draws no search, "+1" or Save over an empty roster', async () => {
    const { actors, section } = await open();
    actors.clear();
    section.refreshSessionRoster();
    await settle();
    assert.equal($('[data-iterative-supply-table]').dataset.iterativeSupplyEmpty, 'roster');
    assert.ok(!$('[data-iterative-supply-search]'), 'nothing to search');
    assert.ok(!$('[data-iterative-supply-add-all]') && !$('[data-iterative-supply-save]'));
  });

  it('discards the draft on a switch to Game time', async () => {
    const { calls } = await open();
    await stepUp('brenna');
    await choose('data-iterative-supply-mode', 'time');
    assert.equal(calls.updates.at(-1).sessionSupply.mode, 'time');
    assert.equal(dirtyText(), rendered(`${SESSIONS}.NoChanges`));
    assert.equal(countOf('brenna'), 2);
  });

  it('moves a count for a spend landing mid-edit and keeps its change, on a supply-only updateActor', async () => {
    const { actors, section } = await open();
    await stepUp('idrin');
    assert.equal(countOf('idrin'), 5);
    actors.get('idrin').entry = { available: 3, accruedThrough: NOW };
    // What the app shell does on a Session Supply diff: `active-iterative-runs.test.js` drives
    // its real `updateActor` listener through `worldRunsOrSupplyChanged` to this call.
    section.scheduleActiveRunsRefresh();
    await settle();
    assert.equal(countOf('idrin'), 4, 'the spend moved the count and left the +1');
    assert.ok(rowOf('idrin').hasAttribute('data-dirty'));
  });

  it('re-reads the counts at a world-time tick, with no write', async () => {
    hooks = installHooks();
    const { clock, calls } = await open();
    clock.now = NOW + 8 * HOUR;
    hooks.fire('updateWorldTime');
    await settle();
    assert.equal(countOf('brenna'), 3, 'one interval accrued one session');
    assert.equal(calls.sent.length + calls.updates.length, 0);
  });

  it('asks before leaving unsaved rows, then discards or saves them', async () => {
    const leave = async (answer) => {
      const { route, calls } = ctx;
      ctx.calls.prompts.length = 0;
      const guard = route.exitGuards['iterative-sessions'];
      const result = await runRouteExitGuard({ ...guard, skip: () => false }, 'recipes');
      return { result, prompts: [...calls.prompts], answer };
    };
    await open({ confirm: 'discard' });
    await stepUp('brenna');
    const discarded = await leave('discard');
    assert.deepEqual(discarded.prompts, [
      'FABRICATE.Admin.Manager.Iterative.Sessions.DiscardDirtyContent',
    ]);
    assert.equal(discarded.result, true);
    await settle();
    assert.equal(dirtyText(), rendered(`${SESSIONS}.NoChanges`));
    unmount(mounted);
    target.remove();
    await open({ confirm: 'save' });
    await stepUp('brenna');
    const saved = await leave('save');
    assert.equal(saved.result, true);
    assert.deepEqual(ctx.calls.sent[0].adjustments, [{ actorId: 'brenna', delta: 1 }]);
    const clean = await leave('none');
    assert.deepEqual(clean.prompts, [], 'a clean table leaves with no prompt');
  });

  const leaveGuard = () => ({ ...ctx.route.exitGuards['iterative-sessions'], skip: () => false });

  it('stays when the Save a leave asks for refuses a row, and leaves on its Retry', async () => {
    const refused = (request) => ({
      success: false,
      results: request.adjustments.map(({ actorId }) => ({
        actorId,
        success: false,
        reason: 'actor-not-found',
      })),
      retry: { ...request, requestId: 'fresh' },
    });
    await open({ confirm: 'save', answers: [refused] });
    await stepUp('brenna');
    assert.equal(await runRouteExitGuard(leaveGuard(), 'recipes'), false);
    await settle();
    assert.ok(rowOf('brenna').hasAttribute('data-dirty'), 'the refused row stays unsaved');
    assert.equal(await runRouteExitGuard(leaveGuard(), 'recipes'), true, 'its Retry applied');
    assert.equal(ctx.calls.sent.length, 2);
    assert.equal(ctx.calls.sent[1].requestId, 'fresh', 'the Retry, never a second fresh Save');
  });

  it('stays, sending nothing, when the leave asks to Save rows the source no longer grants', async () => {
    const { live, calls } = await open({ confirm: 'save' });
    await stepUp('brenna');
    const system = live.get('system');
    // Another GM's switch to Game time, which this client's draft never heard of.
    live.set('system', {
      ...system,
      iterative: { ...system.iterative, sessionSupply: { ...BOTH, mode: 'time' } },
    });
    await settle();
    assert.equal(await runRouteExitGuard(leaveGuard(), 'recipes'), false);
    assert.equal(calls.sent.length, 0);
  });

  /** The whole route-exit table over a context that wires only the Sessions row. */
  const guardTable = () =>
    buildRouteExitGuards(
      new Proxy(
        {},
        {
          get: (_context, view) =>
            view === 'iterative-sessions'
              ? ctx.route.exitGuards[view]
              : {
                  active: () => false,
                  isDirty: () => false,
                  confirm: () => {},
                  finish: () => true,
                },
        }
      )
    );

  it('asks before a system switch carries away unsaved rows, and keys a pending Retry to its system', async () => {
    const { calls, live, selectedSystemId, route } = await open({
      confirm: 'cancel',
      answers: [new Error('socket closed')],
    });
    await stepUp('brenna');
    // A scope switch keeps the `iterative-sessions` token, so the guard must not waive it.
    assert.equal(await confirmRouteExitGuards(guardTable(), 'iterative-sessions'), false);
    assert.deepEqual(calls.prompts, [
      'FABRICATE.Admin.Manager.Iterative.Sessions.DiscardDirtyContent',
    ]);
    await press('[data-iterative-supply-save]');
    assert.ok($('[data-iterative-supply-failed]'), 'Ironworks awaits its Retry');
    selectedSystemId.set('glassworks');
    live.set('system', { ...live.get('system'), id: 'glassworks', name: 'Glassworks' });
    await settle();
    assert.equal(route.sessionsLocked, false, 'Glassworks is not held by Ironworks’ Retry');
    assert.ok(!$('[data-iterative-supply-failed]'), 'nor shown its failure');
    assert.equal($('[data-iterative-supply-count="idrin"]').disabled, false);
    selectedSystemId.set('ironworks');
    live.set('system', { ...live.get('system'), id: 'ironworks', name: 'Ironworks' });
    await settle();
    assert.equal(route.sessionsLocked, true, 'the Retry still waits in Ironworks');
  });

  it('reads the one lock the store holds, in every Save state', async () => {
    const { route, section, selectedSystemId, live } = await open({
      answers: [() => new Promise(() => {})],
    });
    const same = (label) => assert.equal(route.sessionsLocked, section.sessionDraftLocked(), label);
    same('idle');
    await stepUp('brenna');
    await press('[data-iterative-supply-save]');
    assert.equal(route.sessionsLocked, true);
    same('saving');
    selectedSystemId.set('glassworks');
    live.set('system', { ...live.get('system'), id: 'glassworks' });
    await settle();
    assert.equal(route.sessionsLocked, false);
    same('another system');
    assert.equal(get(section.sessionSave).systemId, 'ironworks', 'the store still holds it');
    assert.deepEqual(route.sessionsSave, SESSION_SAVE_IDLE, 'and Glassworks reads it as at rest');
  });

  it('resets a policy kept as authored to the defaults from its blocking notice', async () => {
    const { calls } = await open({ policy: { mode: 'sometimes' } });
    assert.ok(!$('[data-iterative-supply-card]'), 'only the blocking notice');
    await press('[data-iterative-blocking-notice] [data-notice-action]');
    assert.deepEqual(calls.updates.at(-1).sessionSupply, { ...BOTH, mode: 'none' });
    assert.ok($('[data-iterative-supply-mode="none"]').classList.contains('is-active'));
  });

  it('re-reads a row when its character is renamed, and on no other actor change', async () => {
    hooks = installHooks();
    const { actors } = await open();
    actors.get('brenna').name = 'Brenna Stone';
    hooks.fire('updateActor', { id: 'brenna' }, { system: { attributes: { hp: { value: 3 } } } });
    await settle();
    assert.match(rowOf('brenna').textContent, /Brenna Ashfall/, 'an HP tick re-reads nothing');
    hooks.fire('updateActor', { id: 'brenna' }, { name: 'Brenna Stone' });
    await settle();
    assert.match(rowOf('brenna').textContent, /Brenna Stone/);
    unmount(mounted);
    mounted = null;
    assert.equal(hooks.count('updateActor') + hooks.count('updateWorldTime'), 0, 'unsubscribed');
  });

  it('keeps the unsaved rows when the leave is cancelled', async () => {
    await open({ confirm: 'cancel' });
    await stepUp('brenna');
    assert.equal(await runRouteExitGuard(leaveGuard(), 'recipes'), false);
    await settle();
    assert.equal(dirtyText(), rendered(`${SESSIONS}.Unsaved`, { count: 1 }));
    assert.equal(ctx.calls.sent.length, 0);
  });

  it('holds every row control while a Save is in flight', async () => {
    await open({ answers: [() => new Promise(() => {})] });
    await stepUp('brenna');
    await press('[data-iterative-supply-save]');
    for (const id of ['brenna', 'idrin', 'wren']) {
      assert.equal($(`[data-iterative-supply-count="${id}"]`).disabled, true, `${id} is held`);
    }
    assert.equal(rowOf('brenna').querySelector('[data-iterative-supply-undo]').disabled, true);
    assert.equal($('[data-iterative-supply-add-all]').disabled, true);
    assert.equal($('[data-iterative-supply-discard]').disabled, true);
  });

  it('pages the rows, starts a search at page one, and changes the page size', async () => {
    const { actors, section } = await open();
    for (let n = 1; n <= 6; n += 1) {
      actors.set(`extra-${n}`, {
        name: `Extra ${n}`,
        playerName: '',
        entry: { available: 1, accruedThrough: NOW },
      });
    }
    section.refreshSessionRoster();
    await settle();
    assert.ok(rowOf('brenna') && !rowOf('extra-4'), 'page one holds the first six of nine');
    await press('[data-iterative-supply-table] [data-pagination-next]');
    assert.ok(rowOf('extra-4') && !rowOf('brenna'), 'page two holds the rest');
    await search('e');
    assert.ok(rowOf('brenna'), 'a search that keeps all nine starts again at page one');
    await search('');
    await press('[data-iterative-supply-table] [data-pagination-size-option="12"]');
    assert.equal(target.querySelectorAll('[data-iterative-supply-row]').length, 9);
  });

  it('clamps the page to the last one when the roster shrinks under it', async () => {
    const { actors, section } = await open();
    const shown = () =>
      [...target.querySelectorAll('[data-iterative-supply-row]')].map((row) =>
        row.getAttribute('data-iterative-supply-row')
      );
    for (let n = 1; n <= 10; n += 1) {
      actors.set(`extra-${n}`, {
        name: `Extra ${n}`,
        playerName: '',
        entry: { available: 1, accruedThrough: NOW },
      });
    }
    section.refreshSessionRoster();
    await settle();
    await press('[data-iterative-supply-table] [data-pagination-next]');
    await press('[data-iterative-supply-table] [data-pagination-next]');
    const pageOf = (page, total) => rendered(`${PAGINATION}.PageOf`, { page, total });
    assert.equal($('[data-pagination-page]').textContent.trim(), pageOf('3', '3'));
    for (let n = 5; n <= 10; n += 1) actors.delete(`extra-${n}`);
    section.refreshSessionRoster();
    await settle();
    assert.equal($('[data-pagination-page]').textContent.trim(), pageOf('2', '2'));
    assert.deepEqual(shown(), ['extra-4'], 'the last page holds the seventh row');
    for (let n = 2; n <= 4; n += 1) actors.delete(`extra-${n}`);
    section.refreshSessionRoster();
    await settle();
    assert.deepEqual(shown(), ['brenna', 'idrin', 'wren', 'extra-1'], 'one page shows every row');
  });
});
