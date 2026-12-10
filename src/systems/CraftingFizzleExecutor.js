import { cloneJson } from '../utils/scalars.js';

import { CraftingLifecycleExecutionError } from './CraftingLifecycleExecutor.js';
import { createJournalEffectSequence } from './journalEffectSequence.js';
import { getCommittedExecutionOutcome, observeExecutionJournal } from './runExecutionJournal.js';

/**
 * Recipe-less alchemy fizzles are planned into history before dead-end or consumption effects.
 * Applied receipts may resume as a prefix; an applying effect requires recovery, never replay.
 */
export class CraftingFizzleExecutor {
  constructor({ runManager, consumeExecutionGrant }) {
    this.runManager = runManager;
    this.consumeExecutionGrant = consumeExecutionGrant;
  }

  async execute({
    actor,
    requestId,
    executionGrant,
    details,
    effects,
    outcome,
    validateTrusted = null,
  }) {
    const trusted = await this._consumeGrant(actor, requestId, executionGrant);
    this.runManager.invalidateCache?.(actor?.id);
    const existing = this.runManager
      .getRunHistory(actor)
      .find(
        (run) =>
          run?.isFizzle === true &&
          run?.executionJournal?.requestId === String(requestId ?? '').trim()
      );
    if (existing) {
      const committed = getCommittedExecutionOutcome(existing.executionJournal, requestId);
      if (committed) return { run: existing, outcome: committed };
    } else {
      await validateTrusted?.(trusted);
    }
    const resolvedEffects = typeof effects === 'function' ? await effects({ trusted }) : effects;
    const normalized = normalizeEffects(resolvedEffects);
    // A fresh plan carries its first effect's `applying`; nothing fallible sits between them.
    const beginFirstEffect = !existing;
    const run = await this.runManager.planVersionedFizzle(actor, {
      ...details,
      operationId: trusted.operationId,
      requestId,
      beginFirstEffect,
      effects: normalized.map(({ effectId, kind, planned }) => ({ effectId, kind, planned })),
    });
    const committed = getCommittedExecutionOutcome(run.executionJournal, requestId);
    if (committed) return { run, outcome: committed };
    const observed = observeExecutionJournal(run.executionJournal);
    if (observed.operationId !== trusted.operationId) {
      throw executionError(
        'The fizzle operation does not own this history record',
        'OPERATION_MISMATCH'
      );
    }
    const carried = beginFirstEffect && isFreshlyBegun(observed);
    if (
      observed.status === 'recoveryRequired' ||
      (!carried && observed.effects.some((effect) => effect.phase === 'applying'))
    ) {
      await this._recover(actor, run);
      throw executionError('The alchemy fizzle requires recovery', 'RECOVERY_REQUIRED');
    }

    const receipts = Object.fromEntries(
      observed.effects
        .filter((effect) => effect.phase === 'applied')
        .map((effect) => [effect.effectId, effect.receipt])
    );
    return this._runEffects({ actor, run, trusted, normalized, receipts, outcome, carried });
  }

  /** Apply the effects not yet applied, each receipt riding with the next write. */
  async _runEffects({ actor, run: planned, trusted, normalized, receipts, outcome, carried }) {
    let run = planned;
    let rereadBeforeWrite = false;
    const sequence = createJournalEffectSequence({
      persist: async (transitions) => {
        if (rereadBeforeWrite) run = this._current(actor, run.id);
        rereadBeforeWrite = false;
        try {
          run = await this._transition(
            actor,
            run,
            transitions.length === 1 ? transitions[0] : transitions
          );
        } catch (error) {
          // A rejected write may have raced the stored run, so the salvage writes re-read it.
          rereadBeforeWrite = true;
          throw error;
        }
        return run;
      },
      recoveryError: (effectId, cause) =>
        new CraftingLifecycleExecutionError(
          `Alchemy fizzle effect "${effectId}" receipt could not be persisted`,
          'RECOVERY_REQUIRED',
          cause
        ),
    });
    let first = carried;
    for (const effect of normalized) {
      const persisted = observeExecutionJournal(run.executionJournal).effects.find(
        (entry) => entry.effectId === effect.effectId
      );
      if (persisted?.phase === 'applied') continue;
      if (first) first = false;
      else await sequence.begin(effect.effectId);
      let receipt;
      try {
        receipt = await effect.apply({ actor, trusted, receipts: { ...receipts } });
      } catch (error) {
        await this._recover(actor, run);
        throw new CraftingLifecycleExecutionError(
          `Alchemy fizzle effect "${effect.effectId}" requires recovery`,
          'RECOVERY_REQUIRED',
          error
        );
      }
      receipts[effect.effectId] = receipt ?? null;
      rereadBeforeWrite = true;
      sequence.applied(effect.effectId, receipts[effect.effectId]);
    }
    let result;
    try {
      result = typeof outcome === 'function' ? await outcome({ receipts }) : outcome;
    } catch (error) {
      throw await sequence.salvage(error);
    }
    await sequence.commit(result);
    return { run, outcome: result };
  }

  async _consumeGrant(actor, requestId, executionGrant) {
    if (typeof this.consumeExecutionGrant !== 'function') {
      throw executionError('Versioned crafting authority is unavailable', 'AUTHORITY_UNAVAILABLE');
    }
    const trusted = await this.consumeExecutionGrant(executionGrant, {
      operation: 'executeAlchemyFizzle',
      actor,
      runId: null,
      expectedRevision: null,
      requestId,
    });
    const operationId = String(trusted?.operationId ?? '').trim();
    if (!operationId) {
      throw executionError('Versioned crafting authority is unavailable', 'AUTHORITY_UNAVAILABLE');
    }
    return { ...trusted, operationId };
  }

  _current(actor, runId) {
    this.runManager.invalidateCache?.(actor?.id);
    const run = this.runManager.getRun?.(actor, runId) ?? null;
    if (!run) throw executionError('The fizzle history record disappeared', 'RUN_NOT_FOUND');
    return run;
  }

  _transition(actor, run, transition) {
    return this.runManager.updateExecutionJournal(actor, run.id, transition, {
      expectedRevision: run.runRevision,
    });
  }

  async _recover(actor, run) {
    try {
      const current = this._current(actor, run.id);
      await this._transition(actor, current, { type: 'recoveryRequired' });
    } catch {
      // The persisted applying phase still proves ambiguity when recovery persistence fails.
    }
  }
}

/** Whether only the first effect is `applying`, as a plan written with its first marker leaves it. */
function isFreshlyBegun(observed) {
  const [first, ...rest] = observed.effects;
  return first?.phase === 'applying' && rest.every((effect) => effect.phase === 'planned');
}

function normalizeEffects(effects) {
  const normalized = (effects || []).map((effect) => ({
    effectId: requiredString(effect?.effectId, 'effectId'),
    kind: requiredString(effect?.kind, 'kind'),
    planned: cloneJson(effect?.planned) ?? null,
    apply:
      typeof effect?.apply === 'function'
        ? effect.apply
        : () => {
            throw executionError('A fizzle effect has no implementation', 'INVALID_OPERATION');
          },
  }));
  if (new Set(normalized.map((effect) => effect.effectId)).size !== normalized.length) {
    throw executionError('Fizzle effect ids must be unique', 'INVALID_OPERATION');
  }
  return normalized;
}

function requiredString(value, label) {
  const normalized = String(value ?? '').trim();
  if (!normalized)
    throw executionError(`Fizzle operation ${label} is required`, 'INVALID_OPERATION');
  return normalized;
}

function executionError(message, code) {
  return new CraftingLifecycleExecutionError(message, code);
}
