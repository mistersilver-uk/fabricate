/**
 * The player listing's "at least one find" chance for a d100 task reads the failure rule of the
 * task's own system, through the real engine listing and the real rich-state chance.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

const actor = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Gatherer', items: [] };
const viewer = { id: 'user-1', isGM: false };

/** An engine listing one d100 task, its system storing `d100` as its failure rule. */
function listingEngine(d100) {
  const environment = {
    id: 'env-a',
    craftingSystemId: 'system-a',
    name: 'Old Mine',
    enabled: true,
    selectionMode: 'targeted',
    tasks: [
      {
        id: 'task-a',
        name: 'Gather Iron',
        enabled: true,
        resolutionMode: 'd100',
        toolIds: [],
        dropRows: [{ id: 'r1', dropRate: 100, enabled: true }],
      },
    ],
  };
  const system = {
    id: 'system-a',
    enabled: true,
    features: { gathering: true },
    components: [],
    gatheringCraftingCheck: { enabled: true, d100 },
  };
  const rich = new GatheringRichStateService({ environmentStore: { list: () => [] } });
  return new GatheringEngine({
    richState: { taskSuccessChance: (...args) => rich.taskSuccessChance(...args) },
    environmentStore: { list: () => [environment] },
    getSystems: () => [system],
    getSelectableActors: () => [actor],
    isActorSelectable: () => true,
    evaluator: { evaluateVisibility: async () => ({ visible: true, reasonCode: 'VISIBLE' }) },
    sceneAccess: { canAttempt: () => ({ allowed: true }) },
    runManager: {
      getActiveRuns: () => [],
      getRunHistory: () => [],
      findActiveRunForTask: () => null,
    },
    toolAvailability: { check: () => ({ available: true, missing: [], failedRequirements: [] }) },
    localize: (key) => key,
  });
}

it('lists a d100 task under its system failure rule', async () => {
  for (const [d100, chance] of [
    [undefined, 1],
    [{ failureRule: 'natural1' }, 0.99],
    [{ failureRule: 'threshold', failureBelow: 11 }, 0.9],
  ]) {
    const listing = await listingEngine(d100).listForActor({ viewer, actor });
    assert.equal(listing.environments[0].tasks[0].successChance, chance, JSON.stringify(d100));
  }
});
