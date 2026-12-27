/**
 * The gathering attempt world the hook-publication suites share: a flag-backed actor, one
 * environment with one task, an engine wired to a real run manager, and a party whose current
 * realms a test sets and moves.
 */
import { GATHERING_HOOKS } from '../../src/config/hooks.js';
import { GatheringEngine } from '../../src/systems/GatheringEngine.js';
import { GatheringHookPublisher } from '../../src/systems/GatheringHookPublisher.js';
import { GatheringLocationService } from '../../src/systems/GatheringLocationService.js';
import { GatheringRunManager } from '../../src/systems/GatheringRunManager.js';

import { routedRoll, routedSystemCheck } from './gathering.js';

export const gmViewer = { id: 'gm-1', isGM: true };
export const playerViewer = { id: 'user-1', isGM: false };

export function recordingHooks() {
  const calls = [];
  return {
    calls,
    callAll: (name, payload) => {
      calls.push({ name, payload });
    },
  };
}

export function completionOf(hooks) {
  return hooks.calls.find((c) => c.name === GATHERING_HOOKS.ATTEMPT_COMPLETED)?.payload;
}

export class FakeActor {
  id = 'actor-1';
  uuid = 'Actor.actor-1';
  name = 'Gatherer';
  flags = { fabricate: {} };

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.flags[namespace] ||= {};
    this.flags[namespace][key] = structuredClone(value);
    return this;
  }
}

export function timedEnvironment({ timed = true, selectionMode = 'targeted' } = {}) {
  return {
    id: 'env-a',
    craftingSystemId: 'system-a',
    name: 'Old Mine',
    enabled: true,
    selectionMode,
    sceneUuid: null,
    tasks: [
      {
        id: 'task-a',
        name: 'Gather Iron',
        enabled: true,
        resolutionMode: 'routed',
        toolIds: [],
        ...(timed && { timeRequirement: { minutes: 1 } }),
        resultGroups: [
          {
            id: 'group-a',
            name: 'Iron',
            checkOutcomeIds: ['tier-Iron'],
            results: [{ id: 'r-a', componentId: 'comp-a', quantity: 2 }],
          },
        ],
      },
    ],
  };
}

export function makeTimedEngine({
  timedActor,
  runManager,
  hookPublisher,
  isPrimaryGM,
  resumeTimedRuns,
  timed = true,
  realms = null,
  realmsEnabled = true,
  selectionMode,
  ...engineOptions
}) {
  const environments = [timedEnvironment({ timed, selectionMode })];
  const systems = [
    {
      id: 'system-a',
      enabled: true,
      features: { gathering: true },
      components: [{ id: 'comp-a' }],
      gatheringCraftingCheck: routedSystemCheck(),
      ...(realms && { gatheringRealmSettings: { enabled: realmsEnabled } }),
    },
  ];
  return new GatheringEngine({
    ...realms,
    environmentStore: {
      list: () => environments,
      get: (id) => environments.find((e) => e.id === id) ?? null,
    },
    runManager,
    getSystems: () => systems,
    getSelectableActors: () => [timedActor],
    isActorSelectable: ({ actor: c }) => c?.id === timedActor.id || c?.uuid === timedActor.uuid,
    isGamePaused: () => false,
    isPrimaryGM,
    resumeTimedRuns,
    hookPublisher,
    evaluator: {
      evaluateVisibility: async () => ({ visible: true, reasonCode: 'VISIBLE', diagnostic: null }),
      evaluateCheck: async () => ({ success: null, status: null, value: 10, diagnostic: null }),
    },
    sceneAccess: { canAttempt: () => ({ allowed: true }) },
    toolAvailability: { check: () => ({ available: true, missing: [], failedRequirements: [] }) },
    resultCreator: {
      plan: async () => [{ actorUuid: timedActor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
      create: async () => [{ actorUuid: timedActor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
    },
    toolBreakage: { plan: async () => [], apply: async () => [] },
    failureFeedback: { apply: async () => ({ delivered: true }) },
    localize: (key) => key,
    ...engineOptions,
  });
}

// Build a matured timed-run scenario and run it through the real
// `processWorldTime` path, returning the recorded hooks and the result.
export async function runMaturedTimedAttempt({
  isPrimaryGM,
  resumeTimedRuns = () => true,
  runTaskId = 'task-a',
  blindRunStore = null,
  ...options
}) {
  const timedActor = new FakeActor();
  const state = { worldTime: 1000 };
  const runManager = realmRunManager(timedActor, state);
  await runManager.createWaitingRun(
    timedActor,
    { craftingSystemId: 'system-a', environmentId: 'env-a', taskId: runTaskId },
    { minutes: 1 }
  );
  state.worldTime = 1060;

  const hooks = recordingHooks();
  const engine = makeTimedEngine({
    timedActor,
    runManager,
    hookPublisher: new GatheringHookPublisher({ hooks, nowWorldTime: () => state.worldTime }),
    isPrimaryGM,
    resumeTimedRuns,
    ...options,
  });
  if (blindRunStore) engine.installBlindRunStore({ store: blindRunStore });

  routedRoll(true); // pass the routed dc 15 → 'Iron' tier routes to the matching group
  try {
    const result = await engine.processWorldTime(state.worldTime);
    return { hooks, result };
  } finally {
    delete globalThis.Roll;
  }
}

export const REALMS = [
  { id: 'realm-wood', name: 'Blackwood', enabled: true, secret: false },
  { id: 'realm-hill', name: 'Grey Hills', enabled: true, secret: false },
  { id: 'realm-vale', name: 'Hidden Vale', enabled: true, secret: true },
];

/** A party holding the actor, its current realms set by override and moved by `moveTo`. */
export function realmWorld(realmIds) {
  const party = {
    id: 'party-1',
    enabled: true,
    memberActorUuids: ['Actor.actor-1'],
    currentRealmOverride: { mode: 'manual', realmIds },
  };
  const partyStore = { get: () => party, findEnabledPartyForActor: () => party };
  const travelStore = { list: () => REALMS, get: () => ({ revealMode: 'manual', realms: REALMS }) };
  return {
    realms: {
      locationResolver: new GatheringLocationService({ partyStore, travelStore }),
      travelStore,
    },
    moveTo: (ids) => {
      party.currentRealmOverride = { mode: 'manual', realmIds: ids };
    },
  };
}

export function realmRunManager(timedActor, state) {
  return new GatheringRunManager({
    randomID: () => 'run-1',
    nowWorldTime: () => state.worldTime,
    getUserId: () => 'user-1',
    getActors: () => [timedActor],
  });
}
