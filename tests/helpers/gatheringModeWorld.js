/** Drives one attempt of the mode-world fixture through real composition and the real engine. */
import { normalizeNodeRuntime } from '../../src/systems/gatheringNodeConfig.js';
import { COMPONENTS, systemCheck } from '../fixtures/gatheringModeWorldCases.js';

import { GatheringDocumentActor, runRealGatheringAttempt } from './real-gathering-attempt.js';
import {
  composeAsReleasedBuild,
  storeSnapshotsAsReleasedBuild,
} from './releasedBuildComposition.js';

const STAMINA_MAX = 5;
const START_WORLD_TIME = 100;
const MATURE_WORLD_TIME = 300;

function worldFor(worldCase, systemId, { timed }) {
  const tasks = structuredClone(worldCase.tasks).map((task) =>
    timed ? { ...task, timeRequirement: { minutes: 1 } } : task
  );
  const config = {
    systems: {
      [systemId]: {
        tasks,
        economy: { stamina: { enabled: true }, nodes: { enabled: true } },
        rules: { rewardSelectionMode: 'allDrops' },
        ...worldCase.slice,
      },
    },
  };
  const system = {
    id: systemId,
    name: worldCase.label,
    enabled: true,
    features: { gathering: true },
    gatheringCraftingCheck: {
      ...systemCheck({ noFlag: worldCase.noCheckFlag === true }),
      ...worldCase.check,
    },
    components: COMPONENTS,
    ...worldCase.system,
  };
  const environment = {
    id: 'env-world',
    craftingSystemId: systemId,
    name: 'World Site',
    enabled: true,
    selectionMode: 'targeted',
    compositionMode: 'automatic',
    tasks: [],
    events: [],
    conditions: {},
    ...worldCase.environment,
  };
  return { config, system, environment };
}

function seededActor(systemId) {
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
  actor._flags = {
    fabricate: {
      gatheringState: { stamina: { [systemId]: { current: STAMINA_MAX, max: STAMINA_MAX } } },
    },
  };
  return actor;
}

/** The environment store, with the node-pool write the rich state persists depletion through. */
function nodeWritingStore(environment) {
  const get = (id) => (id === environment.id ? environment : null);
  return {
    list: () => [environment],
    get,
    update: async (_id, patch) => Object.assign(environment, structuredClone(patch)),
    // The node writers' patch, normalized as the real store persists it.
    patchNodeRuntime: async (id, change) => {
      if (!get(id)) return null;
      const next = change(
        structuredClone(environment.nodeRuntime ?? {}),
        structuredClone(environment)
      );
      return next ? Object.assign(environment, { nodeRuntime: normalizeNodeRuntime(next) }) : null;
    },
  };
}

/** A JSON-safe copy in which every actor document is replaced by its id. */
function plain(value) {
  return JSON.parse(
    JSON.stringify(value, (key, entry) =>
      entry instanceof GatheringDocumentActor ? `actor:${entry.id}` : entry
    )
  );
}

/** The fields a case opts into: the refusal codes, the events its record kept, the complications
 * its journal recorded, and the reveal keys it wrote. */
function observed(worldCase, { record, actor, response }) {
  const fields = {};
  const wants = new Set(worldCase.observe);
  if (wants.has('refusal')) {
    fields.refusal = (response?.blockedReasons ?? []).map((reason) => reason.code);
  }
  if (wants.has('events')) {
    fields.events = (record?.checkResult?.events ?? []).map((event) => event.id);
  }
  if (wants.has('complications')) {
    // The versioned journal's receipt: the ids that fired, `{ count }` when blind, or null when
    // the run kept no journal.
    const effect = record?.executionJournal?.effects?.find(
      (entry) => entry.effectId === 'complications'
    );
    const receipt = effect?.receipt ?? null;
    fields.complications = Array.isArray(receipt) ? receipt.map((c) => c.complicationId) : receipt;
  }
  if (wants.has('reveals')) {
    fields.reveals = Object.keys(actor.getFlag('fabricate', 'gatheringState')?.reveals ?? {});
  }
  return fields;
}

/**
 * The observable result of one attempt: outcome, awards, spend, nodes, history and hooks. The
 * world reads as `1.37.0` until `upgrade(world)` changes it in place, before the start or, with
 * `upgradeAt: 'mature'`, between the start and the maturity of a timed attempt. `released` starts
 * the attempt as the released build did, which this build then matures; without it a world below
 * the upgrade cannot gather.
 */
export async function runWorldAttempt(worldCase, attempt, index, upgrading = {}) {
  const { upgrade = null, upgradeAt = 'start', released = false } = upgrading;
  const systemId = `system-${index}`;
  const world = { ...worldFor(worldCase, systemId, attempt), migrationVersion: '1.37.0' };
  const { config, system, environment } = world;
  if (upgrade && upgradeAt === 'start') upgrade(world);
  let restore = () => {};
  const beforeMature = async (context) => {
    restore();
    if (released) await storeSnapshotsAsReleasedBuild(context);
    if (upgrade && upgradeAt === 'mature') upgrade(world);
    await attempt.beforeMature?.(context);
  };
  const hooks = [];
  const result = await runRealGatheringAttempt({
    system,
    environment,
    taskId: attempt.taskId,
    actor: seededActor(systemId),
    rolls: attempt.rolls ?? [1],
    rollTotal: attempt.rollTotal ?? 18,
    toolBreakage: worldCase.toolBreakage ?? null,
    beforeStart: async (context) => {
      if (released) restore = composeAsReleasedBuild(context.engine.richState, () => config);
      await attempt.beforeStart?.(context);
    },
    beforeMature,
    versioned: attempt.versioned ?? false,
    resolvedCheckResult: attempt.resolvedCheckResult ?? null,
    worldTime: START_WORLD_TIME,
    matureWorldTime: attempt.timed ? MATURE_WORLD_TIME : null,
    richStateOptions: {
      environmentStore: nodeWritingStore(environment),
      getSetting: (key) => (key === 'migrationVersion' ? world.migrationVersion : config),
      hooks: {
        callAll: (name, payload) => {
          hooks.push({ name, payload: plain(payload) });
        },
      },
      evaluateExpression: async () => 1,
    },
    richStateMethods: ['evaluateStart', 'composeEnvironment'],
  });
  const record = result.record ?? null;
  const fields = plain({
    error: result.error?.code ?? null,
    state: (attempt.timed ? result.maturedResult?.completed?.[0] : result.response)?.state ?? null,
    status: record?.status ?? null,
    resolution: record?.resolutionSnapshot ?? null,
    awards: result.actor.items.map((item) => ({ name: item.name, system: item.system })),
    stamina: result.actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId] ?? null,
    nodes: environment.nodeRuntime ?? null,
    economy: { stamina: record?.economyEvidence?.stamina, nodes: record?.economyEvidence?.nodes },
    hooks: hooks.map(({ name, payload }) => [name, payload.task?.resolutionMode ?? null]),
    published: result.publications.map((payload) => ({
      keys: Object.keys(payload),
      status: payload.status,
      resolution: payload.run?.resolutionSnapshot ?? null,
      task: payload.task,
    })),
    ...observed(worldCase, { record, actor: result.actor, response: result.response }),
  });
  // The released build stored no tier ids on a set, so its record holds none.
  if (!released) return fields;
  return JSON.parse(
    JSON.stringify(fields, (key, entry) => (key === 'checkOutcomeIds' ? undefined : entry))
  );
}

/**
 * A golden result with each published task's own reward selection removed: the released build
 * projected it, always the default in this world, and `1.41.0` retired it for the system's rules.
 */
export function withoutOwnRewardSelection(golden) {
  for (const entry of golden.published) {
    // A golden regenerated since carries no such key, and is compared as it is.
    if (!entry.task || !Object.hasOwn(entry.task, 'itemSelectionMode')) continue;
    if (entry.task.itemSelectionMode !== 'highestRankedDrop') {
      throw new Error(`the golden awards its best row, not ${entry.task.itemSelectionMode}`);
    }
    delete entry.task.itemSelectionMode;
  }
  return golden;
}
