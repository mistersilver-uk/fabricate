import { trimRunHistory } from './choiceGroupAward.js';
import {
  buildGroupSalvageRun,
  guardedGroupRunCopy,
  isGroupSalvageRun,
  ordinarySalvageRun,
} from './groupCheck/salvageGroupRunStore.js';
import { RunContainerManagerBase } from './runContainerStore.js';
import { persistExecutionJournalTransition } from './runExecutionJournal.js';
import {
  assertNativeEffectsUninvoked,
  historyEvidenceFields,
  nativeHistoryRecord,
  retainUncertainReceipt,
} from './runHistoryEvidence.js';
import {
  incrementRunRevision,
  isTerminalRunStatus,
  RunLifecycleError,
} from './runLifecycleState.js';
import { selectWritableActors } from './writableActors.js';

const HISTORY_LIMIT = 50;

/**
 * Manages actor-scoped salvage runs (active + history). The per-actor cache, baseline
 * snapshots, document-coherent persistence, and run getters live in
 * {@link RunContainerManagerBase}; this class adds the salvage-specific run lifecycle.
 * A Group Salvage Run (`groupCheck/salvageGroupRunStore.js`) is read through `getGroupRun` and
 * written only through the group methods; every ordinary method below reads past it.
 */
export class SalvageRunManager extends RunContainerManagerBase {
  /**
   * `isPrimaryGM` gates the timed world-time resume, so not every client resumes a
   * maturing run and races the broadcast `setFlag`. The default `() => true` fails OPEN for
   * fixtures, and the immediate `CraftingEngine.salvage()` never routes through it, so
   * `src/bootstrap/composeServices.js` wires the real `activeGM` check (load-bearing).
   */
  constructor({ isPrimaryGM = () => true, randomID = () => foundry.utils.randomID() } = {}) {
    super({ flagKey: 'salvageRuns' });
    this._isPrimaryGM = typeof isPrimaryGM === 'function' ? isPrimaryGM : () => true;
    this._randomID = randomID;
  }

  /** An ordinary active run: a Group Salvage Run reads as absent here. */
  getActiveRun(actor, runId) {
    return ordinarySalvageRun(super.getActiveRun(actor, runId));
  }

  _ordinaryActiveRuns(actor) {
    return this.getActiveRuns(actor).filter((run) => !isGroupSalvageRun(run));
  }

  findActiveRunForComponent(actor, craftingSystemId, componentId) {
    const runs = this._ordinaryActiveRuns(actor);
    return (
      runs.find(
        (run) => run?.craftingSystemId === craftingSystemId && run?.componentId === componentId
      ) || null
    );
  }

  _normalizeContainer(raw) {
    const container = super._normalizeContainer(raw);
    return {
      active: Object.fromEntries(
        Object.entries(container.active).map(([id, run]) => [id, nativeHistoryRecord(run)])
      ),
      history: container.history.map(nativeHistoryRecord),
    };
  }

  async createRun(actor, runData = {}) {
    const container = this._getContainer(actor);
    const now = this._nowWorldTime();
    const runId = this._randomID();
    const run = nativeHistoryRecord({
      // Defaults, then the caller's `...runData`, then the authoritative fields re-asserted below.
      craftingSystemId: null,
      componentId: null,
      status: 'inProgress',
      startedAt: now,
      finishedAt: undefined,
      timeGate: undefined,
      checkResult: undefined,
      consumedComponents: [],
      usedTools: [],
      createdResults: [],
      failureReason: undefined,
      ...runData,
      ...historyEvidenceFields(runData),
      id: runId,
      actorUuid: runData.actorUuid || actor.uuid,
      userId: runData.userId ?? game.user?.id ?? null,
      updatedAt: now,
    });
    if (isGroupSalvageRun(run)) {
      throw new RunLifecycleError('Only createGroupRun creates a group salvage run', 'GROUP_RUN');
    }

    if (run.status === 'waitingTime' || run.status === 'inProgress') {
      container.active[runId] = run;
      await this._persist(actor, container);
      return run;
    }

    container.history.unshift(run);
    if (container.history.length > HISTORY_LIMIT) {
      container.history = container.history.slice(0, HISTORY_LIMIT);
    }
    await this._persist(actor, container);
    return run;
  }

  async updateRun(actor, run) {
    const container = this._getContainer(actor);
    if (!ordinarySalvageRun(container.active?.[run.id])) return null;
    run.updatedAt = this._nowWorldTime();
    container.active[run.id] = nativeHistoryRecord(run);
    await this._persist(actor, container);
    return run;
  }

  async markRunWaitingForTime(actor, run, timeRequirement) {
    const seconds = this._durationToSeconds(timeRequirement);
    if (seconds <= 0) return run;

    const worldTime = this._nowWorldTime();
    const nextRun = run || (await this.createRun(actor, {}));
    const existingGate = nextRun.timeGate;
    if (!existingGate) {
      nextRun.timeGate = {
        requiredSeconds: seconds,
        initiatedAt: worldTime,
        availableAt: worldTime + seconds,
      };
    }
    nextRun.status = 'waitingTime';
    nextRun.updatedAt = worldTime;
    return this.updateRun(actor, nextRun);
  }

  canProceedTimeGate(run, worldTime = this._nowWorldTime()) {
    if (!run?.timeGate) return true;
    return Number(worldTime) >= Number(run.timeGate.availableAt || 0);
  }

  async markRunInProgress(actor, run) {
    if (!run) return null;
    if (run.status === 'inProgress') return run;
    run.status = 'inProgress';
    run.updatedAt = this._nowWorldTime();
    return this.updateRun(actor, run);
  }

  /**
   * Archive an active run with a terminal status. `payload` is spread verbatim, NOT allowlisted
   * (`_normalizeContainer` normalizes the container, never a record), which the salvage
   * `resultOrder` capture and `firedComplications` rely on. `firedComplications`,
   * `[{resultId, componentId, complicationId, buckets}]`, is REDACTED BY THE CALLER through
   * `publicComplications` at the write: the flag replicates to everyone with permission on the
   * actor, so a `gmOnly` complication reaching here has already leaked. Records differing only in
   * `resultId` are separate firings and are never de-duplicated; a run that fired nothing
   * player-visible omits the key. Answers the archived record.
   */
  async completeRun(actor, run, status = 'succeeded', payload = {}) {
    const container = this._getContainer(actor);
    if (!ordinarySalvageRun(container.active?.[run.id])) return run;

    const now = this._nowWorldTime();
    const completed = nativeHistoryRecord({
      ...run,
      ...payload,
      ...historyEvidenceFields(payload),
      status,
      updatedAt: now,
      finishedAt: payload.finishedAt ?? now,
    });

    delete container.active[run.id];
    container.history.unshift(completed);
    if (container.history.length > HISTORY_LIMIT) {
      container.history = container.history.slice(0, HISTORY_LIMIT);
    }
    await this._persist(actor, container);
    return completed;
  }

  async cancelRun(actor, runId, reason = 'Salvage cancelled') {
    const run = this.getActiveRun(actor, runId);
    if (!run) return null;
    assertNativeEffectsUninvoked(run);
    return this.completeRun(actor, run, 'cancelled', {
      failureReason: run.failureReason || reason,
    });
  }

  /**
   * Discard an active salvage run WITHOUT a history entry, for a run that never legitimately
   * resolved (such as a dismissed roll dialog); `cancelRun` archives instead. `null` when not
   * active.
   */
  async discardRun(actor, runId) {
    const container = this._getContainer(actor);
    const run = ordinarySalvageRun(container.active?.[runId]);
    if (!run) return null;
    delete container.active[runId];
    await this._persist(actor, container);
    return run;
  }

  async processWorldTime(worldTime = this._nowWorldTime(), onReadyRun = null) {
    // Timed resume only, from the synced `updateWorldTime` hook: only the primary GM
    // resumes and writes the broadcast `setFlag`. The immediate `salvage()` never routes here;
    // with only players online the resume waits for the primary GM's startup catch-up.
    if (this._isPrimaryGM() !== true) return;
    for (const actor of game.actors || []) {
      for (const run of this._ordinaryActiveRuns(actor)) {
        if (run.status !== 'waitingTime') continue;
        if (!run.timeGate) continue;
        if (Number(worldTime) < Number(run.timeGate.availableAt || 0)) continue;
        assertNativeEffectsUninvoked(run);
        const container = this._getContainer(actor);
        if (!container.active[run.id]) continue;
        run.status = 'inProgress';
        run.updatedAt = Number(worldTime);
        container.active[run.id] = run;
        await this._persist(actor, container);
        if (typeof onReadyRun === 'function') {
          await onReadyRun(actor, run);
        }
      }
    }
  }

  /** A Group Salvage Run, active or archived, or `null`. */
  getGroupRun(actor, runId) {
    const run = this.getRun(actor, runId);
    return isGroupSalvageRun(run) ? run : null;
  }

  getActiveGroupRuns(actor) {
    return this.getActiveRuns(actor).filter(isGroupSalvageRun);
  }

  /** The `isPrimaryGM` check is the active-GM check, the one writer of a Group Salvage Run. */
  _assertGroupWriter() {
    if (this._isPrimaryGM() !== true) {
      throw new RunLifecycleError(
        'Only the active GM writes a group salvage run',
        'ACTIVE_GM_REQUIRED'
      );
    }
  }

  /** The locator of every group write: it finds only a Group Salvage Run. */
  _locateRunPersistence(actor, runId, options) {
    const location = super._locateRunPersistence(actor, runId, options);
    return isGroupSalvageRun(location?.run) ? location : null;
  }

  /** Create a Group Salvage Run from the fields `buildGroupSalvageRun` takes; answers a copy. */
  async createGroupRun(actor, fields = {}) {
    this._assertGroupWriter();
    this.invalidateCache(actor.id);
    const container = this._getContainer(actor);
    const run = buildGroupSalvageRun({
      ...fields,
      id: this._randomID(),
      actorUuid: actor.uuid,
      now: this._nowWorldTime(),
    });
    container.active[run.id] = run;
    await this._persist(actor, container);
    return structuredClone(run);
  }

  /**
   * Write a changed copy of an active Group Salvage Run, one revision on. The stored run and the
   * copy must both stand at `expectedRevision`, the copy's own by default. A flag write merges, so
   * a field is cleared by writing it `null`. Answers a copy, or `null` when no such run is active.
   * A terminal status is refused: `completeGroupRun` ends a run.
   */
  async updateGroupRun(actor, run, { expectedRevision, executionOperationId = null } = {}) {
    this._assertGroupWriter();
    if (isTerminalRunStatus(run?.status)) {
      throw new RunLifecycleError(
        'Only completeGroupRun ends a group salvage run',
        'INVALID_STATUS'
      );
    }
    const location = this._locateRunPersistence(actor, run?.id);
    if (!location) return null;
    const guard = groupWriteGuard(run, { expectedRevision, executionOperationId });
    this._assertRunMutation(location.run, guard);
    this._assertRunMutation(run, guard);
    Object.assign(location.run, guardedGroupRunCopy(location.run, run));
    incrementRunRevision(location.run);
    return structuredClone(await location.persist());
  }

  /**
   * Archive an active Group Salvage Run with a terminal `status`, one revision on, its accepted
   * terms dropped as a crafting run's are. Guarded as `updateGroupRun`, except that a paused run
   * may end. Answers the archived copy, or `null` when no such run is active.
   */
  async completeGroupRun(
    actor,
    run,
    status,
    { expectedRevision, executionOperationId = null } = {}
  ) {
    this._assertGroupWriter();
    if (!isTerminalRunStatus(status)) {
      throw new RunLifecycleError(
        'A group salvage run ends with a terminal status',
        'INVALID_STATUS'
      );
    }
    this.invalidateCache(actor.id);
    const container = this._getContainer(actor);
    const stored = container.active?.[run?.id];
    if (!isGroupSalvageRun(stored)) return null;
    const guard = groupWriteGuard(run, { expectedRevision, executionOperationId });
    guard.allowPaused = true;
    this._assertRunMutation(stored, guard);
    this._assertRunMutation(run, guard);
    const now = this._nowWorldTime();
    const archived = {
      ...guardedGroupRunCopy(stored, run),
      status,
      updatedAt: now,
      finishedAt: now,
    };
    delete archived.termsSnapshot;
    incrementRunRevision(archived);
    delete container.active[stored.id];
    if (container.history.every((entry) => entry?.id !== stored.id)) {
      container.history = trimRunHistory([archived, ...container.history], HISTORY_LIMIT);
    }
    await this._persist(actor, container);
    return structuredClone(archived);
  }

  /** Persist a journal transition on a Group Salvage Run, active or archived. */
  async updateExecutionJournal(actor, runId, transition, options = {}) {
    this._assertGroupWriter();
    return persistExecutionJournalTransition(
      this._locateRunPersistence(actor, runId, { activeOnly: false }),
      transition,
      options
    );
  }

  async retainUncertainReceipt(actor, runId, effectId, receipts, options) {
    this._assertGroupWriter();
    return retainUncertainReceipt(
      this._locateRunPersistence(actor, runId, { activeOnly: false }),
      effectId,
      receipts,
      options
    );
  }

  /**
   * Startup maintenance: drop salvage runs naming a deleted crafting system or a
   * component that system no longer defines. A Group Salvage Run is never pruned here.
   *
   * Scoped to the actors this client may write — it runs on every
   * client at `initialize()`, where a player owns only their own characters.
   */
  async cleanupInvalidRuns(validSystemIds = new Set(), validComponentIdsBySystem = new Map()) {
    for (const actor of selectWritableActors(game.actors)) {
      const container = this._getContainer(actor);
      let dirty = false;

      for (const [runId, run] of Object.entries(container.active || {})) {
        if (isGroupSalvageRun(run)) continue;
        const systemValid = run?.craftingSystemId && validSystemIds.has(run.craftingSystemId);
        const validComponents = validComponentIdsBySystem.get(run?.craftingSystemId) || new Set();
        const componentValid = run?.componentId && validComponents.has(run.componentId);
        if (systemValid && componentValid) continue;
        delete container.active[runId];
        dirty = true;
      }

      const nextHistory = (container.history || []).filter((run) => {
        if (isGroupSalvageRun(run)) return true;
        const systemValid = run?.craftingSystemId && validSystemIds.has(run.craftingSystemId);
        const validComponents = validComponentIdsBySystem.get(run?.craftingSystemId) || new Set();
        const componentValid = run?.componentId && validComponents.has(run.componentId);
        return systemValid && componentValid;
      });
      if (nextHistory.length !== (container.history || []).length) {
        container.history = nextHistory;
        dirty = true;
      }

      if (dirty) {
        await this._persist(actor, container);
      }
    }
  }

  /**
   * The record a subject delete archives an active run as: cancelled, a version-1 run one
   * revision on, so the write is not refused as stale, and a group run without its accepted terms.
   */
  _removedRunRecord(run, cancellationReason) {
    const removed = {
      ...run,
      status: 'cancelled',
      failureReason: run.failureReason || cancellationReason,
      updatedAt: this._nowWorldTime(),
      finishedAt: this._nowWorldTime(),
    };
    if (isGroupSalvageRun(run)) delete removed.termsSnapshot;
    return incrementRunRevision(removed);
  }

  async removeRunsForSystem(systemId, options = {}) {
    const {
      cancelActive = true,
      removeHistory = true,
      cancellationReason = 'Salvage system disabled',
    } = options;

    for (const actor of game.actors || []) {
      const container = this._getContainer(actor);
      let dirty = false;

      for (const [runId, run] of Object.entries(container.active || {})) {
        if (run?.craftingSystemId !== systemId) continue;
        delete container.active[runId];
        if (cancelActive) {
          container.history.unshift(this._removedRunRecord(run, cancellationReason));
        }
        dirty = true;
      }

      if (removeHistory) {
        const nextHistory = (container.history || []).filter(
          (run) => run?.craftingSystemId !== systemId
        );
        if (nextHistory.length !== (container.history || []).length) {
          container.history = nextHistory;
          dirty = true;
        }
      }

      if (container.history.length > HISTORY_LIMIT) {
        container.history = container.history.slice(0, HISTORY_LIMIT);
      }

      if (dirty) {
        await this._persist(actor, container);
      }
    }
  }

  async removeRunsForComponent(componentId, options = {}) {
    const {
      systemId = null,
      cancelActive = true,
      removeHistory = true,
      cancellationReason = 'Salvage component removed',
    } = options;

    for (const actor of game.actors || []) {
      const container = this._getContainer(actor);
      let dirty = false;

      for (const [runId, run] of Object.entries(container.active || {})) {
        const componentMatches = run?.componentId === componentId;
        const systemMatches = !systemId || run?.craftingSystemId === systemId;
        if (!componentMatches || !systemMatches) continue;
        delete container.active[runId];
        if (cancelActive) {
          container.history.unshift(this._removedRunRecord(run, cancellationReason));
        }
        dirty = true;
      }

      if (removeHistory) {
        const nextHistory = (container.history || []).filter((run) => {
          const componentMatches = run?.componentId === componentId;
          const systemMatches = !systemId || run?.craftingSystemId === systemId;
          return !(componentMatches && systemMatches);
        });
        if (nextHistory.length !== (container.history || []).length) {
          container.history = nextHistory;
          dirty = true;
        }
      }

      if (container.history.length > HISTORY_LIMIT) {
        container.history = container.history.slice(0, HISTORY_LIMIT);
      }

      if (dirty) {
        await this._persist(actor, container);
      }
    }
  }
}

/**
 * The guard of a group write: the revision it read, `expectedRevision` or the copy's own, which
 * must be a safe integer, so a write that names no revision is refused rather than unchecked.
 */
function groupWriteGuard(run, { expectedRevision, executionOperationId }) {
  const revision = expectedRevision ?? run?.runRevision;
  if (!Number.isSafeInteger(revision)) {
    throw new RunLifecycleError('A group salvage write names no revision', 'STALE_RUN_REVISION');
  }
  return { expectedRevision: revision, executionOperationId };
}
