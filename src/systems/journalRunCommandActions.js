/** The journal-run command actions, their request shape, request id and authorization. */
import {
  GROUP_COMMAND_ACTIONS,
  groupBoundOperation,
  hostRunRefusal,
  releasesGroupRoll,
  validGroupRequest,
} from './groupCheck/groupCommandGuard.js';
import { validTakeActionRequest } from './iterative/iterativeJournalOperation.js';
import { JOURNAL_RUN_REFUSALS, refusalReply } from './iterative/iterativeRefusals.js';
import { authorizeAwardChoice, validAwardChoicePayload } from './journalRunAwardChoice.js';
import { validText } from './journalRunReply.js';

/** The journal-run command actions the authority mutates a run for. */
export const MUTATING_ACTIONS = new Set([
  'start',
  'beginStep',
  'execute',
  'pause',
  'resume',
  'setCompletionMode',
  'setSelection',
  'cancel',
  'chooseAward',
  'takeAction',
  'settleRest',
  'advanceTime',
  ...GROUP_COMMAND_ACTIONS,
]);

/** The actions that may prepare a check and settle it under a one-use prepare token. */
export const CHECKED_ACTIONS = new Set(['execute', 'takeAction', 'contribute']);

/** The action a `releaseCheck` releases the token of: its payload's `releases`, else `execute`. */
export const releasedAction = (payload) =>
  CHECKED_ACTIONS.has(payload?.releases) ? payload.releases : 'execute';

/** The run a command is addressed to: none for a start, else the operation's read with its request. */
export const lookupRun = async (operation, actor, request) =>
  request.action === 'start' ? null : operation.getRun?.({ actor, runId: request.runId, request });

/** The operation a command's grants and prepare token are bound to. */
export const boundOperation = (request, run) =>
  request.action === 'releaseCheck' && !releasesGroupRoll(request)
    ? releasedAction(request.payload)
    : groupBoundOperation(request, run);

export function validRequest(request) {
  if (!validText(request?.requestId) || !validText(request?.sessionId)) return false;
  if (!validText(request?.actorUuid) || !validText(request?.runType)) return false;
  if (!MUTATING_ACTIONS.has(request?.action) && request?.action !== 'releaseCheck') return false;
  if (request.action !== 'start' && !validText(request?.runId)) return false;
  if (request.action === 'chooseAward' && !validAwardChoicePayload(request.payload)) return false;
  if (request.action === 'takeAction' && !validTakeActionRequest(request)) return false;
  if (!validGroupRequest(request)) return false;
  return Number.isInteger(request?.expectedRevision) && request.expectedRevision >= 0;
}

/**
 * Only an award-choice settle (`chooseAward`) keeps the request id its caller names, so an API
 * caller can replay it from the ledger; any other command mints its own, as a check's follow-up
 * sends must.
 */
export function requestIdFor(command, randomId) {
  const kept = command.action === 'chooseAward' && validText(command.requestId);
  return kept ? command.requestId : randomId();
}

/** A time advance is a GM act, judged on the server-attested sender and nothing else. */
const authorizeGmSender = (context) =>
  context.sender?.isGM === true || refusalReply(JOURNAL_RUN_REFUSALS.gmRequired);

/**
 * An award-choice settle (`chooseAward`) spends nothing, so the sender's owner-or-GM check is its
 * whole authorization.
 */
function ownAuthorizer(request, operation) {
  if (request.action === 'advanceTime') return authorizeGmSender;
  return request.action === 'chooseAward' ? authorizeAwardChoice : operation.authorize;
}

/** Every authorization first refuses an action a run's open group check holds back. */
export function commandAuthorizer(request, operation) {
  const authorize = ownAuthorizer(request, operation);
  return (context) => hostRunRefusal(request, context.run) ?? authorize?.(context);
}
