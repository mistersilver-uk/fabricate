/**
 * The companion operation half of the contract on `game.fabricate`: submit, read, and the three
 * GM commands, over the composed operation authority. Method shorthand, for the reason
 * `./gatheringFacade.js` states.
 */

import { readCompanionCommand } from '../systems/companionOperationCommands.js';
import {
  COMPANION_OPERATION_OUTCOMES,
  companionOperationAnswer,
  companionOperationResult,
} from '../systems/companionOperationContract.js';
import {
  companionPlanRefusal,
  observeCompanionOperationId,
} from '../systems/companionOperationRecord.js';

const { invalidOperation, operationUnavailable } = COMPANION_OPERATION_OUTCOMES;

const COMMON = ['operationId', 'commandId', 'expectedRevision'];
const KEYS = Object.freeze({
  submit: ['operationId', 'plan'],
  read: ['operationId'],
  retry: [...COMMON, 'effectId'],
  attest: [...COMMON, 'effectId', 'subwriteId', 'attested', 'reason'],
  waive: [...COMMON, 'effectIds', 'reason'],
});

/** The input's string `operationId`, or `null`; a hostile input answers `null`, never a throw. */
function named(input) {
  try {
    return typeof input?.operationId === 'string' ? input.operationId : null;
  } catch {
    return null;
  }
}

function foundryId(value) {
  try {
    return observeCompanionOperationId(value) === value;
  } catch {
    return false;
  }
}

/**
 * The detached input's own refusal, `[reason, messageData]`, before anything is read or sent, by
 * the rules the authority applies again: the command fields and the plan's normal form.
 */
function inputRefusal(kind, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return ['invalid-input', null];
  const key = Object.keys(input).find((name) => !KEYS[kind].includes(name));
  if (key !== undefined) return ['unknown-key', { key }];
  if (kind === 'read') return null;
  if (kind !== 'submit') {
    return readCompanionCommand({ ...input, command: kind }) ? null : ['invalid-input', null];
  }
  if (!foundryId(input.operationId)) return ['invalid-input', null];
  const { decisions } = input.plan ?? {};
  if (Array.isArray(decisions) && decisions.length > 0) return ['decisions-unsupported', null];
  const refusal = companionPlanRefusal(input.plan);
  return refusal ? [refusal, null] : null;
}

/** A thrown value's text, or a fixed one when even that cannot be read. */
function detailOf(error) {
  try {
    return String(error?.message ?? error);
  } catch {
    return 'unreadable error';
  }
}

/** What `kind` sends: the read is local, and a command names itself. */
function send(service, kind, input) {
  if (kind === 'submit') return service.submit(input);
  if (kind === 'read') return service.read(input.operationId);
  return service.command({ ...input, command: kind });
}

/** `{ copy }`, one detached copy of the caller's input with each getter read once, or `null`. */
function detached(input) {
  try {
    return { copy: structuredClone(input) };
  } catch {
    return null;
  }
}

/**
 * One member: `gmOnly` before any read, then `notReady`, then the input, then the authority. Only
 * a detached copy of the input is checked and sent, so a later change by the caller alters
 * nothing. It never throws: a throw answers `operationUnavailable`, which a caller resends under
 * the same id.
 */
async function operationMember(fabricate, kind, input) {
  let operationId = null;
  try {
    if (game.user?.isGM !== true) {
      return companionOperationResult('gmOnly', { operationId: named(input) });
    }
    if (fabricate.ready !== true) {
      return companionOperationResult('notReady', { operationId: named(input) });
    }
    const cloned = detached(input);
    if (!cloned) return companionOperationResult(invalidOperation, { reason: 'invalid-input' });
    const { copy } = cloned;
    operationId = named(copy);
    const refusal = inputRefusal(kind, copy);
    if (refusal) {
      const [reason, messageData] = refusal;
      return companionOperationResult(invalidOperation, { operationId, reason, messageData });
    }
    const service = fabricate.companionOperations;
    if (!service) {
      return companionOperationResult(operationUnavailable, {
        operationId,
        reason: 'service-unavailable',
      });
    }
    const answer = await send(service, kind, copy);
    return companionOperationAnswer(answer, service.recoveryStatus?.() ?? {});
  } catch (error) {
    const messageData = { detail: detailOf(error) };
    const reason = 'authority-unavailable';
    return companionOperationResult(operationUnavailable, { operationId, reason, messageData });
  }
}

export const companionOperationFacade = {
  /** GM-only; companion-api § Companion Operation Members. Submit one whole plan. */
  async submitCompanionOperation(input) {
    return operationMember(this, 'submit', input);
  },

  /** GM-only. Read this browser's copy only: no claim, server call, write or recovery pass. */
  async readCompanionOperation(input) {
    return operationMember(this, 'read', input);
  },

  /** GM-only. Rerun one effect whose phase is `knownFailure`. */
  async retryCompanionOperation(input) {
    return operationMember(this, 'retry', input);
  },

  /** GM-only. Record whether an uncertain subwrite was applied. */
  async attestCompanionOperation(input) {
    return operationMember(this, 'attest', input);
  },

  /** GM-only. Give up the named effects, completing the record with omissions. */
  async waiveCompanionOperation(input) {
    return operationMember(this, 'waive', input);
  },
};
