/**
 * The craft a complete crafting group check applies (`data-models/spec.md` § Group Check Open,
 * Finish and Cancel, and `resolution-modes/spec.md` § Combined Group Result): once, on the active GM, in the claimed command that completed it
 * or in a later `finish`, under execution grants made for the host run in that command.
 */
import { prePlanRefusal } from '../iterative/iterativeRefusals.js';

import { groupRefusal } from './groupCommandGuard.js';
import { returnGroupMaterials } from './groupReturnWriter.js';
import { groupGradingFacts } from './groupRollFacts.js';
import { normalizeOpenGroupCheck } from './openCheck.js';
import { combineGroupResult, helpTargetAnchor } from './openCheckRulesHelp.js';

/** The answer of a stage that needs no check, as an ordinary execute reads it. */
const UNCHECKED_RESULT = Object.freeze({
  success: true,
  outcome: null,
  value: null,
  data: {},
  engineEvaluated: true,
});

/** The check closed as finished, on the run the craft archives. */
function finishedRecord(record, now) {
  return { ...record, status: 'finished', closeReason: 'finished', closedAt: now };
}

/**
 * The engine the craft runs under: the archive write closes the check, a staged check forfeits
 * its materials whatever the failure-consumption setting says, and a return adds by increment.
 */
function finishingEngine(engine, manager, { staged, now }) {
  const closing = Object.create(manager, {
    completeRun: {
      value: (actor, run, status, options) => {
        if (run?.groupCheck && status !== 'cancelled') {
          run.groupCheck = finishedRecord(run.groupCheck, now);
        }
        return manager.completeRun.call(closing, actor, run, status, options);
      },
    },
  });
  return Object.create(engine, {
    craftingRunManager: { value: closing },
    _getFailureConsumptionPolicy: {
      value: (recipe) => {
        const policy = engine._getFailureConsumptionPolicy(recipe);
        return staged ? { ...policy, consumeIngredientsOnFail: true } : policy;
      },
    },
    _restoreConsumedIngredients: {
      value: async (_actor, systemId, rows) => {
        const system = engine._getRecipeSystem({ craftingSystemId: systemId });
        const returned = await returnGroupMaterials({ engine, system, rows });
        const failures = returned.ok ? 0 : Math.max(1, returned.missing.length);
        return { restored: Array.from({ length: returned.returned }), failures };
      },
    },
  });
}

/** `facts` with a banded roll-under check's missing anchor read as the band's own. */
function finishFacts(preparation) {
  const facts = groupGradingFacts(preparation);
  if (facts.family !== 'under' || facts.anchor !== null) return facts;
  return { ...facts, anchor: helpTargetAnchor(facts) };
}

/** Whether the craft was applied: a group subject has one stage, so a landed craft ends the run. */
const landed = (crafted) => crafted?.terminal === true;

/** A refusal the engine throws before it plans, as a reply; any other error is rethrown. */
function plannedRefusal(error) {
  const refusal = prePlanRefusal(error ?? {});
  if (refusal) return refusal;
  if (error?.code === 'STAGE_NOT_EXECUTABLE' || error?.code === 'STALE_RUN_STAGE') {
    return groupRefusal('stage-not-executable');
  }
  throw error;
}

/**
 * The finisher over `deps` (see `withCraftingGroupOperations`) and the wrapped operations, whose
 * `evaluateCheck` grades the combined roll.
 */
export function craftingGroupFinisher(deps, operations) {
  /** The starter's check, graded on the combined roll, or `{ refusal }`. */
  async function combinedResult({ described, check, starter, sender }) {
    if (!described?.required) return { result: UNCHECKED_RESULT };
    const preparation = described.privateEvaluation;
    const combined = combineGroupResult(check, finishFacts(preparation));
    if (combined.refusal) return combined;
    const privateEvaluation = {
      ...preparation,
      decisionPolicy: {
        ...preparation.decisionPolicy,
        group: { replacesRoll: combined.replacesRoll },
      },
    };
    const result = await operations.evaluateCheck({
      actor: starter,
      privateEvaluation,
      decision: {},
      sender,
    });
    return { result };
  }

  /**
   * Applies the craft of the complete check on `run`, read after the completing roll was recorded.
   * Answers the engine's answer, or a refusal; the check stays open and complete unless it lands.
   */
  async function craftOnce({ run, starter, requestId, createExecutionGrant, sender }) {
    const engine = deps.engine();
    const check = normalizeOpenGroupCheck(run?.groupCheck, { starterUuid: starter?.uuid });
    const sources = await deps.sourceActors(run, starter);
    if (!sources) return groupRefusal('source-actor-not-found');
    const binding = { actorUuid: starter.uuid, runType: 'crafting', runId: run.id };
    const opener = deps.user(check.openedByUserId) ?? sender;
    try {
      const described = await engine.describeVersionedStageCheck({
        actor: starter,
        componentSourceActors: sources,
        runId: run.id,
        preparationGrant: createExecutionGrant({
          ...binding,
          operation: 'describeCheck',
          expectedRevision: null,
        }),
        requestId,
      });
      const graded = await combinedResult({ described, check, starter, sender: opener });
      if (graded.refusal) return groupRefusal(graded.refusal);
      const executionGrant = createExecutionGrant({
        ...binding,
        operation: 'execute',
        expectedRevision: run.runRevision,
        trustedContext: { operationId: requestId, resolvedCheckResult: graded.result },
      });
      const view = finishingEngine(engine, deps.runManager(), {
        staged: check.settings?.rollShape === 'stages',
        now: deps.worldTime(),
      });
      return await view.executeVersionedStage({
        actor: starter,
        componentSourceActors: sources,
        runId: run.id,
        expectedRevision: run.runRevision,
        executionGrant,
        requestId,
        trigger: 'manual',
      });
    } catch (error) {
      return plannedRefusal(error);
    }
  }

  /** The reply of a command that crafted, or that recorded and then could not craft. */
  function finishReply(reply, crafted) {
    const finished = landed(crafted);
    const detail = { ...reply.detail, finished };
    if (!finished)
      return { ...reply, detail: { ...detail, finishReason: crafted?.reason ?? null } };
    return { ...reply, status: crafted.status, runRevision: crafted.runRevision, detail };
  }

  /** The completing roll is recorded; the craft follows in the same command. */
  async function afterCompletingRoll({ command, reply, run, starter }) {
    if (typeof command.createExecutionGrant !== 'function') return reply;
    const crafted = await craftOnce({
      run,
      starter,
      requestId: command.requestId,
      createExecutionGrant: command.createExecutionGrant,
      sender: command.sender,
    });
    return finishReply(reply, crafted);
  }

  /** `finish` on the host run: the craft a complete check still waits for. */
  async function finish(command) {
    const granted = deps.consumeGrant(command.executionGrant, {
      operation: 'finish',
      actor: command.actor,
      runId: command.runId,
      expectedRevision: command.expectedRevision,
      requestId: command.requestId,
    });
    if (!granted) return groupRefusal('execution-grant-invalid');
    const manager = deps.runManager();
    manager.invalidateCache?.(command.actor?.id);
    const run = manager.getActiveRun?.(command.actor, command.runId) ?? null;
    if (!run?.groupCheck) return groupRefusal('check-closed');
    const crafted = await craftOnce({
      run,
      starter: command.actor,
      requestId: command.requestId,
      createExecutionGrant: command.createExecutionGrant,
      sender: command.sender,
    });
    if (!landed(crafted)) return crafted?.reason ? crafted : groupRefusal('craft-refused');
    const reply = { success: true, runId: run.id, status: crafted.status };
    return { ...reply, runRevision: crafted.runRevision, detail: { finished: true } };
  }

  return { afterCompletingRoll, finish, craftOnce };
}
