/**
 * The `consumerEffect` kind: an effect another module owns, run through the handler it registered
 * for the exact `{ module, handler, version }` triple. A handler is that module's code, so every
 * answer is checked, every call takes a detached copy, and a missing handler leaves the effect
 * waiting with nothing written.
 */
import { canonicalJson } from '../utils/canonicalJson.js';
import { isPlainObject } from '../utils/scalars.js';

import { effectFailureOf, exactObject, nonblank } from './companionEffectSupport.js';
import { storableRefusal } from './companionOperationEvidence.js';

export const CONSUMER_EFFECT_KIND = 'consumerEffect';
/** The most characters of canonical JSON a consumer effect's `data` holds. */
export const COMPANION_CONSUMER_DATA_MAX = 16_384;
/** The most characters of canonical JSON a handler's receipt or failure holds. */
export const COMPANION_CONSUMER_RECEIPT_MAX = 4096;
const NAME_MAX = 64;
const SUBWRITE_ID = 'apply';
/** Receipt keys Core reads on its own receipts. */
const RESERVED_RECEIPT_KEYS = ['attestation'];

const tripleKey = ({ module, handler, version }) => JSON.stringify([module, handler, version]);
const messageOf = (error) => error?.message ?? String(error);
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

/** The payload's triple and canonical `data` text, or `null` for a payload outside the rules. */
export function readConsumerPayload(payload) {
  if (!exactObject(payload, ['data', 'handler', 'module', 'version'])) return null;
  const { module, handler, version, data } = payload;
  const valid = named(module) && named(handler) && Number.isSafeInteger(version) && version > 0;
  const json = valid ? jsonText(data) : null;
  if (json === null || json.length > COMPANION_CONSUMER_DATA_MAX) return null;
  return { triple: { module, handler, version }, json };
}

/** `data-too-large` for a consumer payload whose `data` passes the cap, else `null`. */
export function consumerDataRefusal(kind, payload) {
  if (kind !== CONSUMER_EFFECT_KIND || !isPlainObject(payload)) return null;
  const json = jsonText(payload.data);
  return json !== null && json.length > COMPANION_CONSUMER_DATA_MAX ? 'data-too-large' : null;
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

/** A handler's receipt stored as `{ handlerReceipt }`, or `null` when it breaks the receipt rules. */
export function consumerReceipt(receipt) {
  if (!isPlainObject(receipt) || RESERVED_RECEIPT_KEYS.some((key) => Object.hasOwn(receipt, key))) {
    return null;
  }
  const json = jsonText(receipt);
  if (json === null || json.length > COMPANION_CONSUMER_RECEIPT_MAX) return null;
  return { handlerReceipt: JSON.parse(json) };
}

/** A handler's `knownFailure` as a stored failure, or `null` for one outside the rules. */
function handlerFailure({ reason, detail = null }) {
  if (!nonblank(reason)) return null;
  const json = jsonText({ reason, detail });
  if (json === null || json.length > COMPANION_CONSUMER_RECEIPT_MAX) return null;
  return JSON.parse(json);
}

/** The probe's receipt when it answers applied within the rules, else `null`. */
export async function probeConsumerHandler(handler, json, marker) {
  const answer = await handler.probe({ data: JSON.parse(json), marker: { ...marker } });
  return isPlainObject(answer) && answer.status === 'applied'
    ? consumerReceipt(answer.receipt)
    : null;
}

const settle = (status, intent, receipt, failure) => ({ status, intent, receipt, failure });
const uncertain = (intent, reason, detail = null) =>
  settle('uncertain', intent, null, effectFailureOf(reason, detail));

function settleAnswer(intent, answer) {
  if (isPlainObject(answer) && answer.status === 'applied') {
    const receipt = consumerReceipt(answer.receipt);
    return receipt ? settle('applied', intent, receipt, null) : uncertain(intent, 'receiptInvalid');
  }
  const failure =
    isPlainObject(answer) && answer.status === 'knownFailure' ? handlerFailure(answer) : null;
  return failure
    ? settle('knownFailure', intent, null, failure)
    : uncertain(intent, 'handlerIndeterminate');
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
    const thrown = uncertain(intent, 'handlerThrew', messageOf(error));
    return (await claimHeld()) ? thrown : { ...thrown, claimLost: true };
  }
  const settled = settleAnswer(intent, answer);
  return (await claimHeld()) ? settled : { ...settled, claimLost: true };
}

/**
 * The kind over `registry`. A missing handler plans `{ awaitingHandler: true }`. The replay class
 * is the stored evidence's once there is one, so a later registration cannot change it.
 */
export function createConsumerEffectKind(registry) {
  function plan(payload, evidence) {
    const read = readConsumerPayload(payload);
    if (!read) return { failure: effectFailureOf('invalidPayload') };
    const handler = registry.get(read.triple);
    if (!handler) return { awaitingHandler: true };
    if (handler.validate(JSON.parse(read.json)) !== true) {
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
