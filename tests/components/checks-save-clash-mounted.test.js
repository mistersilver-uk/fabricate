/**
 * The Checks Studio on the real manager root while a setting the GM edited is changed elsewhere
 * (#3847): the header chip, the Notice above the section tabs, the rail's marker name, a save that
 * holds the setting back and writes the rest, and where focus lands after a choice.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';
import { setInputValue } from '../helpers/manager/managerQueries.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';

import {
  disposeManagerSuite,
  managerComponents,
  settleRouteExit,
} from './manager-mounted-shared.js';

const CLASH = 'FABRICATE.Admin.Manager.Checks.Clash';
const STORED = Object.freeze({ enabled: true, simple: { rollFormula: '1d20', dc: 10 } });

let Component;
let mounted = null;
let target = null;
let restoreI18n = null;

async function act(element) {
  assert.ok(element, 'the control is drawn');
  element.click();
  await tick();
  flushSync();
}

async function settle() {
  await tick();
  flushSync();
}

/** Writes `patch` into the stored simple gathering check, as another client's save would. */
function outside(store, patch) {
  store.viewState.update((state) => {
    const check = state.selectedSystem.gatheringCraftingCheck;
    const gatheringCraftingCheck = { ...check, simple: { ...check.simple, ...patch } };
    return { ...state, selectedSystem: { ...state.selectedSystem, gatheringCraftingCheck } };
  });
}

/** The whole manager on Checks › Gathering in Simple, whose save lands in the stored check. */
async function mountSimpleGathering(calls) {
  const store = createStore(calls, {
    gatheringResolutionMode: 'simple',
    gatheringCraftingCheck: structuredClone(STORED),
  });
  store.saveGatheringCheckSimple = async (simple) => {
    calls.push(['saveGatheringCheckSimple', simple]);
    outside(store, simple);
  };
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(Component, {
    target,
    props: { store, services: { openCurrentAdmin: () => {} } },
  });
  flushSync();
  await act(target.querySelector('#manager-nav-checks'));
  await act(target.querySelector('[data-checks-nav-item="gathering"]'));
  return store;
}

const panel = () => target.querySelector(':scope [data-checks-panel="gathering"]');
const formula = () => panel()?.querySelector('[data-check-roll-formula]');
const dc = () => panel()?.querySelector('[data-check-dc]');
const notice = () => target.querySelector('[data-checks-clash-notice]');
const chip = () => target.querySelector('[data-checks-clash-chip]');
const railMarker = () => target.querySelector('[data-checks-nav-dirty="gathering"]');

/** Edits the formula and the DC, then another client moves the DC to 15. */
async function openHeldDc(calls) {
  const store = await mountSimpleGathering(calls);
  setInputValue(formula(), '2d10');
  setInputValue(dc(), '14');
  await settle();
  outside(store, { dc: 15 });
  await settle();
  return store;
}

describe('a Checks setting changed elsewhere, on the manager root', () => {
  before(async () => {
    ({ Component } = await managerComponents());
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    target?.remove();
    restoreI18n?.();
    mounted = null;
    target = null;
    restoreI18n = null;
  });
  after(disposeManagerSuite);

  it('marks the header, the rail and the page the moment the change arrives', async () => {
    restoreI18n = installKeyedI18n({ fillSlots: true });
    await openHeldDc([]);

    // Break: draw the Unsaved chip beside it, and the header says two things at once.
    assert.ok(mentions(chip()?.textContent, `${CLASH}.Chip`), 'the header chip');
    assert.ok(!mentions(target.textContent, 'FABRICATE.Admin.Manager.Checks.Dirty'), 'no Unsaved');
    assert.ok(mentions(railMarker()?.getAttribute('aria-label'), `${CLASH}.NavLabel`), 'the rail');
    assert.equal(notice()?.getAttribute('data-checks-clash-notice'), 'held');
    assert.equal(notice()?.getAttribute('role'), 'status', 'announced politely');
    assert.ok(mentions(notice()?.textContent, `${CLASH}.Fields.Dc`), 'it names the setting');

    const tabs = target.querySelector('[data-checks-sections]');
    assert.ok(
      notice().compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the Notice sits above the section tabs'
    );
  });

  it('saves the rest, holds the setting back, and keeps the chip and Notice', async () => {
    restoreI18n = installKeyedI18n({ fillSlots: true });
    const calls = [];
    await openHeldDc(calls);

    await act(target.querySelector('[data-checks-save]'));
    await settleRouteExit();

    const saved = calls.filter(([name]) => name === 'saveGatheringCheckSimple');
    assert.equal(saved.length, 1);
    assert.equal(saved[0][1].rollFormula, '2d10', 'the other edit is written');
    assert.equal(saved[0][1].dc, 15, 'the held setting keeps the value saved elsewhere');
    // Break: clear the clash when the save lands, and the GM loses sight of their held DC.
    assert.equal(notice()?.getAttribute('data-checks-clash-notice'), 'partial');
    assert.ok(mentions(notice().textContent, `${CLASH}.OthersSaved`));
    assert.ok(chip(), 'the chip stays');
    assert.equal(dc().value, '14', 'the held edit stays in the field');
  });

  it('Use theirs settles every held setting and sends focus to the selected tab', async () => {
    await openHeldDc([]);

    // Break: drop the focus move, and focus falls to the body with the Notice gone.
    await act(notice().querySelector(':scope [data-notice-action]'));
    await settle();

    assert.equal(notice(), null, 'the Notice leaves');
    assert.equal(chip(), null);
    assert.equal(dc().value, '15', 'the field takes the saved value');
    assert.equal(formula().value, '2d10', 'the other edit stays');
    const selected = target.querySelector(':scope [data-checks-sections] [aria-selected="true"]');
    assert.ok(selected?.id, 'a section tab is selected');
    assert.equal(document.activeElement?.id, selected.id, 'focus lands on the selected tab');
  });

  it('Keep mine keeps the edit, and the next Save writes it', async () => {
    const calls = [];
    await openHeldDc(calls);

    await act(notice().querySelector(':scope [data-notice-second-action]'));
    await settle();
    assert.equal(notice(), null, 'the Notice leaves');
    assert.equal(dc().value, '14', 'the edit stays');

    await act(target.querySelector('[data-checks-save]'));
    await settleRouteExit();
    const saved = calls.filter(([name]) => name === 'saveGatheringCheckSimple');
    assert.equal(saved.at(-1)?.[1].dc, 14, 'Save writes the kept edit');
  });
});
