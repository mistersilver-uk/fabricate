/** The manager services the gathering mode cards read: the GM gate and the run counts. */
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { createManagerServices } from '../../src/ui/managerServices.js';
import { buildManagerWorld, installWorld } from '../fixtures/managerServicesCorpus.js';

const snapshot = { task: { id: 't', resolutionMode: 'd100' } };

it('counts the gathering runs of one system by whether they keep a start snapshot', () => {
  const world = buildManagerWorld();
  const restore = installWorld(world);
  try {
    const [actor] = [...game.actors];
    const runs = [
      { id: 'kept', craftingSystemId: 'sys1', economyEvidence: { runtimeSnapshot: snapshot } },
      { id: 'legacy', craftingSystemId: 'sys1', economyEvidence: {} },
      { id: 'b', taskId: 'blind:env', craftingSystemId: 'sys1' },
      { id: 'other', craftingSystemId: 'sys2', economyEvidence: { runtimeSnapshot: snapshot } },
    ];
    game.fabricate.getGatheringRunManager = () => ({
      getActiveRuns: (subject) => (subject === actor ? runs : []),
    });
    game.fabricate.getCraftingRunManager = () => ({ getActiveRuns: () => [] });
    game.fabricate.gatheringBlindRunStore = { get: (id) => (id === 'b' ? { snapshot } : null) };
    const services = createManagerServices({});
    assert.deepEqual(services.getGatheringRunCounts('sys1'), { kept: 2, legacy: 1 });
    game.user.isGM = false;
    assert.equal(services.isGM(), false, 'a player is no GM');
    game.user.isGM = true;
    assert.equal(services.isGM(), true);
  } finally {
    restore();
  }
});
