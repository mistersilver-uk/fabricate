/**
 * A targeted gathering world whose system, environment and task a test edits after a run starts,
 * to prove the run resolves against its start snapshot rather than the live configuration.
 */
import { routedSystemCheck } from './gathering.js';
import {
  FakeActor,
  makeTimedEngine,
  playerViewer,
  realmRunManager,
} from './gatheringAttemptHarness.js';

/** A routed check a roll of 18 passes as 'Iron' and misses as 'Barren'. */
export function startCheck(overrides = {}) {
  return { ...routedSystemCheck({ failureTierName: 'Barren' }), ...overrides };
}

/**
 * Stub `Roll` so each die term rolls `base` and the total adds every resolved modifier term,
 * which lets an outcome show whether a modifier was applied.
 */
export function stubFormulaRoll(base) {
  // ratchet-exempt(lint): the engine reads Foundry's `Roll` global, which this stub stands in for.
  globalThis.Roll = class {
    constructor(formula) {
      this.formula = String(formula);
    }
    async evaluate() {
      const numbers =
        this.formula.replaceAll(/\d{0,3}d\d{1,4}/g, String(base)).match(/-?\d+/g) ?? [];
      const total = numbers.reduce((sum, entry) => sum + Number(entry), 0);
      return { total, dice: [{ number: 1, faces: 20, total: base }] };
    }
    static replaceFormulaData(formula, data) {
      return String(formula).replaceAll(/@(\w+)/g, (_match, key) => String(data?.[key] ?? 0));
    }
    static validate() {
      return true;
    }
  };
}

/** Every key anywhere in `value`. */
export function keysDeep(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  for (const [key, entry] of Object.entries(value)) {
    found.add(key);
    keysDeep(entry, found);
  }
  return found;
}

export function snapshotWorld({
  check = startCheck(),
  task = {},
  environment: environmentOverrides = {},
  system: systemOverrides = {},
  timeRequirement = { minutes: 1 },
  engineOptions = {},
} = {}) {
  const actor = new FakeActor();
  actor.getRollData = () => ({ med: 3, alch: 2 });
  const state = { worldTime: 1000 };
  const runManager = realmRunManager(actor, state);
  const calls = { create: [], planTools: [] };
  const system = {
    id: 'system-a',
    enabled: true,
    features: { gathering: true },
    components: [{ id: 'comp-a', difficulty: 10 }],
    gatheringCraftingCheck: check,
    ...systemOverrides,
  };
  const environment = {
    id: 'env-a',
    craftingSystemId: 'system-a',
    name: 'Old Mine',
    enabled: true,
    selectionMode: 'targeted',
    sceneUuid: null,
    tasks: [
      {
        id: 'task-a',
        name: 'Gather Iron',
        enabled: true,
        resolutionMode: 'routed',
        toolIds: [],
        timeRequirement,
        resultGroups: [
          {
            id: 'group-a',
            name: 'Iron',
            checkOutcomeIds: ['tier-Iron'],
            results: [{ id: 'r-a', componentId: 'comp-a', quantity: 2 }],
          },
        ],
        ...task,
      },
    ],
    ...environmentOverrides,
  };
  Object.defineProperty(environment, '__libraryTools', {
    value: new Map([['tool-pick', { id: 'tool-pick', componentId: 'pick', enabled: true }]]),
    enumerable: false,
  });
  const engine = makeTimedEngine({
    timedActor: actor,
    runManager,
    isPrimaryGM: () => true,
    resumeTimedRuns: () => true,
    getSystems: () => [system],
    environmentStore: {
      list: () => [environment],
      get: (id) => (id === 'env-a' ? environment : null),
    },
    getRunViewer: async () => playerViewer,
    resultCreator: {
      plan: async () => [],
      create: async (payload) => {
        calls.create.push(payload);
        return [];
      },
    },
    toolBreakage: {
      plan: async (payload) => {
        calls.planTools.push(payload);
        return [];
      },
      apply: async () => [],
    },
    ...engineOptions,
  });
  const start = () =>
    engine.startAttempt({ viewer: playerViewer, actor, environmentId: 'env-a', taskId: 'task-a' });
  const mature = async (base = 18) => {
    state.worldTime += 60;
    stubFormulaRoll(base);
    try {
      return await engine.processWorldTime(state.worldTime);
    } finally {
      delete globalThis.Roll;
    }
  };
  /** Rewrite the stored active run's snapshot, as an older or hand-edited record would hold it. */
  const editStoredSnapshot = async (edit) => {
    const container = structuredClone(actor.getFlag('fabricate', 'gatheringRuns'));
    const [stored] = Object.values(container.active);
    edit(stored.economyEvidence.runtimeSnapshot);
    await actor.setFlag('fabricate', 'gatheringRuns', container);
    runManager.invalidateCache(actor);
  };
  const lastRun = () => runManager.getRunHistory(actor)[0];
  return {
    actor,
    state,
    runManager,
    system,
    environment,
    engine,
    calls,
    start,
    mature,
    editStoredSnapshot,
    lastRun,
  };
}
