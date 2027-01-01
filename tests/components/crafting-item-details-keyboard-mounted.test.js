/**
 * The player's item-details modal on the mounted Crafting tab: the keyboard path into and out of
 * it, what its head and context declare, and how it follows a listing that reloads while it is
 * open: the sheet button, a vanished recipe, an unveiled tier yield and a shared result id.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { fakeCraftingStore } from '../helpers/crafting-fixtures.js';
import {
  detailed,
  entries,
  entry,
  modal,
  press,
  services,
} from '../helpers/itemDetailsFixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const KEY = 'FABRICATE.App.Crafting.ItemDetails.';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-item-details-keys-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const frame = () => new Promise((settle) => document.defaultView.requestAnimationFrame(settle));
const settle = async () => {
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
};
const keydown = (target, init) => {
  const event = new document.defaultView.KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
};
const mountWith = (recipes, extra = {}) =>
  harness.mount({ services: services(fakeCraftingStore({ selectedIndex: 0, recipes, ...extra })) });
const reload = (recipes, extra = {}) =>
  harness.setProps({
    services: services(fakeCraftingStore({ selectedIndex: 0, recipes, ...extra })),
  });
const row = (target, key) => target.querySelector(`:scope [data-details-key="${key}"]`);
const sheetButton = () => modal()?.querySelector('[data-item-details-sheet]') ?? null;

/** Focus `key`'s row and open it as a keyboard user would. */
async function openFromRow(target, key) {
  const opener = row(target, key);
  opener.focus();
  await press(opener);
  return opener;
}

/** A `fromUuid` whose lookups settle when the test says. */
function deferredLookups() {
  const pending = [];
  Reflect.set(globalThis, 'game', { ...globalThis.game, user: { id: 'u1' } });
  Reflect.set(
    globalThis,
    'fromUuid',
    (uuid) =>
      new Promise((done) => {
        pending.push({ uuid, done });
      })
  );
  return pending;
}

const sheetDoc = (render = () => {}) => {
  Reflect.set(globalThis, 'game', { ...globalThis.game, user: { id: 'u1' } });
  return { sheet: { render }, testUserPermission: () => true };
};
const withSheet = (overrides = {}) => {
  const all = entries();
  all['result:r1'] = { ...all['result:r1'], sheetUuid: 'Item.shoe', ...overrides };
  return all;
};

describe('Crafting tab item details: keyboard and reloads', () => {
  let keptGame;
  before(async () => {
    await harness.setup();
    keptGame = globalThis.game;
  });
  after(harness.teardown);
  afterEach(() => {
    delete globalThis.fromUuid;
    Reflect.set(globalThis, 'game', keptGame);
    harness.remount();
  });

  it('moves focus into the modal, cycles Tab inside it, and Escape returns it to the row', async () => {
    const target = await mountWith([detailed(entries())]);
    const opener = await openFromRow(target, 'result:r1');
    const dialog = modal();
    assert.ok(dialog.contains(document.activeElement), 'focus entered the modal');
    const stops = [...dialog.querySelectorAll('button, [tabindex="0"]')];
    stops.at(-1).focus();
    assert.equal(keydown(stops.at(-1), { key: 'Tab' }).defaultPrevented, true, 'Tab is claimed');
    assert.ok(dialog.contains(document.activeElement), 'Tab from the last stop stays inside');
    keydown(document.activeElement, { key: 'Escape' });
    await settle();
    await frame();
    assert.ok(!modal(), 'Escape closed it');
    assert.ok(document.activeElement === opener, 'focus is back on the row');
  });

  it('draws each result as a row whose button is a keyboard stop that opens its details', async () => {
    const target = await mountWith([detailed(entries())]);
    const opener = row(target, 'result:r1');
    assert.ok(opener.matches('[data-io-group="outputs"] .fabricate-list-row button'));
    assert.equal(opener.getAttribute('data-keyboard-focus'), 'true');
    opener.focus();
    assert.ok(document.activeElement === opener, 'the row takes focus');
    await press(opener);
    assert.ok(Boolean(modal()), 'activating it opens the details');
  });

  it('returns focus to the row after a reload that keeps the key', async () => {
    const target = await mountWith([detailed(entries())]);
    await openFromRow(target, 'result:r1');
    await reload([detailed(entries())]);
    assert.ok(modal(), 'the modal stays open');
    keydown(document.activeElement, { key: 'Escape' });
    await settle();
    await frame();
    assert.ok(document.activeElement === row(target, 'result:r1'), 'focus is on the row');
  });

  it('returns focus to the row when the Item sheet opens', async () => {
    const opened = [];
    Reflect.set(globalThis, 'fromUuid', async () =>
      sheetDoc(() => {
        opened.push(true);
      })
    );
    const target = await mountWith([detailed(withSheet())]);
    const opener = await openFromRow(target, 'result:r1');
    await settle();
    await press(sheetButton());
    await frame();
    assert.deepEqual(opened, [true]);
    assert.ok(document.activeElement === opener, 'focus is back on the row');
  });

  it('draws the sheet button as a ghost with the open-in-new glyph', async () => {
    Reflect.set(globalThis, 'fromUuid', async () => sheetDoc());
    const target = await mountWith([detailed(withSheet())]);
    await openFromRow(target, 'result:r1');
    await settle();
    const button = sheetButton();
    assert.ok(button.matches('.is-ghost'), button.className);
    assert.ok(button.querySelector('.fa-arrow-up-right-from-square'));
  });

  it('drops the sheet button when a reload hides the result or withdraws the sheet', async () => {
    const opened = [];
    Reflect.set(globalThis, 'fromUuid', async () =>
      sheetDoc(() => {
        opened.push(true);
      })
    );
    const target = await mountWith([detailed(withSheet())]);
    await openFromRow(target, 'result:r1');
    await settle();
    assert.ok(sheetButton(), 'offered while allowed');
    const veiled = { veiled: true, name: 'Unknown item', description: { mode: 'none' } };
    await reload([detailed(withSheet(veiled))]);
    await settle();
    assert.ok(!sheetButton(), 'a veiled entry offers no sheet');
    await reload([detailed(withSheet())]);
    await settle();
    assert.ok(sheetButton(), 'an entry unveiled while open gains its button');
    await reload([detailed(entries())]);
    await settle();
    assert.ok(!sheetButton(), 'a withdrawn sheet takes its button');
    assert.ok(modal(), 'the modal itself stays open');
    assert.deepEqual(opened, []);
  });

  it('ignores a lookup that settles after the modal moved to another entry', async () => {
    const pending = deferredLookups();
    const all = entries();
    all['result:r1'].sheetUuid = 'Item.shoe';
    all['ingredient:set-a:g1:0'].sheetUuid = 'Item.chalk';
    const target = await mountWith([detailed(all)]);
    await openFromRow(target, 'result:r1');
    keydown(document.activeElement, { key: 'Escape' });
    await settle();
    await openFromRow(target, 'ingredient:set-a:g1:0');
    assert.deepEqual(
      pending.map(({ uuid }) => uuid),
      ['Item.shoe', 'Item.chalk']
    );
    pending[0].done(sheetDoc());
    await settle();
    assert.ok(!sheetButton(), 'the earlier entry’s Item is not offered here');
    pending[1].done(sheetDoc());
    await settle();
    assert.ok(sheetButton(), 'the open entry’s own Item is');
  });

  it('closes when the recipe vanishes, and does not reopen when it returns', async () => {
    const target = await mountWith([detailed(entries())]);
    await openFromRow(target, 'result:r1');
    // The listing still holds recipes but none is selected, so the provider stays mounted.
    const store = fakeCraftingStore({ selectedIndex: 0, recipes: [detailed(entries())] });
    Object.assign(store, { selectedRecipeId: null, selectedRecipe: null, selectedSummary: null });
    await harness.setProps({ services: services(store) });
    assert.ok(!modal(), 'no recipe, no modal');
    await reload([detailed(entries())]);
    assert.ok(!modal(), 'the returning recipe leaves it closed');
  });

  it('declares its state on the dialog, the description and the context', async () => {
    const all = entries();
    all['result:r1'] = { ...all['result:r1'], discovered: true };
    all['tool:t1'].description = { mode: 'component', paragraphs: [] };
    const target = await mountWith([detailed(all)]);

    await openFromRow(target, 'result:r2');
    assert.equal(modal().getAttribute('data-item-details-veiled'), 'true');
    assert.ok(!modal().hasAttribute('data-item-details-discovered'));
    keydown(document.activeElement, { key: 'Escape' });
    await settle();

    await openFromRow(target, 'result:r1');
    assert.ok(!modal().hasAttribute('data-item-details-veiled'));
    assert.equal(modal().getAttribute('data-item-details-discovered'), 'true');
    assert.ok(modal().querySelector('h4.player-detail-header-name'), 'the head is the shared row');
    assert.ok(modal().querySelector('[data-item-details-owned]'), 'its owned count is kept');
    const result = modal().querySelector('[data-item-details-context]');
    assert.deepEqual([result.dataset.tone, result.dataset.context], ['good', 'result']);
    keydown(document.activeElement, { key: 'Escape' });
    await settle();

    await openFromRow(target, 'tool:t1');
    const empty = modal().querySelector('[data-item-details-description]');
    assert.equal(empty.dataset.itemDetailsEmpty, 'true');
    assert.ok(!empty.hasAttribute('tabindex'), 'an empty description is no Tab stop');
    assert.equal(modal().querySelector('[data-item-details-context]').dataset.context, 'tool');
    keydown(document.activeElement, { key: 'Escape' });
    await settle();

    await openFromRow(target, 'ingredient:set-a:g1:0');
    const filled = modal().querySelector('[data-item-details-description]');
    assert.equal(filled.getAttribute('tabindex'), '0', 'a description to read is a Tab stop');
    assert.ok(!filled.hasAttribute('data-item-details-empty'));
    assert.equal(modal().querySelector('[data-item-details-context]').dataset.context, 'use');
  });

  it('names a Tool row with its lower-case state', async () => {
    const target = await mountWith([detailed(entries())]);
    const label = row(target, 'tool:t1').getAttribute('aria-label');
    assert.ok(label.includes(`${KEY}StateAvailable`), label);
    assert.ok(!label.includes('FABRICATE.App.Crafting.Io.Available'), label);
  });

  it('shows a progressive stage’s amount in its context row', async () => {
    const stages = [{ id: 's1', name: 'Horseshoe', img: null, difficulty: 10, threshold: 5 }].map(
      (stage) => ({ ...stage, detailsKey: 'result:r1', qty: 3 })
    );
    const staged = detailed(entries(), { modeToken: 'progressive', progressiveStages: stages });
    const target = await mountWith([staged], { orderedProgressiveStages: stages });
    await press(target.querySelector(':scope [data-progressive-stage] [data-details-key]'));
    const context = modal().querySelector('[data-item-details-context]');
    assert.ok(context.textContent.includes('×3'), context.textContent);
  });

  it('keeps focus on a tier yield the reload unveils, and keys a repeated yield apart', async () => {
    const tiers = (name, veiled) => [
      {
        id: 't-fine',
        ids: ['t-fine'],
        names: ['Fine'],
        success: true,
        awardedResults: [
          { name, img: null, qty: 1, veiled, detailsKey: 'result:r2' },
          { name, img: null, qty: 1, veiled, detailsKey: 'result:r2' },
        ],
      },
    ];
    const routed = (name, veiled) =>
      detailed(entries(), { modeToken: 'routedByCheck', outcomeTiers: tiers(name, veiled) });
    const target = await mountWith([routed('Unknown item', true)]);
    const yields = () =>
      target.querySelectorAll(':scope [data-recipe-section="outcome-tiers"] [data-details-key]');
    assert.equal(yields().length, 2, 'both yields draw');
    const focused = yields()[0];
    focused.focus();
    await reload([routed('Silver Horseshoe', false)]);
    assert.ok(yields()[0] === focused, 'the same yield is redrawn in place');
    assert.ok(document.activeElement === focused && focused.isConnected, 'it keeps focus');
  });

  it('opens the entry a discovery names where two steps share its result id', async () => {
    const shared = (stepId, componentId, name) => [
      `step:${stepId}:result:r1`,
      entry({ kind: 'result', name, resultId: 'r1', componentId }),
    ];
    const itemDetails = Object.fromEntries([
      shared('s1', 'c-first', 'First Shoe'),
      shared('s2', 'c-second', 'Second Shoe'),
    ]);
    const reply = (componentId) => ({
      'recipe-1': {
        success: true,
        results: [],
        discoveries: [{ resultId: 'r1', componentId, hiddenName: '' }],
      },
    });
    for (const [componentId, name] of [
      ['c-first', 'First Shoe'],
      ['c-second', 'Second Shoe'],
    ]) {
      const target = await mountWith([detailed(itemDetails)], {
        lastRollResult: reply(componentId),
      });
      const notice = target.querySelector(':scope [data-crafting-discovery]');
      assert.ok(notice.textContent.includes(name), notice.textContent);
      await press(notice.querySelector('button'));
      assert.ok(modal().textContent.includes(name));
      harness.remount();
    }
  });
});
