import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  BarrierTimeout,
  CLAIM_PAGE_ID,
  MARKER_FLAG_KEY,
  RECORD_FLAG_KEY,
  classifyFrame,
  createPageWire,
  isClaimCreate,
  markersOf,
  parseFrame,
  routePageWire,
} from '../scripts/lib/foundryWireGate.js';

const event = (ackId, ...args) => `42${ackId ?? ''}${JSON.stringify(args)}`;
const ack = (ackId, response) => `43${ackId}${JSON.stringify([response])}`;
const claimCreate = (ackId) =>
  event(ackId, 'modifyDocument', {
    type: 'JournalEntryPage',
    action: 'create',
    operation: {
      parentUuid: 'JournalEntry.ledger',
      keepId: true,
      data: [{ _id: CLAIM_PAGE_ID, flags: { fabricate: { journalRunClaimId: 'c1' } } }],
    },
  });
const actorUpdate = (ackId) =>
  event(ackId, 'modifyDocument', {
    type: 'Actor',
    action: 'update',
    operation: { updates: [{ _id: 'a1', name: 'x' }] },
  });

/** A wire with one socket whose transport records what it forwards and whether it closed. */
function wireWithSocket() {
  const wire = createPageWire({ label: 'A1', now: () => 0 });
  const sent = { out: [], in: [], closes: 0 };
  const socket = wire.openSocket({
    toServer(raw) {
      sent.out.push(raw);
    },
    toPage(raw) {
      sent.in.push(raw);
    },
    close: () => (sent.closes += 1),
  });
  return { wire, socket, sent };
}

test('parseFrame reads engine packets, ack ids, namespaces and leaves binary unclassified', () => {
  assert.deepEqual(parseFrame('2'), { engine: 'ping' });
  assert.deepEqual(parseFrame('3'), { engine: 'pong' });
  assert.equal(parseFrame(Buffer.from([1, 2])).binary, true);
  const parsed = parseFrame(event(17, 'modifyDocument', { type: 'Item' }));
  assert.equal(parsed.packet, 'event');
  assert.equal(parsed.ackId, 17);
  assert.equal(parsed.args[0], 'modifyDocument');
  const spaced = parseFrame('42/game,5["hello",1]');
  assert.equal(spaced.ackId, 5);
  assert.deepEqual(spaced.args, ['hello', 1]);
  assert.equal(parseFrame('43{broken').packet, 'unparsed');
  assert.equal(classifyFrame(parseFrame(Buffer.from([1])), 'in').kind, 'binary');
});

test('a claim create is classified by type, action, id and flag key', () => {
  const frame = classifyFrame(parseFrame(claimCreate(3)), 'out');
  assert.equal(frame.kind, 'write');
  assert.equal(frame.documentType, 'JournalEntryPage');
  assert.equal(frame.parentUuid, 'JournalEntry.ledger');
  assert.deepEqual(frame.ids, [CLAIM_PAGE_ID]);
  assert.deepEqual(frame.flagKeys, ['journalRunClaimId']);
  assert.ok(isClaimCreate(frame));
  assert.ok(!isClaimCreate(classifyFrame(parseFrame(actorUpdate(4)), 'out')));
});

test('dotted, replaced and nested flag writes give their keys and the effect marker', () => {
  const marker = { operationId: 'op1', effectId: 'e1', subwriteId: 'r0.a0' };
  const update = event(9, 'modifyDocument', {
    type: 'JournalEntryPage',
    action: 'update',
    operation: { updates: [{ _id: 'op1', [`flags.fabricate.==${RECORD_FLAG_KEY}`]: {} }] },
  });
  assert.deepEqual(classifyFrame(parseFrame(update), 'out').flagKeys, [RECORD_FLAG_KEY]);
  const broadcast = event(null, 'modifyDocument', {
    userId: 'u1',
    request: { type: 'Item', action: 'create', operation: { parentUuid: 'Actor.a1' } },
    result: [{ _id: 'i1', flags: { fabricate: { [MARKER_FLAG_KEY]: marker } } }],
  });
  const frame = classifyFrame(parseFrame(broadcast), 'in');
  assert.equal(frame.kind, 'broadcast');
  assert.equal(frame.userId, 'u1');
  assert.deepEqual(markersOf(frame.entries[0]), [marker]);
  assert.deepEqual(markersOf({ [`flags.fabricate.==${MARKER_FLAG_KEY}`]: marker }), [marker]);
});

test('a flattened broadcast and a module message keep their fields', () => {
  const flat = event(null, 'modifyDocument', {
    type: 'Actor',
    action: 'update',
    result: [{ _id: 'a1' }],
    userId: 'u2',
  });
  const frame = classifyFrame(parseFrame(flat), 'in');
  assert.equal(frame.documentType, 'Actor');
  assert.deepEqual(frame.ids, ['a1']);
  const relayed = classifyFrame(
    parseFrame(event(null, 'module.fabricate', { kind: 'k1', operationId: 'op' }, 'player1')),
    'in'
  );
  assert.equal(relayed.kind, 'module');
  assert.equal(relayed.messageKind, 'k1');
  assert.equal(relayed.senderId, 'player1');
});

test('a held frame holds every later frame in its direction, pings included', () => {
  const { wire, socket, sent } = wireWithSocket();
  const held = wire.hold('out', (entry) => isClaimCreate(entry.frame));
  wire.receive(socket, 'out', '3');
  wire.receive(socket, 'out', claimCreate(1));
  wire.receive(socket, 'out', '3');
  wire.receive(socket, 'out', actorUpdate(2));
  wire.receive(socket, 'in', '2');
  assert.equal(held.state, 'held');
  assert.deepEqual(sent.out, ['3']);
  assert.deepEqual(sent.in, ['2']);
  assert.ok(held.release());
  assert.deepEqual(sent.out, ['3', claimCreate(1), '3', actorUpdate(2)]);
  assert.ok(!held.release());
});

test('releasing stops at the next held frame', () => {
  const { wire, socket, sent } = wireWithSocket();
  const first = wire.hold('out', (entry) => entry.frame.kind === 'write');
  const second = wire.hold('out', (entry) => entry.frame.kind === 'write');
  wire.receive(socket, 'out', claimCreate(1));
  wire.receive(socket, 'out', '3');
  wire.receive(socket, 'out', actorUpdate(2));
  wire.receive(socket, 'out', '3');
  second.release();
  assert.deepEqual(sent.out, []);
  first.release();
  assert.deepEqual(sent.out, [claimCreate(1), '3', actorUpdate(2), '3']);
});

test('dropping a held frame closes its socket and nothing behind it arrives', () => {
  const { wire, socket, sent } = wireWithSocket();
  const held = wire.hold('out', (entry) => isClaimCreate(entry.frame));
  wire.receive(socket, 'out', claimCreate(1));
  wire.receive(socket, 'out', actorUpdate(2));
  assert.ok(held.drop());
  assert.equal(sent.closes, 1);
  assert.equal(held.state, 'dropped');
  wire.receive(socket, 'out', actorUpdate(3));
  wire.receive(socket, 'in', '2');
  assert.deepEqual(sent, { out: [], in: [], closes: 1 });
  assert.equal(wire.current(), null);
});

test('a reconnect opens a new current socket that the next hold applies to', () => {
  const { wire, socket } = wireWithSocket();
  wire.drop(socket);
  const next = wire.openSocket({ toServer() {}, toPage() {}, close() {} });
  assert.equal(wire.current(), next);
  const held = wire.hold('out', (entry) => entry.frame.kind === 'write');
  wire.receive(next, 'out', actorUpdate(1));
  assert.equal(held.socket, next);
});

test('an ack is linked to its request and an error marks a refusal', async () => {
  const { wire, socket } = wireWithSocket();
  const from = wire.cursor();
  wire.receive(socket, 'out', claimCreate(7));
  const refused = wire.waitFor((entry) => entry.frame.kind === 'ack' && entry.frame.error, {
    from,
  });
  wire.receive(socket, 'in', ack(7, { error: { message: 'duplicate' } }));
  const entry = await refused;
  assert.ok(isClaimCreate(entry.request.frame));
  wire.receive(socket, 'out', actorUpdate(8));
  wire.receive(socket, 'in', ack(8, { result: [] }));
  assert.equal(wire.log.at(-1).frame.error, false);
});

test('waitFor finds a frame already captured, and times out with the kind it was given', async () => {
  const { wire, socket } = wireWithSocket();
  wire.receive(socket, 'out', actorUpdate(1));
  const found = await wire.waitFor((entry) => entry.frame.kind === 'write');
  assert.equal(found.seq, 0);
  await assert.rejects(
    wire.waitFor((entry) => entry.frame.kind === 'write', {
      from: 1,
      timeoutMs: 5,
      kind: 'product',
    }),
    (error) => error instanceof BarrierTimeout && error.kind === 'product'
  );
});

test('a claim create without its fixed id is still known by its claim flag', () => {
  const unkept = event(5, 'modifyDocument', {
    type: 'JournalEntryPage',
    action: 'create',
    operation: { data: [{ flags: { fabricate: { journalRunClaimId: 'c1' } } }] },
  });
  assert.ok(isClaimCreate(classifyFrame(parseFrame(unkept), 'out')));
});

test('a cancelled hold that met nothing lets the next frame through', () => {
  const { wire, socket, sent } = wireWithSocket();
  const held = wire.hold('out', (entry) => entry.frame.kind === 'write');
  held.cancel();
  wire.receive(socket, 'out', actorUpdate(1));
  assert.equal(held.state, 'cancelled');
  assert.deepEqual(sent.out, [actorUpdate(1)]);
});

test('binary event and ack headers parse, and a binary attachment queues behind a hold', () => {
  const binaryEvent = classifyFrame(parseFrame('451-["module.fabricate",{"kind":"x"}]'), 'in');
  assert.equal(binaryEvent.kind, 'module');
  const binaryAck = classifyFrame(parseFrame('461-7[{"error":{"message":"no"}}]'), 'in');
  assert.equal(binaryAck.kind, 'ack');
  assert.equal(binaryAck.ackId, 7);
  assert.equal(binaryAck.errorMessage, 'no');
  const { wire, socket, sent } = wireWithSocket();
  const held = wire.hold('out', (entry) => entry.frame.kind === 'write');
  wire.receive(socket, 'out', claimCreate(1));
  wire.receive(socket, 'out', Buffer.from([1, 2, 3]));
  assert.equal(sent.out.length, 0);
  held.release();
  assert.equal(sent.out.length, 2);
  assert.ok(Buffer.isBuffer(sent.out[1]));
});

test('reset withdraws unmet rules and drops every socket still holding frames', () => {
  const { wire, socket, sent } = wireWithSocket();
  const held = wire.hold('out', (entry) => entry.frame.kind === 'write');
  const unmet = wire.hold('in', () => false);
  wire.receive(socket, 'out', claimCreate(1));
  wire.receive(socket, 'out', '2');
  assert.equal(wire.reset(), 1);
  assert.equal(held.state, 'dropped');
  assert.equal(unmet.state, 'cancelled');
  assert.equal(sent.closes, 1);
  assert.equal(sent.out.length, 0);
  const next = wire.openSocket({
    toServer(raw) {
      sent.out.push(raw);
    },
    toPage() {},
    close() {},
  });
  wire.receive(next, 'out', claimCreate(2));
  assert.equal(sent.out.length, 1);
  assert.equal(wire.reset(), 0);
});

/** A fake page whose one websocket route the test drives from both ends. */
function fakeRoutedPage() {
  const ends = { page: { sent: [], closed: 0 }, server: { sent: [], closed: 0 } };
  const handlers = {};
  const route = {
    connectToServer: () => ({
      send(message) {
        ends.server.sent.push(message);
      },
      close: () => (ends.server.closed += 1),
      onMessage: (handler) => (handlers.server = handler),
      onClose: (handler) => (handlers.serverClose = handler),
    }),
    send(message) {
      ends.page.sent.push(message);
    },
    close: () => (ends.page.closed += 1),
    onMessage: (handler) => (handlers.page = handler),
    onClose: (handler) => (handlers.pageClose = handler),
  };
  const page = {
    routeWebSocket: async (pattern, handler) => {
      ends.pattern = pattern;
      handler(route);
    },
  };
  return { page, ends, handlers };
}

test('routePageWire carries frames both ways and a server-side close ends the socket', async () => {
  const { page, ends, handlers } = fakeRoutedPage();
  const wire = createPageWire({ label: 'A1', now: () => 0 });
  await routePageWire(page, wire);
  assert.ok(ends.pattern.test('ws://localhost:30000/socket.io/?EIO=4'));
  handlers.page(claimCreate(1));
  handlers.server(ack(1, { result: [] }));
  assert.deepEqual(ends.server.sent, [claimCreate(1)]);
  assert.deepEqual(ends.page.sent, [ack(1, { result: [] })]);
  assert.equal(wire.log[1].request, wire.log[0]);
  handlers.serverClose();
  assert.equal(ends.page.closed, 1);
  assert.equal(wire.current(), null);
  handlers.page('2');
  assert.equal(ends.server.sent.length, 1);
});

test('routePageWire: dropping a held frame closes both ends', async () => {
  const { page, ends, handlers } = fakeRoutedPage();
  const wire = createPageWire({ label: 'A1', now: () => 0 });
  await routePageWire(page, wire);
  const held = wire.hold('in', (entry) => entry.frame.kind === 'ack');
  handlers.page(claimCreate(1));
  handlers.server(ack(1, { result: [] }));
  held.drop();
  assert.deepEqual([ends.page.closed, ends.server.closed], [1, 1]);
  assert.equal(ends.page.sent.length, 0);
});

const capturedFrames = (version) =>
  JSON.parse(
    readFileSync(new URL(`fixtures/foundry-wire/frames-v${version}.json`, import.meta.url), 'utf8')
  );

for (const version of ['13', '14']) {
  test(`frames captured from Foundry V${version} are read as the check expects`, () => {
    const frames = Object.fromEntries(capturedFrames(version).map((f) => [f.name, f]));
    const wires = {};
    const entry = (name) => {
      const { label, direction, raw } = frames[name];
      const wire = (wires[label] ??= createPageWire({ label, now: () => 0 }));
      wire.socket ??= wire.openSocket({ toServer() {}, toPage() {}, close() {} });
      wire.receive(wire.socket, direction, raw);
      return wire.log.at(-1);
    };
    const winnerCreate = entry('winnerClaimCreate');
    assert.ok(isClaimCreate(winnerCreate.frame));
    const winnerAck = entry('winnerClaimAck');
    assert.equal(winnerAck.request, winnerCreate);
    assert.equal(winnerAck.frame.error, false);

    const loserCreate = entry('loserClaimCreate');
    const refusal = entry('loserRefusal');
    assert.equal(refusal.request, loserCreate);
    assert.equal(refusal.frame.error, true);
    assert.match(refusal.frame.errorMessage, /The _id \[FabRunAuthority1\] already exists/);

    const marked = entry('winnerMarkedWrite');
    assert.equal(marked.frame.kind, 'write');
    const [marker] = marked.frame.entries.flatMap(markersOf);
    assert.ok(marker.operationId && marker.subwriteId);
    assert.equal(entry('winnerMarkedAck').request, marked);
    const deleted = entry('winnerClaimDelete');
    assert.deepEqual([deleted.frame.action, deleted.frame.ids], ['delete', [CLAIM_PAGE_ID]]);
    assert.equal(entry('winnerDeleteAck').request, deleted);

    const claim = entry('observerClaimBroadcast').frame;
    assert.deepEqual(
      [claim.kind, claim.action, claim.ids],
      ['broadcast', 'create', [CLAIM_PAGE_ID]]
    );
    assert.ok(claim.userId);
    const observed = entry('observerMarkedBroadcast').frame;
    assert.equal(observed.kind, 'broadcast');
    assert.deepEqual(observed.entries.flatMap(markersOf), [marker]);
    const gone = entry('observerDeleteBroadcast').frame;
    assert.deepEqual([gone.kind, gone.action, gone.ids], ['broadcast', 'delete', [CLAIM_PAGE_ID]]);
  });
}
