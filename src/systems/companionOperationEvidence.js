/**
 * Companion effect evidence v1: its validation, the effect phase it derives, and the pure effect
 * transitions. Records reach this module already normalized to strict JSON by the record module,
 * which re-observes every record these transitions return.
 */
import { canonicalJson } from '../utils/canonicalJson.js';
import { isPlainObject } from '../utils/scalars.js';

import { nonblank } from './companionEffectSupport.js';

/** The closed replay-class set a v1 evidence object names. */
export const COMPANION_REPLAY_CLASSES = Object.freeze([
  'structuredMarker',
  'structuredObserved',
  'idempotentKey',
  'opaqueMacro',
]);

const REPLAY_CLASSES = new Set(COMPANION_REPLAY_CLASSES);
/** The phases a v1 subwrite may hold. */
export const COMPANION_SUBWRITE_PHASES = Object.freeze([
  'pending',
  'applying',
  'applied',
  'knownFailure',
  'uncertain',
]);
const SUBWRITE_PHASES = new Set(COMPANION_SUBWRITE_PHASES);
const EVIDENCE_KEYS = ['evidenceVersion', 'failure', 'replayClass', 'subwrites'];
const SUBWRITE_KEYS = ['failure', 'intent', 'phase', 'receipt', 'replays', 'subwriteId', 'target'];
const REPLAYED_PHASES = new Set(['applying', 'applied', 'uncertain']);
/** The kinds an `opaqueMacro` subwrite may replay once, by the failure reason that allows it. */
const REPLAY_REASONS = Object.freeze({
  currencyCredit: 'macroThrew',
  consumerEffect: 'handlerThrew',
});
const replayReason = (kind) => (Object.hasOwn(REPLAY_REASONS, kind) ? REPLAY_REASONS[kind] : null);
export const TERMINAL_STATES = new Set(['completed', 'completedWithOmissions']);
export const TRANSITION = 'INVALID_COMPANION_EFFECT_TRANSITION';
export const STALE = 'COMPANION_OPERATION_STALE_REVISION';
const CHANGE_FIELDS = Object.freeze({
  applying: 'intent',
  applied: 'receipt',
  knownFailure: 'failure',
  uncertain: 'failure',
  effectFailure: 'failure',
  replay: 'intent',
});
const SKELETAL_CHANGES = new Set(['applying', 'applied', 'knownFailure']);
const OPERATOR_PREFIXES = ['-=', '=='];

/** Invalid companion operation input or persisted evidence, identified by a stable internal code. */
export class CompanionOperationRecordError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'CompanionOperationRecordError';
    this.code = code;
  }
}

/**
 * Validate every effect's non-null evidence against v1, its phase and its plan kind (`kinds`, in
 * slot order), and that at most one subwrite is applying, not counting the single `apply` of a
 * waived consumer effect. A waived effect's evidence is checked for shape only.
 */
export function assertCompanionEffectEvidence(effectStates, kinds, code) {
  let applying = 0;
  for (const [index, effect] of effectStates.entries()) {
    if (effect.evidence === null) continue;
    assertEvidenceShape(effect.evidence, kinds[index], code);
    if (effect.phase !== 'waived' && deriveCompanionEffectPhase(effect.evidence) !== effect.phase) {
      fail('Effect phase contradicts its evidence', code);
    }
    const subwrites = effect.evidence.subwrites.filter(({ phase }) => phase === 'applying');
    // A waived consumer effect never runs again, so the one apply it left is not in flight.
    const left = kinds[index] === 'consumerEffect' && subwrites[0]?.subwriteId === 'apply';
    if (effect.phase !== 'waived' || subwrites.length !== 1 || !left) applying += subwrites.length;
  }
  if (applying > 1) fail('At most one subwrite may be applying', code);
}

/** The effect phase valid v1 evidence derives, in the precedence the data-models spec states. */
export function deriveCompanionEffectPhase(evidence) {
  const phases = evidence.subwrites.map(({ phase }) => phase);
  if (evidence.failure !== null) return 'knownFailure';
  if (phases.includes('uncertain')) return 'reviewRequired';
  if (phases.includes('pending') || phases.includes('applying')) return 'applying';
  if (phases.includes('knownFailure')) return 'knownFailure';
  return 'applied';
}

/** Nonterminal state by blocker precedence: review, failure, awaiting a decision, pending. */
export function deriveNonterminalState(record) {
  if (record.effectStates.some(({ phase }) => phase === 'reviewRequired')) return 'reviewRequired';
  if (record.effectStates.some(({ phase }) => phase === 'knownFailure')) return 'failed';
  const decisions = new Map(record.decisionStates.map((slot) => [slot.decisionId, slot.state]));
  const awaitsDecision = record.plan.effects.some(
    (effect, index) =>
      record.effectStates[index].phase === 'pending' &&
      effect.requiresDecisionIds.some((decisionId) => decisions.get(decisionId) === 'pending')
  );
  const applying = record.effectStates.some(({ phase }) => phase === 'applying');
  return awaitsDecision && !applying ? 'awaitingDecision' : 'pending';
}

/** Whether a mutation may be in flight: a subwrite applying, or an applying effect without evidence. */
export function hasInFlightCompanionEffect(record) {
  return record.effectStates.some(
    ({ phase, evidence }) =>
      phase === 'applying' &&
      (evidence === null || evidence.subwrites.some((subwrite) => subwrite.phase === 'applying'))
  );
}

/**
 * Whether a run may resume a record held only by macro replays: nothing in flight, no known
 * failure, and every review-required effect due a replay (`replay` checks all but the intent).
 */
export function hasReplayableCompanionMacro(record) {
  if (hasInFlightCompanionEffect(record)) return false;
  return record.effectStates.every(({ phase, evidence }, index) => {
    if (phase === 'knownFailure') return false;
    return phase !== 'reviewRequired' || replayDueSubwrite(record, index, evidence) !== null;
  });
}

/**
 * The one uncertain subwrite of a thrown macro credit or `onceOnThrow` handler, not yet replayed
 * and with no failed sibling.
 */
function replayDueSubwrite(record, index, evidence) {
  const reason = replayReason(record.plan.effects[index].kind);
  if (!reason || evidence?.replayClass !== 'opaqueMacro') return null;
  const uncertain = evidence.subwrites.filter(({ phase }) => phase === 'uncertain');
  const [subwrite] = uncertain;
  const due =
    uncertain.length === 1 &&
    evidence.subwrites.every(({ phase }) => phase !== 'knownFailure') &&
    subwrite.failure.reason === reason &&
    subwrite.replays.length === 0;
  return due ? subwrite : null;
}

/**
 * The next record for one effect change on an observed record, before re-observation. `change`
 * carries `skeleton: { replayClass, subwrites: [{ subwriteId, target }] }` exactly when the
 * effect is still pending.
 */
export function nextEffectTransition(current, input) {
  const { effectId, subwriteId, change, at } = transitionInput(current, input);
  const index = current.plan.effects.findIndex((effect) => effect.effectId === effectId);
  if (index === -1) fail('Unknown companion effect', TRANSITION);
  const slot = current.effectStates[index];
  const evidence =
    change.type === 'effectFailure'
      ? effectFailureEvidence(slot, subwriteId, change)
      : subwriteEvidence(current, index, subwriteId, change, at);
  const effectStates = current.effectStates.map((state, position) =>
    position === index ? { ...state, phase: deriveCompanionEffectPhase(evidence), evidence } : state
  );
  const next = { ...current, revision: current.revision + 1, updatedAt: at, effectStates };
  return { ...next, state: deriveNonterminalState(next) };
}

/**
 * The completed record, before re-observation, once every effect of an observed record is applied
 * or waived: `completedWithOmissions` when one is waived, whose outcome entry adds `waiver` and
 * its `uncertain` and `applying` subwrites, as `uncertain`, to the applied ones.
 */
export function nextCompletedRecord(current, input) {
  const { at } = revisionInput(current, input, ['expectedRevision']);
  const phases = current.effectStates.map(({ phase }) => phase);
  if (phases.some((phase) => phase !== 'applied' && phase !== 'waived')) {
    fail('Only a record with every effect applied or waived may complete', TRANSITION);
  }
  const effects = current.plan.effects.map(({ effectId, kind }, index) =>
    outcomeEntry(effectId, kind, current.effectStates[index])
  );
  return {
    ...current,
    state: phases.includes('waived') ? 'completedWithOmissions' : 'completed',
    revision: current.revision + 1,
    updatedAt: at,
    outcome: { schemaVersion: 1, effects },
  };
}

function outcomeEntry(effectId, kind, { phase, evidence, waiver }) {
  const subwrites = evidence?.subwrites ?? [];
  const receipts = subwrites
    .filter((subwrite) => subwrite.phase === 'applied')
    .map(({ subwriteId, receipt }) => ({ subwriteId, receipt }));
  if (phase !== 'waived') return { effectId, kind, subwrites: receipts };
  // A waived consumer subwrite whose handler is gone stays `applying`, with no failure.
  const uncertain = subwrites
    .filter((subwrite) => subwrite.phase === 'uncertain' || subwrite.phase === 'applying')
    .map(({ subwriteId, failure }) => ({ subwriteId, failure }));
  return { effectId, kind, subwrites: receipts, waiver, uncertain };
}

function assertEvidenceShape(evidence, kind, code) {
  exactKeys(evidence, EVIDENCE_KEYS, 'effect evidence', code);
  if (evidence.evidenceVersion !== 1) fail('Unknown companion effect evidence version', code);
  if (!Array.isArray(evidence.subwrites)) fail('Effect subwrites must be an array', code);
  if (evidence.failure === null) {
    if (!REPLAY_CLASSES.has(evidence.replayClass)) fail('Unknown companion replay class', code);
    if (evidence.subwrites.length === 0) fail('Effect evidence requires a subwrite', code);
  } else {
    objectValue(evidence.failure, 'effect failure', code);
    assertStorableKeys(evidence.failure, code);
    if (evidence.replayClass !== null || evidence.subwrites.length > 0) {
      fail('A failed effect carries no replay class or subwrites', code);
    }
  }
  const ids = new Set();
  for (const subwrite of evidence.subwrites) {
    exactKeys(subwrite, SUBWRITE_KEYS, 'subwrite', code);
    if (typeof subwrite.subwriteId !== 'string' || !subwrite.subwriteId.trim()) {
      fail('subwriteId must be a nonblank string', code);
    }
    if (ids.has(subwrite.subwriteId)) fail('Subwrite ids must be unique', code);
    ids.add(subwrite.subwriteId);
    objectValue(subwrite.target, 'subwrite target', code);
    if (!SUBWRITE_PHASES.has(subwrite.phase)) fail('Unknown companion subwrite phase', code);
    if (!pairingHolds(subwrite, kind, evidence.replayClass)) {
      fail('Subwrite fields contradict its phase', code);
    }
    assertReplays(subwrite, evidence.replayClass, kind, code);
    assertAttestations(subwrite, code);
    for (const field of ['target', 'intent', 'receipt', 'failure', 'replays']) {
      assertStorableKeys(subwrite[field], code);
    }
  }
}

/** A GM's receipt or `attestedNotApplied` detail is exactly `{ attestation, prior }`. */
function assertAttestations({ receipt, failure }, code) {
  const attested = [];
  if (isPlainObject(receipt) && Object.hasOwn(receipt, 'attestation')) attested.push(receipt);
  if (failure?.reason === 'attestedNotApplied') attested.push(failure.detail);
  for (const value of attested) {
    exactKeys(value, ['attestation', 'prior'], 'attested evidence', code);
    exactKeys(value.attestation, ['userId', 'at', 'reason'], 'attestation', code);
    const { userId, at, reason } = value.attestation;
    if (
      !nonblank(userId) ||
      !Number.isFinite(at) ||
      !nonblank(reason) ||
      !isPlainObject(value.prior)
    ) {
      fail('An attestation requires its stamp and prior failure', code);
    }
  }
}

/** `replays` is `[{ failure, at }]`, non-empty only for a thrown macro or handler replayed once. */
function assertReplays({ replays, phase, intent }, replayClass, kind, code) {
  if (!Array.isArray(replays)) fail('Subwrite replays must be an array', code);
  for (const entry of replays) {
    exactKeys(entry, ['at', 'failure'], 'replay', code);
    if (typeof entry.at !== 'number') fail('A replay timestamp must be a number', code);
    objectValue(entry.failure, 'replay failure', code);
  }
  if (replays.length === 0) return;
  const valid =
    replayReason(kind) !== null &&
    replayClass === 'opaqueMacro' &&
    REPLAYED_PHASES.has(phase) &&
    isPlainObject(intent) &&
    replays.length === 1 &&
    replays[0].failure.reason === replayReason(kind);
  if (!valid) fail('Only a thrown macro or handler may be replayed, once', code);
}

/** How deeply one stored payload or receipt may nest; Foundry stops expanding an update at 32. */
export const COMPANION_PAYLOAD_DEPTH_MAX = 16;

/**
 * Why Foundry could not store `value` as given, or `null`. `unstorable-key`: a key that is empty,
 * holds `.` or starts `-=` or `==`, which every document write drops, expands or applies.
 * `payload-too-deep`: more than `COMPANION_PAYLOAD_DEPTH_MAX` levels of arrays and objects, which
 * an update cannot expand. `data-too-large`: more than `budget` nodes. Iterative, so no depth
 * overflows it.
 */
export function storableRefusal(value, budget = Infinity) {
  const pending = [[value, 1]];
  let left = budget;
  while (pending.length > 0) {
    const [current, depth] = pending.pop();
    if ((left -= 1) < 0) return 'data-too-large';
    const array = Array.isArray(current);
    if (!array && !isPlainObject(current)) continue;
    if (depth > COMPANION_PAYLOAD_DEPTH_MAX) return 'payload-too-deep';
    for (const [key, inner] of Object.entries(current)) {
      if (!array && unstorableKey(key)) return 'unstorable-key';
      pending.push([inner, depth + 1]);
    }
  }
  return null;
}

const unstorableKey = (key) =>
  key === '' || key.includes('.') || OPERATOR_PREFIXES.some((prefix) => key.startsWith(prefix));

/** Throw `code` where `storableRefusal` answers a reason. */
export function assertStorableKeys(value, code) {
  const refusal = storableRefusal(value);
  if (refusal) fail(`Stored data may not be stored as given: ${refusal}`, code);
}

function pairingHolds({ phase, intent, receipt, failure }, kind, replayClass) {
  const set = isPlainObject;
  const intentValid = intent === null || set(intent);
  if (!intentValid || (receipt !== null && !set(receipt)) || (failure !== null && !set(failure))) {
    return false;
  }
  if (phase === 'pending') return intent === null && receipt === null && failure === null;
  if (phase === 'applying') return set(intent) && receipt === null && failure === null;
  if (phase === 'knownFailure') return set(failure) && receipt === null;
  if (phase === 'uncertain') return set(intent) && set(failure) && receipt === null;
  if (!set(receipt) || failure !== null) return false;
  return set(intent) || alreadyKnown(kind, replayClass, receipt);
}

function transitionInput(current, input) {
  const keys = ['effectId', 'subwriteId', 'expectedRevision', 'change'];
  const { at } = revisionInput(current, input, keys);
  const { change } = input;
  if (!isPlainObject(change)) fail('A transition requires a change', TRANSITION);
  assertChange(change);
  return { effectId: input.effectId, subwriteId: input.subwriteId, change, at };
}

function revisionInput(current, input, keys) {
  if (!isPlainObject(input)) fail('A transition requires an input object', TRANSITION);
  if (Object.keys(input).some((key) => ![...keys, 'at'].includes(key))) {
    fail('Transition input has unknown fields', TRANSITION);
  }
  if (TERMINAL_STATES.has(current.state)) fail('A terminal record cannot transition', TRANSITION);
  if (input.expectedRevision !== current.revision) {
    fail('Companion operation revision moved', STALE);
  }
  if (current.revision === Number.MAX_SAFE_INTEGER) fail('Revision cannot advance', TRANSITION);
  if (typeof input.at !== 'number' || !Number.isFinite(input.at)) {
    fail('Transition timestamp must be a finite number', TRANSITION);
  }
  return { at: input.at };
}

function effectFailureEvidence(slot, subwriteId, change) {
  if (subwriteId !== null || slot.phase !== 'pending') {
    fail('Only a pending effect may fail as a whole', TRANSITION);
  }
  return { evidenceVersion: 1, replayClass: null, failure: change.failure, subwrites: [] };
}

function subwriteEvidence(current, index, subwriteId, change, at) {
  const slot = current.effectStates[index];
  const resumed = slot.evidence !== null && !Object.hasOwn(change, 'skeleton');
  const validFrom =
    change.type === 'replay'
      ? slot.phase === 'reviewRequired' && resumed
      : (slot.phase === 'pending' && SKELETAL_CHANGES.has(change.type)) ||
        (slot.phase === 'applying' && resumed);
  if (!validFrom) fail('This effect cannot take a subwrite change', TRANSITION);
  const evidence = slot.phase === 'pending' ? skeletonEvidence(change.skeleton) : slot.evidence;
  const position = evidence.subwrites.findIndex((entry) => entry.subwriteId === subwriteId);
  if (position === -1) fail('Unknown companion subwrite', TRANSITION);
  const subwrite = evidence.subwrites[position];
  const nextSubwrite =
    change.type === 'replay'
      ? replayedSubwrite(current, index, subwrite, change, at)
      : subwriteChange(current, current.plan.effects[index].kind, evidence, subwrite, change);
  const subwrites = evidence.subwrites.map((entry, index) =>
    index === position ? nextSubwrite : entry
  );
  return { ...evidence, subwrites };
}

function subwriteChange(current, kind, evidence, subwrite, change) {
  const { phase } = subwrite;
  switch (change.type) {
    case 'applying': {
      if (phase !== 'pending' || hasInFlightCompanionEffect(current)) break;
      return { ...subwrite, phase: 'applying', intent: change.intent };
    }
    case 'applied': {
      if (phase === 'applying') return { ...subwrite, phase: 'applied', receipt: change.receipt };
      if (phase === 'pending' && alreadyKnown(kind, evidence.replayClass, change.receipt)) {
        return { ...subwrite, phase: 'applied', receipt: change.receipt };
      }
      break;
    }
    case 'knownFailure': {
      // A replayed subwrite may already have paid, so it never settles as a known failure.
      if ((phase !== 'pending' && phase !== 'applying') || subwrite.replays.length > 0) break;
      return { ...subwrite, phase: 'knownFailure', failure: change.failure };
    }
    default: {
      if (phase !== 'applying') break;
      return { ...subwrite, phase: 'uncertain', failure: change.failure };
    }
  }
  return fail(`A ${phase} subwrite cannot become ${change.type}`, TRANSITION);
}

/** `replay` runs the due subwrite again under its unchanged intent, recording the failure. */
function replayedSubwrite(current, index, subwrite, change, at) {
  const due = replayDueSubwrite(current, index, current.effectStates[index].evidence);
  const replayable =
    due?.subwriteId === subwrite.subwriteId &&
    !hasInFlightCompanionEffect(current) &&
    canonicalJson(change.intent) === canonicalJson(subwrite.intent);
  if (!replayable) fail('This subwrite is not due a macro replay', TRANSITION);
  const replays = [...subwrite.replays, { failure: subwrite.failure, at }];
  return { ...subwrite, phase: 'applying', failure: null, replays };
}

/** A known recipe settles with no write, so it alone is applied without an intent. */
function alreadyKnown(kind, replayClass, receipt) {
  return (
    kind === 'recipeKnowledgeGrant' &&
    replayClass === 'idempotentKey' &&
    receipt?.result === 'alreadyKnown'
  );
}

function skeletonEvidence(skeleton) {
  exactKeys(skeleton, ['replayClass', 'subwrites'], 'subwrite skeleton', TRANSITION);
  if (!Array.isArray(skeleton.subwrites)) fail('Skeleton subwrites must be an array', TRANSITION);
  const subwrites = skeleton.subwrites.map((entry) => {
    exactKeys(entry, ['subwriteId', 'target'], 'skeleton subwrite', TRANSITION);
    const empty = { phase: 'pending', intent: null, receipt: null, failure: null, replays: [] };
    return { subwriteId: entry.subwriteId, target: entry.target, ...empty };
  });
  return { evidenceVersion: 1, replayClass: skeleton.replayClass, failure: null, subwrites };
}

/** A change is `{ type, <its one field> }`, plus `skeleton` for a change a pending effect takes. */
function assertChange(change) {
  const field = Object.hasOwn(CHANGE_FIELDS, change.type) ? CHANGE_FIELDS[change.type] : null;
  if (!field) fail('Unknown companion effect change', TRANSITION);
  const permitted = SKELETAL_CHANGES.has(change.type) ? [field, 'skeleton'] : [field];
  const keys = Object.keys(change).filter((key) => key !== 'type');
  if (!keys.includes(field) || keys.some((key) => !permitted.includes(key))) {
    fail(`A ${change.type} change has missing or unknown fields`, TRANSITION);
  }
}

function exactKeys(value, keys, label, code) {
  if (!isPlainObject(value)) fail(`${label} must be a plain object`, code);
  const actual = Object.keys(value);
  if (actual.length !== keys.length || actual.some((key) => !keys.includes(key))) {
    fail(`${label} has missing or unknown fields`, code);
  }
}

function objectValue(value, label, code) {
  if (!isPlainObject(value)) fail(`${label} must be a plain object`, code);
}

export function fail(message, code) {
  throw new CompanionOperationRecordError(message, code);
}
