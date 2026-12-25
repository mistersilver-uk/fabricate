import assert from 'node:assert/strict';
import test from 'node:test';

import { consumerHandlerAfterReadyScenario } from '../scripts/foundry-operations/scenarios/consumerHandler.mjs';
import { createPageWire } from '../scripts/lib/foundryWireGate.js';

const FIXTURE = 'fabricate-operations-fixture';

/**
 * A fake world for the consumer handler scenario: pages whose `evaluate` runs the call against
 * their own `game`, a handler that registers on reload as the setting says and then runs a waiting
 * effect once, as the wake does. `faults.noReload` makes reloads do nothing.
 */
function consumerWorld(faults = {}) {
  const server = { setting: { when: 'off', operationId: null }, operations: {}, marks: {} };
  const sessions = {};
  let clock = 1000;
  const now = () => (clock += 1);

  function markActor(label, { operationId, actorId }) {
    const at = now();
    server.marks[actorId] = { ...server.marks[actorId], [operationId]: at };
    const updates = [{ _id: actorId, flags: { [FIXTURE]: { applied: { [operationId]: at } } } }];
    const request = { type: 'Actor', action: 'update', operation: { updates } };
    const { wire, socket } = sessions[label];
    wire.receive(socket, 'out', `421${JSON.stringify(['modifyDocument', request])}`);
    const raw = `42${JSON.stringify(['modifyDocument', { request, result: updates }])}`;
    sessions.B.wire.receive(sessions.B.socket, 'in', raw);
    const record = server.operations[operationId];
    record.state = 'completed';
    record.effectStates[0].phase = 'applied';
    record.effectStates[0].evidence.subwrites = [
      { phase: 'applied', receipt: { handlerReceipt: { at } } },
    ];
  }

  /** Run every effect waiting on this page's handler: what a recovery check does. */
  function runWaiting(label) {
    if (!sessions[label].handler) return;
    for (const record of Object.values(server.operations)) {
      if (record.state === 'accepted') markActor(label, record);
    }
  }

  function makeSession(label, { handler = false } = {}) {
    const wire = createPageWire({ label, now });
    const socket = wire.openSocket({ toServer() {}, toPage() {}, close() {} });
    const session = {
      label,
      wire,
      socket,
      handler,
      evidence: { readyAt: null, fabricateReadyAt: null, registration: handler ? {} : null },
    };
    const game = {
      ready: true,
      fabricate: { ready: true },
      settings: {
        set: async (_module, _key, value) => {
          server.setting = structuredClone(value);
        },
      },
      socket: {
        emit: (_event, request, answer) =>
          answer({
            result: [
              { flags: { [FIXTURE]: { applied: server.marks[request.operation.query._id] } } },
            ],
          }),
      },
    };
    session.page = {
      async evaluate(fn, argument) {
        const keys = ['game', 'fabricateOperationsFixture'];
        const saved = keys.map((key) => Reflect.get(globalThis, key));
        Reflect.set(globalThis, 'game', game);
        Reflect.set(globalThis, 'fabricateOperationsFixture', session.evidence);
        try {
          return await fn(argument);
        } finally {
          for (const [at, key] of keys.entries()) Reflect.set(globalThis, key, saved[at]);
        }
      },
      waitForFunction: async () => true,
      async reload() {
        if (faults.noReload) return;
        const { when, operationId } = server.setting;
        const readyAt = now();
        const fabricateReadyAt = now();
        session.handler = when !== 'off';
        session.evidence = { readyAt, fabricateReadyAt, registration: null };
        if (!session.handler) return;
        const before = structuredClone(server.operations[operationId] ?? null);
        session.evidence.registration = {
          when,
          at: when === 'ready' ? readyAt : now(),
          composed: when === 'fabricateReady',
          answer: { success: true, outcome: 'registered' },
          before: {
            operation: {
              effects: [
                {
                  effectId: 'mark',
                  phase: 'pending',
                  awaitingHandler: before?.state === 'accepted',
                },
              ],
            },
          },
        };
        runWaiting(label);
      },
    };
    sessions[label] = session;
  }

  // A1 starts with the handler from an earlier scenario, as a tab reloaded with it on would.
  makeSession('A1', { handler: true });
  makeSession('A2');
  makeSession('B');

  let ids = 0;
  const ctx = {
    sessions,
    settleTimeoutMs: 50,
    log() {},
    freshId: () => `Operation${(ids += 1)}`,
    createActor: async () => ({ id: 'actor1', uuid: 'Actor.actor1' }),
    async submit(label, { operationId, plan }) {
      const { actorId } = plan.effects[0].payload.data;
      server.operations[operationId] = {
        operationId,
        actorId,
        state: 'accepted',
        effectStates: [{ effectId: 'mark', phase: 'pending', evidence: { subwrites: [] } }],
      };
      runWaiting(label);
      return { outcome: 'operationAccepted', operationId };
    },
    readLedger: async () => ({
      claim: null,
      requests: {},
      operations: structuredClone(server.operations),
    }),
  };
  return { ctx, server };
}

test('the effect waits with no handler, then runs once when tab 1 registers after its reload', async () => {
  const { ctx, server } = consumerWorld();
  const result = await consumerHandlerAfterReadyScenario.run(ctx);
  assert.deepEqual(result.failures, []);
  assert.ok(result.witness, 'the scenario has its witness');
  assert.equal(result.witness.registration, 'fabricateReady');
  assert.deepEqual(server.setting, { when: 'off', operationId: null }, 'the setting is off again');
  assert.equal(ctx.sessions.A1.handler, false, 'tab 1 holds no handler afterwards');
});

test('without its reload, tab 1 never registers and the scenario fails', async () => {
  const result = await consumerHandlerAfterReadyScenario.run(consumerWorld({ noReload: true }).ctx);
  assert.equal(result.witness, null);
  assert.match(result.failures.join('; '), /record is accepted|completed with no handler/);
});
