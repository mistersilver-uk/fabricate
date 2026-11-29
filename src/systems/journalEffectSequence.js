import { RunExecutionJournalError } from './runExecutionJournal.js';

let writeProgressSink = null;

/**
 * Install this client's one listener told each run a journal write landed on, so the GM's
 * liveness acknowledgement can follow run writes as well as ledger writes; `null` removes it.
 * @param {((run: object) => void)|null} sink
 */
export function setJournalWriteProgressSink(sink) {
  writeProgressSink = typeof sink === 'function' ? sink : null;
}

/**
 * A cursor over one execution journal's effects that writes each transition no earlier than it
 * must. The journal invariant it keeps: before an effect's seam runs that effect is persisted
 * `applying` and every earlier effect `applied` with its receipt. The write that plans the journal
 * may already carry the first effect's `applying`, so the caller starts with `applied`, not
 * `begin`. An effect's receipt is queued and rides with the next write (the next effect's
 * `applying`, or the commit), because no world write sits between them.
 *
 * `persist(transitions)` writes an ordered batch as one journal write and resolves the run. A
 * write that carries a queued receipt and rejects leaves that receipt unpersisted, so the sequence
 * persists the receipt alone before the caller sees the failure; only when that also fails is the
 * journal marked `recoveryRequired`.
 * @param {object} deps
 * @param {(transitions: object[]) => Promise<*>} deps.persist
 * @param {(run: *) => void} [deps.onFlush] Called after each successful write; its failure is ignored.
 * @param {(effectId: string, cause: Error) => Error} [deps.recoveryError] Builds the failure raised
 *   when a queued receipt could not be persisted at all.
 * @returns {{begin: Function, applied: Function, recordNoop: Function,
 *   commit: Function, pending: Function, salvage: Function}}
 */
export function createJournalEffectSequence({
  persist,
  onFlush = () => {},
  recoveryError = defaultRecoveryError,
} = {}) {
  let queue = [];
  let queuedEffectId = null;
  let queuedReceipt;

  const notify = (run) => {
    try {
      onFlush(run);
    } catch {
      // A throwing flush listener must not silence the progress sink.
    }
    try {
      writeProgressSink?.(run);
    } catch {
      // Liveness reporting must never fail a write that already landed.
    }
  };

  const clearQueue = () => {
    queue = [];
    queuedEffectId = null;
    queuedReceipt = undefined;
  };

  async function write(transitions) {
    let run;
    try {
      run = await persist([...queue, ...transitions]);
    } catch (error) {
      throw await salvage(error);
    }
    clearQueue();
    notify(run);
    return run;
  }

  /**
   * Persist the queued receipts alone after a failed write or outcome, resolving the error the
   * caller should raise: the original when the receipts landed, else a recovery error.
   */
  async function salvage(error) {
    if (queue.length === 0) return error;
    const effectId = queuedEffectId;
    try {
      const run = await persist(queue);
      clearQueue();
      notify(run);
      return error;
    } catch {
      clearQueue();
      try {
        await persist([{ type: 'recoveryRequired' }]);
      } catch {
        // The persisted applying phase already prevents replay if recovery persistence fails.
      }
      return recoveryError(effectId, error);
    }
  }

  const queueApplied = (effectId, receipt) => {
    queue.push({ type: 'effectApplied', effectId, receipt });
    queuedEffectId = effectId;
    queuedReceipt = receipt;
  };

  return {
    /** Persist `[queued receipts, effectApplying(effectId)]` as one write. */
    begin: (effectId) => write([{ type: 'effectApplying', effectId }]),
    /** Queue an effect's receipt for the next write. */
    applied: queueApplied,
    /** Record a no-op effect `applying` then `applied` in the next write, without its seam. */
    recordNoop(effectId, receipt) {
      queue.push({ type: 'effectApplying', effectId });
      queueApplied(effectId, receipt);
    },
    /** Persist `[queued receipts, commit(outcome)]` as one write. */
    commit: (outcome) => write([{ type: 'commit', outcome }]),
    /** The latest queued receipt not yet persisted, or null. */
    pending: () =>
      queuedEffectId === null ? null : { effectId: queuedEffectId, receipt: queuedReceipt },
    salvage,
  };
}

function defaultRecoveryError(effectId, cause) {
  const error = new RunExecutionJournalError(
    `Effect "${effectId}" receipt could not be persisted`,
    'RECOVERY_REQUIRED'
  );
  error.cause = cause;
  return error;
}
