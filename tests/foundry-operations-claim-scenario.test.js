import assert from 'node:assert/strict';
import test from 'node:test';

import { twoTabsOneClaim } from '../scripts/foundry-operations/scenarios/claimAndRelay.mjs';
import {
  CLAIM_PAGE_ID,
  MARKER_FLAG_KEY,
  createPageWire,
  parseFrame,
} from '../scripts/lib/foundryWireGate.js';

const DUPLICATE = `The _id [${CLAIM_PAGE_ID}] already exists within the parent collection`;
const tick = () => new Promise((resolve) => setImmediate(resolve));

/**
 * A fake world behind three wires: each tab's submission sends a claim create, and on success a
 * marked item create and a claim delete, as the product does. `faults` turn one part wrong.
 */
function fakeWorld(faults = {}) {
  const server = { claim: false, operations: {}, consoleErrors: [], nextAck: 1 };
  const sessions = {};
  const ackFor = (raw, response) => {
    const { ackId } = parseFrame(raw);
    return `43${ackId}${JSON.stringify([response])}`;
  };
  const broadcastTo = (labels, request, result) => {
    const raw = `42${JSON.stringify(['modifyDocument', { userId: 'A', request, result }])}`;
    for (const label of labels) sessions[label].wire.receive(sessions[label].socket, 'in', raw);
  };

  /** What the server does with one forwarded write from `label`. */
  function handle(label, raw) {
    const [, request] = parseFrame(raw).args;
    const { type, action, operation } = request;
    const others = ['A1', 'A2', 'B'].filter((other) => other !== label);
    let response;
    if (type === 'JournalEntryPage' && action === 'create') {
      if (server.claim && !faults.acceptDuplicate) {
        response = { error: { message: faults.refusal ?? DUPLICATE } };
      } else {
        server.claim = true;
        response = { result: operation.data };
      }
    } else if (type === 'JournalEntryPage' && action === 'delete') {
      server.claim = false;
      response = { result: operation.ids };
    } else {
      response = { result: operation.data };
    }
    setImmediate(() => {
      sessions[label].wire.receive(sessions[label].socket, 'in', ackFor(raw, response));
      if (!response.error) {
        const result = action === 'delete' ? operation.ids : operation.data;
        broadcastTo(others, request, result);
        if (type === 'Item' && faults.markTwice) broadcastTo(['B'], request, result);
      }
    });
  }

  for (const label of ['A1', 'A2', 'B']) {
    const wire = createPageWire({ label, now: () => 0 });
    const socket = wire.openSocket({
      toServer: (raw) => handle(label, raw),
      toPage() {},
      close() {},
    });
    sessions[label] = { label, wire, socket };
  }

  /** One write from `label`'s page, answered by the server through the gate. */
  async function write(label, type, action, operation) {
    const { wire, socket } = sessions[label];
    const ackId = server.nextAck++;
    const from = wire.cursor();
    const request = { type, action, operation };
    wire.receive(socket, 'out', `42${ackId}${JSON.stringify(['modifyDocument', request])}`);
    const isAck = (entry) => entry.frame.kind === 'ack' && entry.frame.ackId === ackId;
    return (await wire.waitFor(isAck, { from })).frame.response;
  }

  async function submit(label, { operationId }) {
    const page = { _id: CLAIM_PAGE_ID, flags: { fabricate: { journalRunClaimId: label } } };
    const claim = await write(label, 'JournalEntryPage', 'create', { keepId: true, data: [page] });
    if (claim.error) {
      if (!faults.noNotice) server.consoleErrors.push({ label, text: claim.error.message });
      return { outcome: 'operationUnavailable' };
    }
    const marker = { operationId, effectId: 'award', subwriteId: 'r0.a0' };
    const item = { _id: `item${operationId}`, flags: { fabricate: { [MARKER_FLAG_KEY]: marker } } };
    await write(label, 'Item', 'create', { data: [item] });
    server.operations[operationId] = { state: 'completed', operationId };
    if (faults.duplicateRecord) server.operations[`copy${operationId}`] = { operationId };
    await write(label, 'JournalEntryPage', 'delete', { ids: [CLAIM_PAGE_ID] });
    return { outcome: 'operationAccepted' };
  }

  let ids = 0;
  const ctx = {
    sessions,
    log() {},
    freshId: () => `Operation${String((ids += 1)).padStart(7, '0')}`,
    awardPlan: () => ({}),
    submit,
    createActor: async (name) => ({ id: name, uuid: `Actor.${name}` }),
    readLedger: async () => ({
      claim: server.claim ? { claimId: 'c' } : null,
      requests: {},
      operations: { ...server.operations },
    }),
    consoleCursor: () => server.consoleErrors.length,
    consoleErrorsSince: (from) => server.consoleErrors.slice(from),
    async waitForConsoleError(predicate, { from }) {
      for (let i = 0; i < 20; i += 1) {
        const found = server.consoleErrors.slice(from).find(predicate);
        if (found) return found;
        await tick();
      }
      throw new Error('no notice');
    },
    async closeWindow({ submissions }) {
      const answer = async ({ label, promise }) => ({
        label,
        state: 'settled',
        answer: await promise,
      });
      const settled = await Promise.all(submissions.map(answer));
      return { settled, hung: [], passes: { A1: 'idle', A2: 'idle' } };
    },
  };
  return ctx;
}

test('the claim race passes with its witness when the loser is refused as an existing id', async () => {
  const result = await twoTabsOneClaim.run(fakeWorld());
  assert.deepEqual(result.failures, []);
  assert.equal(result.witness.length, 2);
  assert.ok(result.witness.every((witness) => witness.refusal.includes('already exists')));
});

const mutants = [
  ['a second claim create is accepted', { acceptDuplicate: true }],
  ['the loser is refused for another reason', { refusal: 'You do not have permission' }],
  ['a second record names the operation', { duplicateRecord: true }],
  ['the marker changes twice at the observer', { markTwice: true }],
  ['the losing tab shows no notice', { noNotice: true }],
];

for (const [name, faults] of mutants) {
  test(`the claim race fails when ${name}`, async () => {
    const result = await twoTabsOneClaim.run(fakeWorld(faults));
    assert.ok(result.failures.length > 0, 'the scenario reports a failure');
    // Without a refusal that names an existing id, the fault itself is not witnessed.
    if (faults.acceptDuplicate || faults.refusal) assert.equal(result.witness, null);
  });
}
