/**
 * The manager root hands a Simple task's editor its system's gathering check, so the task's Results
 * tab follows the saved switch and failure result: the reserved sets while the check is on, the
 * Failure set only while failures award, and the one result list while the check is off.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createStore } from '../helpers/manager/managerStoreFake.js';

import {
  disposeManagerSuite,
  managerComponents,
  settleRouteExit,
} from './manager-mounted-shared.js';

let Component;
let mounted = null;
let target = null;

async function act(selector) {
  const element = target.querySelector(selector);
  assert.ok(element, `${selector} is drawn`);
  element.click();
  await tick();
  flushSync();
  await settleRouteExit();
}

/** The whole manager in Simple, its check `enabled` with failure result `policy`, on a task's
 * Results tab. */
async function openResults({ enabled, policy }) {
  const store = createStore([], {
    gatheringResolutionMode: 'simple',
    gatheringCraftingCheck: { enabled, failureResultPolicy: policy },
  });
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(Component, {
    target,
    props: { store, services: { openCurrentAdmin: () => {} } },
  });
  flushSync();
  await act('#manager-nav-gathering');
  await act('#manager-gathering-nav-tasks');
  await act('[aria-label="Edit Gather Moon Herbs"]');
  await act('[data-gathering-task-tab="results"]');
  return target.querySelector('[data-gathering-task-results]');
}

describe("a Simple task's Results tab under the manager root", () => {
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

  for (const [enabled, policy, results, award] of [
    [true, 'perRecord', 'simple', 'failure'],
    [true, 'never', 'simple', 'noFailure'],
    [false, 'perRecord', 'straight', undefined],
  ]) {
    it(`draws ${results} results, award ${award}, with the check ${enabled ? 'on' : 'off'} and ${policy}`, async () => {
      const card = await openResults({ enabled, policy });
      assert.equal(card?.dataset.gatheringTaskResults, results);
      assert.equal(card.dataset.gatheringSimpleAward, award);
    });
  }
});
