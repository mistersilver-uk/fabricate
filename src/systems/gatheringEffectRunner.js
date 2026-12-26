import { cloneJson } from '../utils/scalars.js';

import { createJournalEffectSequence } from './journalEffectSequence.js';
import { isDefiniteEffectRefusal } from './runHistoryEvidence.js';

/** One effect definition; `planned` is copied, so the journal never shares the caller's object. */
export function versionedEffect(effectId, kind, planned, apply, noop = null) {
  return { effectId, kind, planned: cloneJson(planned) ?? null, apply, ...(noop && { noop }) };
}

/** Marks the run `recoveryRequired` through `write`, when that write can land. */
async function writeRecoveryRequired(write) {
  try {
    await write([{ type: 'recoveryRequired' }]);
  } catch {
    // The persisted applying phase already prevents replay if recovery persistence fails.
  }
}

/** Clears the run whose first effect provably wrote nothing; false when it could not. */
async function abandon({ runManager, actor, state, operationId }) {
  const expected = { expectedRevision: state.run.runRevision, executionOperationId: operationId };
  try {
    return Boolean(await runManager.clearActiveRun(actor, state.run.id, expected));
  } catch {
    return false;
  }
}

/**
 * Drives a versioned gathering operation's effects through one journal write per boundary rather
 * than two per effect (see {@link createJournalEffectSequence}). `state.run` always holds the run
 * as last persisted, and each write's expected revision is read from it.
 *
 * An effect definition is `{ effectId, apply, noop?, abandon? }`. `noop()` is evaluated when the
 * sequence reaches the effect and answers the exact receipt its seam would return, or `undefined`
 * when the seam must run; a no-op effect is recorded in the next write and its seam is never
 * invoked. `abandon`, on a first effect only, clears the run when its seam answers a Definite
 * Effect Refusal, and rethrows the refusal marked `abandoned`.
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
    recoveryError: (effectId, cause) =>
      lifecycleError(
        `Gathering effect "${effectId}" receipt could not be persisted`,
        'RECOVERY_REQUIRED',
        cause
      ),
  });

  const markRecovery = () => writeRecoveryRequired(write);

  async function invoke(definition) {
    try {
      return (await definition.apply()) ?? null;
    } catch (error) {
      if (
        definition.abandon &&
        isDefiniteEffectRefusal(error) &&
        (await abandon({ runManager, actor, state, operationId }))
      ) {
        throw Object.assign(error, { abandoned: true });
      }
      if (error.receipts?.length > 0 && state.run.checkResult?.blind !== true) {
        state.run = await runManager.retainUncertainReceipt(
          actor,
          state.run.id,
          definition.effectId,
          error.receipts,
          { executionOperationId: operationId }
        );
      }
      await markRecovery();
      throw lifecycleError(
        `Gathering effect "${definition.effectId}" requires recovery`,
        'RECOVERY_REQUIRED',
        error
      );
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
        if (!carried) await sequence.begin(definition.effectId);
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
