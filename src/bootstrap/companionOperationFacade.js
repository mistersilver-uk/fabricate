/**
 * The companion operation half of the contract on `game.fabricate`: submit, read, and the three
 * GM commands, over the composed operation authority. Method shorthand, for the reason
 * `./gatheringFacade.js` states.
 */

import {
  COMPANION_OPERATION_OUTCOMES,
  companionOperationAnswer,
  companionOperationResult,
} from '../systems/companionOperationContract.js';
import { companionStorableRefusal } from '../systems/companionOperationRecord.js';

const { invalidOperation, operationUnavailable } = COMPANION_OPERATION_OUTCOMES;

const COMMON = ['operationId', 'commandId', 'expectedRevision'];
const KEYS = Object.freeze({
  submit: ['operationId', 'plan'],
  read: ['operationId'],
  retry: [...COMMON, 'effectId'],
  attest: [...COMMON, 'effectId', 'subwriteId', 'attested', 'reason'],
  waive: [...COMMON, 'effectIds', 'reason'],
});

const named = (input) => (typeof input?.operationId === 'string' ? input.operationId : null);

/** The input's own refusal, `[reason, messageData]`, before anything is read or sent. */
function inputRefusal(kind, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return ['invalid-input', null];
  const key = Object.keys(input).find((name) => !KEYS[kind].includes(name));
  if (key !== undefined) return ['unknown-key', { key }];
  if (kind !== 'submit') return null;
  const { decisions } = input.plan ?? {};
  if (Array.isArray(decisions) && decisions.length > 0) return ['decisions-unsupported', null];
  const unstorable = companionStorableRefusal(input.plan);
  return unstorable ? [unstorable, null] : null;
}

/** What `kind` sends: the read is local, and a command names itself. */
function send(service, kind, input) {
  if (kind === 'submit') return service.submit(input);
  if (kind === 'read') return service.read(input.operationId);
  return service.command({ ...input, command: kind });
}

/**
 * One member: `gmOnly` before any read, then `notReady`, then the input, then the authority. It
 * never throws: a throw answers `operationUnavailable`, which a caller resends under the same id.
 */
async function operationMember(fabricate, kind, input) {
  const operationId = named(input);
  try {
    if (game.user?.isGM !== true) return companionOperationResult('gmOnly', { operationId });
    if (fabricate.ready !== true) return companionOperationResult('notReady', { operationId });
    const refusal = inputRefusal(kind, input);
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
    const answer = await send(service, kind, { ...input });
    return companionOperationAnswer(answer, service.recoveryStatus?.() ?? {});
  } catch (error) {
    const messageData = { detail: String(error?.message ?? error) };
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
