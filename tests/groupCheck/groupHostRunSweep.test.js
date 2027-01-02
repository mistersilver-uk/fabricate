/**
 * The world-time sweep never returns a run holding an Open Group Check, asserted on the crafting
 * run manager itself, while the same run without one is due.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { CraftingRunManager } from '../../src/systems/CraftingRunManager.js';
import { installGlobals } from '../helpers/bootstrapJournalRealms.js';
import { mergeHistoryFlag } from '../helpers/journal-fixtures.js';

import { storedCheck } from './openCheckFixtures.js';

let restore = () => {};
afterEach(() => restore());

function actor() {
  return {
    id: 'crafter',
    uuid: 'Actor.crafter',
    flags: {},
    getFlag(namespace, key) {
      return this.flags[namespace]?.[key];
    },
    async setFlag(namespace, key, value) {
      this.flags[namespace] ??= {};
      this.flags[namespace][key] = mergeHistoryFlag(this.flags[namespace][key], value);
      return this;
    },
  };
}

const recipe = {
  id: 'recipe',
  craftingSystemId: 'system',
  getExecutionSteps: () => [{ id: 'step', name: 'Only Step' }],
};

test('listDueVersionedRuns skips a run holding a group check', async () => {
  let id = 0;
  const crafter = actor();
  restore = installGlobals({
    foundry: { value: { utils: { randomID: () => `rid-${++id}` } } },
    game: { value: { user: { id: 'user-1' }, time: { worldTime: 1000 }, actors: [crafter] } },
  });
  const manager = new CraftingRunManager();
  const run = await manager.createRun(crafter, recipe, [crafter], 'user-1', {
    lifecycleVersion: 1,
  });
  await manager.setCompletionMode(crafter, run.id, 'worldTime', { expectedRevision: 0 });
  await manager.markStepWaitingForTime(crafter, manager.getActiveRun(crafter, run.id), 0, {
    minutes: 1,
  });
  assert.equal(manager.listDueVersionedRuns(2000).length, 1, 'the run is due without a check');
  crafter.flags.fabricate['fabricate.craftingRuns'].active[run.id].groupCheck = storedCheck();
  manager.invalidateCache(crafter.id);
  assert.deepEqual(manager.listDueVersionedRuns(2000), []);
});
