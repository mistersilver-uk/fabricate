/**
 * A module socket between relayed-party-currency clients, for the socket suites: `emit` delivers
 * to each recipient as the server-attested sender, and `drop(message)` loses a message in transit.
 */

import {
  PARTY_CURRENCY_SOCKET_KIND,
  createPartyCurrencyRelay,
} from '../../src/systems/companionPartySocket.js';

export const GM = { id: 'user-gm', isGM: true };
export const PLAYER = { id: 'user-player', isGM: false };
export const STRANGER = { id: 'user-stranger', isGM: false };
const USERS = new Map([GM, PLAYER, STRANGER].map((user) => [user.id, user]));
export const COIN = { type: 'currency', name: 'gp', quantity: 1 };

export function makeBus({ drop = () => false } = {}) {
  const clients = new Map();
  const sent = [];
  let counter = 0;
  const connect = (user, options = {}) => {
    const relay = createPartyCurrencyRelay({
      currentUser: () => user,
      activeGM: () => (options.noGm ? null : GM),
      getUser: (id) => USERS.get(id) ?? null,
      emit: (message, { recipients }) => {
        sent.push({ from: user.id, message: structuredClone(message), recipients });
        if (drop(message)) return;
        for (const id of recipients) clients.get(id)?.handleSocketMessage(message, user.id);
      },
      randomId: () => `id-${++counter}`,
      answer: options.answer ?? (async () => ({ status: 'answered', readings: [] })),
      timeoutMs: options.timeoutMs ?? 1000,
      ...(options.deadlineMs && { deadlineMs: options.deadlineMs }),
      ...(options.allowSender && { allowSender: options.allowSender }),
    });
    clients.set(user.id, relay);
    return relay;
  };
  return { connect, sent, clients };
}

/** A raw request as a hostile client would write it. */
export const rawRequest = (overrides = {}) => ({
  kind: PARTY_CURRENCY_SOCKET_KIND.REQUEST,
  operationId: 'p1',
  partyId: 'p1',
  requestId: 'req-1',
  sessionId: 'sess-1',
  costs: [COIN],
  ...overrides,
});

/** One turn of the event loop, so queued sends and microtask-started answers have run. */
export const tick = () => new Promise((resolve) => setImmediate(resolve));
