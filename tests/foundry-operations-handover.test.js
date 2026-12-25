import assert from 'node:assert/strict';
import test from 'node:test';

import {
  answerFailures,
  handoffDroppedWriteScenario,
  refusalOf,
} from '../scripts/foundry-operations/scenarios/handover.mjs';

import { fakeWorld } from './helpers/foundryOperationsWorld.js';

/** The fake world with a short settle wait, since a mutant may never settle. */
function world(faults = {}) {
  const built = fakeWorld(faults);
  built.ctx.settleTimeoutMs = 50;
  return built;
}

test('the dropped write passes when B finds it unproven and nothing was paid', async () => {
  const result = await handoffDroppedWriteScenario.run(world().ctx);
  assert.deepEqual(result.failures, []);
  assert.equal(result.witness.documentType, 'Item');
  assert.equal(result.observations.holdState, 'dropped');
  assert.match(result.observations.tab1.thrown, /closed/);
});

const mutants = [
  [
    'the release starts no recovery pass',
    { noPassOnRelease: true },
    /still pending|is pending|record is/,
  ],
  [
    'the probe proves a write that never landed',
    { probeMisreads: true },
    /record is completed|subwrite is applied/,
  ],
];

for (const [name, faults, reason] of mutants) {
  test(`the dropped write fails when ${name}`, async () => {
    const result = await handoffDroppedWriteScenario.run(world(faults).ctx);
    assert.match(result.failures.join('; '), reason);
  });
}

test('an error answer is a refusal even when it carries no message', () => {
  assert.equal(refusalOf(null), 'no answer');
  assert.equal(refusalOf({ frame: { error: false } }), null);
  assert.equal(refusalOf({ frame: { error: true } }), 'refused with no message');
  assert.equal(refusalOf({ frame: { error: true, errorMessage: 'gone' } }), 'gone');
});

const receipt = { placed: 1 };
const handedOver = (overrides = {}) => ({
  tab1: {
    settled: true,
    answer: {
      operationId: 'op',
      outcome: 'operationAccepted',
      reason: null,
      operation: { revision: 4, effects: [{ subwrites: [{ receipt }] }] },
    },
  },
  after: {
    ledger: {
      requests: { req: { status: 'settled' } },
      operations: {
        op: { effectStates: [{ evidence: { subwrites: [{ phase: 'applied', receipt }] } }] },
      },
    },
  },
  aRequestId: 'req',
  aWrites: [{ revision: 4 }],
  operationId: 'op',
  ...overrides,
});

test("A1's answer passes when it settled and is the settlement the server holds", () => {
  assert.deepEqual(answerFailures(handedOver()), []);
});

const answerMutants = [
  ['A1 never answers', { tab1: { settled: false } }, /never answered/],
  [
    "A's request is left processing",
    { after: { ledger: { requests: { req: { status: 'processing' } }, operations: {} } } },
    /processing on the server/,
  ],
  ['A1 answers another revision', { aWrites: [{ revision: 5 }] }, /not the settlement/],
  [
    'A1 answers unavailable',
    {
      tab1: {
        settled: true,
        answer: { operationId: 'op', outcome: 'operationUnavailable', reason: 'claim-moved' },
      },
    },
    /operationUnavailable claim-moved/,
  ],
];

for (const [name, overrides, reason] of answerMutants) {
  test(`A1's answer fails when ${name}`, () => {
    assert.match(answerFailures(handedOver(overrides)).join('; '), reason);
  });
}

test("after a release, A1 names recovery, A's request is reconciled and the release is on record", () => {
  let reconciliations = [{ claimId: 'claimA', requestId: 'req', disposition: 'reconciled' }];
  const released = (answer, status) =>
    answerFailures({
      ...handedOver(),
      tab1: { settled: true, answer: { operationId: 'op', ...answer } },
      after: { ledger: { requests: { req: { status } }, operations: {}, reconciliations } },
      released: true,
      claimId: 'claimA',
    });
  assert.deepEqual(released({ reason: 'recovery-required' }, 'reconciled'), []);
  assert.match(released({ reason: null }, 'reconciled').join('; '), /not recovery-required/);
  assert.match(released({ reason: 'recovery-required' }, 'settled').join('; '), /not reconciled/);
  reconciliations = [{ claimId: 'claimA', requestId: 'other', disposition: 'reconciled' }];
  assert.match(released({ reason: 'recovery-required' }, 'reconciled').join('; '), /no record/);
});
