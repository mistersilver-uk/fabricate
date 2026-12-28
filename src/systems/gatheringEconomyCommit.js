/**
 * One accepted attempt's stamina and node economy, for `GatheringRichStateService`. A versioned
 * run resolves the amounts first (`planAttemptEconomy`), records them in its journal's `planned`,
 * then moves each pool by a keyed write (see `gatheringPoolWriteKey.js`), so a re-read can tell
 * whether the write landed. An older caller with no plan spends as it always has.
 */

import { keepsRunBlind } from './gatheringBlindView.js';
import { runStartCommit } from './gatheringEngineInternals.js';
import { depletionPhaseMatches, shouldDepleteNode } from './gatheringNodeConfig.js';
import { poolWriteKeyFor, poolWriteSeq } from './gatheringPoolWriteKey.js';
import { cloneJson, readState } from './gatheringRichStateInternals.js';

/**
 * What a commit will move, before it moves anything: `{ phase, stamina, node }`, where `stamina`
 * is `{ systemId, cost, base, seq }` and `node` is `{ scope, environmentId, taskId,
 * interactableRef, units, seq }`, each `null` when that pool is left alone. `cost` is the cost the
 * start gate already checked, so a rolled modifier cannot check one cost and charge another.
 * A later commit also records `startStamina`, the stamina its start charged, and `startNode`, the
 * node its start took, which its receipt keeps: its plan replaces the start's journal, so recovery
 * and the Journal read them nowhere else. An opaque run's plan does not, as its receipt states no
 * stamina and its cost would hint at its hidden task, nor does one that started blind.
 */
export async function planAttemptEconomy(richState, args) {
  const { system, environment, phase = 'immediate', startCommit = null } = args;
  const systemId = system?.id || environment?.craftingSystemId;
  const keepsStart = startCommit && typeof startCommit === 'object' && !keepsRunBlind(args);
  return {
    phase,
    stamina: await planStamina(richState, { ...args, systemId }),
    node: planNode(richState, { ...args, systemId, phase }),
    ...(keepsStart && { startStamina: keptStamina(startCommit), startNode: keptNode(startCommit) }),
  };
}

const keptStamina = (startCommit) =>
  startCommit?.stamina === undefined ? null : cloneJson(startCommit.stamina);

const keptNode = (startCommit) =>
  startCommit?.node === undefined ? null : cloneJson(startCommit.node);

/**
 * What a run's start spent, `{ startStamina, startNode }`, for a plan that closes the run without
 * an economy commit and replaces its start's journal; null for a run kept blind, as above.
 */
export function keptStart(run, { environment, viewer }) {
  const startCommit = runStartCommit(run);
  if (!startCommit || keepsRunBlind({ environment, viewer, waitingRun: run })) return null;
  return { startStamina: keptStamina(startCommit), startNode: keptNode(startCommit) };
}

/** The receipt keeps its plan's `startNode` beside its own `node`, which the chat reads as left. */
export function withStartNode(evidence, planned) {
  if (planned && Object.hasOwn(planned, 'startNode')) {
    evidence.startNode = cloneJson(planned.startNode);
  }
  return evidence;
}

/** The evidence a commit records besides its pools, from what it was given. */
export function economyEvidenceBase({ environment, task, outcome }) {
  return {
    conditions: cloneJson(environment?.conditions || {}),
    risk: task?.riskOverride || environment?.risk || 'safe',
    node: null,
    stamina: null,
    characterModifierSnapshot: cloneJson(
      outcome?.characterModifierSnapshot ?? outcome?.checkResult?.characterModifierSnapshot ?? null
    ),
  };
}

function planNode(richState, args) {
  const { outcome, phase } = args;
  return planNodeUnit(richState, args, (read) =>
    shouldDepleteNode({ nodes: read }, outcome) ? depletionPhaseMatches(read, phase) : false
  );
}

/**
 * A node unit a fired trigger uses: `planNode`'s plan with its nodes-on and pool checks, but none
 * of its outcome or phase gates, which a trigger's effect overrides. An empty pool gives none.
 */
export function planNodeTake(richState, args) {
  return planNodeUnit(richState, args, (_read, pool) => Number(pool.current) > 0);
}

function planNodeUnit(richState, { systemId, environment, task, interactableRef }, takes) {
  if (!richState.nodesEnabled(systemId)) return null;
  const nodes = richState.nodeService;
  const source = nodes._resolveNodeSource({ environment, task, interactableRef });
  const read = source.read();
  if (!read) return null;
  const interactable = source.kind === 'interactable';
  const pool = interactable
    ? nodes._interactableNode(interactableRef)
    : nodes._effectiveEnvironmentNode(nodes.environmentStore?.get?.(environment?.id), task?.id);
  if (!pool || !takes(read, pool)) return null;
  return {
    scope: source.kind,
    environmentId: environment?.id ?? null,
    taskId: task?.id ?? null,
    interactableRef: interactable ? cloneJson(interactableRef) : null,
    units: 1,
    seq: poolWriteSeq(pool),
  };
}

async function planStamina(richState, args) {
  const { actor, system, environment, task, viewer, systemId, startCommit, cost = null } = args;
  // A later commit never charges: its start commit did, or recorded that it charged nothing.
  if (startCommit && typeof startCommit === 'object') return null;
  const staminaService = richState.staminaService;
  const base = Number(task?.staminaCost || 0);
  if (staminaService.getSystemEconomy(systemId).stamina?.enabled !== true || base <= 0) {
    return null;
  }
  await staminaService.seedActorStaminaIfNeeded({ actor, systemId, system, environment });
  // Only a pool with a max is enforced; no max means no stamina limit.
  if (staminaService.getActorStamina(actor, systemId).max == null) return null;
  const resolved = Number.isFinite(cost)
    ? cost
    : await richState._effectiveStaminaCost({ actor, system, environment, task, viewer });
  if (!(resolved > 0)) return null;
  const poolKey = systemId || 'default';
  const seq = poolWriteSeq(readState(actor).stamina?.[poolKey]);
  return { systemId: poolKey, cost: resolved, base, seq };
}

/** The keys of one operation's economy writes; an opaque-blind node uses its record's own key. */
export function economyWriteKeys(operationId, nodeWriteKey = null) {
  return {
    stamina: poolWriteKeyFor(operationId, 'economy', 'stamina'),
    node: nodeWriteKey || poolWriteKeyFor(operationId, 'economy', 'node'),
  };
}

/**
 * Commit one attempt's economy and answer its evidence. With `planned` and `keys` it moves the
 * planned pools by keyed writes; `stamina.charged` is what really left the pool, which a short
 * pool can make less than `spent`, the task's cost. A later commit of a run passes `startCommit`,
 * what its start recorded, and spends no stamina.
 */
export async function commitAttemptEconomy(richState, args) {
  const { actor, system, environment, task, outcome = null, viewer = null } = args;
  const { interactableRef = null, phase = 'immediate', startCommit = null } = args;
  const { planned = null, keys = null } = args;
  const evidence = economyEvidenceBase({ environment, task, outcome });
  if (planned && keys) {
    evidence.node = planned.node
      ? await applyPlannedNode(richState, planned.node, keys.node)
      : null;
    evidence.stamina = planned.stamina
      ? await applyPlannedStamina(richState, actor, planned.stamina, keys.stamina)
      : keptStamina(startCommit);
    withStartNode(evidence, planned);
  } else {
    const systemId = system?.id || environment?.craftingSystemId;
    const source = richState.nodeService._resolveNodeSource({ environment, task, interactableRef });
    const read = source.read();
    if (
      richState.nodesEnabled(systemId) &&
      read &&
      shouldDepleteNode({ nodes: read }, outcome) &&
      depletionPhaseMatches(read, phase)
    ) {
      evidence.node = await richState.nodeService.depleteForCommit(source, task.id);
    }
    evidence.stamina = await richState.staminaService.spendForCommit({
      actor,
      systemId,
      system,
      environment,
      task,
      startCommit,
      resolveCost: () =>
        richState._effectiveStaminaCost({ actor, system, environment, task, viewer }),
    });
  }
  richState._callHook('fabricate.gathering.richAttemptCommitted', {
    actor,
    system,
    environment,
    task,
    outcome,
    evidence,
  });
  return evidence;
}

export async function applyPlannedNode(richState, node, key) {
  const { node: persisted, change } = await richState.nodeService.applyKeyedNodeChange({
    ...node,
    delta: -Number(node.units || 1),
    key,
  });
  return {
    taskId: node.taskId,
    scope: node.scope,
    consumed: -change,
    remaining: persisted.current,
    authoritative: true,
  };
}

export async function applyPlannedStamina(richState, actor, stamina, key) {
  const { change } = await richState.staminaService.applyKeyedChange(actor, {
    systemId: stamina.systemId,
    delta: -stamina.cost,
    key,
    seq: stamina.seq,
  });
  return { spent: stamina.cost, base: stamina.base, charged: -change };
}
