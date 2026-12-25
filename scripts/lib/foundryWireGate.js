/**
 * The wire gate: parses and classifies the Engine.IO and Socket.IO text frames of one page's game
 * websocket, holds a frame together with every later frame in its direction, drops by closing the
 * socket, and lets a caller wait on a captured frame. Only `routePageWire` touches Playwright.
 */

import { COMPANION_EFFECT_MARKER_KEY } from '../../src/config/flags.js';
import { COMPANION_OPERATION_RECORD_FLAG } from '../../src/systems/companionOperationStore.js';
import { JOURNAL_RUN_CLAIM_PAGE_ID } from '../../src/systems/journalRunAuthority.js';

export { AUTHORITY_STATE_FLAG as LEDGER_STATE_FLAG_KEY } from '../../src/systems/journalRunAuthority.js';
export const CLAIM_PAGE_ID = JOURNAL_RUN_CLAIM_PAGE_ID;
export const RECORD_FLAG_KEY = COMPANION_OPERATION_RECORD_FLAG.split('.').at(-1);
export const MARKER_FLAG_KEY = COMPANION_EFFECT_MARKER_KEY;
export const CLAIM_FLAG_KEY = 'journalRunClaimId';

const ENGINE_TYPES = ['open', 'close', 'ping', 'pong', 'message', 'upgrade', 'noop'];
const PACKET_TYPES = [
  'connect',
  'disconnect',
  'event',
  'ack',
  'connectError',
  'binaryEvent',
  'binaryAck',
];

/** A barrier that ran out of time; `kind` is `infrastructure` (exit 2) or `product` (exit 1). */
export class BarrierTimeout extends Error {
  constructor(what, kind) {
    super(`timed out waiting for ${what}`);
    this.name = 'BarrierTimeout';
    this.kind = kind;
  }
}

/** `promise`, or a `BarrierTimeout` of `kind` after `ms`. */
export function withDeadline(promise, ms, { what, kind = 'infrastructure' }) {
  let timer;
  const expiry = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new BarrierTimeout(what, kind)), ms);
  });
  return Promise.race([promise, expiry]).finally(() => clearTimeout(timer));
}

/** One frame's Engine.IO type and, for a message, its Socket.IO packet, ack id and arguments. */
export function parseFrame(data) {
  if (typeof data !== 'string' || data.length === 0) return { engine: null, binary: true };
  const engine = ENGINE_TYPES[Number(data[0])] ?? 'unknown';
  if (engine !== 'message') return { engine };
  const packet = PACKET_TYPES[Number(data[1])] ?? 'unknown';
  let rest = data.slice(2);
  if (packet === 'binaryEvent' || packet === 'binaryAck') rest = rest.replace(/^\d+-/, '');
  if (rest.startsWith('/')) rest = rest.slice(rest.indexOf(',') + 1);
  const ack = /^\d+/.exec(rest);
  const ackId = ack ? Number(ack[0]) : null;
  if (ack) rest = rest.slice(ack[0].length);
  try {
    return { engine, packet, ackId, args: rest ? JSON.parse(rest) : [] };
  } catch {
    return { engine, packet: 'unparsed', ackId };
  }
}

const stripOperator = (key) => key.replace(/^(==|-=)/, '');

/** Every `flags.fabricate` key an entry writes, nested or dotted, without a replace or delete operator. */
export function fabricateFlagKeys(entry) {
  if (!entry || typeof entry !== 'object') return [];
  const keys = new Set(Object.keys(entry.flags?.fabricate ?? {}).map(stripOperator));
  for (const key of Object.keys(entry)) {
    const dotted = /^flags\.fabricate\.([^.]+)/.exec(key);
    if (dotted) keys.add(stripOperator(dotted[1]));
  }
  return [...keys];
}

/** The values an entry writes at `flags.fabricate.<key>`, in either form. */
export function fabricateFlagValues(entry, key) {
  if (!entry || typeof entry !== 'object') return [];
  const values = [];
  for (const [name, value] of Object.entries(entry.flags?.fabricate ?? {})) {
    if (stripOperator(name) === key) values.push(value);
  }
  for (const [name, value] of Object.entries(entry)) {
    if (name.startsWith('flags.fabricate.') && stripOperator(name.slice(16)) === key) {
      values.push(value);
    }
  }
  return values;
}

/** The companion effect markers an entry writes. */
export function markersOf(entry) {
  return fabricateFlagValues(entry, MARKER_FLAG_KEY).filter((value) => value?.operationId);
}

function entriesOf(action, operation, result) {
  if (Array.isArray(result)) return result;
  if (action === 'create') return operation?.data ?? [];
  if (action === 'update') return operation?.updates ?? [];
  if (action === 'delete') return (operation?.ids ?? []).map((id) => ({ _id: id }));
  return [];
}

/**
 * A document frame: an outbound request (`write` or `read`) or an inbound broadcast, which the
 * server sends either as the request echoed with its result or flattened onto one object.
 */
function documentFrame(payload, direction, ackId) {
  const request = payload?.request ?? payload ?? {};
  const action = request.action ?? payload?.action ?? null;
  const operation = request.operation ?? payload?.operation ?? {};
  const outbound = direction === 'out';
  const entries = entriesOf(action, operation, outbound ? null : payload?.result);
  let kind = outbound ? 'write' : 'broadcast';
  if (action === 'get') kind = outbound ? 'read' : 'other';
  return {
    kind,
    documentType: request.type ?? payload?.type ?? null,
    action,
    parentUuid: operation.parentUuid ?? null,
    ids: entries.map((entry) => entry?._id ?? (typeof entry === 'string' ? entry : null)),
    flagKeys: [...new Set(entries.flatMap(fabricateFlagKeys))],
    entries,
    userId: outbound ? null : (payload?.userId ?? null),
    ackId,
  };
}

/** The class the gate and the scenarios read: document writes and broadcasts, acks, module messages. */
export function classifyFrame(parsed, direction) {
  if (parsed.binary) return { kind: 'binary' };
  if (parsed.engine === 'ping' || parsed.engine === 'pong') return { kind: parsed.engine };
  if (parsed.engine !== 'message') return { kind: 'engine', engine: parsed.engine };
  const args = Array.isArray(parsed.args) ? parsed.args : [];
  if (parsed.packet === 'ack' || parsed.packet === 'binaryAck') {
    const response = args[0] ?? null;
    const error = response?.error ?? null;
    const errorMessage = typeof error === 'string' ? error : (error?.message ?? null);
    return { kind: 'ack', ackId: parsed.ackId, response, error: Boolean(error), errorMessage };
  }
  if (parsed.packet !== 'event' && parsed.packet !== 'binaryEvent')
    return { kind: 'socket', packet: parsed.packet };
  const [event, payload, senderId] = args;
  if (event === 'modifyDocument') return documentFrame(payload, direction, parsed.ackId);
  if (typeof event === 'string' && event.startsWith('module.')) {
    return {
      kind: 'module',
      module: event.slice(7),
      messageKind: payload?.kind ?? null,
      senderId: direction === 'in' ? (senderId ?? null) : null,
      payload,
      ackId: parsed.ackId,
    };
  }
  return { kind: 'event', event, ackId: parsed.ackId };
}

/** Whether a frame is a claim page create, known by its fixed id or by its claim flag. */
export const isClaimCreate = (frame) =>
  frame.kind === 'write' &&
  frame.documentType === 'JournalEntryPage' &&
  frame.action === 'create' &&
  (frame.ids.includes(CLAIM_PAGE_ID) || frame.flagKeys.includes(CLAIM_FLAG_KEY));

function forward(socket, direction, raw) {
  if (socket.closed) return;
  if (direction === 'out') socket.transport.toServer(raw);
  else socket.transport.toPage(raw);
}

function flush(socket, direction) {
  const queue = socket.queues[direction];
  while (queue.length > 0 && !queue[0].hold) forward(socket, direction, queue.shift().entry.raw);
}

function discard(socket) {
  socket.closed = true;
  for (const direction of ['out', 'in']) {
    for (const { hold } of socket.queues[direction]) hold?.settle('dropped');
    socket.queues[direction] = [];
  }
}

/**
 * One page's wire: every frame of every socket the page opens, in order, with the hold rules and
 * waiters that apply to whichever socket is current. A hold rule matches once.
 */
export function createPageWire({ label, now = Date.now } = {}) {
  const log = [];
  const rules = [];
  const waiters = new Set();
  const sockets = [];

  function record(socket, direction, raw) {
    const frame = classifyFrame(parseFrame(raw), direction);
    const entry = { seq: log.length, label, socketId: socket.id, direction, at: now(), frame, raw };
    if (frame.ackId !== null && frame.ackId !== undefined) {
      if (direction === 'out') socket.pendingAcks.set(frame.ackId, entry);
      else if (frame.kind === 'ack') {
        entry.request = socket.pendingAcks.get(frame.ackId) ?? null;
        socket.pendingAcks.delete(frame.ackId);
      }
    }
    log.push(entry);
    return entry;
  }

  function takeRule(entry) {
    const index = rules.findIndex(
      (rule) => rule.direction === entry.direction && rule.predicate(entry)
    );
    return index === -1 ? null : rules.splice(index, 1)[0];
  }

  /** Take one frame from `direction` of `socket`: forward it, or queue it behind a hold. */
  function receive(socket, direction, raw) {
    if (socket.closed) return;
    const entry = record(socket, direction, raw);
    const queue = socket.queues[direction];
    const rule = takeRule(entry);
    if (rule) {
      queue.push({ entry, hold: rule.hold });
      rule.hold.capture(socket, entry);
    } else if (queue.length > 0) queue.push({ entry, hold: null });
    else forward(socket, direction, raw);
    for (const waiter of waiters) waiter(entry);
  }

  function openSocket(transport) {
    const socket = {
      id: sockets.length + 1,
      transport,
      closed: false,
      queues: { out: [], in: [] },
      pendingAcks: new Map(),
    };
    sockets.push(socket);
    return socket;
  }

  /** Close `socket` and lose everything held on it, as a dropped connection does. */
  function dropSocket(socket) {
    if (!socket || socket.closed) return;
    discard(socket);
    socket.transport.close();
  }

  function makeHold(direction) {
    let resolveCaptured;
    const hold = {
      direction,
      state: 'waiting',
      entry: null,
      socket: null,
      captured: new Promise((resolve) => (resolveCaptured = resolve)),
      capture(socket, entry) {
        Object.assign(hold, { socket, entry, state: 'held' });
        resolveCaptured(entry);
      },
      settle(state) {
        hold.state = state;
      },
      /** Let the frame and what queued behind it go, up to the next held frame. */
      release() {
        if (hold.state !== 'held') return false;
        const slot = hold.socket.queues[direction].find((item) => item.hold === hold);
        if (slot) slot.hold = null;
        hold.settle('released');
        flush(hold.socket, direction);
        return true;
      },
      /** Close the socket the frame is held on, so neither it nor anything behind it arrives. */
      drop() {
        if (hold.state !== 'held') return false;
        dropSocket(hold.socket);
        return true;
      },
    };
    return hold;
  }

  /** Hold the next frame in `direction` matching `predicate`; `cancel` withdraws one not yet met. */
  function hold(direction, predicate) {
    const made = makeHold(direction);
    const rule = { direction, predicate, hold: made };
    rules.push(rule);
    made.cancel = () => {
      const index = rules.indexOf(rule);
      if (index !== -1) rules.splice(index, 1);
      if (made.state === 'waiting') made.settle('cancelled');
    };
    return made;
  }

  /**
   * Withdraw every rule not yet met and drop every socket still holding frames, so nothing a
   * broken scenario left behind reaches the next one; answers how many sockets it dropped.
   */
  function reset() {
    for (const rule of rules) {
      if (rule.hold.state === 'waiting') rule.hold.settle('cancelled');
    }
    rules.length = 0;
    const holding = sockets.filter(
      (socket) => !socket.closed && (socket.queues.out.length > 0 || socket.queues.in.length > 0)
    );
    for (const socket of holding) dropSocket(socket);
    return holding.length;
  }

  /** The first frame from `from` on that matches, now or later: a barrier, never a sleep. */
  function waitFor(predicate, { from = 0, timeoutMs, what, kind } = {}) {
    const found = log.slice(from).find((entry) => predicate(entry));
    if (found) return Promise.resolve(found);
    let waiter;
    const arrival = new Promise((resolve) => {
      waiter = (entry) => {
        if (entry.seq < from || !predicate(entry)) return;
        waiters.delete(waiter);
        resolve(entry);
      };
      waiters.add(waiter);
    });
    if (!timeoutMs) return arrival;
    return withDeadline(arrival, timeoutMs, { what: what ?? `a frame on ${label}`, kind }).finally(
      () => waiters.delete(waiter)
    );
  }

  return {
    label,
    log,
    sockets,
    receive,
    openSocket,
    drop: dropSocket,
    hold,
    reset,
    waitFor,
    closed: discard,
    cursor: () => log.length,
    current: () => sockets.findLast((socket) => !socket.closed) ?? null,
    select: (predicate, from = 0) => log.slice(from).filter((entry) => predicate(entry)),
  };
}

const safely = (task) => {
  try {
    task();
  } catch {
    // A side already closed has nothing left to close.
  }
};

/** Route `page`'s game websocket through `wire`; call before the page navigates. */
export async function routePageWire(page, wire) {
  await page.routeWebSocket(/\/socket\.io\//, (route) => {
    const server = route.connectToServer();
    const socket = wire.openSocket({
      toServer: (message) => server.send(message),
      toPage: (message) => route.send(message),
      close: () => {
        safely(() => server.close());
        safely(() => route.close());
      },
    });
    route.onMessage((message) => wire.receive(socket, 'out', message));
    server.onMessage((message) => wire.receive(socket, 'in', message));
    route.onClose(() => {
      wire.closed(socket);
      safely(() => server.close());
    });
    server.onClose(() => {
      wire.closed(socket);
      safely(() => route.close());
    });
  });
}
