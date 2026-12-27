import { applyGatheringRoutedTierIds } from '../../src/migration/migrateGatheringRoutedTierIds.js';
import { GatheringEngine } from '../../src/systems/GatheringEngine.js';
import { GATHERING_SYSTEM_MODE_VERSION } from '../../src/systems/gatheringResolutionMode.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';
import { SETTING_KEYS } from '../../src/config/settings.js';

import { applyFaithfulWrite } from './forcedDeletion.js';

export const DEFAULT_TEST_ACTOR = Object.freeze({
  id: 'actor-test',
  uuid: 'Actor.actor-test',
  name: 'Test Gatherer',
  items: []
});

/** The settings entry of a world past the migration that stores each system's gathering mode. */
export const UPGRADED_WORLD = Object.freeze([SETTING_KEYS.MIGRATION_VERSION, GATHERING_SYSTEM_MODE_VERSION]);

/**
 * `task` as the `1.39.0` pass stores it: each Routed set lists the tiers of `check` (a
 * `gatheringCraftingCheck`) named after it, so a fixture authored by name routes as it did.
 */
export function withRoutedTierIds(task, check) {
  const system = { id: 'fixture', gatheringCraftingCheck: check };
  const slice = { resolutionMode: 'routed', tasks: [task] };
  return applyGatheringRoutedTierIds({ system, slice })?.slice.tasks[0] ?? task;
}

/** A `getSetting` seam over `read` that answers the migration version as an upgraded world's. */
export const upgradedSettings = (read) => (key) =>
  key === SETTING_KEYS.MIGRATION_VERSION ? GATHERING_SYSTEM_MODE_VERSION : read(key);

export const DEFAULT_TEST_VIEWER = Object.freeze({ id: 'user-test', isGM: false });

export const DEFAULT_TEST_SYSTEM = Object.freeze({
  id: 'system-test',
  name: 'Test System',
  enabled: true,
  features: { gathering: true },
  components: [{ id: 'herb' }]
});

/**
 * A minimal Actor double whose `setFlag` merges and resolves the updated DOCUMENT, as Foundry's does —
 * `writeAcknowledgedRunContainer` treats anything else as an unacknowledged write.
 */
export function makeFakeActor(overrides = {}) {
  const flags = {};
  const actor = {
    id: 'actor-flag',
    uuid: 'Actor.actor-flag',
    name: 'Flag Actor',
    items: [],
    getFlag: (namespace, key) => flags[namespace]?.[key],
    // Merged as Foundry merges a flag write, so a partial write keeps what it omits.
    setFlag: async (namespace, key, value) => {
      applyFaithfulWrite(flags, `${namespace}.${key}`, value);
      return actor;
    },
    ...overrides
  };
  return actor;
}

/**
 * @param {object} [options]
 * @param {object} [options.config] The raw `gatheringConfig` setting.
 * @param {Array<object>|null} [options.modifiers] The crafting system's one modifier library.
 *   It is a system field, not a gathering-config one, so it is declared here
 *   and returned as `system` — the second argument `composeEnvironment` takes — rather than
 *   seeded into `config`, which carries no library.
 * @param {string} [options.systemId] The crafting system id the returned `system` carries.
 */
export function makeRichState({
  config = {},
  modifiers = null,
  systemId = 'system-test',
  rolls = [100],
  evaluateExpression = null,
  runMacro = null,
  secondsPerUnit = null
} = {}) {
  const settings = new Map([[SETTING_KEYS.GATHERING_CONFIG, config], UPGRADED_WORLD]);
  const writes = [];
  const rollQueue = [...rolls];
  const rollCalls = [];
  const hooks = [];
  const evaluateCalls = [];
  const macroCalls = [];
  const service = new GatheringRichStateService({
    getSetting: key => settings.get(key),
    setSetting: async (key, value) => {
      settings.set(key, value);
      writes.push({ key, value });
      return value;
    },
    settingKey: SETTING_KEYS.GATHERING_CONFIG,
    rollD100: () => {
      rollCalls.push(true);
      return rollQueue.shift() ?? 1;
    },
    hooks: {
      callAll: (name, payload) => hooks.push({ name, payload })
    },
    evaluateExpression: evaluateExpression
      ? async (payload) => { evaluateCalls.push(payload); return evaluateExpression(payload); }
      : null,
    runMacro: runMacro
      ? async (uuid, context) => { macroCalls.push({ uuid, context }); return runMacro(uuid, context); }
      : null,
    secondsPerUnit
  });
  // A REAL system shape, not a bare `{ id }`: the same object is handed to
  // `composeEnvironment` (which reads `tools` and `modifiers`) and to `makeEngine` (which
  // gates on `enabled` and `features.gathering`), so a stub carrying only an id made every
  // engine-level attempt refuse rather than resolve.
  const system = {
    ...DEFAULT_TEST_SYSTEM,
    id: systemId,
    ...(Array.isArray(modifiers) ? { modifiers } : {}),
  };
  return { service, system, settings, writes, hooks, rollCalls, evaluateCalls, macroCalls };
}

/**
 * The terminal-history half of a gathering run-manager double, with the real manager's settlement
 * semantics (`GatheringRunManager.settleHistory`): the settlement resolves the record its own
 * writer returned and REFUSES an unknown run, so an engine that stops linking the settlement to the
 * record it created fails here instead of silently settling nothing.
 *
 * @param {object} [hooks] Optional `onCreate`/`onComplete`/`onSettle` spies.
 */
export function terminalHistoryRunManager({ onCreate, onComplete, onSettle } = {}) {
  const saved = new Map();
  const save = (run) => {
    saved.set(run.id, run);
    return run;
  };
  return {
    async createTerminalRun(actor, runData, status, payload) {
      onCreate?.({ actor, runData, status, payload });
      return save({ id: `run-${saved.size + 1}`, status, ...runData, ...payload });
    },
    async completeRun(actor, activeRun, status, payload, { terminalRunData } = {}) {
      onComplete?.({ actor, activeRun, status, payload, terminalRunData });
      return save({ ...activeRun, ...terminalRunData, status, ...payload });
    },
    async settleHistory(actor, runId, payload) {
      const run = saved.get(runId);
      if (!run) throw new Error(`settleHistory has no terminal history record for run ${runId}`);
      onSettle?.({ actor, runId, payload });
      return save({ ...run, ...payload });
    },
    savedRun: (runId) => saved.get(runId) ?? null
  };
}

export function environment(overrides = {}) {
  return {
    id: 'env-test',
    craftingSystemId: 'system-test',
    name: 'Test Environment',
    enabled: true,
    selectionMode: 'targeted',
    // Legacy `region` string: inert post-unification (region is no longer a
    // composition axis), left here to prove it does not affect matching.
    region: 'north',
    biomes: ['forest'],
    dangerTags: ['hazardous'],
    tasks: [],
    ...overrides
  };
}

export function makeEngine({ richState, env = environment(), calls = {}, runManager = null, actingActor = DEFAULT_TEST_ACTOR, system = DEFAULT_TEST_SYSTEM } = {}) {
  calls.created = [];
  calls.terminal = [];
  return new GatheringEngine({
    environmentStore: {
      list: () => [env],
      get: () => env
    },
    getSystems: () => [system],
    richState,
    getSelectableActors: () => [actingActor],
    isActorSelectable: () => true,
    isGamePaused: () => false,
    evaluator: {
      evaluateVisibility: async () => ({ visible: true })
    },
    sceneAccess: {
      canAttempt: () => ({ allowed: true })
    },
    resultCreator: {
      plan: async ({ resultGroups }) => resultGroups.flatMap(group => group.results).map(result => ({
        actorUuid: actingActor.uuid,
        itemUuid: result.itemUuid || `Component.${result.componentId}`,
        quantity: result.quantity
      })),
      create: async (payload) => {
        calls.created.push(payload);
        return payload.resultGroups.flatMap(group => group.results).map(result => ({
          actorUuid: actingActor.uuid,
          itemUuid: result.itemUuid || `Component.${result.componentId}`,
          quantity: result.quantity
        }));
      }
    },
    failureFeedback: {
      apply: async () => null
    },
    runManager: runManager ?? {
      getActiveRuns: () => [],
      getRunHistory: () => [],
      findActiveRunForTask: () => null,
      ...terminalHistoryRunManager({
        onCreate: ({ actor: selectedActor, runData, status, payload }) =>
          calls.terminal.push({ selectedActor, runData, status, payload })
      })
    },
    localize: key => key
  });
}

/**
 * Build a system-level routed gathering check.
 *
 * @param {string} [options.tierName] Name of the lone success tier (matches the result group it
 * should route to). Defaults to `'Iron'`.
 * @param {number} [options.dc] Base difficulty class. Defaults to `15`.
 * @param {string|null} [options.failureTierName] When set, append a lowest `success: false` tier
 * (delta `-10`, threshold `dc - 10`) named this. Routed gathering now clamps a below-lowest
 * relative roll to the closest tier, so a failure-path test needs a genuine failure tier for a low
 * roll to land on — a bare success-only check would clamp a miss up to success. The name should not
 * match any result group (so it routes to the failure path). Defaults to `null`.
 * @param {Array<object>} [options.triggers] Unified check triggers for the
 * `checkBreakage` block `_resolveRoutedFormulaOutcome` reads. Authored in normalized shape (`{ id,
 * condition, outcome, breakTools, tierStep }`), since the engine consumes
 * `routed.checkBreakage.triggers` directly rather than through `CraftingSystemManager`. The block
 * is always emitted — an empty list is what the normalizer itself produces, and is inert at every
 * seam that reads it.
 * @returns {{ routed: object }} A `gatheringCraftingCheck` fragment.
 */
export function routedSystemCheck({
  tierName = 'Iron',
  dc = 15,
  failureTierName = null,
  triggers = []
} = {}) {
  const relativeOutcomes = [{ id: `tier-${tierName}`, name: tierName, success: true, dc: 0 }];
  if (failureTierName) {
    relativeOutcomes.push({
      id: `tier-${failureTierName}`,
      name: failureTierName,
      success: false,
      dc: -10
    });
  }
  return {
    routed: {
      rollFormula: '1d20',
      dc,
      type: 'relative',
      thresholdMode: 'meet',
      relativeOutcomes,
      checkBreakage: { triggers }
    }
  };
}

/**
 * Stub `globalThis.Roll` so `evaluate()` resolves to a fixed `total` plus the supplied `dice`
 * groups (default none). Tests must `delete globalThis.Roll` afterwards (try/finally).
 *
 * @param {number} total The roll total the stubbed engine returns.
 * @param {Array<object>} [dice] Dice-group metadata (e.g. crit detection).
 */
export function stubRoll(total, dice = []) {
  globalThis.Roll = class {
    async evaluate() {
      return { total, dice };
    }
  };
}

/**
 * Stub a routed-check roll that passes (`18`, a pass at the default dc 15) or misses (`5`) the
 * success tier — the convenience pair for {@link routedSystemCheck}.
 *
 * @param {boolean} [success] Whether the roll should clear the dc. Defaults to `true`.
 */
export function routedRoll(success = true) {
  const total = success ? 18 : 5;
  stubRoll(total, [{ number: 1, faces: 20, total }]);
}


