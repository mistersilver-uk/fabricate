/**
 * Recovery of a gathering run's pool effects after a crash, run by the GM who holds the Journal
 * run claim, before the run managers mark what is left. Only the keyed pool effects are settled:
 * the start or terminal `economy`, the failure `refund` and the `nodeRestore`. Each is re-applied
 * under its own Pool Write Key, which the keyed writers answer by the three-way test
 * (`gatheringPoolWriteKey.js`): our key present is applied and writes nothing, an unchanged
 * sequence is applied once, and anything else is left for the GM. The original request is never
 * replayed, and any other interrupted effect (awards, tool wear, macros, chat) is flagged
 * `recoveryRequired` for the GM.
 */

import { cloneJson, iterableToArray } from '../utils/scalars.js';

import { economyWriteKeys } from './gatheringEconomyCommit.js';
import { redactRichEvidence } from './gatheringEngineInternals.js';
import { poolWriteKeyFor } from './gatheringPoolWriteKey.js';
import { getRunLifecycleContract } from './runLifecycleState.js';

export const RECOVERABLE_EFFECT_KINDS = Object.freeze([
  'commitGatheringEconomy',
  'refundGatheringStamina',
  'restoreGatheringNode',
]);

/** A run whose journal stopped while an effect was applying, in `operationId` when named. */
function interruptedJournal(run, operationId) {
  if (getRunLifecycleContract(run) !== 'current') return null;
  const journal = run?.executionJournal;
  if (!journal || journal.status !== 'planned') return null;
  if (operationId && journal.operationId !== operationId) return null;
  return journal.effects.some((effect) => effect.phase === 'applying') ? journal : null;
}

function isOpaqueBlind(run, journal) {
  return journal?.intent?.taskId === 'blind' || String(run?.taskId ?? '').startsWith('blind:');
}

/** The start's applied stamina receipt, which a later commit keeps as its own. */
function startStamina(run) {
  const start = iterableToArray(run?.executionJournal?.effects).find(
    (effect) => effect?.kind === 'commitGatheringEconomy' && effect.phase === 'applied'
  );
  return start ? (cloneJson(start.receipt?.stamina) ?? null) : null;
}

/**
 * Settle one interrupted run: every keyed effect from the applying one on, in order, each marked
 * `applying` before its pool write. Answers `committed`, `recoveryRequired` or `skipped`.
 */
async function recoverRun({ actor, run, journal, deps }) {
  const { runManager } = deps;
  let current = run;
  const write = async (transitions) => {
    current = await runManager.updateExecutionJournal(actor, current.id, transitions, {
      expectedRevision: current.runRevision,
      executionOperationId: journal.operationId,
    });
  };
  const start = journal.effects.findIndex((effect) => effect.phase === 'applying');
  let pending = [];
  let settled = true;
  for (const effect of journal.effects.slice(start)) {
    if (!RECOVERABLE_EFFECT_KINDS.includes(effect.kind)) {
      settled = false;
      break;
    }
    if (effect.phase === 'planned') {
      await write([...pending, { type: 'effectApplying', effectId: effect.effectId }]);
      pending = [];
    }
    const receipt = await settleEffect({ actor, run: current, journal, effect, deps });
    if (receipt === null) {
      settled = false;
      break;
    }
    pending = [{ type: 'effectApplied', effectId: effect.effectId, receipt }];
  }
  if (!settled) {
    if (pending.length > 0) await write(pending);
    await write([{ type: 'recoveryRequired' }]);
    return 'recoveryRequired';
  }
  const outcome = { success: true, accepted: true, runId: current.id, recovered: true };
  await write([...pending, { type: 'commit', outcome }]);
  return 'committed';
}

/** The receipt of one keyed effect after its writes are settled, or `null` for the GM. */
async function settleEffect({ actor, run, journal, effect, deps }) {
  try {
    if (effect.kind === 'commitGatheringEconomy') {
      return await settleEconomy({ actor, run, journal, effect, deps });
    }
    if (effect.kind === 'refundGatheringStamina') {
      const { change } = await deps.richState.staminaService.applyKeyedChange(actor, {
        systemId: effect.planned?.systemId,
        delta: Number(effect.planned?.amount) || 0,
        key: poolWriteKeyFor(journal.operationId, 'refund', 'stamina'),
        seq: effect.planned?.seq,
      });
      return { refundedAmount: change };
    }
    const { node, change } = await deps.richState.nodeService.applyKeyedNodeChange({
      ...effect.planned,
      delta: Number(effect.planned?.units) || 0,
      key: poolWriteKeyFor(journal.operationId, 'nodeRestore', 'node'),
    });
    return { restored: change, remaining: node.current };
  } catch {
    // A pool that moved since the plan, or is gone, is the GM's to settle.
    return null;
  }
}

async function settleEconomy({ actor, run, journal, effect, deps }) {
  const opaque = isOpaqueBlind(run, journal);
  const terminal = effect.planned?.phase !== 'waitingStart';
  const record = opaque && terminal ? deps.blindStore?.get?.(run.id) : null;
  // A terminal opaque plan names its node only in the GM-only record; without it, nothing is known.
  if (opaque && terminal && !record) return null;
  const nodePlan = record ? (record.nodePlan ?? null) : (effect.planned?.node ?? null);
  const keys = economyWriteKeys(journal.operationId, record?.nodeWriteKey ?? null);
  const evidence = { node: null, stamina: terminal ? startStamina(run) : null, recovered: true };
  if (nodePlan) {
    const { node, change } = await deps.richState.nodeService.applyKeyedNodeChange({
      ...nodePlan,
      delta: -Number(nodePlan.units || 1),
      key: keys.node,
    });
    evidence.node = {
      taskId: nodePlan.taskId,
      scope: nodePlan.scope,
      consumed: -change,
      remaining: node.current,
      authoritative: true,
    };
  }
  const stamina = effect.planned?.stamina;
  if (stamina) {
    const { change } = await deps.richState.staminaService.applyKeyedChange(actor, {
      systemId: stamina.systemId,
      delta: -stamina.cost,
      key: keys.stamina,
      seq: stamina.seq,
    });
    evidence.stamina = { spent: stamina.cost, base: stamina.base, charged: -change };
  }
  if (!opaque) return evidence;
  return terminal ? { applied: true, recovered: true } : redactRichEvidence(evidence);
}

/** The world's actors as the run manager lists them, from an array or a Foundry collection. */
function actorList(raw) {
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw?.values === 'function') return [...raw.values()].filter(Boolean);
  return iterableToArray(raw).filter(Boolean);
}

/**
 * The gathering run manager as the Journal reconstructor sees it: recovery settles the pool
 * effects in the same scope first, and the manager then marks whatever is still applying. Only
 * gathering runs hold pool effects, so the crafting manager's turn needs no recovery before it.
 */
export function withGatheringEffectRecovery(runManager, recover) {
  if (typeof runManager?.reconstructVersionedExecutions !== 'function') return runManager ?? null;
  return {
    async reconstructVersionedExecutions(scope) {
      await recover(scope);
      return runManager.reconstructVersionedExecutions(scope);
    },
  };
}

/**
 * Recovery in one reconstruction scope: one `operationId`, or every interrupted run when
 * `orphaned`. Each run is settled alone, so one that fails is left for the run manager to mark.
 * @returns {Promise<{runs: object[]}>} Each run's id and what recovery did.
 */
export function createGatheringEffectRecovery({ getRunManager, getRichState, getBlindStore }) {
  return async ({ operationId = null } = {}) => {
    const runManager = getRunManager?.();
    const richState = getRichState?.();
    if (!runManager || !richState) return { runs: [] };
    const deps = { runManager, richState, blindStore: getBlindStore?.() ?? null };
    const runs = [];
    for (const actor of actorList(runManager.getActors?.())) {
      runManager.invalidateCache?.(actor);
      const candidates = [...runManager.getActiveRuns(actor), ...runManager.getRunHistory(actor)];
      for (const stored of candidates) {
        const journal = interruptedJournal(stored, operationId);
        if (!journal) continue;
        const run = cloneJson(stored);
        let state;
        try {
          state = await recoverRun({ actor, run, journal: cloneJson(journal), deps });
        } catch {
          state = 'skipped';
        }
        runs.push({ runId: run.id, state });
      }
    }
    return { runs };
  };
}
