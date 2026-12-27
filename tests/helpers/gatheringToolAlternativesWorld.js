/**
 * A targeted gathering world whose task needs one any-one-of Tool group, wired to the real Tool
 * availability and breakage runtimes; `planned` records every breakage plan the engine asks for.
 */
import {
  createGatheringToolAvailability,
  matchGatheringTools,
} from '../../src/gatheringToolRuntime.js';
import { GatheringEngine } from '../../src/systems/GatheringEngine.js';
import { createToolBreakageRuntime } from '../../src/toolBreakageRuntime.js';

import { routedRoll, routedSystemCheck, terminalHistoryRunManager } from './gathering.js';

export const viewer = { id: 'user-1', isGM: false };
export const PICK = {
  id: 'tool-pick',
  componentId: 'comp-pick',
  breakage: { mode: 'limitedUses', maxUses: 5 },
  onBreak: { mode: 'destroy' },
};
export const SHOVEL = {
  id: 'tool-shovel',
  componentId: 'comp-shovel',
  breakage: { mode: 'limitedUses', maxUses: 5 },
  onBreak: { mode: 'destroy' },
};
export const GROUP = { id: 'dig', toolIds: ['tool-pick', 'tool-shovel'] };

// A held item matches its component; only one marked `owned` matches by durable identity.
export const matcher = {
  toolMatchesItem: (_recipe, tool, item) =>
    Boolean(tool?.componentId) && tool.componentId === item?.componentId,
  toolMatchesItemByIdentity: (_recipe, tool, item) =>
    Boolean(tool?.componentId) && tool.componentId === item?.componentId && item?.owned === true,
};

/** An owned item whose `fabricate` flags read back, so a Tool's usage count is observable. */
export const held = (componentId, owned = true) => {
  const flags = {};
  return {
    id: `item-${componentId}`,
    componentId,
    owned,
    getFlag: (scope, key) => (scope === 'fabricate' ? flags[key] : undefined),
    setFlag: async (scope, key, value) => {
      if (scope === 'fabricate') flags[key] = value;
    },
  };
};

/** How many times a limited-use Tool has worn `item`. */
export const usesOf = (item) => item.getFlag('fabricate', 'fabricate.toolUsage')?.timesUsed ?? 0;

function breakageRuntime() {
  return createToolBreakageRuntime({
    matchTools: ({ actor, system, task, tools, presentTools }) =>
      matchGatheringTools({
        actor,
        system,
        task,
        tools,
        craftingSystemManager: matcher,
        presentTools,
      }),
    buildItemRef: (_actor, item) => ({
      actorUuid: 'Actor.actor-1',
      itemUuid: item.id,
      quantity: 1,
    }),
  });
}

export function world({
  task,
  library = [PICK, SHOVEL],
  items = [],
  blind = false,
  system: overrides = {},
  rank = 0,
  // Answers each Tool's legacy formula `requirement`; none passes every one.
  toolRequirement = null,
}) {
  const system = {
    ...overrides,
    id: 'system-a',
    enabled: true,
    features: { gathering: true },
    gatheringCraftingCheck: routedSystemCheck(),
  };
  const environment = {
    id: 'env-a',
    craftingSystemId: 'system-a',
    enabled: true,
    selectionMode: blind ? 'blind' : 'targeted',
    tasks: [task],
  };
  Object.defineProperty(environment, '__libraryTools', {
    value: new Map(library.map((tool) => [tool.id, tool])),
    enumerable: false,
  });
  const actor = { id: 'actor-1', uuid: 'Actor.actor-1', items, getRollData: () => ({ rank }) };
  const planned = [];
  const runtime = breakageRuntime();
  const engine = new GatheringEngine({
    environmentStore: {
      get: () => environment,
      list: () => [environment],
      listBySystem: () => [environment],
    },
    runManager: {
      findActiveRunForTask: () => null,
      getActiveRuns: () => [],
      getRunHistory: () => [],
      ...terminalHistoryRunManager(),
    },
    evaluator: {
      evaluateVisibility: async () => ({ visible: true }),
      evaluateRequirement: async () => ({ allowed: true }),
    },
    getSystems: () => [system],
    getSelectableActors: () => [actor],
    isActorSelectable: () => true,
    isGamePaused: () => false,
    getRunViewer: () => viewer,
    systemManager: matcher,
    sceneAccess: { canAttempt: async () => ({ allowed: true }) },
    toolAvailability: createGatheringToolAvailability({
      craftingSystemManager: matcher,
      evaluator: toolRequirement ? { evaluateRequirement: toolRequirement } : null,
    }),
    toolBreakage: {
      plan: async (args) => {
        const plan = await runtime.plan(args);
        planned.push(plan);
        return plan;
      },
      apply: (args) => runtime.apply(args),
    },
    resultCreator: { plan: async () => [], create: async () => [] },
    failureFeedback: { apply: async () => null },
    localize: (key) => key,
  });
  return { engine, environment, system, actor, planned };
}

export function gatherTask(overrides = {}) {
  return {
    id: 'task-a',
    name: 'Dig',
    enabled: true,
    resolutionMode: 'routed',
    toolIds: [],
    toolAlternatives: [GROUP],
    resultGroups: [
      {
        id: 'g',
        name: 'Iron',
        checkOutcomeIds: ['tier-Iron'],
        results: [{ id: 'r', componentId: 'comp-iron', quantity: 1 }],
      },
    ],
    ...overrides,
  };
}

export async function start(engine, extra = {}) {
  routedRoll(true);
  try {
    return await engine.startAttempt({
      viewer,
      environmentId: 'env-a',
      taskId: 'task-a',
      ...extra,
    });
  } finally {
    delete globalThis.Roll;
  }
}
