/**
 * Every exit through which a player's client receives a blind run, read on the real engine, run
 * manager and blind-run store: the start, waiting, completion and cancellation responses, the
 * listing's active runs and history, the completion hook, the chat card, the Journal and the roll
 * prompt. Paired worlds read through it must send a player byte-identical output.
 */
import { setGatheringEngine } from '../../src/bootstrap/gatheringRuntime.js';
import { applyGatheringBlindStart } from '../../src/bootstrap/socketRouter.js';
import { SETTING_KEYS } from '../../src/config/settings.js';
import { GatheringHookPublisher } from '../../src/systems/GatheringHookPublisher.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';

import {
  BLIND_ENVIRONMENT_ID,
  BLIND_GM,
  BLIND_PLAYER,
  blindLibraryTask,
  makeBlindWorld,
} from './gathering-blind-runs.js';

export const MODIFIER = Object.freeze({ id: 'mod-keen', label: 'Keen Eye', expression: '2' });
const GLOBALS = ['game', 'ChatMessage', 'fromUuidSync'];

/** The one task each surface world draws, with `overrides` merged on. */
export function surfaceTask({ minutes = null, ...overrides } = {}) {
  return { ...blindLibraryTask({ minutes, nodeMax: 3 }), staminaCost: 2, ...overrides };
}

/**
 * A blind world with stamina, nodes and chat on, a real hook publisher, and `after` applied to
 * each composed task, the seam for fields composition drops (an older world's `riskOverride`).
 */
export function surfaceWorld({
  taskFields = {},
  minutes = null,
  events = [],
  after = null,
  rolls = [50],
} = {}) {
  const task = surfaceTask({ minutes, ...taskFields });
  const world = makeBlindWorld({
    tasks: [task],
    rolls: [...rolls, ...rolls, ...rolls],
    evaluateExpression: async () => 2,
    systemOverrides: {
      modifiers: [MODIFIER],
      features: { gathering: true, chatOutput: true },
    },
    slice: {
      resolutionMode: 'd100',
      economy: { nodes: { enabled: true }, stamina: { enabled: true } },
      events,
    },
  });
  Object.assign(world.environments[0], { risk: 'unsafe' });
  if (after) {
    const compose = world.richState.composeEnvironment.bind(world.richState);
    world.richState.composeEnvironment = (...args) => {
      const composed = compose(...args);
      // In place: the composed place carries non-enumerable libraries a spread would drop.
      if (composed?.tasks) composed.tasks = composed.tasks.map(after);
      return composed;
    };
  }
  world.hooks = [];
  world.engine.hookPublisher = new GatheringHookPublisher({
    hooks: {
      callAll: (name, payload) => {
        world.hooks.push({ name, payload });
      },
    },
  });
  world.chat = [];
  world.engine.isPrimaryGM = () => true;
  world.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (_grant, context) => ({ operationId: `op-${context.requestId}` }),
  });
  return world;
}

/** Run `act` under the Foundry globals the chat card, relay and roll prompt read. */
async function withGlobals(world, act) {
  const saved = Object.fromEntries(GLOBALS.map((key) => [key, globalThis[key]]));
  // ratchet-exempt(lint): the chat card, relay and roll prompt read Foundry's globals, which these stand in for.
  globalThis.game = {
    user: BLIND_GM,
    users: new Map([
      [BLIND_PLAYER.id, BLIND_PLAYER],
      [BLIND_GM.id, BLIND_GM],
    ]),
    settings: { get: () => 'publicroll' },
  };
  // ratchet-exempt(lint): see the `game` stand-in above.
  globalThis.ChatMessage = {
    getSpeaker: () => ({ actor: world.actor.id }),
    create: async (data) => {
      world.chat.push(data);
      return { id: `message-${world.chat.length}` };
    },
  };
  // ratchet-exempt(lint): see the `game` stand-in above.
  globalThis.fromUuidSync = (uuid) => (uuid === world.actor.uuid ? world.actor : null);
  try {
    return await act();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
}

function journal(world, viewer) {
  return new RunJournalBuilder({
    gatheringRunSource: world.runManager,
    getSystem: () => world.systems[0],
    getGatheringTask: () => null,
    getGatheringBlindSecret: (runId) => world.blindStore.get(runId),
    isGatheringIdentityHidden: (args) => world.engine.isHistoricalBlindIdentityHidden(args),
    localize: (key) => key,
    nowWorldTime: () => world.clock.worldTime,
  }).buildListing({ actor: world.actor, viewer });
}

const listing = (world, viewer) => world.engine.listForActor({ viewer, actor: world.actor });
const start = (world, viewer = BLIND_PLAYER) =>
  world.engine.startAttempt({
    viewer,
    actor: world.actor,
    environmentId: BLIND_ENVIRONMENT_ID,
    interactive: false,
  });

/** What a player receives from an immediate blind attempt, by surface. */
export async function immediateSurfaces(options = {}, viewer = BLIND_PLAYER) {
  const world = surfaceWorld(options);
  return withGlobals(world, async () => {
    const response = await start(world, viewer);
    return {
      'start response': response,
      'listing history': (await listing(world, viewer)).history,
      'completion hook': world.hooks.map(({ payload }) => payload),
      'chat card': world.chat.map((message) => message.content),
      'Journal history': journal(world, viewer).history,
    };
  });
}

/** What a player receives from a timed blind attempt, from its start to its maturity. */
export async function timedSurfaces(options = {}) {
  const world = surfaceWorld({ ...options, minutes: 1 });
  return withGlobals(world, async () => {
    const waiting = await start(world);
    const surfaces = {
      'waiting start response': waiting,
      'listing active runs': (await listing(world, BLIND_PLAYER)).activeRuns,
      'Journal active runs': journal(world, BLIND_PLAYER).activeRuns,
    };
    const matured = await world.mature();
    surfaces['timed completion response'] = matured.completed;
    surfaces['completion hook'] = world.hooks.map(({ payload }) => payload);
    surfaces['listing history'] = (await listing(world, BLIND_PLAYER)).history;
    surfaces['Journal history'] = journal(world, BLIND_PLAYER).history;
    return surfaces;
  });
}

/** The cancellation a player receives when a waiting blind run's secret record is lost. */
export async function cancelledSurfaces(options = {}) {
  const world = surfaceWorld({ ...options, minutes: 1 });
  return withGlobals(world, async () => {
    await start(world);
    world.settings.set(SETTING_KEYS.GATHERING_BLIND_RUNS, {});
    const matured = await world.mature();
    return {
      'cancellation response': matured.cancelled,
      'listing history': (await listing(world, BLIND_PLAYER)).history,
    };
  });
}

/** A versioned blind start that waits for its roll, the roll prompt it describes, and its cancel. */
export async function versionedSurfaces(options = {}) {
  const world = surfaceWorld(options);
  return withGlobals(world, async () => {
    const started = await world.engine.startVersionedRun({
      actor: world.actor,
      viewer: BLIND_PLAYER,
      environmentId: BLIND_ENVIRONMENT_ID,
      requestId: 'start',
      executionGrant: 'grant',
    });
    const run = world.runManager.getActiveRuns(world.actor)[0];
    const prompt = await world.engine.describeVersionedStageCheck({
      actor: world.actor,
      runId: run?.id,
      preparationGrant: 'grant',
      requestId: 'describe',
    });
    const cancelled = await world.engine.cancelVersionedRun({
      actor: world.actor,
      runId: run?.id,
      expectedRevision: world.runManager.getActiveRuns(world.actor)[0]?.runRevision,
      executionGrant: 'grant',
      requestId: 'cancel',
    });
    return {
      'versioned ready start response': started,
      'roll prompt': prompt,
      'versioned cancellation response': cancelled,
    };
  });
}

/** A relayed blind start as the GM applies it for a player sender, beside a direct start. */
export async function relayedStart(options = {}) {
  const relayed = surfaceWorld({ ...options, minutes: 1 });
  const direct = surfaceWorld({ ...options, minutes: 1 });
  const viaRelay = await withGlobals(relayed, async () => {
    setGatheringEngine(relayed.engine);
    try {
      return await applyGatheringBlindStart({
        senderId: BLIND_PLAYER.id,
        environmentId: BLIND_ENVIRONMENT_ID,
        actorUuid: relayed.actor.uuid,
      });
    } finally {
      setGatheringEngine(null);
    }
  });
  const viaDirect = await withGlobals(direct, () => start(direct));
  return { relayed: viaRelay, direct: viaDirect };
}

export { BLIND_GM, BLIND_PLAYER } from './gathering-blind-runs.js';
