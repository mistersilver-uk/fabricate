/**
 * A `show('gathering', { taskId })` request reaching the mounted player shell: Gathering opens on
 * an unlocked environment that lists the task, and opens as usual for a task the player cannot see.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { tick } from '../../node_modules/svelte/src/index-client.js';
import { createPlayerExtensionsRegistry } from '../../src/ui/playerExtensions.js';
import { FABRICATE_APP_ROOT_HARNESS } from '../helpers/fabricateAppRootModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-app-root-starting-',
  ...FABRICATE_APP_ROOT_HARNESS,
});

const task = (id) => ({ id, name: id, attemptable: true });
const ENVIRONMENTS = Object.freeze([
  { id: 'env-locked', locked: true, selectionMode: 'targeted', tasks: [task('task-b')] },
  { id: 'env-a', locked: false, selectionMode: 'targeted', tasks: [task('task-a')] },
  {
    id: 'env-blind',
    locked: false,
    selectionMode: 'blind',
    tasks: [task('task-hidden')],
    discoveredTasks: [],
  },
  {
    id: 'env-b',
    locked: false,
    selectionMode: 'targeted',
    tasks: [task('task-a'), task('task-b')],
  },
]);

let requests = 0;
const request = (taskId) => ({ tab: 'gathering', taskId, requestId: ++requests });

function services() {
  const noop = () => {};
  const listing = { visible: true, selectedActorId: 'actor-1', environments: ENVIRONMENTS };
  return {
    actorBar: {
      selectedActorId: 'actor-1',
      selectableActors: [],
      loaded: true,
      conditions: null,
      conditionVisibility: {},
      realmContext: { enabled: false, realms: [] },
      selectedActor: null,
      loadSelectableActors: noop,
      refreshConditions: noop,
      selectScopedActor: () => false,
      selectActor: noop,
      setStaminaPool: noop,
      setConditionVisibility: noop,
      setRealmContext: noop,
    },
    journal: { navCount: 0, loadedOnce: true, load: noop, listing: null },
    listGatheringForActor: async () => structuredClone(listing),
  };
}

function props(startingSelection) {
  const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
  return {
    activeTab: 'gathering',
    showAlchemy: false,
    onSelectTab: () => {},
    services: services(),
    extensionSurfaces: [],
    extensionNavTabBadges: registry.allNavTabBadges(),
    playerExtensions: registry,
    startingSelection,
  };
}

async function settle() {
  for (let pass = 0; pass < 4; pass += 1) {
    await new Promise((done) => setImmediate(done));
    await tick();
  }
}

const selected = (root) => ({
  environment:
    root.querySelector('[data-environment-id][data-selected="true"]')?.dataset.environmentId ??
    null,
  task: root.querySelector('[data-task-id][data-selected="true"]')?.dataset.taskId ?? null,
});

describe('FabricateAppRoot starting task (mounted)', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('opens on the first unlocked environment that lists the task', async () => {
    const root = await harness.mount(props(request('task-b')));
    await settle();
    assert.deepEqual(selected(root), { environment: 'env-b', task: 'task-b' });
  });

  it('keeps the open environment when it lists the task, and applies each new request', async () => {
    const root = await harness.mount(props(request('task-a')));
    await settle();
    assert.deepEqual(selected(root), { environment: 'env-a', task: 'task-a' });
    await harness.setProps({ startingSelection: request('task-b') });
    await settle();
    assert.deepEqual(selected(root), { environment: 'env-b', task: 'task-b' });
    await harness.setProps({ startingSelection: request('task-a') });
    await settle();
    assert.deepEqual(selected(root), { environment: 'env-b', task: 'task-a' });
  });

  it('opens as usual for an undiscovered or missing task', async () => {
    for (const taskId of ['task-hidden', 'task-deleted']) {
      const root = await harness.mount(props(request(taskId)));
      await settle();
      assert.deepEqual(selected(root), { environment: 'env-a', task: 'task-a' }, taskId);
      harness.remount();
    }
  });
});
