/**
 * Recovery of a gathering run's pool effects after a crash, run by the GM who holds the Journal
 * run claim, before the run managers mark what is left. Only the keyed pool effects are settled:
 * the start or terminal `economy`, the failure `refund` and the `nodeRestore`. Each is re-applied
 * under its own Pool Write Key, which the keyed writers answer by the three-way test
 * (`gatheringPoolWriteKey.js`): our key present is applied and writes nothing, an unchanged
 * sequence is applied once, and anything else is left for the GM. The original request is never
 * replayed, and any other interrupted effect (awards, tool wear, macros, chat) is flagged
 * `recoveryRequired` for the GM. Every write waits on the scope's `claimStillHeld`: once the claim
 * is gone nothing more is written, for that run or any after it.
 */

import { cloneJson, iterableToArray } from '../utils/scalars.js';

import {
  applyPlannedNode,
  applyPlannedStamina,
  economyEvidenceBase,
  economyWriteKeys,
  withStartNode,
} from './gatheringEconomyCommit.js';
import { redactRichEvidence } from './gatheringEngineInternals.js';
import { refundReceipt } from './gatheringFailureSettlement.js';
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

/** Thrown once the claim recovery runs under is gone, which ends recovery with nothing written. */
class ClaimLost extends Error {}

/** A left effect or run, named only by its run id and error code, never by its task or place. */
function warnLeft(message, runId, error) {
  const code = error?.code ?? error?.name ?? null;
  console.warn(`Fabricate | ${message}`, { runId: runId ?? null, code });
}

/**
 * Settle one interrupted run: every keyed effect from the applying one on, in order, each marked
 * `applying` before its pool write. Answers `committed`, `recoveryRequired` or `skipped`.
 */
async function recoverRun({ actor, run, journal, deps }) {
  const { runManager } = deps;
  let current = run;
  const write = async (transitions) => {
    await deps.holdClaim();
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
    await deps.holdClaim();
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
      return refundReceipt(change);
    }
    const { node, change } = await deps.richState.nodeService.applyKeyedNodeChange({
      ...effect.planned,
      delta: Number(effect.planned?.units) || 0,
      key: poolWriteKeyFor(journal.operationId, 'nodeRestore', 'node'),
    });
    return { restored: change, remaining: node.current };
  } catch (error) {
    if (error instanceof ClaimLost) throw error;
    // A pool that moved since the plan, or is gone, is the GM's to settle.
    warnLeft('Gathering recovery left a pool effect for the GM', run?.id, error);
    return null;
  }
}

/**
 * The economy receipt the live commit would have written (`commitAttemptEconomy`), built by the
 * same appliers. Conditions and risk are the run's stored listing evidence, and a clear terminal
 * keeps the stamina its plan says the start charged; one planned before `startStamina` is the GM's.
 */
async function settleEconomy({ actor, run, journal, effect, deps }) {
  const planned = effect.planned ?? {};
  const opaque = isOpaqueBlind(run, journal);
  const terminal = planned.phase !== 'waitingStart';
  if (terminal && !opaque && !Object.hasOwn(planned, 'startStamina')) return null;
  const record = opaque && terminal ? deps.blindStore?.get?.(run.id) : null;
  // A terminal opaque plan names its node only in the GM-only record; without it, nothing is known.
  if (opaque && terminal && !record) return null;
  const nodePlan = record ? (record.nodePlan ?? null) : (planned.node ?? null);
  const keys = economyWriteKeys(journal.operationId, record?.nodeWriteKey ?? null);
  const evidence = economyEvidenceBase({
    environment: run.economyEvidence,
    task: null,
    outcome: terminal ? run : null,
  });
  const { richState } = deps;
  evidence.node = nodePlan ? await applyPlannedNode(richState, nodePlan, keys.node) : null;
  // The economy can write two pools, and each is a write the claim must still cover.
  if (nodePlan && planned.stamina) await deps.holdClaim();
  evidence.stamina = planned.stamina
    ? await applyPlannedStamina(richState, actor, planned.stamina, keys.stamina)
    : (cloneJson(planned.startStamina) ?? null);
  if (!opaque) return withStartNode(evidence, planned);
  return terminal ? { applied: true } : redactRichEvidence(evidence);
}

/** The world's actors as the run manager lists them, from an array or a Foundry collection. */
function actorList(raw) {
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw?.values === 'function') return [...raw.values()].filter(Boolean);
  return iterableToArray(raw).filter(Boolean);
}

/** Whether the scope's claim is still held; a scope that carries no check is the caller's. */
async function claimHeld(scope) {
  if (typeof scope?.claimStillHeld !== 'function') return true;
  try {
    return (await scope.claimStillHeld()) === true;
  } catch {
    return false;
  }
}

/**
 * The gathering run manager as the Journal reconstructor sees it: recovery settles the pool
 * effects in the same scope first, and the manager then marks whatever is still applying. Only
 * gathering runs hold pool effects, so the crafting manager's turn needs no recovery before it.
 * A recovery that throws is reported and the manager still marks what remains.
 */
export function withGatheringEffectRecovery(runManager, recover) {
  if (typeof runManager?.reconstructVersionedExecutions !== 'function') return runManager ?? null;
  return {
    async reconstructVersionedExecutions(scope) {
      let answer = null;
      try {
        answer = await recover(scope);
      } catch (error) {
        warnLeft('Gathering recovery stopped before the run managers marked', null, error);
      }
      // A claim lost under recovery is lost to the manager too, which would otherwise mark runs.
      if (answer?.claimLost === true) return { success: false, reason: 'claim-lost' };
      return runManager.reconstructVersionedExecutions(scope);
    },
  };
}

/**
 * Recovery in one reconstruction scope: one `operationId`, or every interrupted run when
 * `orphaned`. Each run is settled alone, so one that fails is left for the run manager to mark.
 * @returns {Promise<{runs: object[], claimLost: boolean}>} Each run's id and what recovery did.
 */
export function createGatheringEffectRecovery({ getRunManager, getRichState, getBlindStore }) {
  return async (scope = {}) => {
    const runManager = getRunManager?.();
    const richState = getRichState?.();
    if (!runManager || !richState) return { runs: [], claimLost: false };
    const holdClaim = async () => {
      if (!(await claimHeld(scope))) throw new ClaimLost();
    };
    const deps = { runManager, richState, blindStore: getBlindStore?.() ?? null, holdClaim };
    const runs = [];
    for (const actor of actorList(runManager.getActors?.())) {
      runManager.invalidateCache?.(actor);
      const candidates = [...runManager.getActiveRuns(actor), ...runManager.getRunHistory(actor)];
      for (const stored of candidates) {
        const journal = interruptedJournal(stored, scope.operationId ?? null);
        if (!journal) continue;
        const run = cloneJson(stored);
        let state;
        try {
          state = await recoverRun({ actor, run, journal: cloneJson(journal), deps });
        } catch (error) {
          if (error instanceof ClaimLost) return { runs, claimLost: true };
          warnLeft('Gathering recovery left a run for the GM', run.id, error);
          state = 'skipped';
        }
        runs.push({ runId: run.id, state });
      }
    }
    return { runs, claimLost: false };
  };
}
