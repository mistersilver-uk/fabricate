/**
 * The Sessions screen's Every session and Statuses suites, mounted over the real route model and
 * library section: the shared library, the mount, the keyed localizer and the readers both use.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { craftingAction } from '../helpers/iterativeAttemptFixtures.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/SessionsView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
const text = (key) => game.i18n.localize(key);
export const ITERATIVE = 'FABRICATE.Admin.Manager.Iterative';
export const COOL_NOTE = 'The piece cools.';

export const counter = (id, label) => ({ id, label, limit: 'none' });
export const effect = (id, extra = {}) => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'counter', counterId: 'heat' },
  op: 'subtract',
  amount: '1',
  ...extra,
});
export const applies = (id, statusId, op = 'apply') => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'status', statusId },
  op,
  amount: op === 'apply' ? '2' : '',
});
const action = (id, label, effects = []) => craftingAction(id, label, { effects });
export const LIBRARY = Object.freeze({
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
export const BARE = Object.freeze({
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
export const EFFECT = (id) => `[data-iterative-every-session="${id}"]`;
export const STATUS = (id) => `[data-iterative-status="${id}"]`;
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
export function bodyOf(dialog) {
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

/** Registers the suite's hooks and returns its mount and readers; `state` holds the live mount. */
export function sessionRulesSuite() {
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

  return {
    open,
    $,
    $$,
    press,
    change,
    lastLibrary,
    persisted,
    rowIds,
    settle,
    target: () => target,
  };
}
