/**
 * The internal companion effect executor. Bootstrap wires it into the companion operation
 * authority, which invokes it only for a record the elected GM accepted under the held claim.
 *
 * It walks the stored record's effects in plan order under the held run claim. Per subwrite it
 * checks the claim, persists `applying` with the intent, checks the claim again, writes once,
 * and persists what the write proved. It never throws for an uncertain write, a lost claim or a
 * store answer other than `updated`: it returns a summary, so the run authority releases a claim
 * the stored evidence already guards. Once its intent is stored, a write's settlement is recorded
 * only while the server shows the claim page as this run's, whatever the election says. A lost
 * claim after a recorded intent, an intent hook that threw, an intent that may have been stored,
 * and a settlement not recorded once the intent was stored ask for recovery. A review-required
 * effect resumes only for a due macro replay (`hasReplayableCompanionMacro`). A consumer effect
 * with no handler registered here stops the walk with nothing written, as `awaitingHandler`.
 */
import { canonicalJson } from '../utils/canonicalJson.js';

import {
  createConsumerEffectRegistry,
  unregisteredConsumerEffects,
} from './companionConsumerEffects.js';
import { createCompanionEffectKinds } from './companionEffectKinds.js';
import { effectFailureOf, thrownText } from './companionEffectSupport.js';
import { createCompanionOperationInspection } from './companionOperationInspection.js';
import { hasReplayableCompanionMacro } from './companionOperationRecord.js';
import { createCompanionOperationStore } from './companionOperationStore.js';

const SETTLED_CHANGE = Object.freeze({
  applied: (result) => ({ type: 'applied', receipt: result.receipt }),
  knownFailure: (result) => ({ type: 'knownFailure', failure: result.failure }),
  uncertain: (result) => ({ type: 'uncertain', failure: result.failure }),
});

function summary(status, reason, where, recoveryRequired) {
  return {
    status,
    reason,
    effectId: where.effectId ?? null,
    subwriteId: where.subwriteId ?? null,
    recoveryRequired,
  };
}

function stopped(reason, where) {
  return summary('stopped', reason, where, false);
}

function effectIndex(record, effectId) {
  return record.plan.effects.findIndex((effect) => effect.effectId === effectId);
}

function effectState(record, effectId) {
  return record.effectStates[effectIndex(record, effectId)];
}

function subwriteOf(record, effectId, subwriteId) {
  const { evidence } = effectState(record, effectId);
  if (evidence === null) return { phase: 'pending', replays: [] };
  return evidence.subwrites.find((subwrite) => subwrite.subwriteId === subwriteId) ?? null;
}

function subwritePhase(record, effectId, subwriteId) {
  return subwriteOf(record, effectId, subwriteId)?.phase ?? null;
}

function awaitsDecision(record, effect) {
  const pending = new Set(
    record.decisionStates.filter(({ state }) => state === 'pending').map((slot) => slot.decisionId)
  );
  return effect.requiresDecisionIds.some((decisionId) => pending.has(decisionId));
}

/** One run over one stored record; `record` always holds the last stored revision. */
class EffectRun {
  constructor({ store, heldClaim, kinds, record }) {
    this.store = store;
    this.heldClaim = heldClaim;
    this.kinds = kinds;
    this.record = record;
  }

  async claimHeld() {
    return (await this.heldClaim.claimStillHeld()) === true;
  }

  /** The claim page alone, for recording a write already sent: the election may have moved. */
  async claimPageHeld() {
    return (await this.heldClaim.claimPageStillHeld()) === true;
  }

  /** Persist one change, adding the skeleton while the effect is still pending. */
  async persist(where, change, skeleton = null) {
    const pending = effectState(this.record, where.effectId).phase === 'pending';
    const answer = await this.store.transitionEffect(this.record.operationId, {
      effectId: where.effectId,
      subwriteId: where.subwriteId ?? null,
      expectedRevision: this.record.revision,
      change: pending && skeleton ? { ...change, skeleton } : change,
    });
    if (answer.status === 'updated') this.record = answer.record;
    return answer;
  }

  /** A record-only change, made under a proven claim. */
  async persistClaimed(where, change) {
    if (!(await this.claimHeld())) return stopped('claimLost', where);
    const answer = await this.persist(where, change);
    return answer.status === 'updated' ? null : stopped(answer.status, where);
  }

  async walk() {
    if (this.record.outcome !== null) return stopped('terminal', {});
    for (const effect of this.record.plan.effects) {
      const where = { effectId: effect.effectId };
      const { phase, evidence } = effectState(this.record, effect.effectId);
      if (phase === 'applied' || phase === 'waived') continue;
      if (phase === 'pending' && awaitsDecision(this.record, effect)) {
        return stopped('awaitingDecision', where);
      }
      const resumable =
        (phase === 'applying' &&
          evidence !== null &&
          evidence.subwrites.every((subwrite) => subwrite.phase !== 'applying')) ||
        (phase === 'reviewRequired' && hasReplayableCompanionMacro(this.record));
      if (phase !== 'pending' && !resumable) return stopped('effectNotApplied', where);
      const stop = await this.runEffect(effect);
      if (stop) return stop;
      if (effectState(this.record, effect.effectId).phase !== 'applied') {
        return stopped('effectNotApplied', where);
      }
    }
    return this.complete();
  }

  async complete() {
    if (this.record.effectStates.some(({ phase }) => phase !== 'applied' && phase !== 'waived')) {
      return stopped('effectNotApplied', {});
    }
    if (!(await this.claimHeld())) return stopped('claimLost', {});
    const answer = await this.store.complete(this.record.operationId, {
      expectedRevision: this.record.revision,
    });
    if (answer.status !== 'updated') return stopped(answer.status, {});
    this.record = answer.record;
    return summary('completed', null, {}, false);
  }

  async runEffect(effect) {
    const where = { effectId: effect.effectId };
    const { phase, evidence } = effectState(this.record, effect.effectId);
    const planned = await planEffect(this.kinds, effect, evidence);
    // A consumer effect whose handler is not registered here waits, with nothing written.
    if (planned.awaitingHandler === true) return stopped('awaitingHandler', where);
    if (planned.threw && evidence !== null) return stopped('planThrew', where);
    if (planned.failure && evidence === null) {
      return (
        (await this.persistClaimed(where, { type: 'effectFailure', failure: planned.failure })) ??
        stopped('effectFailed', where)
      );
    }
    const drift = planned.failure ?? planDrift(planned, evidence);
    if (drift && phase === 'reviewRequired') return stopped(drift.reason, where);
    if (drift) return this.failPending(where, evidence, drift);
    const skeleton = {
      replayClass: planned.replayClass,
      subwrites: planned.units.map(({ subwriteId, target }) => ({ subwriteId, target })),
    };
    const due =
      phase === 'reviewRequired'
        ? evidence.subwrites.find((subwrite) => subwrite.phase === 'uncertain')
        : null;
    for (const unit of planned.units) {
      const replayed = unit.subwriteId === due?.subwriteId ? due : null;
      if (!replayed && subwritePhase(this.record, effect.effectId, unit.subwriteId) !== 'pending') {
        continue;
      }
      const subwriteWhere = { ...where, subwriteId: unit.subwriteId };
      const stop = await this.runSubwrite(subwriteWhere, unit, skeleton, replayed);
      if (stop) return stop;
    }
    return null;
  }

  /** A resumed effect that no longer plans settles its pending subwrites as known failures. */
  async failPending(where, evidence, failure) {
    for (const { subwriteId, phase } of evidence.subwrites) {
      if (phase !== 'pending') continue;
      const change = { type: 'knownFailure', failure };
      const stop = await this.persistClaimed({ ...where, subwriteId }, change);
      if (stop) return stop;
    }
    return stopped('effectNotApplied', where);
  }

  /**
   * The kind's `beforeWrite`: persist `applying`, or `replay` when `replayed` names the stored
   * uncertain subwrite and the fresh intent equals its own, then check the claim again.
   */
  intentHook(where, skeleton, replayed, outcome) {
    const before = subwriteOf(this.record, where.effectId, where.subwriteId);
    return async (intent) => {
      if (replayed && canonicalJson(intent) !== canonicalJson(replayed.intent)) {
        outcome.stop = stopped('replayIntentChanged', where);
        return false;
      }
      const change = { type: replayed ? 'replay' : 'applying', intent };
      const answer = await this.persist(where, change, skeleton);
      if (answer.status !== 'updated') {
        outcome.stop = await this.unstoredIntentStop(where, answer.status, before);
        return false;
      }
      outcome.intentStored = true;
      outcome.replayStored = replayed !== null;
      if (!(await this.claimHeld())) {
        outcome.stop = summary('stopped', 'claimLost', where, true);
        return false;
      }
      return true;
    };
  }

  async runSubwrite(where, unit, skeleton, replayed = null) {
    if (!(await this.claimHeld())) return stopped('claimLost', where);
    const outcome = { stop: null, intentStored: false, replayStored: false };
    const beforeWrite = this.intentHook(where, skeleton, replayed, outcome);
    const marker = { operationId: this.record.operationId, ...where };
    // The kind checks the claim between its own batches; the executor adds no check inside it.
    const claimHeld = () => this.claimHeld();
    const written = await unit.write({ marker, beforeWrite, claimHeld });
    if (replayed && !outcome.replayStored && written?.status === 'knownFailure') {
      return stopped('replayRefused', where);
    }
    const result = replayedResult(written, outcome.replayStored);
    const toChange = Object.hasOwn(SETTLED_CHANGE, result?.status)
      ? SETTLED_CHANGE[result.status]
      : null;
    if (!toChange) return unsettledStop(result, outcome.stop, where);
    if (outcome.intentStored && !(await this.claimPageHeld())) {
      return summary('stopped', 'claimLost', where, true);
    }
    const answer = await this.persist(where, toChange(result), skeleton);
    const intentStored =
      subwritePhase(this.record, where.effectId, where.subwriteId) === 'applying';
    return settledStop(result, answer, where, intentStored);
  }

  /**
   * The stop for an intent the store did not answer `updated`. An `unavailable` answer may still
   * have been stored, so it asks for recovery unless a reread shows the subwrite as it was
   * `before` the attempt: the same phase and the same `replays`.
   */
  async unstoredIntentStop(where, status, before) {
    if (status !== 'unavailable') return stopped(status, where);
    const reread = await this.store.read(this.record.operationId);
    const now =
      reread.status === 'found'
        ? subwriteOf(reread.record, where.effectId, where.subwriteId)
        : null;
    const unchanged =
      now?.phase === before.phase && canonicalJson(now.replays) === canonicalJson(before.replays);
    return summary('stopped', status, where, !unchanged);
  }
}

/** A known failure answered once a replay is stored settles uncertain: the macro may have paid. */
function replayedResult(result, replayStored) {
  return replayStored && result?.status === 'knownFailure'
    ? { ...result, status: 'uncertain' }
    : result;
}

/** A write that settled nothing: an intent hook that threw leaves `applying` unknown. */
function unsettledStop(result, stop, where) {
  if (result?.beforeWriteThrew === true) return summary('stopped', 'beforeWriteThrew', where, true);
  return stop ?? stopped('notAttempted', where);
}

/**
 * The stop after a settlement was persisted, or `null` to go on. A lost claim asks for recovery
 * whatever the store answered, and so does a settlement it did not record once the intent was
 * stored; a refusal made before the intent may run again.
 */
function settledStop(result, answer, where, intentStored) {
  if (result.claimLost === true) return summary('stopped', 'claimLost', where, true);
  if (answer.status !== 'updated') {
    return summary('stopped', 'receiptUnrecorded', where, intentStored);
  }
  return result.status === 'uncertain' ? stopped('uncertain', where) : null;
}

/**
 * The effect's fresh plan, or `{ failure }`. A world seam that throws while planning is
 * `planThrew` with `threw: true`, so a resumed effect can stop without settling anything.
 */
async function planEffect(kinds, effect, evidence, options = {}) {
  if (!Object.hasOwn(kinds, effect.kind)) {
    return { failure: effectFailureOf('unknownKind', effect.kind) };
  }
  try {
    return await kinds[effect.kind].plan(effect.payload, evidence, options);
  } catch (error) {
    return { failure: effectFailureOf('planThrew', thrownText(error)), threw: true };
  }
}

/** JSON targets compared whole: object key order is ignored and array order is kept. */
function sameTarget(left, right) {
  return canonicalJson(left) === canonicalJson(right);
}

/** The failure a resumed effect's evidence and its fresh plan disagree by, or `null`. */
function planDrift(planned, evidence) {
  if (evidence === null) return null;
  if (planned.replayClass !== evidence.replayClass) {
    return effectFailureOf('planChanged', 'replayClass');
  }
  const { units } = planned;
  const sameIds =
    units.length === evidence.subwrites.length &&
    evidence.subwrites.every(({ subwriteId }, index) => units[index].subwriteId === subwriteId);
  if (!sameIds) return effectFailureOf('planChanged', 'subwrites');
  const sameTargets = evidence.subwrites.every(({ target }, index) =>
    sameTarget(target, units[index].target)
  );
  return sameTargets ? null : effectFailureOf('planChanged', 'target');
}

function storeFor(createStore, heldClaim, clock) {
  try {
    return createStore({
      ledger: heldClaim.ledger,
      readAuthoritativeLedger: heldClaim.readAuthoritativeLedger,
      clock,
    });
  } catch {
    return null;
  }
}

/**
 * Create the executor, `async ({ record, heldClaim }) => summary`, where the summary is
 * `{ status: 'completed'|'stopped', reason, effectId, subwriteId, recoveryRequired }`.
 * `executor.probe({ record, effectId, subwriteId })` answers `applied` with a receipt,
 * `uncertain`, or `awaitingHandler` while a consumer effect's handler is missing here; a recovery
 * pass calls it. `executor.inspect` is the
 * stored-intent inspection (`companionOperationInspection.js`). `executor.unregistered(record)`
 * names the record's consumer effects whose handler `seams.consumerHandlers` does not hold.
 */
export function createCompanionOperationEffectExecutor(seams = {}) {
  const { createStore = createCompanionOperationStore, clock = Date.now } = seams;
  const consumerHandlers = seams.consumerHandlers ?? createConsumerEffectRegistry();
  const kinds = createCompanionEffectKinds({ ...seams, consumerHandlers });

  async function execute({ record, heldClaim }) {
    const store = storeFor(createStore, heldClaim, clock);
    if (!store) return stopped('storeUnavailable', {});
    return new EffectRun({ store, heldClaim, kinds, record }).walk();
  }

  async function probe({ record, effectId, subwriteId }) {
    const uncertain = { status: 'uncertain', receipt: null };
    const effect = record.plan.effects.find((entry) => entry.effectId === effectId);
    const subwrite = effectState(record, effectId)?.evidence?.subwrites.find(
      (entry) => entry.subwriteId === subwriteId
    );
    if (!effect || !subwrite?.intent) return uncertain;
    const planned = await planEffect(kinds, effect, null, { probing: true });
    if (planned.awaitingHandler === true) return { status: 'awaitingHandler', receipt: null };
    const unit = planned.units?.find((entry) => entry.subwriteId === subwriteId);
    if (!unit) return uncertain;
    const marker = { operationId: record.operationId, effectId, subwriteId };
    try {
      return await unit.probe(subwrite, marker);
    } catch {
      return uncertain;
    }
  }

  execute.probe = probe;
  execute.inspect = createCompanionOperationInspection({ ...seams, consumerHandlers });
  execute.unregistered = (record) => unregisteredConsumerEffects(record, consumerHandlers);
  return Object.freeze(execute);
}
