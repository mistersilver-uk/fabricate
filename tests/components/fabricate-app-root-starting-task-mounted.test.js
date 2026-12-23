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

function services(environments) {
  const noop = () => {};
  const listing = { visible: true, selectedActorId: 'actor-1', environments };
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
  return propsWith(startingSelection, ENVIRONMENTS);
}

function propsWith(startingSelection, environments) {
  const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
  return {
    activeTab: 'gathering',
    showAlchemy: false,
    onSelectTab: () => {},
    services: services(environments),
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

  it('clears the searches hiding the task, turns both lists to it, and scrolls it into view', async () => {
    // Seven environments share a task, and the eighth, on the second page, holds eight tasks.
    const shared = Array.from({ length: 7 }, (_, index) => ({
      id: `env-${index}`,
      locked: false,
      selectionMode: 'targeted',
      tasks: [task('task-shared')],
    }));
    const wide = {
      id: 'env-wide',
      locked: false,
      selectionMode: 'targeted',
      tasks: Array.from({ length: 8 }, (_, index) => task(`task-${index}`)),
    };
    const original = globalThis.Element.prototype.scrollIntoView;
    const scrolled = [];
    globalThis.Element.prototype.scrollIntoView = function record(options) {
      const id = this.dataset.environmentId ?? this.dataset.taskId;
      scrolled.push([id, options?.block]);
    };
    try {
      const root = await harness.mount(propsWith(null, [...shared, wide]));
      await settle();
      const searches = () => [
        root.querySelector(':scope .gathering-env-search input'),
        root.querySelector(':scope [data-gathering-task-search]'),
      ];
      for (const input of searches()) {
        input.value = 'no such name';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await settle();
      await harness.setProps({ startingSelection: request('task-7') });
      await settle();
      assert.deepEqual(selected(root), { environment: 'env-wide', task: 'task-7' });
      assert.deepEqual(
        searches().map((input) => input.value),
        ['', '']
      );
      assert.deepEqual(scrolled, [
        ['env-wide', 'nearest'],
        ['task-7', 'nearest'],
      ]);
      const button = root.querySelector(':scope [data-task-id="task-7"] button[aria-pressed]');
      assert.equal(button.getAttribute('aria-pressed'), 'true');

      // The request is spent: a list drawn again later stays where the player left it.
      for (const tab of ['events', 'tasks']) {
        root.querySelector(`:scope [data-gathering-detail-tab="${tab}"]`).click();
        await settle();
      }
      assert.ok(root.querySelector(':scope [data-gathering-tasks-section]'));
      assert.equal(scrolled.length, 2, 'the task list scrolled to the starting task again');
    } finally {
      globalThis.Element.prototype.scrollIntoView = original;
    }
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
