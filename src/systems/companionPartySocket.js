/**
 * The relayed party currency read, on the companion-operation module socket and its relay: a
 * player in a `macro` world asks the elected GM for the currency readings of a party they belong
 * to. The wire carries the party id and the currency costs only, never a user id; the GM answers
 * the server-attested sender alone, after its own membership check, and a flood is refused.
 */

import { POOLED_COST_TYPES } from './companionContract.js';
import { createRelay } from './companionOperationAuthority.js';
import { PARTY_RELAYED_COSTS_MAX } from './companionPartyHoldings.js';
import { createDepletionRateLimiter } from './gatheringNodeSocket.js';

/** Request/reply discriminators, beside the companion operation's own. */
export const PARTY_CURRENCY_SOCKET_KIND = Object.freeze({
  REQUEST: 'fabricate.companionPartyCurrency.request',
  REPLY: 'fabricate.companionPartyCurrency.reply',
});

/** Relayed reads one sender may have answered per window. */
export const PARTY_CURRENCY_RATE_LIMIT = 20;

/** Rolling window for {@link PARTY_CURRENCY_RATE_LIMIT}, in milliseconds. */
export const PARTY_CURRENCY_RATE_WINDOW_MS = 60_000;

/** How long a player waits for the GM before reading the currency as unseen. */
export const PARTY_CURRENCY_TIMEOUT_MS = 10_000;

/** The longest party id a request may carry. */
const PARTY_ID_MAX_LENGTH = 64;

const validText = (value, max = 128) =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max;

/** A relayed currency cost: exactly the pooled read's `{ type, name, quantity }`, currency only. */
function isRelayedCost(cost) {
  if (!cost || typeof cost !== 'object' || Array.isArray(cost)) return false;
  const keys = Object.keys(cost);
  return (
    keys.length === 3 &&
    cost.type === POOLED_COST_TYPES.currency &&
    Object.hasOwn(cost, 'name') &&
    Object.hasOwn(cost, 'quantity')
  );
}

/** Whether a request is well formed; a malformed one is dropped and spends no budget. */
function isRelayedRequest(payload) {
  return (
    validText(payload?.partyId, PARTY_ID_MAX_LENGTH) &&
    payload.operationId === payload.partyId &&
    validText(payload.requestId) &&
    validText(payload.sessionId) &&
    Array.isArray(payload.costs) &&
    payload.costs.length > 0 &&
    payload.costs.length <= PARTY_RELAYED_COSTS_MAX &&
    payload.costs.every(isRelayedCost)
  );
}

/**
 * The relay on both sides. `request` sends from a player's client; `handleSocketMessage` settles a
 * reply there, and on the elected GM's client answers a request through
 * `answer({ partyId, costs }, sender)`, one at a time per sender and within the rate limit.
 */
export function createPartyCurrencyRelay({
  currentUser,
  activeGM,
  getUser,
  emit,
  randomId,
  answer,
  allowSender = createDepletionRateLimiter({
    limit: PARTY_CURRENCY_RATE_LIMIT,
    windowMs: PARTY_CURRENCY_RATE_WINDOW_MS,
  }),
  timeoutMs = PARTY_CURRENCY_TIMEOUT_MS,
}) {
  const sessionId = randomId();
  const { relay, acceptReply } = createRelay({
    currentUser,
    activeGM,
    getUser,
    emit,
    sessionId,
    timeoutMs,
  });
  const inFlight = new Set();

  const isElected = () => {
    const user = currentUser?.();
    return user?.isGM === true && validText(user.id) && user.id === activeGM?.()?.id;
  };

  /** Ask the elected GM; `null` when no other GM is connected to ask. */
  async function request({ partyId, costs }) {
    const gm = activeGM?.();
    if (!validText(gm?.id) || gm.id === currentUser?.()?.id) return null;
    const requestId = randomId();
    if (!validText(requestId)) return null;
    const message = { kind: PARTY_CURRENCY_SOCKET_KIND.REQUEST, operationId: partyId };
    return relay({ ...message, requestId, sessionId, partyId, costs }, gm.id);
  }

  async function answerRequest(payload, sender) {
    if (inFlight.has(sender.id) || !allowSender(sender.id)) {
      return { status: 'refused', reason: 'rate-limited' };
    }
    inFlight.add(sender.id);
    try {
      return await answer({ partyId: payload.partyId, costs: payload.costs }, sender);
    } catch (error) {
      console.error('Fabricate | Could not answer a relayed party currency read', error);
      return { status: 'refused', reason: 'readFailed' };
    } finally {
      inFlight.delete(sender.id);
    }
  }

  async function handleSocketMessage(payload, senderId) {
    if (payload?.kind === PARTY_CURRENCY_SOCKET_KIND.REPLY) return acceptReply(payload, senderId);
    if (payload?.kind !== PARTY_CURRENCY_SOCKET_KIND.REQUEST || !isElected()) return null;
    const sender = validText(senderId) ? (getUser?.(senderId) ?? null) : null;
    if (!sender || sender.id !== senderId || !isRelayedRequest(payload)) return null;
    const response = await answerRequest(payload, sender);
    const reply = {
      kind: PARTY_CURRENCY_SOCKET_KIND.REPLY,
      recipientId: senderId,
      operationId: payload.operationId,
      requestId: payload.requestId,
      sessionId: payload.sessionId,
      response,
    };
    emit(reply, { recipients: [senderId] });
    return reply;
  }

  return Object.freeze({ request, handleSocketMessage, sessionId });
}
