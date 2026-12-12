/**
 * Crafting Settings through the root: its staged resolution mode's route-exit guard, the scope
 * swap that keeps its token, and the run memo the page watches in every mode, against the store
 * double.
 */
import assert from 'node:assert/strict';
import { afterEach, before, it } from 'node:test';

import { flushSync, tick, unmount } from 'svelte';
import { get } from 'svelte/store';

import { localized } from '../helpers/localizedCopy.js';
import { useKeyedLocalization } from '../helpers/manager/managerLocalization.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { createManagerQueries } from '../helpers/manager/managerQueries.js';

import {
  assertNoTitledIconButton,
  managerComponents,
  settle,
  settleBetweenTests,
  settleRouteExit,
  titledIconButtons,
} from './manager-mounted-shared.js';

let Component;
let mounted;
let target;
let store;

const queries = createManagerQueries(() => target);
const { craftingParent, craftingSubitem, navButton, switchScopeSystemTo } = queries;
const { mountManager } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: (next) => {
    store = next;
  },
});

const managerView = () => target.querySelector('.fabricate-manager').dataset.managerView;
const card = (value) => target.querySelector(`[data-crafting-resolution-mode-option="${value}"]`);
const blocked = (value) =>
  card(value)?.querySelector('[data-crafting-mode-blocked]')?.textContent.trim() ?? '';
const prompts = (calls) =>
  calls.filter(([name]) => name === 'confirmDiscardDirtyResolutionModeDraft');
const writes = (calls) => calls.filter(([name]) => name === 'setResolutionMode');
const modeOf = (mode) => ({ systemCraftingModes: { alchemy: { resolutionMode: mode } } });

async function openSettings(storeOptions = {}) {
  const calls = [];
  mountManager(calls, storeOptions);
  craftingParent().click();
  await settle();
  craftingSubitem('Settings').click();
  await settle();
  assert.equal(managerView(), 'crafting-settings');
  return calls;
}

async function stage(value) {
  card(value).click();
  await settle();
  assert.ok(target.querySelector('[data-crafting-mode-change]'), `${value} is staged`);
}

async function leaveForRecipes() {
  craftingSubitem('Recipes').click();
  await settleRouteExit();
}

/** Register this route's cases in `manager-mounted.test.js`'s one describe. */
export function registerCraftingSettingsCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('Crafting Settings: a clean page leaves with no prompt', async () => {
    const calls = await openSettings();
    await leaveForRecipes();
    assert.equal(managerView(), 'recipes');
    assert.deepEqual(prompts(calls), []);
  });

  it('Crafting Settings: Cancel in the leave prompt stays and keeps the selection', async () => {
    const calls = await openSettings({ confirmDiscardResolutionModeResult: 'cancel' });
    await stage('progressive');
    await leaveForRecipes();
    assert.deepEqual(prompts(calls), [['confirmDiscardDirtyResolutionModeDraft', 'Progressive']]);
    assert.equal(managerView(), 'crafting-settings');
    assert.ok(target.querySelector('[data-crafting-mode-change]'), 'the warning stays');
    assert.deepEqual(writes(calls), []);
  });

  it('Crafting Settings: Discard leaves, and re-entry shows the saved mode', async () => {
    const calls = await openSettings({ confirmDiscardResolutionModeResult: 'discard' });
    await stage('progressive');
    await leaveForRecipes();
    assert.equal(managerView(), 'recipes');
    craftingSubitem('Settings').click();
    await settle();
    assert.ok(!target.querySelector('[data-crafting-mode-change]'), 'the selection is gone');
    const saved = get(store.viewState).selectedSystem.resolutionMode || 'simple';
    assert.notEqual(saved, 'progressive');
    assert.equal(card(saved).querySelector('input').checked, true, `${saved} is checked again`);
    assert.deepEqual(writes(calls), []);
  });

  it('Crafting Settings: Save leaves for the target, not Counters, with one write', async () => {
    const calls = await openSettings({ confirmDiscardResolutionModeResult: 'save' });
    await stage('iterative');
    await leaveForRecipes();
    assert.equal(managerView(), 'recipes');
    assert.deepEqual(writes(calls), [['setResolutionMode', 'iterative']]);
  });

  it('Crafting Settings: Save into Iterative from the warning lands on Counters with one write', async () => {
    const calls = await openSettings(modeOf('routedByCheck'));
    await stage('iterative');
    target.querySelector('[data-crafting-mode-change-apply]').click();
    await settleRouteExit();
    assert.equal(managerView(), 'iterative-counters');
    assert.deepEqual(writes(calls), [['setResolutionMode', 'iterative']]);
  });

  it('Crafting Settings: a refused Save in the leave prompt stays', async () => {
    const calls = await openSettings({
      confirmDiscardResolutionModeResult: 'save',
      resolutionModeResult: false,
    });
    await stage('progressive');
    await leaveForRecipes();
    assert.equal(managerView(), 'crafting-settings');
    assert.ok(target.querySelector('[data-crafting-mode-change]'));
    assert.deepEqual(writes(calls), [['setResolutionMode', 'progressive']]);
  });

  it('Crafting Settings: a dirty scope swap prompts, and a clean one does not', async () => {
    const calls = await openSettings({ confirmDiscardResolutionModeResult: 'cancel' });
    await stage('progressive');
    await switchScopeSystemTo('smithing');
    await settleRouteExit();
    assert.equal(prompts(calls).length, 1, 'the swap keeps the token and still prompts');
    assert.ok(
      calls.every(([name, id]) => !(name === 'selectSystem' && id === 'smithing')),
      'cancel stays'
    );
    target.querySelector('[data-crafting-mode-change-keep]').click();
    await settle();
    await switchScopeSystemTo('smithing');
    await settleRouteExit();
    assert.equal(prompts(calls).length, 1, 'a clean swap raises none');
    assert.equal(managerView(), 'crafting-settings');
  });

  it('Crafting Settings: leaving for Checks while staged prompts', async () => {
    const calls = await openSettings({ confirmDiscardResolutionModeResult: 'cancel' });
    await stage('progressive');
    navButton('Checks').click();
    await settleRouteExit();
    assert.equal(prompts(calls).length, 1);
    assert.equal(managerView(), 'crafting-settings');
  });

  it('Crafting Settings: a Features toggle while staged raises no prompt and keeps the selection', async () => {
    const calls = await openSettings({ confirmDiscardResolutionModeResult: 'cancel' });
    await stage('progressive');
    target.querySelector('[data-crafting-feature-salvage]').click();
    await settleRouteExit();
    assert.deepEqual(prompts(calls), []);
    assert.deepEqual(
      calls.filter(([name]) => name === 'toggleFeature'),
      [['toggleFeature', 'salvage', false]]
    );
    assert.ok(target.querySelector('[data-crafting-mode-change]'), 'the warning stays');
    assert.equal(managerView(), 'crafting-settings');
  });

  it('Crafting Settings: Open Checks in the Crafting check section while staged prompts', async () => {
    const calls = await openSettings({
      ...modeOf('iterative'),
      confirmDiscardResolutionModeResult: 'cancel',
    });
    await stage('simple');
    target
      .querySelector(':scope [data-crafting-check-section] [data-crafting-open-checks]')
      .click();
    await settleRouteExit();
    assert.deepEqual(prompts(calls), [['confirmDiscardDirtyResolutionModeDraft', 'Simple']]);
    assert.equal(managerView(), 'crafting-settings', 'cancel stays');
  });

  it('Crafting Settings: the run memo blocks Iterative in a plain system, then Simple once it is iterative', async () => {
    let counts = {};
    await openSettings({ ...modeOf('routedByCheck'), activeRunCounts: () => counts });
    useKeyedLocalization();
    assert.equal(blocked('iterative'), '');
    // An `updateActor` reprojection of a plain run.
    counts = { alchemy: 1 };
    store.iterative.scheduleActiveRunsRefresh();
    await settle();
    assert.equal(
      blocked('iterative'),
      localized('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.BlockedIntoOne')
    );
    assert.equal(blocked('simple'), '');

    store.viewState.update((state) => ({
      ...state,
      selectedSystem: { ...state.selectedSystem, resolutionMode: 'iterative' },
    }));
    await settle();
    counts = { alchemy: 2 };
    store.iterative.scheduleActiveRunsRefresh();
    await tick();
    flushSync();
    await settle();
    assert.equal(
      blocked('simple'),
      localized('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.BlockedOutMany', { count: 2 })
    );
    assert.equal(blocked('iterative'), '');
  });
}
