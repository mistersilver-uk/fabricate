/**
 * The internal companion effect executor. Bootstrap wires it into the companion operation
 * authority, which invokes it only for a record the elected GM accepted under the held claim.
 *
 * It walks the stored record's effects in plan order under the held run claim. Per subwrite it
 * checks the claim, persists `applying` with the intent, checks the claim again, writes once,
 * and persists what the write proved. It never throws for an uncertain write, a lost claim or a
 * store answer other than `updated`: it returns a summary, so the run authority releases a claim
 * the stored evidence already guards. A lost claim after a recorded intent, an intent hook that
 * threw, an intent that may have been stored, and a settlement the store did not record once the
 * intent was stored ask for recovery.
 */
import { canonicalJson } from '../utils/canonicalJson.js';

import { createCompanionEffectKinds } from './companionEffectKinds.js';
import { effectFailureOf } from './companionEffectSupport.js';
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

function subwritePhase(record, effectId, subwriteId) {
  const { evidence } = effectState(record, effectId);
  if (evidence === null) return 'pending';
  return evidence.subwrites.find((subwrite) => subwrite.subwriteId === subwriteId)?.phase ?? null;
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
        phase === 'applying' &&
        evidence !== null &&
        evidence.subwrites.every((subwrite) => subwrite.phase !== 'applying');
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
    if (this.record.effectStates.some(({ phase }) => phase !== 'applied')) {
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
    const { evidence } = effectState(this.record, effect.effectId);
    const planned = await planEffect(this.kinds, effect, evidence);
    if (planned.threw && evidence !== null) return stopped('planThrew', where);
    if (planned.failure && evidence === null) {
      return (
        (await this.persistClaimed(where, { type: 'effectFailure', failure: planned.failure })) ??
        stopped('effectFailed', where)
      );
    }
    const drift = planned.failure ?? planDrift(planned, evidence);
    if (drift) return this.failPending(where, evidence, drift);
    const skeleton = {
      replayClass: planned.replayClass,
      subwrites: planned.units.map(({ subwriteId, target }) => ({ subwriteId, target })),
    };
    for (const unit of planned.units) {
      if (subwritePhase(this.record, effect.effectId, unit.subwriteId) !== 'pending') continue;
      const stop = await this.runSubwrite(
        { ...where, subwriteId: unit.subwriteId },
        unit,
        skeleton
      );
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

  async runSubwrite(where, unit, skeleton) {
    if (!(await this.claimHeld())) return stopped('claimLost', where);
    let stop = null;
    const beforeWrite = async (intent) => {
      const answer = await this.persist(where, { type: 'applying', intent }, skeleton);
      if (answer.status !== 'updated') {
        stop = await this.unstoredIntentStop(where, answer.status);
        return false;
      }
      if (!(await this.claimHeld())) {
        stop = summary('stopped', 'claimLost', where, true);
        return false;
      }
      return true;
    };
    const marker = { operationId: this.record.operationId, ...where };
    // The kind checks the claim between its own batches; the executor adds no check inside it.
    const claimHeld = () => this.claimHeld();
    const result = await unit.write({ marker, beforeWrite, claimHeld });
    const toChange = Object.hasOwn(SETTLED_CHANGE, result?.status)
      ? SETTLED_CHANGE[result.status]
      : null;
    if (!toChange) return unsettledStop(result, stop, where);
    const answer = await this.persist(where, toChange(result), skeleton);
    const intentStored =
      subwritePhase(this.record, where.effectId, where.subwriteId) === 'applying';
    return settledStop(result, answer, where, intentStored);
  }

  /**
   * The stop for an intent the store did not answer `updated`. An `unavailable` answer may still
   * have been stored, so it asks for recovery unless a reread shows the subwrite still pending.
   */
  async unstoredIntentStop(where, status) {
    if (status !== 'unavailable') return stopped(status, where);
    const reread = await this.store.read(this.record.operationId);
    const pending =
      reread.status === 'found' &&
      subwritePhase(reread.record, where.effectId, where.subwriteId) === 'pending';
    return summary('stopped', status, where, !pending);
  }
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
async function planEffect(kinds, effect, evidence) {
  if (!Object.hasOwn(kinds, effect.kind)) {
    return { failure: effectFailureOf('unknownKind', effect.kind) };
  }
  try {
    return await kinds[effect.kind].plan(effect.payload, evidence);
  } catch (error) {
    return { failure: effectFailureOf('planThrew', error?.message ?? String(error)), threw: true };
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
 * `executor.probe({ record, effectId, subwriteId })` answers `applied` with a receipt or
 * `uncertain` for an applying subwrite, for later recovery; nothing here calls it.
 */
export function createCompanionOperationEffectExecutor(seams = {}) {
  const { createStore = createCompanionOperationStore, clock = Date.now } = seams;
  const kinds = createCompanionEffectKinds(seams);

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
    const planned = await planEffect(kinds, effect, null);
    const unit = planned.units?.find((entry) => entry.subwriteId === subwriteId);
    if (!unit) return uncertain;
    const marker = { operationId: record.operationId, effectId, subwriteId };
    try {
      return unit.probe(subwrite, marker);
    } catch {
      return uncertain;
    }
  }

  execute.probe = probe;
  return Object.freeze(execute);
}
