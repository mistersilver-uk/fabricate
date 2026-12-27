/**
 * Assign, end to end: an outcome assigned in the mounted Routed task editor is saved through the
 * admin store the manager saves with, which drops an id the check no longer has, and the engine
 * awards the set it was assigned to from the saved task.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { withResolvedTaskModes } from '../../src/systems/gatheringResolutionMode.js';
import { gatheringRoutedTiers } from '../../src/systems/gatheringRoutedGroups.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import {
  DEFAULT_TEST_ACTOR,
  environment,
  makeEngine,
  routedRoll,
  routedSystemCheck,
} from '../helpers/gathering.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-routed-assign-save-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => {
  delete globalThis.Roll;
  return harness.remount();
});

const CHECK = {
  enabled: true,
  ...routedSystemCheck({ tierName: 'Iron', failureTierName: 'Barren' }),
};
const SYSTEM = makeSystem({
  id: 'sys-routed',
  features: { gathering: true },
  components: [{ id: 'herb', name: 'Herb' }],
  gatheringCraftingCheck: CHECK,
});
const set = (id, checkOutcomeIds) => ({
  id,
  name: '',
  checkOutcomeIds,
  results: [{ id: `${id}-r`, componentId: 'herb', quantity: 1 }],
});
// Set `a` holds Iron and an id the check no longer has; `b` holds nothing yet.
const STORED_TASK = Object.freeze({
  id: 'task-a',
  name: 'Gather',
  enabled: true,
  resolutionMode: 'routed',
  dropRows: [],
  resultGroups: [set('a', ['tier-Iron', 'tier-gone']), set('b', [])],
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('an outcome assigned in the editor, saved, then rolled', () => {
  it('is saved on its new set alone and the engine awards that set', async () => {
    const patches = [];
    const root = await harness.mount({
      task: structuredClone(STORED_TASK),
      activeTab: 'results',
      resolutionMode: 'routed',
      routedOutcomeTiers: gatheringRoutedTiers(CHECK),
      gatheringCheck: CHECK,
      onUpdateTask: (patch) => {
        patches.push(patch);
      },
    });
    root
      .querySelector(':scope [data-recipe-result-set-id="b"] [data-route-sources-assign]')
      .click();
    await settle();
    const iron = [
      ...document.querySelectorAll(':scope .fabricate-route-sources-popover [role="option"]'),
    ].find((option) => option.textContent.includes('Iron'));
    iron.click();
    await settle();
    assert.equal(patches.length, 1, 'one write');

    const settings = {
      lastManagedCraftingSystem: SYSTEM.id,
      gatheringConfig: {
        systems: {
          [SYSTEM.id]: { resolutionMode: 'routed', tasks: [structuredClone(STORED_TASK)] },
        },
      },
    };
    const services = createServices(SYSTEM, [], [], {
      settings,
      systemWrites: [],
      isGM: () => true,
    });
    const store = createAdminStore(services);
    const saved = await store.updateGatheringLibraryTask(SYSTEM.id, 'task-a', patches[0]);
    assert.ok(saved, 'Save lands');
    const task = settings.gatheringConfig.systems[SYSTEM.id].tasks[0];
    assert.deepEqual(
      task.resultGroups.map((group) => [group.id, group.checkOutcomeIds ?? []]),
      [
        ['a', []],
        ['b', ['tier-Iron']],
      ],
      'the outcome moved, and the id the check lacks is gone'
    );

    // The task as composition hands it to the engine, stamped with its system's saved mode.
    const slice = settings.gatheringConfig.systems[SYSTEM.id];
    const [runtime] = withResolvedTaskModes([task], { slice, world: services, system: SYSTEM });
    const calls = {};
    const engine = makeEngine({
      env: environment({ craftingSystemId: SYSTEM.id, tasks: [runtime] }),
      system: SYSTEM,
      calls,
    });
    routedRoll(true);
    const result = await engine.startAttempt({
      viewer: { id: 'user-1', isGM: false },
      actor: DEFAULT_TEST_ACTOR,
      environmentId: 'env-test',
      taskId: 'task-a',
    });
    assert.equal(result.state, 'succeeded', JSON.stringify(result.blockedReasons ?? result));
    assert.deepEqual(
      calls.created[0].resultGroups.map((group) => group.id),
      ['b']
    );
  });
});
