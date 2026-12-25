/**
 * The `consumerEffect` kind: an effect another module owns, run through the handler it registered
 * for the exact `{ module, handler, version }` triple. A handler is that module's code, so every
 * answer is checked, every call takes a detached copy, and a missing handler leaves the effect
 * waiting with nothing written.
 */
import { canonicalJson } from '../utils/canonicalJson.js';
import { isPlainObject } from '../utils/scalars.js';

import {
  COMPANION_CONSUMER_RECEIPT_MAX,
  effectFailureOf,
  exactObject,
  nonblank,
  thrownText,
} from './companionEffectSupport.js';
import { storableRefusal } from './companionOperationEvidence.js';
import {
  COMPANION_CONSUMER_DATA_MAX,
  CONSUMER_EFFECT_KIND,
  companionStoredJson,
} from './companionOperationRecord.js';

export { COMPANION_CONSUMER_DATA_MAX, CONSUMER_EFFECT_KIND } from './companionOperationRecord.js';
export { COMPANION_CONSUMER_RECEIPT_MAX } from './companionEffectSupport.js';
const NAME_MAX = 64;
const SUBWRITE_ID = 'apply';
/** Receipt keys Core reads on its own receipts. */
const RESERVED_RECEIPT_KEYS = ['attestation'];
/** Failure reasons Core writes and reads itself, which a handler's `knownFailure` may not claim. */
const CORE_REASONS = new Set([
  'attestedNotApplied',
  'recoveryUnproven',
  'handlerThrew',
  'macroThrew',
  'handlerIndeterminate',
  'macroIndeterminate',
  'receiptInvalid',
  'invalidPayload',
  'unknownKind',
  'planThrew',
]);

const tripleKey = ({ module, handler, version }) => JSON.stringify([module, handler, version]);
const named = (value) => nonblank(value) && value.length <= NAME_MAX;

/** `value` as canonical JSON text, when it is storable JSON, else `null`. */
function jsonText(value) {
  if (storableRefusal(value)) return null;
  try {
    const json = canonicalJson(value);
    JSON.parse(json);
    return json;
  } catch {
    return null;
  }
}

/**
 * A registry of handlers by exact triple; the first registration of a triple is kept. It holds
 * the callbacks for this page only: records store the triple, never a callback.
 */
export function createConsumerEffectRegistry() {
  const handlers = new Map();
  return Object.freeze({
    /** Keep `entry` unless its triple is taken; answers whether it was kept. */
    add(entry) {
      const key = tripleKey(entry);
      if (handlers.has(key)) return false;
      const { validate, apply, probe, replay = null } = entry;
      handlers.set(key, Object.freeze({ validate, apply, probe, replay }));
      return true;
    },
    get: (triple) => handlers.get(tripleKey(triple)) ?? null,
  });
}

/** This page's registry. */
export const consumerEffectRegistry = createConsumerEffectRegistry();

const isFunction = (value) => typeof value === 'function';
/** Each registration key's rule; `replay` is the only optional one. */
const HANDLER_RULES = Object.freeze({
  module: named,
  handler: named,
  version: (value) => Number.isSafeInteger(value) && value > 0,
  validate: isFunction,
  apply: isFunction,
  probe: isFunction,
  replay: (value) => value === undefined || value === 'onceOnThrow',
});

/**
 * A registration's fields, each read once, as `{ entry }`, or `{ key }` naming the first key that
 * is extra, missing or malformed; `key: null` for an input that is no plain object. Never throws.
 */
export function readConsumerHandler(input) {
  try {
    const prototype = isPlainObject(input) ? Object.getPrototypeOf(input) : undefined;
    if (prototype !== Object.prototype && prototype !== null) return { key: null };
    const extra = Object.keys(input).find((key) => !Object.hasOwn(HANDLER_RULES, key));
    if (extra !== undefined) return { key: extra };
    const entry = {};
    for (const [key, valid] of Object.entries(HANDLER_RULES)) {
      try {
        entry[key] = input[key];
      } catch {
        return { key };
      }
      if (!valid(entry[key])) return { key };
    }
    return { entry };
  } catch {
    return { key: null };
  }
}

/** The payload's triple and canonical `data` text, or `null` for a payload outside the rules. */
export function readConsumerPayload(payload) {
  if (!exactObject(payload, ['data', 'handler', 'module', 'version'])) return null;
  const { module, handler, version, data } = payload;
  const valid = named(module) && named(handler) && Number.isSafeInteger(version) && version > 0;
  const json = valid ? jsonText(data) : null;
  if (json === null || json.length > COMPANION_CONSUMER_DATA_MAX) return null;
  return { triple: { module, handler, version }, json };
}

/** The effect ids of `record`'s consumer effects whose triple `registry` does not hold. */
export function unregisteredConsumerEffects(record, registry) {
  return record.plan.effects
    .filter(({ kind, payload }) => {
      if (kind !== CONSUMER_EFFECT_KIND) return false;
      const read = readConsumerPayload(payload);
      return read !== null && registry.get(read.triple) === null;
    })
    .map(({ effectId }) => effectId);
}

/** `value` exactly as the store keeps it, when `part(stored)` is within the cap, else `null`. */
function storedWithin(value, part = (stored) => stored) {
  const stored = companionStoredJson(value, COMPANION_CONSUMER_RECEIPT_MAX);
  if (stored === null) return null;
  return canonicalJson(part(stored)).length <= COMPANION_CONSUMER_RECEIPT_MAX ? stored : null;
}

/** A handler's receipt stored as `{ handlerReceipt }`, or `null` when it breaks the receipt rules. */
export function consumerReceipt(receipt) {
  try {
    if (
      !isPlainObject(receipt) ||
      RESERVED_RECEIPT_KEYS.some((key) => Object.hasOwn(receipt, key))
    ) {
      return null;
    }
    return storedWithin({ handlerReceipt: receipt }, (stored) => stored.handlerReceipt);
  } catch {
    return null;
  }
}

/** A handler's `knownFailure` as a stored failure, or `null` for one outside the rules. */
function handlerFailure({ reason, detail = null }) {
  if (!nonblank(reason) || CORE_REASONS.has(reason)) return null;
  return storedWithin({ reason, detail });
}

/** The probe's receipt when it answers applied within the rules, else `null`. */
export async function probeConsumerHandler(handler, json, marker) {
  const answer = await handler.probe({ data: JSON.parse(json), marker: { ...marker } });
  try {
    return isPlainObject(answer) && answer.status === 'applied'
      ? consumerReceipt(answer.receipt)
      : null;
  } catch {
    return null;
  }
}

const settle = (status, intent, receipt, failure) => ({ status, intent, receipt, failure });
const uncertain = (intent, reason, detail = null) =>
  settle('uncertain', intent, null, effectFailureOf(reason, detail));

function settleAnswer(intent, answer) {
  try {
    if (isPlainObject(answer) && answer.status === 'applied') {
      const receipt = consumerReceipt(answer.receipt);
      return receipt
        ? settle('applied', intent, receipt, null)
        : uncertain(intent, 'receiptInvalid');
    }
    const failure =
      isPlainObject(answer) && answer.status === 'knownFailure' ? handlerFailure(answer) : null;
    if (failure) return settle('knownFailure', intent, null, failure);
  } catch {
    // A getter that throws is an answer Core cannot read.
  }
  return uncertain(intent, 'handlerIndeterminate');
}

/** Store the intent, await `apply` once on a copy, and settle what it answered. */
async function applyConsumerHandler(handler, { triple, json }, { marker, beforeWrite, claimHeld }) {
  const intent = { ...triple };
  try {
    if ((await beforeWrite(intent)) !== true) return settle('notAttempted', intent, null, null);
  } catch {
    return { ...settle('notAttempted', intent, null, null), beforeWriteThrew: true };
  }
  let answer;
  try {
    answer = await handler.apply({ data: JSON.parse(json), marker: { ...marker }, claimHeld });
  } catch (error) {
    // A throw after the claim was lost may follow a partial write, so it never replays.
    if (await claimHeld()) return uncertain(intent, 'handlerThrew', thrownText(error));
    return { ...uncertain(intent, 'recoveryUnproven', thrownText(error)), claimLost: true };
  }
  const settled = settleAnswer(intent, answer);
  return (await claimHeld()) ? settled : { ...settled, claimLost: true };
}

/**
 * The kind over `registry`. A missing handler plans `{ awaitingHandler: true }`. The replay class
 * is the stored evidence's once there is one, so a later registration cannot change it. A probe
 * plans with `probing`, which skips `validate`: what landed is proven whatever the data is now.
 */
export function createConsumerEffectKind(registry) {
  function plan(payload, evidence, { probing = false } = {}) {
    const read = readConsumerPayload(payload);
    if (!read) return { failure: effectFailureOf('invalidPayload') };
    const handler = registry.get(read.triple);
    if (!handler) return { awaitingHandler: true };
    if (!probing && handler.validate(JSON.parse(read.json)) !== true) {
      return { failure: effectFailureOf('invalidPayload', 'validate') };
    }
    const registered = handler.replay === 'onceOnThrow' ? 'opaqueMacro' : 'idempotentKey';
    const unit = {
      subwriteId: SUBWRITE_ID,
      target: { ...read.triple },
      write: (context) => applyConsumerHandler(handler, read, context),
      probe: async (_subwrite, marker) => {
        const receipt = await probeConsumerHandler(handler, read.json, marker);
        return receipt ? { status: 'applied', receipt } : { status: 'uncertain', receipt: null };
      },
    };
    return { replayClass: evidence?.replayClass ?? registered, units: [unit] };
  }
  return Object.freeze({ plan });
}
