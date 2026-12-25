/**
 * A versioned gathering world with a stamina pool and a node pool, driven through the engine's
 * own start and execute commands: one task costing 3 stamina from a pool of 10, with 2 node units.
 * `passes` makes it a Simple task whose execute command reports that check result.
 */
import { applyFaithfulWrite } from './forcedDeletion.js';
import {
  BLIND_ENVIRONMENT_ID,
  BLIND_SYSTEM_ID,
  blindActor,
  blindLibraryTask,
  makeBlindWorld,
} from './gathering-blind-runs.js';
import { playerViewer } from './gatheringAttemptHarness.js';

export const TASK_ID = 'task-silver';
export const START_OP = 'start-operation';
export const EXECUTE_OP = 'execute-operation';
export const COST = 3;
const ROCKFALL = { id: 'event-rockfall', name: 'Rockfall', dropRate: 100, enabled: true };

/** An actor whose flag writes merge as Foundry merges them, holding a full stamina pool. */
function mergingActor() {
  const actor = blindActor();
  const pool = { current: 10, max: 10 };
  actor.flags.fabricate.gatheringState = { stamina: { [BLIND_SYSTEM_ID]: pool } };
  actor.setFlag = async function setFlag(namespace, key, value) {
    applyFaithfulWrite(this.flags, `${namespace}.${key}`, structuredClone(value));
    return this;
  };
  return actor;
}

function economyTask({ depletionTiming, check, timed }) {
  const minutes = timed ? 1 : null;
  const task = { ...blindLibraryTask({ minutes, depletionTiming }), staminaCost: COST };
  if (!check) return task;
  const resultGroups = [
    { id: 'win', name: 'Success', results: [{ id: 'r', componentId: 'comp-ore', quantity: 1 }] },
  ];
  return { ...task, resolutionMode: 'simple', checkEnabled: true, resultGroups };
}

/**
 * @param {object} [options.policy] `failureStamina` and `failureDepletesNode` on the check.
 * @param {boolean|null} [options.passes] The execute command's check result; `null` for no check.
 * @param {boolean} [options.timed] A one-minute task, which `execute` matures first.
 * @param {boolean} [options.chat] Whether the system posts each completion to chat.
 * @param {string|null} [options.eventPolicy] A certain event under this policy, else no event.
 * @param {boolean} [options.toolBreaks] A tool breaks under `failureOnBreak`.
 */
export function economyWorld({
  selectionMode = 'targeted',
  depletionTiming = 'onStart',
  policy = {},
  passes = null,
  timed = false,
  chat = false,
  eventPolicy = null,
  toolBreaks = false,
} = {}) {
  const check = passes !== null;
  const gatheringCraftingCheck = {
    enabled: true,
    failureResultPolicy: 'never',
    simple: { rollFormula: '1d20', dc: 15 },
    ...policy,
  };
  const world = makeBlindWorld({
    tasks: [economyTask({ depletionTiming, check, timed })],
    actor: mergingActor(),
    systemOverrides: {
      gatheringCraftingCheck,
      ...(chat && { features: { gathering: true, chatOutput: true } }),
    },
    slice: {
      economy: { nodes: { enabled: true }, stamina: { enabled: true, max: '10' } },
      ...(check && { resolutionMode: 'simple' }),
      ...(eventPolicy && { events: [ROCKFALL] }),
    },
  });
  const [environment] = world.environments;
  environment.selectionMode = selectionMode;
  if (eventPolicy) Object.assign(environment, { eventPolicy, forcedEventIds: [ROCKFALL.id] });
  if (toolBreaks) {
    environment.toolBreakagePolicy = 'failureOnBreak';
    // The tool roll has its own suites; here the tool the attempt used simply broke.
    world.engine._planTerminalTools = async () => [{ id: 'tool-pick', broken: true }];
  }
  const resolvedCheckResult = check
    ? { success: passes, outcome: null, value: passes ? 18 : 3, data: {} }
    : null;
  world.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (_grant, context) =>
      context.operation === 'start'
        ? { operationId: START_OP }
        : { operationId: EXECUTE_OP, ...(resolvedCheckResult && { resolvedCheckResult }) },
  });
  const start = () =>
    world.engine.startVersionedRun({
      viewer: playerViewer,
      actor: world.actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: selectionMode === 'blind' ? null : TASK_ID,
      executionGrant: { token: 'start' },
      requestId: 'request-start',
    });
  const execute = (started) => {
    if (timed) world.clock.worldTime += 120;
    return world.engine.executeVersionedStage({
      actor: world.actor,
      runId: started.runId,
      expectedRevision: started.run.runRevision,
      executionGrant: { token: 'execute' },
      requestId: 'request-execute',
    });
  };
  const stamina = () => world.actor.flags.fabricate.gatheringState.stamina[BLIND_SYSTEM_ID];
  const node = () => world.environments[0].nodeRuntime[TASK_ID];
  const run = (runId) => world.runManager.getRun(world.actor, runId);
  const effect = (runId, effectId) =>
    run(runId).executionJournal.effects.find((entry) => entry.effectId === effectId);
  return { world, check: gatheringCraftingCheck, start, execute, stamina, node, run, effect };
}
