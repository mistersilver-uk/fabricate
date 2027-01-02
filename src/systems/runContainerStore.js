import { getFabricateFlag } from '../config/flags.js';
import { cloneJson } from '../utils/scalars.js';

import {
  reconcileAgainstDocument,
  compareFinishedAtNewestFirst,
  runContainerBaseline,
} from './runContainerCoherence.js';
import { observeExecutionJournal } from './runExecutionJournal.js';
import {
  gmReconciliationRecord,
  historyEvidenceFields,
  holdsUncertainSettlement,
  itemReceipt,
  preserveSettledHistory,
  requireDocumentAcknowledgment,
  writeAcknowledgedRunContainer,
} from './runHistoryEvidence.js';
import { interruptedJournals } from './runJournalReconstruction.js';
import {
  assertRunLifecycleMutation,
  getRunLifecycleContract,
  RunLifecycleError,
} from './runLifecycleState.js';
import { selectWritableActors } from './writableActors.js';

const HISTORY_LIMIT = 50;

/** The run `runId` names in a container, active or archived, and which of the two it is. */
export function findRunLocation(container, runId) {
  const id = String(runId ?? '').trim();
  if (!id) return null;
  if (container.active?.[id]) return { run: container.active[id], terminal: false };
  const run = (container.history || []).find((entry) => entry?.id === id);
  return run ? { run, terminal: true } : null;
}

/**
 * Shared actor-scoped run-container plumbing for the doubly-nested Fabricate run
 * managers (crafting + salvage). Owns the per-actor in-memory cache, the last-observed
 * baseline snapshots, document-coherent persistence, container normalization, world-time
 * / duration helpers, and the run getters. The crafting and salvage managers are
 * identical here apart from their flag key, so each subclass passes its own via
 * `super({ flagKey })` and adds only its domain-specific methods.
 *
 * The gathering manager keeps its own store: its flag lives at a single scope, its
 * container normalizer is actor-aware, and it keys by actor uuid rather than `actor.id`.
 */
export class RunContainerManagerBase {
  /**
   * `flagKey` is the container flag, `'craftingRuns'` or `'salvageRuns'`. `settlementOwners` lists
   * the records of a run that carry a native settlement, in stage order: the run itself by default.
   */
  constructor({ flagKey, settlementOwners = (run) => [run] }) {
    this._flagKey = flagKey;
    this._settlementOwners = settlementOwners;
    this._cache = new Map(); // actorId -> container
    // actorId -> the `{ activeKeys, historyIds }` and version-1 `revisions` last observed, so
    // `_persist` removes only what THIS writer dropped and refuses a stale version-1 write.
    this._baseline = new Map();
  }

  _normalizeContainer(raw = {}) {
    const active = raw?.active && typeof raw.active === 'object' ? { ...raw.active } : {};
    const history = Array.isArray(raw?.history) ? [...raw.history] : [];
    return { active, history };
  }

  _nowWorldTime() {
    return Number(game.time?.worldTime || 0);
  }

  /** The current world time in seconds, through `_nowWorldTime`, so a stub of it holds. */
  nowWorldTime() {
    return this._nowWorldTime();
  }

  _durationToSeconds(timeRequirement = null) {
    if (!timeRequirement || typeof timeRequirement !== 'object') return 0;
    const minutes = Number(timeRequirement.minutes || 0);
    const hours = Number(timeRequirement.hours || 0);
    const days = Number(timeRequirement.days || 0);
    const months = Number(timeRequirement.months || 0);
    const years = Number(timeRequirement.years || 0);
    const daySeconds = 24 * 60 * 60;

    return Math.max(
      0,
      minutes * 60 +
        hours * 60 * 60 +
        days * daySeconds +
        months * 30 * daySeconds +
        years * 365 * daySeconds
    );
  }

  /**
   * Write `container` coherently. `flagPatch(actor)` answers update fields that ride the same
   * `actor.update`, read after the reconciliation and before any `await`, so a stale write still
   * refuses first; a throw from it writes nothing.
   */
  async _persist(actor, container, { flagPatch } = {}) {
    const current = this._normalizeContainer(getFabricateFlag(actor, this._flagKey, null));
    const next = this._normalizeContainer(JSON.parse(JSON.stringify(container)));
    next.history = preserveSettledHistory(current.history, next.history);
    // A stale-revision refusal also invalidates the cache, so the caller's retry reads the flag.
    try {
      const reconciled = reconcileAgainstDocument({
        current,
        next,
        baseline: this._baseline.get(actor.id),
        compareHistory: compareFinishedAtNewestFirst,
        historyLimit: HISTORY_LIMIT,
      });
      for (const run of reconciled.history) delete reconciled.active[run.id];
      const extraEntries = flagPatch?.(actor) ?? null;
      await writeAcknowledgedRunContainer(
        actor,
        'fabricate',
        `fabricate.${this._flagKey}`,
        current,
        reconciled,
        extraEntries
      );
      Object.assign(container, reconciled);
      this._cache.set(actor.id, structuredClone(reconciled));
      this._recordBaseline(actor.id, reconciled);
    } catch (error) {
      this.invalidateCache(actor.id);
      throw error;
    }
  }

  /** Persist a pruned `container` when `dirty`, else write only `flagPatch`'s entries, if any. */
  async _persistPruned(actor, container, { dirty, flagPatch }) {
    if (dirty) return this._persist(actor, container, { flagPatch });
    const entries = flagPatch?.(actor);
    if (entries) requireDocumentAcknowledgment(actor, await actor.update(entries));
  }

  _recordBaseline(actorId, container) {
    this._baseline.set(actorId, runContainerBaseline(container));
  }

  async settleHistory(actor, runId, payload = {}) {
    this.invalidateCache(actor.id);
    const container = this._getContainer(actor);
    const run = container.history.find((entry) => entry.id === runId);
    if (!run || Object.hasOwn(run, 'lifecycleVersion'))
      throw new Error('Native terminal history is required');
    const settlement = Object.values(run.historySettlement ?? {});
    if (settlement.length > 0 && !settlement.includes('pending')) return structuredClone(run);
    Object.assign(run, historyEvidenceFields(payload));
    for (const field of ['consumedIngredients', 'consumedComponents', 'createdResults']) {
      if (Array.isArray(payload[field])) run[field] = payload[field].map(itemReceipt);
    }
    await this._persist(actor, container);
    return structuredClone(run);
  }

  /** Each subclass archives its own record shape: the archived run, or `run` when not active. */
  async completeRun() {
    throw new Error('completeRun is implemented by each run manager');
  }

  /** Each subclass persists a journal transition on its own run shape: the run, or `null`. */
  async updateExecutionJournal() {
    throw new Error('updateExecutionJournal is implemented by each run manager');
  }

  /**
   * Native Reconciliation: archive an active legacy run whose settlement holds `uncertain` as
   * `cancelled` with its `gmReconciliation`, in the one `completeRun` write, leaving settlement and
   * receipts unchanged. Answers `{ status: 'archived', run }`, else `missing`, `certain` or `invalid`.
   */
  async reconcileUncertainRun(actor, runId, reconciliation = {}) {
    this.invalidateCache(actor.id);
    const run = this.getActiveRun(actor, runId);
    if (!run) return { status: 'missing' };
    const owners = getRunLifecycleContract(run) === 'legacy' ? this._settlementOwners(run) : [];
    const stepIndex = owners.findIndex(holdsUncertainSettlement);
    if (stepIndex === -1) return { status: 'certain' };
    const record = gmReconciliationRecord(
      { ...reconciliation, stepIndex },
      { staged: owners[stepIndex] !== run }
    );
    if (!record) return { status: 'invalid' };
    const archived = await this.completeRun(
      actor,
      { ...run, gmReconciliation: record },
      'cancelled'
    );
    return archived?.status === 'cancelled'
      ? { status: 'archived', run: archived }
      : { status: 'missing' };
  }

  /**
   * Reconstruct the interrupted journals of this manager's version-1 runs, for exactly one
   * authority recovery scope: an `operationId`, or `orphaned`. Legacy runs have no journal, so a
   * container holding only legacy runs is inspected and never written.
   */
  async reconstructVersionedExecutions({ operationId = null, orphaned = false } = {}) {
    const normalizedOperationId = String(operationId ?? '').trim();
    const operationScope = normalizedOperationId.length > 0;
    if (operationScope === (orphaned === true)) {
      throw new RunLifecycleError(
        'Execution reconstruction requires exactly one authority recovery scope',
        'INVALID_RECOVERY_SCOPE'
      );
    }

    const candidates = [];
    // ratchet-exempt(lint): recovery scans the runs of every actor this client may write
    for (const actor of selectWritableActors(game.actors)) {
      this.invalidateCache(actor.id);
      const container = this._getContainer(actor);
      const runs = [
        ...Object.values(container.active || {}),
        ...(Array.isArray(container.history) ? container.history : []),
      ];
      for (const run of runs) {
        for (const { key, transition } of interruptedJournals(run, normalizedOperationId)) {
          candidates.push({
            actor,
            runId: run.id,
            expectedRevision: run.runRevision,
            key,
            transition,
          });
        }
      }
    }

    const runs = [];
    for (const candidate of candidates) {
      const reconstructed = await this.updateExecutionJournal(
        candidate.actor,
        candidate.runId,
        candidate.transition,
        { expectedRevision: candidate.expectedRevision, journal: candidate.key }
      );
      if (!reconstructed) {
        throw new RunLifecycleError(
          'An execution disappeared during recovery reconstruction',
          'STALE_RUN_REVISION'
        );
      }
      runs.push({
        actorUuid: candidate.actor.uuid,
        runId: reconstructed.id,
        status: reconstructed.status,
        runRevision: reconstructed.runRevision,
        journalStatus: reconstructed[candidate.key]?.status ?? null,
      });
    }

    return {
      success: true,
      scope: operationScope ? 'operation' : 'orphaned',
      operationId: operationScope ? normalizedOperationId : null,
      inspected: candidates.length,
      reconstructed: runs.length,
      runs,
    };
  }

  /** The record of `run` that holds its live time gate: the run itself unless a subclass says. */
  _timeGateHolder(run) {
    return run;
  }

  /**
   * A fresh copy of the run `runId` names, with the guard and the one write a lifecycle helper
   * needs; `null` when it is absent, or archived and `activeOnly`.
   */
  _locateRunPersistence(actor, runId, { activeOnly = true } = {}) {
    this.invalidateCache(actor.id);
    const container = cloneJson(this._getContainer(actor));
    const location = findRunLocation(container, runId);
    if (!location || (activeOnly && location.terminal)) return null;
    const run = location.run;
    return {
      run,
      now: () => this._nowWorldTime(),
      getTimeGate: () => this._timeGateHolder(run)?.timeGate || null,
      touchTimeGate: () => {
        const holder = this._timeGateHolder(run);
        if (holder) holder.updatedAt = this._nowWorldTime();
      },
      assertMutation: (options) => this._assertRunMutation(run, options),
      persist: async () => {
        run.updatedAt = this._nowWorldTime();
        await this._persist(actor, container);
        return run;
      },
    };
  }

  /**
   * The lifecycle guard, then the execution guard: a planned journal refuses every write but its
   * own operation's, unless `allowExecutionJournal`.
   * @throws {RunLifecycleError}
   */
  _assertRunMutation(
    run,
    { allowExecutionJournal = false, executionOperationId = null, ...options } = {}
  ) {
    assertRunLifecycleMutation(run, options);
    if (!run?.executionJournal) return;
    const journal = observeExecutionJournal(run.executionJournal);
    if (!allowExecutionJournal && journal.status === 'planned') {
      if (executionOperationId) {
        if (journal.operationId === String(executionOperationId)) return;
        throw new RunLifecycleError(
          'The execution operation does not own this run',
          'EXECUTION_OPERATION_MISMATCH'
        );
      }
      throw new RunLifecycleError(
        'The run already has an execution in progress',
        'EXECUTION_IN_PROGRESS'
      );
    }
  }

  invalidateCache(actorId = null) {
    if (actorId) {
      this._cache.delete(actorId);
      this._baseline.delete(actorId);
    } else {
      this._cache.clear();
      this._baseline.clear();
    }
  }

  _getContainer(actor) {
    const container = this._cache.has(actor.id)
      ? this._cache.get(actor.id)
      : this._normalizeContainer(getFabricateFlag(actor, this._flagKey, null));
    // Snapshot what the caller is about to mutate from, so `_persist` can tell an intentional
    // removal from a run another client added concurrently.
    this._recordBaseline(actor.id, container);
    return structuredClone(container);
  }

  getActiveRuns(actor) {
    const container = this._getContainer(actor);
    return Object.values(container.active || {});
  }

  getActiveRun(actor, runId) {
    const container = this._getContainer(actor);
    return container.active?.[runId] || null;
  }

  getRunHistory(actor, limit = null) {
    const container = this._getContainer(actor);
    const history = Array.isArray(container.history) ? container.history : [];
    if (!Number.isFinite(Number(limit)) || Number(limit) <= 0) return [...history];
    return history.slice(0, Number(limit));
  }

  getRun(actor, runId) {
    if (!runId) return null;
    const container = this._getContainer(actor);
    if (container.active?.[runId]) return container.active[runId];
    return (container.history || []).find((run) => run?.id === runId) || null;
  }
}

export const RUN_CONTAINER_HISTORY_LIMIT = HISTORY_LIMIT;
