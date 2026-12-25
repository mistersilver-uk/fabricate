/**
 * A GM's companion command (`retry`, `attest`, `waive`): its exact input, and its run under the
 * held claim. No inspection precedes the duplicate, stale and refusal answers; a write the store
 * cannot confirm keeps the claim.
 */
import { isPlainObject } from '../utils/scalars.js';

import { nonblank } from './companionEffectSupport.js';
import { observeCompanionOperationId } from './companionOperationRecord.js';
import { companionCommandAnswer } from './companionOperationStore.js';

/** The most characters a command's `reason` holds. */
export const COMPANION_COMMAND_REASON_MAX = 1000;

const ENVELOPE_KEYS = new Set(['kind', 'requestId', 'sessionId']);
const COMMON_KEYS = ['operationId', 'commandId', 'expectedRevision', 'command'];
const COMMAND_KEYS = Object.freeze({
  retry: [...COMMON_KEYS, 'effectId'],
  attest: [...COMMON_KEYS, 'effectId', 'subwriteId', 'attested', 'reason'],
  waive: [...COMMON_KEYS, 'effectIds', 'reason'],
});
const CONTINUABLE = new Set(['updated', 'duplicate']);
const ANSWERED_ALONE = new Set(['notFound', 'invalidStored', 'invalidInput']);
const UNINSPECTED = Object.freeze({ status: 'unavailable', receipt: null });

function foundryId(value) {
  try {
    return observeCompanionOperationId(value) === value;
  } catch {
    return false;
  }
}

function effectList(value) {
  if (!Array.isArray(value) || value.length === 0) return false;
  const ids = [...value];
  return ids.every(nonblank) && new Set(ids).size === ids.length;
}

const FIELD_RULES = Object.freeze({
  operationId: foundryId,
  commandId: foundryId,
  expectedRevision: (value) => Number.isSafeInteger(value) && value >= 0,
  command: () => true,
  effectId: nonblank,
  effectIds: effectList,
  subwriteId: nonblank,
  attested: (value) => value === 'applied' || value === 'notApplied',
  reason: (value) => nonblank(value) && value.length <= COMPANION_COMMAND_REASON_MAX,
});

/** Whether a socket payload is a command: it names `command` and no `plan`. */
export function isCompanionCommandPayload(payload) {
  return (
    isPlainObject(payload) && Object.hasOwn(payload, 'command') && !Object.hasOwn(payload, 'plan')
  );
}

/**
 * A copy of the command `payload` names once the envelope keys are removed, or `null` for a
 * missing, extra or invalid key; a missing key reads `undefined`, which no rule admits.
 */
export function readCompanionCommand(payload) {
  if (!isPlainObject(payload)) return null;
  const { command } = payload;
  const keys =
    typeof command === 'string' && Object.hasOwn(COMMAND_KEYS, command)
      ? COMMAND_KEYS[command]
      : null;
  const named = Object.keys(payload).filter((key) => !ENVELOPE_KEYS.has(key));
  if (!keys || named.length !== keys.length) return null;
  const input = Object.fromEntries(keys.map((key) => [key, payload[key]]));
  const valid = Object.entries(input).every(([key, value]) => FIELD_RULES[key](value));
  return valid ? structuredClone(input) : null;
}

/**
 * A store answer as a command status; the store's answers carry no operation id. An unconfirmed
 * write may still land, so its claim is kept for recovery.
 */
function commandStatus(operationId, answer) {
  const { status, record, reason, unconfirmed } = answer ?? {};
  if (unconfirmed === true) {
    return {
      status: 'unavailable',
      operationId,
      reason: 'write-unconfirmed',
      recoveryRequired: true,
    };
  }
  if (CONTINUABLE.has(status) || status === 'stale') return { status, operationId, record };
  if (status === 'refused') return { status, operationId, reason, record };
  if (status === 'invalidTransition') {
    return { status: 'refused', operationId, reason: 'invalid-transition', record };
  }
  if (ANSWERED_ALONE.has(status)) return { status, operationId };
  return { status: 'unavailable', operationId, reason: reason ?? 'record-unavailable' };
}

/** The awaited inspection as `{ status, receipt }`; a throw or a malformed answer judged nothing. */
async function inspection(executor, record, { effectId, subwriteId }) {
  try {
    const where = { record: structuredClone(record), effectId, subwriteId };
    const answer = await executor?.inspect?.(where);
    if (!isPlainObject(answer) || typeof answer.status !== 'string') return UNINSPECTED;
    return { status: answer.status, receipt: answer.receipt ?? null };
  } catch {
    return UNINSPECTED;
  }
}

/** The consumer effects this browser has no handler for; an executor that cannot tell names none. */
function unregistered(executor, record) {
  try {
    const ids = executor?.unregistered?.(structuredClone(record));
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Reread, refuse or inspect, then write: the store answer the command reached. */
async function written({ store, executor, heldClaim, operationId, input: command }) {
  const stored = await store.read(operationId);
  if (stored.status !== 'found') return stored;
  const input =
    command.command === 'waive'
      ? { ...command, unregistered: unregistered(executor, stored.record) }
      : command;
  const early = companionCommandAnswer(stored.record, input);
  if (early) return early;
  const write = { ...input };
  if (input.command === 'attest') {
    write.inspection = await inspection(executor, stored.record, input);
  }
  if (!(await heldClaim.claimStillHeld())) return { status: 'unavailable', reason: 'claim-lost' };
  return store.applyCommand(operationId, write);
}

/**
 * Create `commandUnderClaim({ input, userId, requestId }, helpers)`, the authority's handler for
 * one validated command; `userId` is the attested sender and `requestId` the envelope's.
 * `continueAccepted` is the acceptance's own continuation, so the claim is kept or released
 * exactly as for a submission.
 */
export function createCommandUnderClaim({ createStore, clock, executor, continueAccepted }) {
  return async function commandUnderClaim({ input, userId, requestId }, helpers) {
    const { operationId, ...fields } = input;
    const heldClaim = helpers?.heldClaim;
    if (!heldClaim) return commandStatus(operationId, { reason: 'claim-context-unavailable' });
    let store;
    try {
      const { ledger, readAuthoritativeLedger } = heldClaim;
      store = createStore({ ledger, readAuthoritativeLedger, clock });
    } catch {
      return commandStatus(operationId, { reason: 'store-unavailable' });
    }
    const command = { ...fields, userId, requestId };
    const answer = await written({ store, executor, heldClaim, operationId, input: command });
    const status = commandStatus(operationId, answer);
    if (!CONTINUABLE.has(status.status)) return status;
    const accepted = { status: status.status, record: status.record };
    const ran = await continueAccepted({ store, operationId, accepted, heldClaim });
    return { ...ran, command: input.command };
  };
}
