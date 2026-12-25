/**
 * The manager root wires the Rules tab's Map failure tiers and Checks › Gathering's failure result
 * to one store write: each screen shows the other's change, an `always` set on Checks reads on
 * and is kept, and a write while a Checks draft is staged leaves the draft as it was. The store
 * double's policy saver merges over the stored check, as the real one does.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { setInputValue } from '../helpers/manager/managerQueries.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';

import {
  disposeManagerSuite,
  managerComponents,
  settleRouteExit,
} from './manager-mounted-shared.js';

let Component;
let mounted = null;
let target = null;

const FAILURE = '#manager-gathering-rule-failure-tiers';
const SIMPLE = '#manager-gathering-rule-simple-failure';
const ROUTED = {
  rollFormula: '2d6',
  type: 'relative',
  relativeOutcomes: [{ id: 'g1', name: 'Rich Vein', success: true, dc: 5 }],
};

async function act(element) {
  assert.ok(element, 'the control is drawn');
  element.click();
  await tick();
  flushSync();
  await settleRouteExit();
}

/** The whole manager over a fake store in `mode` (Routed by default) whose gathering check
 * stores `policy`, switched on unless `enabled` is false. */
function mountManager(calls, policy, { mode = 'routed', enabled = true } = {}) {
  const store = createStore(calls, {
    gatheringResolutionMode: mode,
    gatheringCraftingCheck: { enabled, failureResultPolicy: policy, routed: ROUTED },
  });
  store.saveGatheringCheckFailureResultPolicy = async (next) => {
    calls.push(['saveGatheringCheckFailureResultPolicy', next]);
    store.viewState.update((state) => {
      const check = { ...state.selectedSystem.gatheringCraftingCheck, failureResultPolicy: next };
      return {
        ...state,
        selectedSystem: { ...state.selectedSystem, gatheringCraftingCheck: check },
      };
    });
  };
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(Component, {
    target,
    props: { store, services: { openCurrentAdmin: () => {} } },
  });
  flushSync();
  return store;
}

async function openRules() {
  await act(target.querySelector('#manager-nav-gathering'));
  await act(target.querySelector('#manager-gathering-nav-settings'));
  await act(target.querySelector('#manager-gathering-settings-tab-rules'));
}

async function openChecksFailure() {
  await act(target.querySelector('#manager-nav-checks'));
  await act(target.querySelector('[data-checks-nav-item="gathering"]'));
  await act(target.querySelector('#checks-section-on-failure'));
}

const failureSwitch = () => target.querySelector(FAILURE)?.getAttribute('aria-checked');
const checksPolicy = () =>
  target.querySelector('[data-failure-result-policy-option].is-active')?.dataset
    .failureResultPolicyOption;
const policyWrites = (calls) =>
  calls.filter(([name]) => name === 'saveGatheringCheckFailureResultPolicy').map(([, p]) => p);

describe('the Rules tab and Checks › Gathering share the failure result', () => {
  before(async () => {
    ({ Component } = await managerComponents());
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    target?.remove();
    mounted = null;
    target = null;
  });
  after(disposeManagerSuite);

  it('shows each screen the other’s change, keeping an always set on Checks', async () => {
    const calls = [];
    mountManager(calls, 'never');
    await openChecksFailure();
    assert.equal(checksPolicy(), 'never');
    await act(target.querySelector(':scope [data-failure-result-policy-option="always"] input'));
    assert.deepEqual(policyWrites(calls), ['always']);

    await openRules();
    assert.equal(failureSwitch(), 'true', 'Rules reads the always Checks set as on');
    await act(target.querySelector(FAILURE));
    assert.equal(failureSwitch(), 'false');
    await act(target.querySelector(FAILURE));
    assert.deepEqual(policyWrites(calls), ['always', 'never', 'perRecord']);

    await openChecksFailure();
    assert.equal(checksPolicy(), 'perRecord', 'Checks reads the Rules tab’s write');
  });

  // The root reads the saved check switch into the Rules tab, so Simple's switch follows it.
  for (const enabled of [false, true]) {
    it(`makes Simple’s switch ${enabled ? 'live' : 'unavailable'} with the check ${enabled ? 'on' : 'off'}`, async () => {
      const calls = [];
      mountManager(calls, 'perRecord', { mode: 'simple', enabled });
      await openRules();
      const toggle = target.querySelector(SIMPLE);
      assert.equal(toggle.getAttribute('aria-disabled') === 'true', !enabled);
      await act(toggle);
      assert.deepEqual(policyWrites(calls), enabled ? ['never'] : []);
    });
  }

  it('leaves a staged Checks draft as it was when the failure result is written', async () => {
    const calls = [];
    const store = mountManager(calls, 'perRecord');
    await openChecksFailure();
    await act(target.querySelector('#checks-section-roll'));
    const formula = () =>
      target.querySelector(':scope [data-checks-panel="gathering"] [data-check-roll-formula]');
    setInputValue(formula(), '2d10 + 4');
    await tick();
    flushSync();
    assert.ok(target.querySelector('[data-checks-nav-dirty="gathering"]'), 'the edit is staged');

    // The write the Rules tab's switch makes, landing while the draft is open.
    await store.saveGatheringCheckFailureResultPolicy('never');
    await tick();
    flushSync();
    assert.equal(formula().value, '2d10 + 4', 'the staged formula is kept');
    assert.ok(target.querySelector('[data-checks-nav-dirty="gathering"]'), 'and still unsaved');
    await act(target.querySelector('#checks-section-on-failure'));
    assert.equal(checksPolicy(), 'never', 'while the policy card reads the write');

    await act(target.querySelector('[data-checks-save]'));
    const saved = calls.filter(([name]) => name === 'saveGatheringCheckRouted');
    assert.equal(saved.at(-1)?.[1].rollFormula, '2d10 + 4', 'Save writes the staged formula');
    assert.deepEqual(policyWrites(calls), ['never'], 'and leaves the policy alone');
  });
});
