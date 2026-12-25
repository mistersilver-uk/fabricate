/**
 * An open, dirty environment draft over the real store: a save sends only the node counts the GM
 * edited in that draft, so a depletion landing while the draft is open survives the save, whether
 * a refresh, an enable toggle or a realm membership change moved the draft's baseline meanwhile.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { get } from 'svelte/store';

import { SETTING_KEYS } from '../../src/config/settings.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import { createPoolWorld, POOL_SYSTEM, poolServices } from '../helpers/gatheringPoolWorld.js';

const manual = { enabled: true, max: 3, current: 3, respawn: { policy: 'manual' } };

async function openDraft() {
  const world = createPoolWorld();
  const tasks = ['task-a', 'task-b'].map((id) => ({ id, name: id, nodes: manual }));
  const config = { systems: { [POOL_SYSTEM]: { economy: { nodes: { enabled: true } }, tasks } } };
  const { store, service } = poolServices(world, {
    environments: [
      {
        id: 'env-1',
        craftingSystemId: POOL_SYSTEM,
        name: 'Quarry',
        enabled: true,
        compositionMode: 'manual',
        enabledTaskIds: ['task-a', 'task-b'],
        includedRealmIds: ['r1'],
        // Below its max, so a baseline lost to the max would show as an edit.
        nodeRuntime: { 'task-a': manual, 'task-b': { ...manual, current: 2 } },
      },
      { id: 'env-2', craftingSystemId: POOL_SYSTEM, name: 'Grove', enabled: true },
    ],
    config,
    realms: [{ id: 'r1' }, { id: 'r2' }],
  });
  const system = makeSystem({ id: POOL_SYSTEM, features: { gathering: true } });
  const settings = {
    lastManagedCraftingSystem: POOL_SYSTEM,
    [SETTING_KEYS.GATHERING_CONFIG]: config,
  };
  const admin = createAdminStore(
    createServices(system, [], [], {
      settings,
      getGatheringEnvironmentStore: () => store,
      // Leaving a dirty draft asks first; the GM confirms.
      dialogCapture: { confirmations: [] },
    })
  );
  const run = async (promise) => (await world.settle(promise))[0];
  await run(admin.selectSystem(POOL_SYSTEM));
  const draft = () => get(admin.viewState).environmentDraft;
  const setCount = (taskId, current) =>
    admin.updateEnvironmentDraft({
      nodeRuntime: {
        ...draft().nodeRuntime,
        [taskId]: { ...draft().nodeRuntime[taskId], current },
      },
    });
  const deplete = (taskId) =>
    run(service.nodeService.applyEnvironmentNodeDepletion({ environmentId: 'env-1', taskId }));
  const stored = (taskId) => store.get('env-1').nodeRuntime[taskId].current;
  return { admin, store, run, draft, setCount, deplete, stored };
}

for (const [name, move] of [
  ['a refresh', ({ admin, run }) => run(admin.refresh())],
  ['an enable toggle', ({ admin, run }) => run(admin.toggleEnvironmentEnabled('env-1', false))],
  [
    'a realm membership change',
    ({ admin, run }) => run(admin.setEnvironmentRealmMembership('env-1', 'r2', true)),
  ],
]) {
  test(`a depletion survives a save after ${name}, and the edited count is still sent`, async () => {
    const draft = await openDraft();
    draft.setCount('task-b', 1);
    await draft.deplete('task-a');
    await move(draft);
    assert.equal(get(draft.admin.viewState).environmentDraftDirty, true, 'the draft stays open');

    const saved = await draft.run(draft.admin.saveEnvironmentDraft());

    assert.equal(saved.ok, true);
    assert.equal(draft.stored('task-a'), 2, 'the depletion is kept');
    assert.equal(draft.stored('task-b'), 1, 'the edited count is sent');
  });
}

test('an edit undone in the draft is not sent', async () => {
  const draft = await openDraft();
  draft.setCount('task-b', 1);
  draft.setCount('task-b', 2);
  await draft.deplete('task-b');
  draft.admin.updateEnvironmentDraft({ name: 'Renamed' });

  await draft.run(draft.admin.saveEnvironmentDraft());

  assert.equal(draft.stored('task-b'), 1, 'the depletion is kept');
  assert.equal(draft.store.get('env-1').name, 'Renamed');
});

// Each closes the draft without reloading it, so a baseline that outlived it would send a count.
for (const [name, close, expected] of [
  ['a save', ({ admin, run }) => run(admin.saveEnvironmentDraft()), 0],
  ['a discard', ({ admin, run }) => run(admin.cancelEnvironmentDraft()), 1],
  [
    'switching environment',
    async ({ admin, run }) => {
      await run(admin.selectEnvironment('env-2'));
      await run(admin.selectEnvironment('env-1'));
    },
    1,
  ],
]) {
  test(`${name} resets the baseline edited counts are measured from`, async () => {
    const draft = await openDraft();
    draft.setCount('task-b', 1);
    await close(draft);
    await draft.deplete('task-b');
    draft.admin.updateEnvironmentDraft({ name: 'Renamed' });

    await draft.run(draft.admin.saveEnvironmentDraft());

    assert.equal(draft.stored('task-b'), expected, 'the depletion after it is kept');
    assert.equal(draft.store.get('env-1').name, 'Renamed');
  });
}
