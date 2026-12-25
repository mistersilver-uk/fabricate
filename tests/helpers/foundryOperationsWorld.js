/**
 * A fake world for the operations check's scenario bodies: real wire gates in front of a small
 * server that answers claim creates and deletes, item creates and module messages the way Foundry
 * does, and pages that run each `evaluate` against a small `game` of their own. `faults` turn one
 * part of the product wrong, so a test can show a scenario fails on it.
 */

import { SESSION_USERS } from '../../scripts/lib/foundrySessions.js';
import {
  CLAIM_PAGE_ID,
  MARKER_FLAG_KEY,
  createPageWire,
  parseFrame,
} from '../../scripts/lib/foundryWireGate.js';
import { COMPANION_OPERATION_SOCKET_KIND } from '../../src/systems/companionOperationAuthority.js';

export const DUPLICATE = `The _id [${CLAIM_PAGE_ID}] already exists within the parent collection`;
export const CLOSED = 'page.evaluate: Target page, context or browser has been closed';
export const GM_ID = 'gamemasterAAAAA';
const REQUEST = COMPANION_OPERATION_SOCKET_KIND.REQUEST;
const REPLY = COMPANION_OPERATION_SOCKET_KIND.REPLY;
const USER_OF = { A1: GM_ID, A2: GM_ID, B: SESSION_USERS.B.id, C: SESSION_USERS.C.id };

export const tick = () => new Promise((resolve) => setImmediate(resolve));

const appliedRecord = (operationId, revision = 3) => ({
  operationId,
  revision,
  state: 'completed',
  effectStates: [
    {
      effectId: 'award',
      phase: 'applied',
      evidence: { subwrites: [{ phase: 'applied', receipt: { placed: 1 }, failure: null }] },
    },
  ],
});

const unprovenRecord = (operationId) => ({
  operationId,
  revision: 3,
  state: 'reviewRequired',
  effectStates: [
    {
      effectId: 'award',
      phase: 'reviewRequired',
      evidence: {
        subwrites: [{ phase: 'uncertain', receipt: null, failure: { reason: 'recoveryUnproven' } }],
      },
    },
  ],
});

/** The world, its server state and the scenario context over it. */
export function fakeWorld(faults = {}) {
  const server = { claim: null, operations: {}, requests: {}, items: {}, consoleErrors: [] };
  const sessions = {};
  let nextAck = 1;

  const deliver = (label, raw) => {
    const session = sessions[label];
    if (session && !session.page.isClosed()) session.wire.receive(session.socket, 'in', raw);
  };
  const broadcast = (from, request, result) => {
    const raw = `42${JSON.stringify(['modifyDocument', { userId: USER_OF[from], request, result }])}`;
    for (const label of Object.keys(sessions)) if (label !== from) deliver(label, raw);
  };

  /** What the server does with one forwarded write. */
  function answerWrite(label, request) {
    const { type, action, operation } = request;
    if (type === 'JournalEntryPage' && action === 'create') {
      if (server.claim && !faults.acceptDuplicate) {
        return { error: { message: faults.refusal ?? DUPLICATE } };
      }
      server.claim = { claimId: `claim-${label}`, holder: label };
      return { result: operation.data };
    }
    if (type === 'JournalEntryPage' && action === 'delete') {
      server.claim = null;
      return { result: operation.ids };
    }
    if (type === 'Item' && action === 'create') {
      const actorId = operation.parentUuid.split('.', 2)[1];
      server.items[actorId] = [...(server.items[actorId] ?? []), ...operation.data];
    }
    return { result: operation.data };
  }

  function handle(label, raw) {
    const parsed = parseFrame(raw);
    const [event, request] = parsed.args;
    if (event !== 'modifyDocument') return;
    const response = answerWrite(label, request);
    setImmediate(() => {
      deliver(label, `43${parsed.ackId}${JSON.stringify([response])}`);
      if (response.error) return;
      const result = request.action === 'delete' ? request.operation.ids : request.operation.data;
      broadcast(label, request, result);
      if (request.type === 'Item' && faults.markTwice) broadcast(label, request, result);
    });
  }

  /** One write from `label`'s page, answered by the server through the gate. */
  async function write(label, type, action, operation) {
    const { wire, socket } = sessions[label];
    const ackId = nextAck++;
    const from = wire.cursor();
    wire.receive(
      socket,
      'out',
      `42${ackId}${JSON.stringify(['modifyDocument', { type, action, operation }])}`
    );
    const isAck = (entry) => entry.frame.kind === 'ack' && entry.frame.ackId === ackId;
    return (await wire.waitFor(isAck, { from, timeoutMs: 60_000 })).frame.response;
  }

  /** The elected GM's run of one operation in tab `label`, as the product does it. */
  async function runAsGm(label, { operationId, plan }) {
    const page = {
      _id: CLAIM_PAGE_ID,
      flags: { fabricate: { journalRunClaimId: `claim-${label}` } },
    };
    const claim = await write(label, 'JournalEntryPage', 'create', { keepId: true, data: [page] });
    if (claim.error) {
      if (!faults.noNotice) notice(label, claim.error.message);
      return { outcome: 'operationUnavailable', operationId };
    }
    server.requests[`request-${operationId}`] = { status: 'processing', operationId };
    const marker = { operationId, effectId: 'award', subwriteId: 'r0.a0' };
    const quantity = faults.doubleQuantity ? 2 : 1;
    const item = {
      _id: `item${operationId}`,
      flags: { fabricate: { [MARKER_FLAG_KEY]: marker } },
      system: { quantity },
    };
    const parentUuid = `Actor.${plan.actorId}`;
    await write(label, 'Item', 'create', { parentUuid, data: [item] });
    if (faults.runTwice) {
      await write(label, 'Item', 'create', {
        parentUuid,
        data: [{ ...item, _id: `again${operationId}` }],
      });
    }
    server.operations[operationId] = appliedRecord(operationId);
    if (faults.duplicateRecord) server.operations[`copy${operationId}`] = { operationId };
    server.requests[`request-${operationId}`].status = 'completed';
    await write(label, 'JournalEntryPage', 'delete', { ids: [CLAIM_PAGE_ID] });
    const state = faults.wrongAnswer ? 'pending' : 'completed';
    return { outcome: 'operationAccepted', operationId, operation: { state } };
  }

  function notice(label, text) {
    server.consoleErrors.push({ label, text, seq: server.consoleErrors.length });
  }

  /** A module message arriving on one of A's tabs: a request from a GM runs, any other is refused. */
  const answering = new Map();
  function onPage(label, raw) {
    const parsed = parseFrame(raw);
    const [event, payload, senderId] = parsed.args ?? [];
    if (event !== 'module.fabricate' || payload?.kind !== REQUEST) return;
    const sender = faults.senderFromPayload ? (payload.senderId ?? senderId) : senderId;
    const isGm = [GM_ID, SESSION_USERS.B.id].includes(sender);
    const reply = (response) => {
      const message = { kind: REPLY, requestId: payload.requestId, response };
      sessions[label].wire.receive(
        sessions[label].socket,
        'out',
        `42${JSON.stringify(['module.fabricate', message])}`
      );
    };
    if (!isGm) return reply({ status: 'refused', reason: 'gm-required' });
    const running = runAsGm(label, { operationId: payload.operationId, plan: payload.plan });
    answering.get(payload.operationId)?.(running);
    return running.then((answer) => answer.outcome === 'operationAccepted' && reply(answer));
  }

  function makeSession(label) {
    const wire = createPageWire({ label, now: () => 0 });
    let closed = false;
    const socket = wire.openSocket({
      toServer: (raw) => handle(label, raw),
      toPage: (raw) => onPage(label, raw),
      close() {},
    });
    const session = { label, wire, socket, userId: USER_OF[label] ?? SESSION_USERS.P.id };
    session.page = {
      isClosed: () => closed,
      async close() {
        closed = true;
        session.onClose?.();
      },
      waitForFunction: async () => true,
      evaluate: async (fn, argument) => runInPage(label, fn, argument),
    };
    sessions[label] = session;
    return session;
  }

  /**
   * Run `fn` against the page's own `game`, with copies in and out as Playwright makes them. The
   * global stands only while `fn` runs up to its first await, so no two pages share one: a page
   * call reads `game` before it waits.
   */
  async function runInPage(label, fn, argument) {
    const before = Object.getOwnPropertyDescriptor(globalThis, 'game');
    const value = pageGame(label);
    Object.defineProperty(globalThis, 'game', { value, configurable: true, writable: true });
    let answer;
    try {
      answer = fn(structuredClone(argument));
    } finally {
      if (before) Object.defineProperty(globalThis, 'game', before);
      else delete globalThis.game;
    }
    return structuredClone(await answer);
  }

  /** The `game` a page's calls see: the server reads, module messages and the release facade. */
  function pageGame(label) {
    const read = ({ type, operation }) =>
      type === 'Actor'
        ? [{ _id: operation.query._id, items: server.items[operation.query._id] ?? [] }]
        : [];
    return {
      userId: sessions[label].userId,
      socket: {
        emit(event, payload, third) {
          if (event === 'modifyDocument') return third({ result: read(payload) });
          return emitFrom(label, payload, third.recipients);
        },
      },
      fabricate: { reconcileJournalRunAuthority: ({ claimId }) => release(claimId) },
    };
  }

  /** A GM's release of the claim: the ledger change starts the GM left's own recovery pass. */
  function release(claimId) {
    if (server.claim?.claimId !== claimId) return { success: false, reason: 'claim-moved' };
    server.claim = null;
    for (const request of Object.values(server.requests)) {
      if (request.status !== 'processing') continue;
      request.status = 'reconciled';
      if (faults.noPassOnRelease) continue;
      server.operations[request.operationId] = faults.probeMisreads
        ? appliedRecord(request.operationId)
        : unprovenRecord(request.operationId);
    }
    return { success: true, disposition: 'reconciled' };
  }

  /** A page emitting a module message, which the server stamps with its own user's id. */
  function emitFrom(label, message, recipients) {
    const raw = `42${JSON.stringify(['module.fabricate', message, sessions[label].userId])}`;
    for (const tab of ['A1', 'A2']) if (recipients.includes(USER_OF[tab])) deliver(tab, raw);
  }

  /** B's relay: the request reaches every socket of A's user, and the first tab that runs answers. */
  function relay({ operationId, plan }) {
    const message = {
      kind: REQUEST,
      operationId,
      plan,
      requestId: `r${operationId}`,
      sessionId: 's',
    };
    const raw = `42${JSON.stringify(['module.fabricate', message, SESSION_USERS.B.id])}`;
    const answer = new Promise((resolve) =>
      answering.set(operationId, (running) => {
        answering.delete(operationId);
        resolve(running);
      })
    );
    for (const tab of ['A1', 'A2']) deliver(tab, raw);
    return answer.then((running) => running);
  }

  for (const label of ['A1', 'A2', 'B']) makeSession(label);

  let ids = 0;
  const ctx = {
    sessions,
    log() {},
    freshId: () => `Operation${String((ids += 1)).padStart(7, '0')}`,
    awardPlan: ({ actorId }) => ({ actorId }),
    submit(label, input) {
      if (label === 'B') return relay(input);
      const closedPage = new Promise((resolve) => {
        sessions[label].onClose = () => resolve({ thrown: CLOSED });
      });
      return Promise.race([runAsGm(label, input), closedPage]);
    },
    submissionState: async () => null,
    createActor: async (name) => {
      const id = name.replaceAll(/\W/g, '');
      return { id, uuid: `Actor.${id}` };
    },
    readLedger: async () => ({
      claim: server.claim ? { claimId: server.claim.claimId, requestId: 'r' } : null,
      requests: structuredClone(server.requests),
      operations: structuredClone(server.operations),
    }),
    join: async (label) => makeSession(label),
    consoleCursor: () => server.consoleErrors.length,
    consoleErrorsSince: (from) => server.consoleErrors.slice(from),
    async waitForConsoleError(predicate, { from }) {
      for (let i = 0; i < 20; i += 1) {
        const found = server.consoleErrors.slice(from).find((error) => predicate(error));
        if (found) return found;
        await tick();
      }
      throw new Error('no notice');
    },
    async closeWindow({ submissions }) {
      const settled = await Promise.all(
        submissions.map(async ({ label, promise }) => ({
          label,
          state: 'settled',
          answer: await promise,
        }))
      );
      return { settled, hung: [], passes: { A1: 'idle', A2: 'idle' } };
    },
  };
  return { ctx, server };
}
