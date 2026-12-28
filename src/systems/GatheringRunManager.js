import { randomId } from '../utils/randomId.js';
import { cloneJson, stringOrNull } from '../utils/scalars.js';

import { persistAwardChoiceSettlement } from './awardChoiceSettle.js';
import { trimRunHistory } from './choiceGroupAward.js';
import { assertGatheringRunMutation, reconstructApplyingJournals } from './gatheringRunJournal.js';
import {
  compareNewestFirst,
  HISTORY_LIMIT,
  isActiveGatheringStatus,
  normalizeGatheringRun,
  normalizeGatheringRunContainer,
  normalizeGatheringTimeGate,
  pickRunPayload,
  pickTerminalIdentity,
  terminalRunPayload,
} from './gatheringRunRecord.js';
import {
  removeGatheringRunsWhere,
  runsOfEnvironment,
  runsOfSystem,
  runsOfTask,
} from './gatheringRunRemoval.js';
import { reconcileAgainstDocument, runContainerBaseline } from './runContainerCoherence.js';
import { findRunLocation } from './runContainerStore.js';
import {
  persistExecutionJournalTransition,
  planExecutionJournal,
  planTransition,
  transitionExecutionJournal,
} from './runExecutionJournal.js';
import {
  preserveSettledHistory,
  retainUncertainReceipt,
  writeAcknowledgedRunContainer,
} from './runHistoryEvidence.js';
import {
  assertRunLifecycleMutation,
  buildNewRunLifecycleFields,
  getRunLifecycleContract,
  incrementRunRevision,
  isTerminalRunStatus,
  persistCompletionMode,
  persistPausedRun,
  persistResumedRun,
} from './runLifecycleState.js';

const FLAG_NAMESPACE = 'fabricate';
const FLAG_KEY = 'gatheringRuns';

export class GatheringRunManagerError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'GatheringRunManagerError';
    this.code = code;
  }
}

/**
 * Owns actor-scoped gathering run persistence at flags.fabricate.gatheringRuns. Active waitingTime
 * runs are surfaced for completion only after their timeGate.availableAt world-time target
 * matures; terminal writes remove the active run, prepend history, and preserve the active run's
 * identity refs unless a caller supplies explicit terminal redaction refs.
 */
export class GatheringRunManager {
  constructor({
    randomID = randomId,
    nowWorldTime = defaultNowWorldTime,
    getUserId = defaultGetUserId,
    getActors = defaultGetActors,
  } = {}) {
    this.randomID = randomID;
    this.nowWorldTime = nowWorldTime;
    this.getUserId = getUserId;
    this.getActors = getActors;
    this._cache = new Map();
    // actorKey -> { activeKeys, historyIds } and version-1 `revisions` this manager last
    // observed, so `_persist` removes only what THIS writer dropped (never another client's
    // concurrently-added run) and refuses a stale version-1 write. See runContainerCoherence.
    this._baseline = new Map();
    this._clock = () => this._now();
  }

  /** Drops one actor's entry, by document or uuid-first key, or every entry when nullish. */
  invalidateCache(actorOrKey = null) {
    const key = typeof actorOrKey === 'string' ? actorOrKey : actorKey(actorOrKey);
    for (const entries of [this._cache, this._baseline]) {
      if (actorOrKey == null) entries.clear();
      else entries.delete(key);
    }
  }

  getActiveRuns(actor) {
    const container = this._getContainer(actor);
    return Object.values(container.active);
  }

  getActiveRun(actor, runId) {
    if (!runId) return null;
    const container = this._getContainer(actor);
    return container.active[String(runId)] || null;
  }

  getRunHistory(actor, limit = null) {
    const container = this._getContainer(actor);
    if (!Number.isFinite(Number(limit)) || Number(limit) <= 0) {
      return [...container.history];
    }
    return container.history.slice(0, Number(limit));
  }

  getRun(actor, runId) {
    if (!runId) return null;
    const container = this._getContainer(actor);
    return findRunLocation(container, runId)?.run || null;
  }

  findActiveRunForTask(actor, taskId) {
    const normalizedTaskId = stringOrNull(taskId);
    if (!normalizedTaskId) return null;
    return this.getActiveRuns(actor).find((run) => run.taskId === normalizedTaskId) || null;
  }

  /**
   * Create an active run.
   *
   * `runData.userId` names the run's owning user and is honoured when supplied.
   * The ambient `getUserId()` is only the fallback, because it is wrong on every
   * path that creates a run on someone else's behalf: a versioned start runs a player's
   * attempt on the ELECTED GM's client, so the ambient user there is the GM
   * and the run would be stamped as the GM's. That is not a cosmetic mis-attribution —
   * `getGatheringRunViewer` resolves this field back into the viewer that matures the run,
   * and a GM viewer makes `blindIgnoringReveals` false, which writes the drawn task's real
   * id into the player-readable actor flag, which must not carry it.
   */
  async createRun(actor, runData = {}, options = {}) {
    this._assertActor(actor);
    this._assertRunReferences(runData);
    const lifecycleFields = buildNewRunLifecycleFields(runData);
    this._assertNoActiveTaskRun(actor, runData.taskId);

    if (
      runData.status === 'waitingTime' &&
      !normalizeGatheringTimeGate(runData.timeGate, this._clock)
    ) {
      throw new GatheringRunManagerError(
        'Waiting gathering runs require a positive time gate',
        'INVALID_TIME_GATE'
      );
    }

    const container = cloneContainer(this._getContainer(actor));
    const now = this._now();
    const record = {
      actorUuid: actor.uuid,
      userId: stringOrNull(runData.userId) || this.getUserId(),
      ...pickRunPayload(runData),
      ...lifecycleFields,
      id: this.randomID(),
      status: isActiveGatheringStatus(runData.status) ? runData.status : 'inProgress',
      startedAtWorldTime: now,
      updatedAtWorldTime: now,
    };
    if (options.executionPlan) {
      assertRunLifecycleMutation(record, { currentOnly: true });
      record.executionJournal = planExecutionJournal({ ...options, beginFirstEffect: true });
    }
    const run = normalizeGatheringRun(record, { actor, terminal: false, now: this._clock });

    container.active[run.id] = run;
    await this._persist(actor, container);
    return run;
  }

  async createWaitingRun(actor, runData = {}, timeRequirementOrGate = null, options = {}) {
    const gate = normalizeGatheringTimeGate(
      timeRequirementOrGate ?? runData.timeGate ?? runData.timeRequirement,
      this._clock
    );
    if (!gate) {
      throw new GatheringRunManagerError(
        'Waiting gathering runs require a positive time gate',
        'INVALID_TIME_GATE'
      );
    }

    return this.createRun(
      actor,
      {
        ...runData,
        status: 'waitingTime',
        timeGate: gate,
      },
      options
    );
  }

  async createTerminalRun(actor, runData = {}, status = 'succeeded', payload = {}, options = {}) {
    this._assertActor(actor);
    this._assertRunReferences(runData);
    const lifecycleFields = buildNewRunLifecycleFields(runData);
    this._assertNoActiveTaskRun(actor, runData.taskId);
    if (!isTerminalRunStatus(status)) {
      throw new GatheringRunManagerError(
        `Invalid terminal gathering run status "${status}"`,
        'INVALID_STATUS'
      );
    }

    const container = cloneContainer(this._getContainer(actor));
    const now = this._now();
    const terminalPayload = terminalRunPayload(status, payload);
    const terminalRecord = {
      actorUuid: actor.uuid,
      userId: stringOrNull(runData.userId) || this.getUserId(),
      ...pickRunPayload(runData),
      ...lifecycleFields,
      ...terminalPayload,
      id: this.randomID(),
      status,
      startedAtWorldTime: now,
      updatedAtWorldTime: now,
      completedAtWorldTime: now,
    };
    if (options.executionPlan) {
      assertRunLifecycleMutation(terminalRecord, { currentOnly: true });
      terminalRecord.executionJournal = transitionExecutionJournal(null, {
        type: 'plan',
        plan: options.executionPlan,
      });
    }
    const run = normalizeGatheringRun(terminalRecord, { actor, terminal: true, now: this._clock });

    container.history = trimRunHistory([run, ...container.history], HISTORY_LIMIT);
    await this._persist(actor, container);
    return run;
  }

  getMaturedWaitingRuns(worldTime = this._now()) {
    const readyAt = Number(worldTime);
    if (!Number.isFinite(readyAt)) return [];

    const readyRuns = [];
    for (const actor of normalizeActorList(this.getActors())) {
      for (const run of this.getActiveRuns(actor)) {
        if (!isAutomaticGatheringRun(run, readyAt)) continue;
        readyRuns.push({ actor, run: cloneJson(run) });
      }
    }
    return readyRuns;
  }

  canExecuteRun(run, worldTime = this._now()) {
    return getRunLifecycleContract(run) === 'current' && isReadyGatheringRun(run, worldTime);
  }

  async completeRun(actor, run, status = 'succeeded', payload = {}, options = {}) {
    this._assertActor(actor);
    if (!run?.id) return null;
    if (!isTerminalRunStatus(status)) {
      throw new GatheringRunManagerError(
        `Invalid terminal gathering run status "${status}"`,
        'INVALID_STATUS'
      );
    }

    if (options.expectedRevision !== undefined || options.executionOperationId) {
      this.invalidateCache(actorKey(actor));
    }
    const container = cloneContainer(this._getContainer(actor));
    const activeRun = container.active[String(run.id)];
    if (!activeRun) return null;
    assertGatheringRunMutation(activeRun, {
      expectedRevision: options.expectedRevision,
      executionOperationId: options.executionOperationId,
      allowPaused: status === 'cancelled',
    });

    const now = this._now();
    const completed = normalizeGatheringRun(
      {
        ...activeRun,
        ...pickTerminalIdentity(options.terminalRunData),
        ...terminalRunPayload(status, payload, { preserveMissingTimeGate: true }),
        status,
        updatedAtWorldTime: now,
        completedAtWorldTime: now,
      },
      { actor, terminal: true, now: this._clock }
    );
    if (options.executionPlan) {
      completed.executionJournal = transitionExecutionJournal(
        completed.executionJournal,
        planTransition({ ...options, beginFirstEffect: true })
      );
    }
    incrementRunRevision(completed);

    delete container.active[completed.id];
    container.history = trimRunHistory([completed, ...container.history], HISTORY_LIMIT);
    await this._persist(actor, container);
    return completed;
  }

  async clearActiveRun(actor, runId, options = {}) {
    this._assertActor(actor);
    if (!runId) return null;

    if (options.expectedRevision !== undefined || options.executionOperationId) {
      this.invalidateCache(actorKey(actor));
    }
    const container = cloneContainer(this._getContainer(actor));
    const activeRun = container.active[String(runId)];
    if (!activeRun) return null;
    assertGatheringRunMutation(activeRun, {
      expectedRevision: options.expectedRevision,
      executionOperationId: options.executionOperationId,
    });

    delete container.active[String(runId)];
    await this._persist(actor, container);
    return activeRun;
  }

  async settleHistory(actor, runId, payload) {
    this.invalidateCache(actorKey(actor));
    const container = cloneContainer(this._getContainer(actor));
    const location = findRunLocation(container, runId);
    if (!location?.terminal || getRunLifecycleContract(location.run) !== 'legacy') {
      throw new GatheringRunManagerError(
        'Native terminal history is required',
        'INVALID_SETTLEMENT'
      );
    }
    if (['complete', 'uncertain'].includes(location.run.historySettlement?.awards))
      return cloneJson(location.run);
    const settled = normalizeGatheringRun(
      { ...location.run, ...payload },
      { actor, terminal: true, now: this._clock }
    );
    container.history = container.history.map((run) => (run.id === settled.id ? settled : run));
    await this._persist(actor, container);
    return cloneJson(settled);
  }

  async retainUncertainReceipt(actor, runId, effectId, receipts, options) {
    return retainUncertainReceipt(
      this._locateRunPersistence(actor, runId, { activeOnly: false }),
      effectId,
      receipts,
      options
    );
  }

  async cancelRun(actor, runId, options = {}) {
    if (options.expectedRevision !== undefined || options.executionOperationId) {
      this.invalidateCache(actorKey(actor));
    }
    const run = this.getActiveRun(actor, runId);
    if (!run) return null;
    return this.completeRun(actor, run, 'cancelled', options.payload ?? {}, {
      terminalRunData: options.terminalRunData,
      expectedRevision: options.expectedRevision,
      executionOperationId: options.executionOperationId,
    });
  }

  async setCompletionMode(actor, runId, completionMode, { expectedRevision } = {}) {
    return persistCompletionMode(this._locateRunPersistence(actor, runId), completionMode, {
      expectedRevision,
    });
  }

  async pauseRun(actor, runId, { expectedRevision } = {}) {
    return persistPausedRun(this._locateRunPersistence(actor, runId), { expectedRevision });
  }

  async resumeRun(actor, runId, { expectedRevision } = {}) {
    return persistResumedRun(this._locateRunPersistence(actor, runId), { expectedRevision });
  }

  /** `journal` names the run key the transition lands on, the award choice's included. */
  async updateExecutionJournal(
    actor,
    runId,
    transition,
    { expectedRevision, executionOperationId = null, journal } = {}
  ) {
    return persistExecutionJournalTransition(
      this._locateRunPersistence(actor, runId, { activeOnly: false }),
      transition,
      { expectedRevision, executionOperationId, journal }
    );
  }

  /** Settle a terminal run's pending award choice, which its award-choice operation planned. */
  async settleAwardChoice(actor, runId, settlement, options) {
    const location = this._locateRunPersistence(actor, runId, { activeOnly: false });
    return persistAwardChoiceSettlement(location, settlement, options);
  }

  /**
   * Reconstruct persisted applying journals only while the caller owns an
   * explicit authority scope. Ordinary reads never call this method.
   */
  async reconstructVersionedExecutions({ operationId = null, orphaned = false } = {}) {
    const normalizedOperationId = stringOrNull(operationId);
    if (Boolean(normalizedOperationId) === (orphaned === true)) {
      throw new GatheringRunManagerError(
        'Execution reconstruction requires exactly one authority scope',
        'INVALID_RECONSTRUCTION_SCOPE'
      );
    }

    const scope = orphaned === true ? 'orphaned' : 'operation';
    const { inspected, runs } = await reconstructApplyingJournals(normalizedOperationId, {
      ...this._actorSweep(),
      invalidate: (actor) => this.invalidateCache(actorKey(actor)),
      now: this._clock,
    });

    return {
      success: true,
      scope,
      operationId: scope === 'operation' ? normalizedOperationId : null,
      inspected,
      reconstructed: runs.length,
      runs,
    };
  }

  _locateRunPersistence(actor, runId, { activeOnly = true } = {}) {
    this.invalidateCache(actorKey(actor));
    const container = cloneContainer(this._getContainer(actor));
    const location = findRunLocation(container, runId);
    if (activeOnly && location?.terminal) return null;
    if (!location) return null;
    const run = location.run;
    return {
      run,
      now: () => this._now(),
      getTimeGate: () => run.timeGate || null,
      assertMutation: (options) => assertGatheringRunMutation(run, options),
      persist: async () => {
        run.updatedAtWorldTime = this._now();
        await this._persist(actor, container);
        return run;
      },
    };
  }

  async removeRunsForSystem(systemId) {
    if (!systemId) return;
    await removeGatheringRunsWhere(runsOfSystem(systemId), this._actorSweep());
  }

  async removeRunsForEnvironment(environmentId) {
    if (!environmentId) return;
    await removeGatheringRunsWhere(runsOfEnvironment(environmentId), this._actorSweep());
  }

  async removeRunsForTask(taskId, { environmentId = null } = {}) {
    if (!taskId) return;
    await removeGatheringRunsWhere(runsOfTask(taskId, environmentId), this._actorSweep());
  }

  /** Every actor once, each container as a copy to change, and the write of a changed one. */
  _actorSweep() {
    return {
      actors: () => normalizeActorList(this.getActors()),
      readContainer: (actor) => cloneContainer(this._getContainer(actor)),
      persist: (actor, container) => this._persist(actor, container),
      now: this._clock,
    };
  }

  _getContainer(actor) {
    this._assertActor(actor);
    const key = actorKey(actor);
    const container = this._cache.has(key)
      ? this._cache.get(key)
      : this._normalizeContainer(readGatheringRunsFlag(actor), actor);
    this._cache.set(key, container);
    // Snapshot the active keys + history ids the caller is about to mutate from, so
    // `_persist` can distinguish an intentional removal from a run this manager never
    // observed (another client's concurrent write).
    this._recordBaseline(key, container);
    return container;
  }

  _recordBaseline(key, container) {
    this._baseline.set(key, runContainerBaseline(container));
  }

  async _persist(actor, container) {
    const normalized = this._normalizeContainer(container, actor);
    const key = actorKey(actor);
    const current = this._normalizeContainer(readGatheringRunsFlag(actor), actor);
    normalized.history = preserveSettledHistory(current.history, normalized.history);
    // Reconcile against the CURRENT document so a stale in-memory view cannot clobber
    // runs written out-of-band by another client/session or the world-time resume: union history
    // by id, keep other writers' active runs.
    try {
      const reconciled = reconcileAgainstDocument({
        current,
        next: normalized,
        baseline: this._baseline.get(key),
        compareHistory: compareNewestFirst,
        historyLimit: HISTORY_LIMIT,
      });
      for (const run of reconciled.history) delete reconciled.active[run.id];
      await writeAcknowledgedRunContainer(actor, FLAG_NAMESPACE, FLAG_KEY, current, reconciled);
      this._cache.set(key, reconciled);
      this._recordBaseline(key, reconciled);
    } catch (error) {
      this.invalidateCache(key);
      throw error;
    }
  }

  _normalizeContainer(raw, actor) {
    return normalizeGatheringRunContainer(raw, { actor, now: this._clock });
  }

  _assertActor(actor) {
    if (!actor || typeof actor.getFlag !== 'function' || typeof actor.setFlag !== 'function') {
      throw new GatheringRunManagerError(
        'Gathering runs require an actor with getFlag and setFlag',
        'INVALID_ACTOR'
      );
    }
  }

  _assertRunReferences(runData) {
    for (const field of ['craftingSystemId', 'environmentId', 'taskId']) {
      if (!stringOrNull(runData?.[field])) {
        throw new GatheringRunManagerError(
          `Gathering run is missing ${field}`,
          'MISSING_REFERENCE'
        );
      }
    }
  }

  _assertNoActiveTaskRun(actor, taskId) {
    const existing = this.findActiveRunForTask(actor, taskId);
    if (!existing) return;
    throw new GatheringRunManagerError(
      `Actor already has an active gathering run for task "${taskId}"`,
      'DUPLICATE_ACTIVE_TASK'
    );
  }

  _now() {
    const value = Number(this.nowWorldTime());
    return Number.isFinite(value) ? value : 0;
  }
}

function readGatheringRunsFlag(actor) {
  try {
    return actor.getFlag(FLAG_NAMESPACE, FLAG_KEY);
  } catch {
    return null;
  }
}

function normalizeActorList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw.values === 'function') return [...raw.values()];
  if (typeof raw[Symbol.iterator] === 'function') return [...raw];
  return [];
}

function actorKey(actor) {
  return stringOrNull(actor?.uuid) || stringOrNull(actor?.id);
}

function cloneContainer(container) {
  return cloneJson(container) || { active: {}, history: [] };
}

function isReadyGatheringRun(run, worldTime) {
  if (!isActiveGatheringStatus(run?.status)) return false;
  if (getRunLifecycleContract(run) === 'unsupported') return false;
  if (run.pauseState) return false;
  if (run.executionJournal && run.executionJournal.status !== 'committed') return false;
  if (!run.timeGate) return run.status === 'inProgress';
  return worldTime >= Number(run.timeGate.availableAt || 0);
}

function isAutomaticGatheringRun(run, worldTime) {
  if (!isReadyGatheringRun(run, worldTime)) return false;
  if (run.status !== 'waitingTime') return false;
  const contract = getRunLifecycleContract(run);
  return contract === 'legacy' || run.completionMode === 'worldTime';
}

function defaultNowWorldTime() {
  return Number(globalThis.game?.time?.worldTime || 0);
}

function defaultGetUserId() {
  return globalThis.game?.user?.id || null;
}

function defaultGetActors() {
  return globalThis.game?.actors || [];
}

export { HISTORY_LIMIT as GATHERING_RUN_HISTORY_LIMIT } from './gatheringRunRecord.js';
