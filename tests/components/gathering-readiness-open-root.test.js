/**
 * The whole manager follows each Readiness finding's Open button to its record: the root hands
 * Gathering settings the System Overview opener, so an environment finding edits that environment,
 * a gathering task's own finding edits that task, and the check and Tasks library findings open
 * those screens.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createStore } from '../helpers/manager/managerStoreFake.js';

import { disposeManagerSuite, managerComponents } from './manager-mounted-shared.js';

const ISSUES = [
  {
    kind: 'environment',
    code: 'noScene',
    severity: 'warning',
    entityId: 'env-cavern',
    environmentId: 'env-cavern',
    entityName: 'Quiet Cavern',
  },
  {
    kind: 'task',
    entityKind: 'gatheringTask',
    code: 'taskSwitchedOff',
    severity: 'warning',
    entityId: 'task-herbs',
    entityName: 'Gather Moon Herbs',
  },
  {
    kind: 'system',
    entityKind: 'gatheringCheck',
    code: 'gatheringCheckOff',
    severity: 'critical',
    entityName: 'Alchemy',
  },
  {
    kind: 'system',
    entityKind: 'gatheringLibrary',
    code: 'noEnabledGatheringTask',
    severity: 'warning',
    entityName: 'Alchemy',
  },
];
const REPORT = {
  issues: ISSUES,
  counts: { critical: 1, warning: 3, info: 0, blockers: 1 },
  blocksSystem: false,
};

let Component;
let mounted;
let target;

async function settle() {
  await tick();
  flushSync();
}

/** The manager on Gathering settings over a report of `ISSUES`; `calls` records the store's. */
async function mountSettings(calls) {
  const store = createStore(calls);
  store.viewState.update((state) => ({ ...state, systemValidation: REPORT }));
  store.gatheringWorld = () => ({ getSetting: () => null });
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(Component, {
    target,
    props: { store, services: { openCurrentAdmin: () => {} } },
  });
  flushSync();
  for (const selector of ['#manager-nav-gathering', '#manager-gathering-nav-settings']) {
    target.querySelector(selector).click();
    await settle();
  }
}

async function open(kind) {
  const button = target.querySelector(`[data-gathering-readiness-open="${kind}"]`);
  assert.ok(button, `the ${kind} finding offers Open`);
  button.click();
  await settle();
  await settle();
}

const view = () => target.querySelector('[data-manager-view]')?.getAttribute('data-manager-view');

describe('a Readiness finding opened from the whole manager', () => {
  before(async () => {
    ({ Component } = await managerComponents());
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
  });
  after(disposeManagerSuite);

  it('edits the environment the finding names', async () => {
    const calls = [];
    await mountSettings(calls);
    await open('environment');
    assert.equal(view(), 'environment-edit');
    assert.deepEqual(
      calls.findLast(([name]) => name === 'selectEnvironment'),
      ['selectEnvironment', 'env-cavern']
    );
  });

  it('edits the gathering task the finding names', async () => {
    await mountSettings([]);
    await open('task');
    assert.equal(view(), 'gathering-task-edit');
    const editor = target.querySelector('[data-gathering-task-core-editor]');
    const names = [...editor.querySelectorAll('input')].map((input) => input.value);
    assert.ok(names.includes('Gather Moon Herbs'), 'the named task is the one in the editor');
  });

  it('opens the Gathering check', async () => {
    await mountSettings([]);
    await open('check');
    assert.equal(view(), 'checks-gathering');
  });

  it('opens the Tasks library', async () => {
    await mountSettings([]);
    await open('tasks');
    assert.equal(view(), 'environments');
    assert.ok(target.querySelector('[aria-labelledby="manager-gathering-nav-tasks"]'));
    assert.ok(!target.querySelector('[data-gathering-settings-panel]'), 'settings left');
  });
});
