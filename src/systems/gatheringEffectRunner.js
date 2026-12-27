import { cloneJson } from '../utils/scalars.js';

import { createJournalEffectSequence } from './journalEffectSequence.js';
import { isDefiniteEffectRefusal } from './runHistoryEvidence.js';

/** One effect definition; `planned` is copied, so the journal never shares the caller's object. */
export function versionedEffect(effectId, kind, planned, apply, noop = null) {
  return { effectId, kind, planned: cloneJson(planned) ?? null, apply, ...(noop && { noop }) };
}

/** What a failed effect keeps of the writes it confirmed: their count alone when `countReceipts`. */
function retainedReceipts(definition, error) {
  const count = Array.isArray(error.receipts) ? error.receipts.length : 0;
  if (count === 0) return null;
  return definition.countReceipts ? { count } : error.receipts;
}

/** Marks the run `recoveryRequired` through `write`, when that write can land. */
async function writeRecoveryRequired(write) {
  try {
    await write([{ type: 'recoveryRequired' }]);
  } catch {
    // The persisted applying phase already prevents replay if recovery persistence fails.
  }
}

/** An effect as a failure names it: on an opaque blind run, whose journal names no effect to the
 * player, not at all. */
function gatheringEffectName(state, effectId) {
  return state.run?.checkResult?.blind === true
    ? 'Gathering effect'
    : `Gathering effect "${effectId}"`;
}

/** Persist `effectId` applying; a write that fails leaves the run flagged for the GM, since an
 * effect never begun is neither replayed nor recovered. */
async function beginOrFlag(effectId, { sequence, markRecovery, fail }) {
  try {
    await sequence.begin(effectId);
  } catch (error) {
    if (error?.code === 'RECOVERY_REQUIRED') throw error;
    await markRecovery();
    throw fail(effectId, 'could not begin', error);
  }
}

/** Clears the run whose first effect provably wrote nothing, trying twice; false if it cannot. */
async function abandon({ runManager, actor, state, operationId }) {
  const expected = { expectedRevision: state.run.runRevision, executionOperationId: operationId };
  const clear = () => runManager.clearActiveRun(actor, state.run.id, expected);
  try {
    return Boolean((await clear().catch(() => null)) ?? (await clear()));
  } catch {
    return false;
  }
}

/**
 * Drives a versioned gathering operation's effects through one journal write per boundary rather
 * than two per effect (see {@link createJournalEffectSequence}). `state.run` always holds the run
 * as last persisted, and each write's expected revision is read from it.
 *
 * An effect definition is `{ effectId, apply, noop?, abandon?, countReceipts? }`. `noop()` is
 * evaluated when the sequence reaches the effect and answers the exact receipt its seam would return, or `undefined`
 * when the seam must run; a no-op effect is recorded in the next write and its seam is never
 * invoked. `abandon`, on a first effect only, clears the run when its seam answers a Definite
 * Effect Refusal, or leaves it `recoveryRequired` when it will not clear, and rethrows the refusal
 * marked `abandoned`. `countReceipts` keeps a failure's confirmed writes as their count alone.
 * The first effect is never a no-op candidate: the plan write already carries its `applying`.
 * @param {object} deps
 * @param {object} deps.runManager Supplies `updateExecutionJournal` and `retainUncertainReceipt`.
 * @param {object} deps.actor
 * @param {{run: object}} deps.state
 * @param {string} deps.operationId
 * @param {(message: string, code: string, cause?: Error) => Error} deps.lifecycleError
 * @param {(run: object) => void} [deps.onFlush] Called after each successful journal write.
 */
export function createGatheringEffectRunner({
  runManager,
  actor,
  state,
  operationId,
  lifecycleError,
  onFlush,
}) {
  const fail = (effectId, what, cause) =>
    lifecycleError(`${gatheringEffectName(state, effectId)} ${what}`, 'RECOVERY_REQUIRED', cause);
  const write = async (transitions) => {
    state.run = await runManager.updateExecutionJournal(
      actor,
      state.run.id,
      transitions.length === 1 ? transitions[0] : transitions,
      { expectedRevision: state.run.runRevision, executionOperationId: operationId }
    );
    return state.run;
  };
  const sequence = createJournalEffectSequence({
    persist: write,
    onFlush,
    recoveryError: (effectId, cause) => fail(effectId, 'receipt could not be persisted', cause),
  });

  const markRecovery = () => writeRecoveryRequired(write);

  async function invoke(definition) {
    try {
      return (await definition.apply()) ?? null;
    } catch (error) {
      if (definition.abandon && isDefiniteEffectRefusal(error)) {
        // Nothing was spent: a run that will not clear is left for the GM, and the refusal stands.
        if (!(await abandon({ runManager, actor, state, operationId }))) await markRecovery();
        throw Object.assign(error, { abandoned: true });
      }
      const receipts = retainedReceipts(definition, error);
      if (receipts && state.run.checkResult?.blind !== true) {
        state.run = await runManager.retainUncertainReceipt(
          actor,
          state.run.id,
          definition.effectId,
          receipts,
          { executionOperationId: operationId }
        );
      }
      await markRecovery();
      throw fail(definition.effectId, 'requires recovery', error);
    }
  }

  async function evaluateNoop(definition) {
    try {
      return definition.noop?.();
    } catch (error) {
      throw await sequence.salvage(error);
    }
  }

  return {
    sequence,
    markRecovery,
    // `begin` persists a step with no seam of its own; `commit` may take a throwing outcome function.
    begin: (effectId) => sequence.begin(effectId),
    /** Apply each definition in order; `begun`: the plan write already marked the first `applying`. */
    async apply(definitions, { begun = false } = {}) {
      for (const [index, definition] of definitions.entries()) {
        const carried = begun && index === 0;
        const receipt = carried ? undefined : await evaluateNoop(definition);
        if (receipt !== undefined) {
          sequence.recordNoop(definition.effectId, receipt);
          continue;
        }
        if (!carried) await beginOrFlag(definition.effectId, { sequence, markRecovery, fail });
        sequence.applied(definition.effectId, await invoke(definition));
      }
    },
    async commit(outcome) {
      let value = outcome;
      if (typeof outcome === 'function') {
        try {
          value = outcome();
        } catch (error) {
          throw await sequence.salvage(error);
        }
      }
      return sequence.commit(value);
    },
  };
}
