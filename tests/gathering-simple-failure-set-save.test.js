/**
 * A Simple task's Failure set, which a failed attempt awards, is checked at Save as the start gate
 * checks it, and its Validation row lands on the set. An empty Failure set saves, and a Failure set
 * kept under a mode that never awards one stays dormant.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { gatheringTaskReadiness } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { taskResultSetErrors } from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

const HERBS = {
  id: 'set-herbs',
  name: 'Herbs',
  results: [{ id: 'r-herb', componentId: 'herb', quantity: 1 }],
};
const failure = (results) => ({ id: 'set-fail', name: 'Failure', role: 'failure', results });
const BROKEN = failure([{ id: 'r-scrap', componentId: 'scrap', quantity: 0 }]);

/** A system whose Simple check rolls, so a failed attempt awards the Failure set. */
const ROLLING = {
  id: 'sys-1',
  gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20' } },
};

/** A store over one system under `mode` holding one task, and its stored tasks. */
async function storeWith(mode, system = ROLLING) {
  const { createAdminStore } = await import('../src/ui/svelte/stores/adminStore.js');
  const task = { id: 't', name: 'Forage', resolutionMode: mode, resultGroups: [HERBS] };
  const settings = new Map([
    ['gatheringConfig', { systems: { 'sys-1': { resolutionMode: mode, tasks: [task] } } }],
    ['lastManagedCraftingSystem', ''],
  ]);
  const store = createAdminStore({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, value),
    getCraftingSystemManager: () => ({
      getSystems: () => [system],
      getSystem: () => system,
      getItems: () => [],
    }),
    getRecipeManager: () => ({ getRecipes: () => [] }),
    notify: { error: () => {} },
  });
  await store.refresh();
  const stored = () => settings.get('gatheringConfig').systems['sys-1'].tasks[0];
  const save = (resultGroups) => store.updateGatheringLibraryTask('sys-1', 't', { resultGroups });
  return { stored, save };
}

test('a broken Failure set refuses Save, and the stored task is unchanged', async () => {
  const { stored, save } = await storeWith('simple');
  const before = structuredClone(stored());

  assert.equal(await save([HERBS, BROKEN]), false);
  assert.deepEqual(stored(), before);
});

test('an empty Failure set saves', async () => {
  const { stored, save } = await storeWith('simple');

  assert.equal(await save([HERBS, failure([])]), true);
  assert.equal(stored().resultGroups.length, 2);
  assert.deepEqual(taskResultSetErrors('simple', [HERBS, failure([])], null, 'Task'), []);
});

test('a broken Failure set a mode never awards stays dormant, and saves', async () => {
  const unrolled = { id: 'sys-1', gatheringCraftingCheck: { enabled: false } };
  for (const [mode, system] of [
    ['simple', unrolled],
    ['routed', ROLLING],
  ]) {
    const { stored, save } = await storeWith(mode, system);
    assert.equal(await save([HERBS, BROKEN]), true, `${mode} saves`);
    assert.equal(stored().resultGroups.length, 2);
  }
});

test("the Validation tab blocks with Save's words, on the Failure set, named or not", () => {
  for (const name of ['Failure', '']) landsOnFailureSet({ ...BROKEN, name });
});

/** Asserts Save's errors for `broken` all block on the Validation tab and land on that set. */
function landsOnFailureSet(broken) {
  const task = { id: 't', resultGroups: [HERBS, broken] };
  const errors = taskResultSetErrors('simple', task.resultGroups, null, 'Task');
  assert.ok(errors.length > 0, 'Save refuses it');

  const { rows } = gatheringTaskReadiness({ task, mode: 'simple', validation: { errors } });

  const blocking = rows.filter((row) => row.group === 'results' && row.status === 'block');
  assert.deepEqual(
    blocking.map((row) => row.message),
    errors
  );
  assert.ok(
    blocking.every((row) => row.setId === BROKEN.id),
    'each lands on the set'
  );
}
