import assert from 'node:assert/strict';
import test from 'node:test';

import {
  leftBehind,
  wireLogLine,
  CannotCheck,
  LIVE_WINDOW_WITH_MARGIN_MS,
  closeWindow,
  forceRecoveryPass,
  ledgerIsIdle,
  ledgerView,
  markerChanges,
  markerCountProblem,
  submitFromPage,
  windowPlan,
  writesTouching,
} from '../scripts/foundry-operations/serverReads.mjs';
import {
  CLAIM_PAGE_ID,
  LEDGER_STATE_FLAG_KEY,
  MARKER_FLAG_KEY,
  RECORD_FLAG_KEY,
  createPageWire,
} from '../scripts/lib/foundryWireGate.js';

const OPERATION = 'Operation000001x';
const marker = { operationId: OPERATION, effectId: 'award', subwriteId: 'r0.a0' };
const frame = (ackId, ...args) => `42${ackId ?? ''}${JSON.stringify(args)}`;
const markedItem = { _id: 'i1', flags: { fabricate: { [MARKER_FLAG_KEY]: marker } } };
const broadcast = (action, entry) =>
  frame(null, 'modifyDocument', {
    userId: 'A',
    request: { type: 'Item', action, operation: { parentUuid: 'Actor.hero' } },
    result: [entry],
  });

function observer() {
  const wire = createPageWire({ label: 'B', now: () => 0 });
  const socket = wire.openSocket({ toServer() {}, toPage() {}, close() {} });
  return { wire, socket };
}

test('a marker change is counted from broadcasts, create or update', () => {
  const { wire, socket } = observer();
  wire.receive(socket, 'in', broadcast('create', markedItem));
  assert.equal(markerCountProblem(wire, { operationId: OPERATION }), null);
  wire.receive(socket, 'in', broadcast('update', { _id: 'i1', name: 'unmarked' }));
  assert.equal(markerChanges(wire, { operationId: OPERATION }).length, 1);
});

test('a second marker change is rejected', () => {
  const { wire, socket } = observer();
  wire.receive(socket, 'in', broadcast('create', markedItem));
  wire.receive(
    socket,
    'in',
    broadcast('update', { _id: 'i1', [`flags.fabricate.==${MARKER_FLAG_KEY}`]: marker })
  );
  assert.ok(markerCountProblem(wire, { operationId: OPERATION }));
});

test("the observer's own marked write counts once its acknowledgement succeeds", () => {
  const { wire, socket } = observer();
  const write = { type: 'Item', action: 'create', operation: { data: [markedItem] } };
  wire.receive(socket, 'out', frame(4, 'modifyDocument', write));
  assert.equal(markerChanges(wire, { operationId: OPERATION }).length, 0);
  wire.receive(socket, 'in', `434${JSON.stringify([{ result: [markedItem] }])}`);
  assert.equal(markerChanges(wire, { operationId: OPERATION }).length, 1);
});

test('an operation or effect write after a lost claim is caught, and nothing else is', () => {
  const wire = createPageWire({ label: 'A1', now: () => 0 });
  const socket = wire.openSocket({ toServer() {}, toPage() {}, close() {} });
  const from = wire.cursor();
  const window = { from, operationIds: [OPERATION], targets: ['Actor.hero'] };
  wire.receive(
    socket,
    'out',
    frame(1, 'modifyDocument', {
      type: 'Actor',
      action: 'update',
      operation: { updates: [{ _id: 'other' }] },
    })
  );
  assert.equal(writesTouching(wire, window).length, 0);
  const recordWrite = {
    type: 'JournalEntryPage',
    action: 'update',
    operation: { updates: [{ _id: OPERATION, [`flags.fabricate.${RECORD_FLAG_KEY}`]: {} }] },
  };
  wire.receive(socket, 'out', frame(2, 'modifyDocument', recordWrite));
  assert.equal(writesTouching(wire, window).length, 1);
  const effectWrite = {
    type: 'Item',
    action: 'create',
    operation: { parentUuid: 'Actor.hero', data: [{}] },
  };
  wire.receive(socket, 'out', frame(3, 'modifyDocument', effectWrite));
  assert.equal(writesTouching(wire, window).length, 2);
});

test('a window passes on every GM page whose submission settled and waits out a live claim', () => {
  const plan = windowPlan({
    submissions: [
      { label: 'A1', state: 'settled' },
      { label: 'A2', state: 'hung' },
    ],
    gmLabels: ['A1', 'A2', 'C'],
    claimWasLive: true,
  });
  assert.deepEqual(plan.passOn, ['A1', 'C']);
  assert.deepEqual(plan.hung, ['A2']);
  assert.equal(plan.waitLiveWindowMs, LIVE_WINDOW_WITH_MARGIN_MS);
  assert.equal(
    windowPlan({ submissions: [], gmLabels: [], claimWasLive: false }).waitLiveWindowMs,
    0
  );
});

test('closing a window declares a submission hung and forces a pass on the others', async () => {
  const passes = [];
  const session = (label) => ({
    page: {
      async evaluate() {
        passes.push(label);
        return 'ran';
      },
    },
  });
  const slept = [];
  const closed = await closeWindow({
    submissions: [
      { label: 'A1', promise: Promise.resolve({ outcome: 'completed' }) },
      { label: 'A2', promise: new Promise(() => {}) },
    ],
    sessions: { A1: session('A1'), A2: session('A2') },
    claimWasLive: false,
    hungAfterMs: 5,
    sleep: async (ms) => {
      slept.push(ms);
    },
  });
  assert.deepEqual(closed.hung, ['A2']);
  assert.deepEqual(passes, ['A1']);
  assert.deepEqual(slept, []);
});

test('a ledger view reads the claim, request statuses and records from the server source', () => {
  const view = ledgerView({
    _id: 'L1',
    flags: {
      fabricate: {
        [LEDGER_STATE_FLAG_KEY]: {
          requests: { r1: { status: 'processing', operationId: OPERATION } },
        },
      },
    },
    pages: [
      {
        _id: CLAIM_PAGE_ID,
        flags: { fabricate: { journalRunClaimId: 'c1', journalRunRequestId: 'r1' } },
      },
      { _id: OPERATION, flags: { fabricate: { [RECORD_FLAG_KEY]: { state: 'accepted' } } } },
    ],
  });
  assert.deepEqual(view.claim, { claimId: 'c1', requestId: 'r1' });
  assert.equal(view.operations[OPERATION].state, 'accepted');
  assert.ok(!ledgerIsIdle(view));
  assert.ok(ledgerIsIdle({ ...view, claim: null, requests: { r1: { status: 'settled' } } }));
});

test('two marked documents in one broadcast are two changes', () => {
  const { wire, socket } = observer();
  const twice = frame(null, 'modifyDocument', {
    userId: 'A',
    request: { type: 'Item', action: 'create', operation: { parentUuid: 'Actor.hero' } },
    result: [markedItem, { ...markedItem, _id: 'i2' }],
  });
  wire.receive(socket, 'in', twice);
  assert.equal(markerChanges(wire, { operationId: OPERATION }).length, 2);
  assert.ok(markerCountProblem(wire, { operationId: OPERATION }));
});

test('a recovery pass that is missing or answers nothing cannot close a window', async () => {
  const answering = (value) => ({ label: 'A1', page: { evaluate: async () => value } });
  assert.equal(await forceRecoveryPass(answering('idle')), 'idle');
  await assert.rejects(forceRecoveryPass(answering({ missing: true })), CannotCheck);
  await assert.rejects(forceRecoveryPass(answering(null)), CannotCheck);
  await assert.rejects(
    closeWindow({
      submissions: [{ label: 'A1', promise: Promise.resolve({}) }],
      sessions: { A1: answering(null) },
      claimWasLive: false,
      hungAfterMs: 5,
      sleep: async () => {},
    }),
    CannotCheck
  );
});

test('a page-held submission answers once settled and never rejects', async () => {
  const held = {};
  let polls = 0;
  const page = {
    async evaluate(body, argument) {
      if (typeof argument === 'object') {
        held[argument.operationId] = { settled: false, answer: null };
        return undefined;
      }
      polls += 1;
      if (polls === 2) held[argument] = { settled: true, answer: { outcome: 'ok' } };
      return held[argument] ?? null;
    },
  };
  assert.deepEqual(await submitFromPage(page, { operationId: 'op' }, { pollMs: 0 }), {
    outcome: 'ok',
  });
  const closed = {
    evaluate: async () => {
      throw new Error('Target page has been closed');
    },
  };
  assert.deepEqual(await submitFromPage(closed, { operationId: 'op' }, { pollMs: 0 }), {
    thrown: 'Target page has been closed',
  });
  let reads = 0;
  const reloading = {
    async evaluate(body, argument) {
      if (typeof argument === 'object') return undefined;
      reads += 1;
      if (reads === 1) throw new Error('page.evaluate: Execution context was destroyed');
      return null;
    },
  };
  assert.deepEqual(await submitFromPage(reloading, { operationId: 'op' }, { pollMs: 0 }), {
    lost: true,
  });
  const reloaded = {
    evaluate: async (body, argument) => (typeof argument === 'object' ? undefined : null),
  };
  assert.deepEqual(await submitFromPage(reloaded, { operationId: 'op' }, { pollMs: 0 }), {
    lost: true,
  });
});

test('a ledger left unidle names its claim, who made it, and the requests still processing', () => {
  const page = { _id: 'FabRunAuthority1', flags: { fabricate: { journalRunClaimId: 'c1' } } };
  const create = {
    direction: 'in',
    at: 5,
    frame: {
      kind: 'broadcast',
      documentType: 'JournalEntryPage',
      action: 'create',
      ids: [page._id],
      entries: [page],
      userId: 'u0',
    },
  };
  const wire = { select: (predicate) => [create].filter((entry) => predicate(entry)) };
  const ledger = {
    claim: { claimId: 'c1', requestId: 'r1' },
    requests: {
      r1: { status: 'processing', operationId: 'op' },
      r2: { status: 'completed', operationId: 'x' },
    },
  };
  assert.deepEqual(leftBehind(ledger, { wire, names: { u0: 'C' } }), {
    claim: {
      claimId: 'c1',
      requestId: 'r1',
      createdBy: 'C',
      createdAt: 5,
      request: ledger.requests.r1,
    },
    processing: [{ requestId: 'r1', operationId: 'op' }],
  });
  const line = wireLogLine({ label: 'B', seq: 1, socketId: 2, direction: 'in', ...create });
  assert.deepEqual(line.claimIds, ['c1']);
  assert.equal(line.userId, 'u0');
  assert.equal(line.entries, undefined);
});
