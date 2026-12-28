/**
 * A versioned gathering world with a stamina pool and a node pool, driven through the engine's
 * own start and execute commands: one task costing 3 stamina from a pool of 10, with 2 node units.
 * `passes` makes it a checked task, Simple unless `mode` says otherwise, whose execute command
 * reports that check result; without `passes` it is a d100 task.
 */
import { applyFaithfulWrite } from './forcedDeletion.js';
import {
  BLIND_ENVIRONMENT_ID,
  BLIND_SYSTEM_ID,
  blindActor,
  blindLibraryTask,
  makeBlindWorld,
} from './gathering-blind-runs.js';
import { routedSystemCheck } from './gathering.js';
import { playerViewer } from './gatheringAttemptHarness.js';

export const TASK_ID = 'task-silver';
export const START_OP = 'start-operation';
export const EXECUTE_OP = 'execute-operation';
export const COST = 3;
const ROCKFALL = { id: 'event-rockfall', name: 'Rockfall', dropRate: 100, enabled: true };

/** An actor whose flag writes merge as Foundry merges them, holding a full stamina pool. */
export function mergingActor(overrides = {}) {
  const actor = blindActor(overrides);
  const pool = { current: 10, max: 10 };
  actor.flags.fabricate.gatheringState = { stamina: { [BLIND_SYSTEM_ID]: pool } };
  actor.setFlag = async function setFlag(namespace, key, value) {
    applyFaithfulWrite(this.flags, `${namespace}.${key}`, structuredClone(value));
    return this;
  };
  return actor;
}

function economyTask({ depletionTiming, check, timed, mode, respawn, cost }) {
  const minutes = timed ? 1 : null;
  const task = { ...blindLibraryTask({ minutes, depletionTiming }), staminaCost: cost };
  if (respawn) task.nodes.respawn = respawn;
  if (!check) return task;
  const resultGroups = [
    {
      id: 'win',
      name: 'Yield',
      checkOutcomeIds: ['tier-Yield'],
      results: [{ id: 'r', componentId: 'comp-ore', quantity: 1 }],
    },
  ];
  return { ...task, resolutionMode: mode, checkEnabled: true, resultGroups };
}

/** The check the execute command reports: a routed one names the tier it landed in. */
function reportedCheck(mode, passes) {
  const outcome = mode === 'routed' ? (passes ? 'Yield' : 'Ruined') : null;
  const value = passes ? 18 : 3;
  const outcomeId = outcome && `tier-${outcome}`;
  const data = { total: value, formula: '1d20', ...(outcomeId && { outcomeId }) };
  return { success: passes, outcome, value, data };
}

/**
 * @param {object} [options.policy] `failureStamina` and `failureDepletesNode` on the check.
 * @param {boolean|null} [options.passes] The execute command's check result; `null` for no check.
 * @param {boolean} [options.timed] A one-minute task, which `execute` matures first.
 * @param {boolean} [options.chat] Whether the system posts each completion to chat.
 * @param {string|null} [options.eventPolicy] A certain event under this policy, else no event.
 * @param {object[]} [options.events] Library events composed into the place in place of that
 *   certain one, under `eventPolicy` when given.
 * @param {number[]} [options.rolls] The d100 faces the world rolls in turn, then 1s.
 * @param {boolean} [options.toolBreaks] A tool breaks under `failureOnBreak`.
 * @param {string} [options.mode] `simple`, `routed` or `progressive` for a checked task.
 * @param {object} [options.check] Fields over the system's gathering check, e.g. a d100 rule.
 * @param {object} [options.respawn] The task's node respawn rule.
 * @param {number} [options.cost] The task's stamina cost.
 * @param {string[]} [options.closedPlaces] Further places of the same kind, each disabled.
 * @param {object[]} [options.triggers] Triggers on every check slot; the reported check is then
 *   engine-evaluated, as an authority's answer is, so they fire.
 * @param {object} [options.triggerFacts] The GM-only facts the authority's answer carries.
 * @param {object} [options.conditions] The system's weather and time-of-day settings.
 * @param {object} [options.graded] A check result the authority graded for real, answered as is.
 */
export function economyWorld({
  selectionMode = 'targeted',
  depletionTiming = 'onStart',
  policy = {},
  passes = null,
  timed = false,
  chat = false,
  eventPolicy = null,
  events = eventPolicy ? [ROCKFALL] : [],
  rolls = [],
  toolBreaks = false,
  mode = 'simple',
  check: checkFields = {},
  respawn = null,
  cost = COST,
  closedPlaces = [],
  triggers = null,
  triggerFacts = null,
  graded = null,
  conditions = null,
} = {}) {
  const check = passes !== null;
  const gatheringCraftingCheck = {
    enabled: true,
    failureResultPolicy: 'never',
    simple: { rollFormula: '1d20', dc: 15 },
    ...routedSystemCheck({ tierName: 'Yield', failureTierName: 'Ruined' }),
    progressive: { rollFormula: '1d20', awardMode: 'equal' },
    ...checkFields,
    ...policy,
  };
  for (const slot of triggers ? ['simple', 'routed', 'progressive'] : []) {
    gatheringCraftingCheck[slot] = { ...gatheringCraftingCheck[slot], checkBreakage: { triggers } };
  }
  const world = makeBlindWorld({
    tasks: [economyTask({ depletionTiming, check, timed, mode, respawn, cost })],
    environmentIds: [BLIND_ENVIRONMENT_ID, ...closedPlaces],
    actor: mergingActor(),
    rolls,
    systemOverrides: {
      gatheringCraftingCheck,
      ...(chat && { features: { gathering: true, chatOutput: true } }),
    },
    slice: {
      economy: { nodes: { enabled: true }, stamina: { enabled: true, max: '10' } },
      ...(check && { resolutionMode: mode }),
      ...(events.length > 0 && { events }),
      ...(conditions && { conditions }),
      ...((eventPolicy || toolBreaks) && {
        rules: {
          ...(eventPolicy && { eventPolicy }),
          ...(toolBreaks && { toolBreakagePolicy: 'failureOnBreak' }),
        },
      }),
    },
  });
  const [environment] = world.environments;
  for (const place of world.environments) {
    place.selectionMode = selectionMode;
    if (closedPlaces.includes(place.id)) place.enabled = false;
  }
  if (events.length > 0) environment.forcedEventIds = events.map(({ id }) => id);
  if (toolBreaks) {
    // The tool roll has its own suites; here the tool the attempt used simply broke.
    world.engine._planTerminalTools = async () => [{ id: 'tool-pick', broken: true }];
  }
  const reported = check ? reportedCheck(mode, passes) : null;
  const resolvedCheckResult =
    graded ??
    (reported && {
      ...reported,
      ...(triggers && { engineEvaluated: true }),
      ...(triggerFacts && { triggerFacts }),
    });
  // One operation per grant: the first start and execute keep the ids other tests assert.
  const FIRST = { start: START_OP, execute: EXECUTE_OP };
  const operationOf = (token) => FIRST[token] ?? `${token}-op`;
  world.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (grant, context) =>
      context.operation === 'start'
        ? { operationId: operationOf(grant.token) }
        : {
            operationId: operationOf(grant.token),
            ...(resolvedCheckResult && { resolvedCheckResult }),
          },
  });
  const start = ({ actor = world.actor, token = 'start' } = {}) =>
    world.engine.startVersionedRun({
      viewer: playerViewer,
      actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: selectionMode === 'blind' ? null : TASK_ID,
      executionGrant: { token },
      requestId: `request-${token}`,
    });
  const execute = (started, { actor = world.actor, token = 'execute' } = {}) => {
    if (timed) world.clock.worldTime += 120;
    return world.engine.executeVersionedStage({
      actor,
      runId: started.runId,
      expectedRevision: started.run.runRevision,
      executionGrant: { token },
      requestId: `request-${token}`,
    });
  };
  const stamina = () => world.actor.flags.fabricate.gatheringState.stamina[BLIND_SYSTEM_ID];
  const node = () => world.environments[0].nodeRuntime[TASK_ID];
  const run = (runId) => world.runManager.getRun(world.actor, runId);
  const effect = (runId, effectId) =>
    run(runId).executionJournal.effects.find((entry) => entry.effectId === effectId);
  return { world, check: gatheringCraftingCheck, start, execute, stamina, node, run, effect };
}
