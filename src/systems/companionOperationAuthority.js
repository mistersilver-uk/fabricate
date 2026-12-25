import { thrownText } from './companionEffectSupport.js';
import {
  createCommandUnderClaim,
  isCompanionCommandPayload,
  readCompanionCommand,
} from './companionOperationCommands.js';
import {
  COMPANION_REQUEST_ID_MAX,
  companionStorableRefusal,
  isExecutableCompanionRecord,
  observeCompanionOperationId,
} from './companionOperationRecord.js';
import { createCompanionOperationRecovery } from './companionOperationRecovery.js';
import { readLocalCompanionOperation } from './companionOperationStore.js';
import { companionOperationView } from './companionOperationView.js';
import { JOURNAL_RUN_CLAIM_PAGE_ID } from './journalRunAuthority.js';
import { JOURNAL_RUN_COMMAND_TIMEOUT_MS } from './journalRunCommands.js';

/** Request/reply discriminators multiplexed on the existing module socket, distinct from runs. */
export const COMPANION_OPERATION_SOCKET_KIND = Object.freeze({
  REQUEST: 'fabricate.companionOperation.request',
  REPLY: 'fabricate.companionOperation.reply',
});

/** How long a relaying GM waits for the elected GM's reply before reporting it indeterminate. */
export const COMPANION_OPERATION_TIMEOUT_MS = JOURNAL_RUN_COMMAND_TIMEOUT_MS;

/** Acceptance outcomes whose stored record may go on to the executor, after rereading it. */
const CONTINUABLE_ACCEPTANCE = new Set(['accepted', 'duplicate']);

/**
 * Refusals a losing browser of the same elected GM User answers with silence; a command whose
 * request id is already audited is another browser's copy of the same delivery.
 */
const CONTENTION_REASONS = new Set([
  'claim-held',
  'recovery-pending',
  'request-not-replayable',
  'request-already-applied',
]);

/**
 * Whether a browser of the elected User keeps `response` to itself, so a browser that lost the
 * claim cannot settle the requester before the winner's answer: contention, the incoming request's
 * own prior record, or a retained claim guarding the incoming request.
 */
function keepsSilent(response, retained, requestId) {
  if (response?.status !== 'unavailable') return false;
  if (CONTENTION_REASONS.has(response.reason)) return true;
  return response.reason === 'recovery-required' && retained?.requestId === requestId;
}

function validText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

const envelopeId = (value) => validText(value) && value.length <= COMPANION_REQUEST_ID_MAX;

/** The one refusal shape; `reason` is a stable code, never prose. */
function refused(operationId, reason) {
  return { status: 'refused', operationId, reason };
}

function unavailable(operationId, reason) {
  return { status: 'unavailable', operationId, reason };
}

/**
 * The operation id a submission names, or the refusal for it. The claim page's fixed id is itself
 * a syntactically valid operation id, and sharing the ledger makes it the one id that must never be
 * accepted; every other id is used exactly as given.
 */
function checkedOperationId(value) {
  let operationId;
  try {
    operationId = observeCompanionOperationId(value);
  } catch {
    return { refusal: { status: 'invalidInput', operationId: null } };
  }
  if (operationId === JOURNAL_RUN_CLAIM_PAGE_ID) {
    return { refusal: refused(operationId, 'reserved-operation-id') };
  }
  return { operationId };
}

/**
 * Accept under a held claim, then continue only through proven steps: every step after an awaited
 * acceptance proves the claim again before it may go on.
 */
function createClaimedAcceptance({ createStore, clock, executor }) {
  // `run` stands in for the executor, so a recovery pass can read the summary it answers.
  async function continueAccepted({ store, operationId, accepted, heldClaim, run = executor }) {
    const observed = { status: accepted.status, operationId, record: accepted.record };
    if (!(await heldClaim.claimStillHeld())) {
      return { ...observed, continued: false, reason: 'claim-lost' };
    }
    const stored = await store.read(operationId);
    if (stored.status !== 'found') {
      return { ...observed, continued: false, reason: 'record-unavailable' };
    }
    const current = { ...observed, record: stored.record };
    if (!isExecutableCompanionRecord(stored.record)) return { ...current, continued: false };
    if (!(await heldClaim.claimStillHeld())) {
      return { ...current, continued: false, reason: 'claim-lost' };
    }
    if (typeof run !== 'function') return { ...current, continued: false };
    let ran;
    try {
      ran = await run({ record: structuredClone(stored.record), heldClaim });
    } catch (error) {
      // Whatever the executor had begun is uncertain, so the claim is retained for reconciliation.
      return {
        ...current,
        continued: true,
        reason: 'executor-failed',
        message: thrownText(error),
        recoveryRequired: true,
      };
    }
    const after = await store.read(operationId);
    const settled = {
      ...current,
      record: after.status === 'found' ? after.record : current.record,
      continued: true,
    };
    // A claim lost after an intent was recorded leaves a write that may still land elsewhere.
    if (ran?.recoveryRequired === true) {
      return { ...settled, reason: ran.reason ?? 'claim-lost', recoveryRequired: true };
    }
    return settled;
  }

  async function acceptUnderClaim({ operationId, plan }, helpers) {
    const heldClaim = helpers?.heldClaim;
    if (!heldClaim) return unavailable(operationId, 'claim-context-unavailable');
    let store;
    try {
      store = createStore({
        ledger: heldClaim.ledger,
        readAuthoritativeLedger: heldClaim.readAuthoritativeLedger,
        clock,
      });
    } catch {
      return unavailable(operationId, 'store-unavailable');
    }
    const accepted = await store.accept({ operationId, plan });
    if (!CONTINUABLE_ACCEPTANCE.has(accepted.status)) {
      return { ...accepted, operationId, continued: false };
    }
    return continueAccepted({ store, operationId, accepted, heldClaim });
  }

  return { acceptUnderClaim, continueAccepted };
}

/** The relaying side: pending requests, their timeouts, and the only replies that settle them. */
export function createRelay({ currentUser, activeGM, getUser, emit, sessionId, timeoutMs }) {
  const pending = new Map();

  /** Settle only the exact pending request this reply names, from the elected GM alone. */
  function acceptReply(payload, senderId) {
    const gm = activeGM?.();
    if (!gm?.id || senderId !== gm.id || getUser?.(senderId)?.isGM !== true) return false;
    if (payload?.recipientId !== currentUser?.()?.id || payload.sessionId !== sessionId) {
      return false;
    }
    const tracked = pending.get(payload.requestId);
    if (!tracked || tracked.operationId !== payload.operationId) return false;
    clearTimeout(tracked.timer);
    pending.delete(payload.requestId);
    tracked.resolve(payload.response);
    return true;
  }

  /** Relay to the elected GM User; the emit acknowledgement confirms the relay, nothing more. */
  function relay(request, gmId) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.delete(request.requestId);
        // Unknown, not failed: the operation may still be accepted under the same identity.
        resolve({
          status: 'pending',
          operationId: request.operationId,
          indeterminate: true,
          reason: 'timeout',
        });
      }, timeoutMs);
      pending.set(request.requestId, { operationId: request.operationId, resolve, timer });
      try {
        emit(request, { recipients: [gmId] });
      } catch {
        // A relay that could not be sent may still have reached the server; keep waiting.
      }
    });
  }

  return { relay, acceptReply };
}

/** Whether this realm's User is the GM User Foundry elected (`activeGM`). */
function electedCheck(currentUser, activeGM) {
  return () => {
    const user = currentUser?.();
    return user?.isGM === true && validText(user.id) && user.id === activeGM?.()?.id;
  };
}

function buildReply(payload, recipientId, response) {
  return {
    kind: COMPANION_OPERATION_SOCKET_KIND.REPLY,
    recipientId,
    operationId: payload.operationId,
    requestId: payload.requestId,
    sessionId: payload.sessionId,
    response,
  };
}

/** Submission and command ingress; `senderId` is the attested sender, never a payload field. */
function createIngress(deps) {
  const { authority, getUser, currentUser, activeGM, randomId, sessionId } = deps;
  const { realmIsElected, relay, recover, acceptUnderClaim, commandUnderClaim } = deps;

  /** A GM sender, a valid operation id and envelope, as `{ operationId, request }` or a refusal. */
  function admit(payload, senderId) {
    const sender = getUser?.(senderId) ?? null;
    const checked = checkedOperationId(payload?.operationId);
    if (sender?.isGM !== true) {
      return { refusal: refused(checked.operationId ?? null, 'gm-required') };
    }
    if (checked.refusal) return checked;
    const { operationId } = checked;
    if (!envelopeId(payload?.requestId) || !envelopeId(payload?.sessionId)) {
      return { refusal: { status: 'invalidInput', operationId } };
    }
    const { requestId, sessionId: senderSession } = payload;
    return { operationId, request: { requestId, operationId, senderId, sessionId: senderSession } };
  }

  async function underClaim({ operationId, request }, task) {
    if (!realmIsElected()) return unavailable(operationId, 'active-gm-required');
    const response = await recover.during(() => authority.run(request, task));
    if (typeof response?.status === 'string') return response;
    // The authority refused or failed before any companion answer existed.
    return unavailable(operationId, response?.reason ?? 'authority-unavailable');
  }

  /** Accept one submission on the elected GM's browser; a payload naming `command` is refused. */
  async function handleSubmission(submission, senderId) {
    const admitted = admit(submission, senderId);
    if (admitted.refusal) return admitted.refusal;
    const { operationId } = admitted;
    if (Object.hasOwn(submission, 'command')) return { status: 'invalidInput', operationId };
    // Refused before the claim, so such a plan writes nothing, the claim page included.
    const unstorable = companionStorableRefusal(submission.plan);
    if (unstorable) return { status: 'invalidInput', operationId, reason: unstorable };
    if (Array.isArray(submission.plan?.decisions) && submission.plan.decisions.length > 0) {
      return { status: 'invalidInput', operationId, reason: 'decisions-unsupported' };
    }
    const accept = { operationId, plan: submission.plan };
    return underClaim(admitted, (helpers) => acceptUnderClaim(accept, helpers));
  }

  async function handleCommand(payload, senderId) {
    const admitted = admit(payload, senderId);
    if (admitted.refusal) return admitted.refusal;
    const input = readCompanionCommand(payload);
    if (!input) return { status: 'invalidInput', operationId: admitted.operationId };
    const command = { input, userId: senderId, requestId: payload.requestId };
    return underClaim(admitted, (helpers) => commandUnderClaim(command, helpers));
  }

  /** A command names `command` and no `plan`; every other request is a submission. */
  const handleRequest = (payload, senderId) =>
    isCompanionCommandPayload(payload)
      ? handleCommand(payload, senderId)
      : handleSubmission(payload, senderId);

  /**
   * Send `fields` from this browser. The elected GM's own browser hands it to `handle` directly;
   * any other GM relays; a non-GM is refused before anything is sent.
   */
  async function send(fields, handle) {
    const user = currentUser?.();
    const checked = checkedOperationId(fields.operationId);
    if (user?.isGM !== true) return refused(checked.operationId ?? null, 'gm-required');
    if (checked.refusal) return checked.refusal;
    const gm = activeGM?.();
    if (!gm?.id) return unavailable(checked.operationId, 'active-gm-missing');
    const requestId = randomId();
    if (!validText(requestId)) return unavailable(checked.operationId, 'random-id-unavailable');
    const message = { ...fields, operationId: checked.operationId, requestId, sessionId };
    if (realmIsElected()) return handle(message, user.id);
    return relay({ ...message, kind: COMPANION_OPERATION_SOCKET_KIND.REQUEST }, gm.id);
  }

  return {
    handleSubmission,
    handleRequest,
    submit: (fields) => send(fields, handleSubmission),
    command: (fields) => send(fields, handleCommand),
  };
}

/**
 * One operation from this browser's copy of the ledger as `{ status: 'found', operationId,
 * operation }`, `operation` being its status view, or the local read's other answer. It takes no
 * claim, makes no server call, writes nothing and starts no recovery pass.
 */
function readLocal({ readLocalLedger, recover }, value) {
  const { operationId, refusal } = checkedOperationId(value);
  if (refusal) return refusal;
  let ledger;
  try {
    ledger = readLocalLedger();
  } catch {
    ledger = null;
  }
  const stored = readLocalCompanionOperation(ledger, operationId);
  if (stored.status !== 'found') return { ...stored, operationId };
  const operation = companionOperationView(stored.record, recover.status(ledger));
  return { status: 'found', operationId, operation };
}

/**
 * Route companion operation submissions and GM commands through the elected GM's one durable claim.
 *
 * Any server-attested GM may submit or command. The elected GM's browser runs either under the
 * shared Journal authority claim, so two browsers of the same elected User contend on one claim
 * page rather than both running; a non-elected GM relays over the module socket and awaits a
 * correlated reply. Logical `operationId`, transport `requestId` and browser `sessionId` stay
 * distinct, so a resend may change the last two while naming the same operation.
 *
 * After acceptance, or a command's write, the exact claim is verified, the stored record is reread
 * from the server copy, and the claim is verified again before the injected executor is invoked
 * with that stored record and the held-claim context. Bootstrap wires the effect executor, so
 * effects run for a GM's socket request or command and for `recover()` over a stored record; none
 * of this claims fencing or exactly-once callbacks. An executor summary with
 * `recoveryRequired: true` keeps the run in recovery, as a throw does.
 *
 * @param {object} deps
 * @param {object} deps.authority The shared authority from `createJournalRunAuthority`.
 * @param {Function} deps.createStore `({ledger, readAuthoritativeLedger, clock}) => store`.
 * @param {Function} deps.currentUser This realm's User supplier.
 * @param {Function} deps.activeGM Foundry's elected GM User supplier.
 * @param {Function} deps.getUser Lookup for the server-attested sender id.
 * @param {Function} deps.emit `(message, options) => void` module-socket adapter.
 * @param {Function} deps.randomId Request and session id supplier.
 * @param {Function} deps.clock Wall-clock milliseconds for acceptance timestamps.
 * @param {Function|null} [deps.executor] `async ({record, heldClaim}) => summary`, as
 *   `createCompanionOperationEffectExecutor` builds, with its `inspect`; without one, no accepted
 *   record continues.
 * @param {number} [deps.timeoutMs] Relay reply timeout; expiry never implies failure.
 * @param {Function} [deps.readLocalLedger] This browser's copy of the ledger, for `recover()` and
 *   `read`.
 * @returns {object} Internal `submit`, `command`, `read`, `recoveryStatus`, `handleSubmission`,
 *   `handleSocketMessage` and `recover`.
 */
export function createCompanionOperationAuthority({
  authority,
  createStore,
  currentUser,
  activeGM,
  getUser,
  emit,
  randomId,
  clock,
  executor = null,
  timeoutMs = COMPANION_OPERATION_TIMEOUT_MS,
  readLocalLedger = () => null,
}) {
  const sessionId = randomId();
  const claimed = createClaimedAcceptance({ createStore, clock, executor });
  const { acceptUnderClaim, continueAccepted } = claimed;
  const commandDeps = { createStore, clock, executor, continueAccepted };
  const commandUnderClaim = createCommandUnderClaim(commandDeps);
  const relayDeps = { currentUser, activeGM, getUser, emit, sessionId, timeoutMs };
  const { relay, acceptReply } = createRelay(relayDeps);
  const realmIsElected = electedCheck(currentUser, activeGM);
  const recover = createCompanionOperationRecovery({
    authority,
    createStore,
    clock,
    executor,
    continueAccepted,
    randomId,
    sessionId,
    readLocalLedger,
    isElected: realmIsElected,
    currentUserId: () => currentUser?.()?.id ?? null,
  });
  const ingress = createIngress({
    authority,
    getUser,
    currentUser,
    activeGM,
    randomId,
    sessionId,
    realmIsElected,
    relay,
    recover,
    acceptUnderClaim,
    commandUnderClaim,
  });

  async function handleSocketMessage(payload, senderId) {
    if (payload?.kind === COMPANION_OPERATION_SOCKET_KIND.REPLY) {
      return acceptReply(payload, senderId);
    }
    if (payload?.kind !== COMPANION_OPERATION_SOCKET_KIND.REQUEST) return null;
    if (!realmIsElected()) return null;
    const response = await ingress.handleRequest(payload, senderId);
    // A second browser of the elected User receives the same request.
    if (keepsSilent(response, authority.availability?.().retained, payload.requestId)) return null;
    const reply = buildReply(payload, senderId, response);
    emit(reply, { recipients: [senderId] });
    return reply;
  }

  /**
   * Submit one complete operation plan from this browser.
   * @param {{operationId: string, plan: object}} submission
   */
  const submit = ({ operationId, plan } = {}) => ingress.submit({ operationId, plan });

  /**
   * Send one GM command from this browser, internal and unpublished: `retry`, `attest` or
   * `waive` as companion-api § Companion Operation Commands states. Anything else is refused.
   */
  const command = (input) => ingress.command(isCompanionCommandPayload(input) ? { ...input } : {});

  const read = (operationId) => readLocal({ readLocalLedger, recover }, operationId);
  const recoveryStatus = () => recover.status();
  const { handleSubmission } = ingress;
  const service = { submit, command, handleSubmission, handleSocketMessage, acceptReply, recover };
  return Object.freeze({ ...service, read, recoveryStatus, sessionId });
}
