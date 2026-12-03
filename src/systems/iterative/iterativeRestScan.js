/**
 * The active GM's Post-goal Rest scan (`recipes-and-steps` § Post-goal Rest): at startup, as world
 * time passes, when this client becomes the active GM and when a run flag changes, it requests
 * `settleRest` once for each due rest. `worldTimeDueStep` never takes an iterative step, so the
 * two scans never take one run.
 */
import { RUN_JOURNAL_KEYS } from '../runJournalReconstruction.js';
import { getRunLifecycleContract } from '../runLifecycleState.js';

import {
  ITERATIVE_REST_REFUSALS,
  ITERATIVE_RUN_REFUSALS,
  refusalReply,
} from './iterativeRefusals.js';
import { pendingRestOf } from './iterativeStepState.js';

/**
 * The refusals a later trigger requests again: time and authority-level ones say nothing about the
 * run, and a resting run's revision never moves. Any other, a run-level refusal, holds the run
 * until its revision moves.
 */
export const TRANSIENT_REST_REFUSALS = Object.freeze(
  new Set([
    ITERATIVE_RUN_REFUSALS.staleRun,
    'claim-held',
    'queue-timeout',
    'active-gm-required',
    'recovery-pending',
    'authority-unavailable',
    ITERATIVE_REST_REFUSALS.notDue,
    'recovery-required',
    'ledger-missing',
    'ledger-ambiguous',
    'claim-release-failed',
    'claim-mismatch',
    'secure-random-unavailable',
    'reconstruction-failed',
    'reconstruction-unavailable',
  ])
);

/** The run's pending rest when the scan would settle it at `worldTime`, else `null`. */
export function dueRest(run, worldTime) {
  if (getRunLifecycleContract(run) !== 'current' || run.pauseState) return null;
  if (RUN_JOURNAL_KEYS.some((key) => run[key] && run[key].status !== 'committed')) return null;
  const pending = pendingRestOf(run);
  return pending && Number(worldTime) >= pending.readyAt ? pending : null;
}

/**
 * The scan, keeping the runs it has requested across triggers. `isActiveGM()` is read before each
 * request. The returned `processIterativeRests({ actors, runManager, worldTime? })` answers each
 * request's `{ runId, result }`.
 */
export function createIterativeRestScan({ requestSettleRest, isActiveGM }) {
  const inFlight = new Set();
  const held = new Map();

  async function request(actor, run) {
    inFlight.add(run.id);
    let result;
    try {
      result = await requestSettleRest({ actor, runId: run.id, expectedRevision: run.runRevision });
    } catch (error) {
      result = refusalReply(ITERATIVE_RUN_REFUSALS.operationFailed, {
        message: error?.message ?? null,
      });
    } finally {
      inFlight.delete(run.id);
    }
    const holds = result?.success !== true && !TRANSIENT_REST_REFUSALS.has(result?.reason);
    if (holds) held.set(run.id, run.runRevision);
    else held.delete(run.id);
    return { runId: run.id, result };
  }

  /** The run as it stands now when it is due and neither in flight nor held, else `null`. */
  function takeable(runManager, actor, runId, now) {
    if (inFlight.has(runId)) return null;
    runManager.invalidateCache?.(actor?.id);
    const run = runManager.getActiveRun?.(actor, runId) ?? null;
    if (!run) held.delete(runId);
    if (!run || !dueRest(run, now) || held.get(runId) === run.runRevision) return null;
    return run;
  }

  return async function processIterativeRests({ actors, runManager, worldTime } = {}) {
    if (!isActiveGM()) return [];
    const now = worldTime ?? runManager?._nowWorldTime?.();
    const requests = [];
    for (const actor of actors ?? []) {
      runManager?.invalidateCache?.(actor?.id);
      const runs = runManager?.getActiveRuns?.(actor) ?? [];
      const runIds = runs.filter((run) => dueRest(run, now)).map((run) => run.id);
      for (const runId of runIds) {
        // Read for each request: the active GM can change while an earlier one settles.
        if (!isActiveGM()) return requests;
        const run = takeable(runManager, actor, runId, now);
        if (run) requests.push(await request(actor, run));
      }
    }
    return requests;
  };
}
