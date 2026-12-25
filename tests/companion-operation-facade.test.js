/**
 * The operation members' boundary, over a service that records what it is sent: one detached,
 * checked copy of the input, and an answer, never a rejection, whatever the caller hands in.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { companionOperationFacade } from '../src/bootstrap/companionOperationFacade.js';
import { COMPANION_OPERATION_FEATURES } from '../src/systems/companionOperationContract.js';
import { createCompanionOperationRecord } from '../src/systems/companionOperationRecord.js';

import { rewardPlan } from './helpers/companionRewardWorld.js';
import { HOSTILE_THROWS, isThrownText } from './helpers/hostileThrows.js';

const OPERATION_ID = 'FacadeOperatio01';
const MEMBERS = Object.keys(companionOperationFacade).filter((name) => name.endsWith('Operation'));
const KEYS = ['success', 'outcome', 'message', 'messageData', 'operationId', 'reason', 'operation'];
const plan = () => rewardPlan([['learn', 'recipeKnowledgeGrant', { grantedBy: 'Quest' }]]);

let saved;
before(() => {
  saved = globalThis.game;
  Object.assign(globalThis, { game: { user: { isGM: true } } });
});
after(() => {
  Object.assign(globalThis, { game: saved });
});

/** A ready `game.fabricate` whose service records each call and answers `answer()`. */
function fabricateOf(answer = async () => ({ status: 'notFound', operationId: OPERATION_ID })) {
  const sent = [];
  const record = (name) => async (input) => {
    sent.push([name, input]);
    return answer(input);
  };
  const companionOperations = {
    submit: record('submit'),
    read: record('read'),
    command: record('command'),
    recoveryStatus: () => ({}),
  };
  return { ...companionOperationFacade, ready: true, companionOperations, sent };
}

test('only a detached copy is checked and sent, each getter read once', async () => {
  const fabricate = fabricateOf();
  const original = plan();
  const pending = fabricate.submitCompanionOperation({ operationId: OPERATION_ID, plan: original });
  original.decisions.push({ decisionId: 'late', kind: 'check', payload: {} });
  original.effects[0].payload.grantedBy = 'Changed';
  await pending;
  const [[, sent]] = fabricate.sent;
  assert.deepEqual(sent.plan, plan());

  let reads = 0;
  const decided = rewardPlan([['learn', 'recipeKnowledgeGrant', {}]], ['check']);
  const flipping = {
    operationId: OPERATION_ID,
    get plan() {
      reads += 1;
      return reads === 1 ? plan() : decided;
    },
  };
  await fabricate.submitCompanionOperation(flipping);
  assert.equal(reads, 1);
  assert.deepEqual(fabricate.sent[1][1].plan, plan());
});

test('a hostile input or a hostile throw is answered, never rejected', async () => {
  const thrower = {
    get operationId() {
      throw new Error('getter');
    },
  };
  const { proxy: revoked, revoke } = Proxy.revocable({}, {});
  revoke();
  const trap = new Proxy({}, { get: () => assert.fail('a trap') });
  for (const member of MEMBERS) {
    for (const input of [thrower, revoked, trap]) {
      const answer = await fabricateOf()[member](input);
      assert.deepEqual([answer.outcome, answer.reason], ['invalidOperation', 'invalid-input']);
    }
  }
  globalThis.game.user = { isGM: false };
  try {
    const refused = await fabricateOf().readCompanionOperation(thrower);
    assert.deepEqual([refused.outcome, refused.operationId], ['gmOnly', null]);
  } finally {
    globalThis.game.user = { isGM: true };
  }
  const bare = fabricateOf(async () => {
    throw Object.create(null);
  });
  const answer = await bare.readCompanionOperation({ operationId: OPERATION_ID });
  assert.deepEqual(Object.keys(answer), KEYS);
  assert.equal(answer.outcome, 'operationUnavailable');
  assert.equal(typeof answer.messageData.detail, 'string');
});

test('input the authority would refuse is refused first, with nothing sent', async () => {
  const withPayload = (payload) => rewardPlan([['learn', 'recipeKnowledgeGrant', payload]]);
  const submits = [
    'x',
    null,
    [],
    { ...plan(), decisions: 'x' },
    withPayload({ value: NaN }),
    withPayload({ value: 1n }),
    withPayload({ value: new Map() }),
    withPayload({ value: undefined }),
  ].map((given) => ['submitCompanionOperation', { operationId: OPERATION_ID, plan: given }]);
  const commands = [
    ['submitCompanionOperation', { operationId: 'short', plan: plan() }],
    ['submitCompanionOperation', { operationId: OPERATION_ID }],
    ['retryCompanionOperation', { operationId: OPERATION_ID }],
    ['waiveCompanionOperation', { ...ids(), effectIds: [], reason: 'Paid' }],
    [
      'attestCompanionOperation',
      { ...ids(), effectId: 'e', subwriteId: 's', attested: 'maybe', reason: 'r' },
    ],
    ['submitCompanionOperation', { operationId: OPERATION_ID, plan: { ...plan(), extra: 1 } }],
    ['submitCompanionOperation', { operationId: OPERATION_ID, plan: () => plan() }],
  ];
  for (const [member, input] of [...submits, ...commands]) {
    const fabricate = fabricateOf();
    const answer = await fabricate[member](input);
    assert.deepEqual([answer.outcome, answer.reason], ['invalidOperation', 'invalid-input']);
    assert.deepEqual(fabricate.sent, [], `${member} sent nothing`);
  }
});

function ids() {
  return { operationId: OPERATION_ID, commandId: 'FacadeCommand001', expectedRevision: 1 };
}

test('each input fault and service answer reaches the caller as its own answer', async () => {
  const id = { operationId: OPERATION_ID };
  const command = { ...ids(), effectId: 'e' };
  const rows = [
    ['readCompanionOperation', [], 'invalidOperation', 'invalid-input', null],
    ['submitCompanionOperation', id, 'invalidOperation', 'invalid-input', OPERATION_ID],
    [
      'submitCompanionOperation',
      { operationId: 7, plan: plan() },
      'invalidOperation',
      'invalid-input',
      null,
    ],
    [
      'readCompanionOperation',
      { ...id, plan: plan() },
      'invalidOperation',
      'unknown-key',
      OPERATION_ID,
    ],
    [
      'retryCompanionOperation',
      { ...command, effectIds: ['e'] },
      'invalidOperation',
      'unknown-key',
      OPERATION_ID,
    ],
  ];
  for (const [member, input, outcome, reason, operationId] of rows) {
    const answer = await fabricateOf()[member](input);
    assert.deepEqual(
      [answer.outcome, answer.reason, answer.operationId],
      [outcome, reason, operationId],
      member
    );
  }
  const fabricate = { ...fabricateOf(), companionOperations: null };
  const none = await fabricate.retryCompanionOperation(command);
  assert.deepEqual(
    [none.outcome, none.reason, none.operationId],
    ['operationUnavailable', 'service-unavailable', OPERATION_ID]
  );
  const thrown = await fabricateOf(async () => {
    throw new Error('the service failed');
  }).readCompanionOperation(id);
  assert.deepEqual(thrown.messageData, { detail: 'the service failed' });
  for (const [label, make] of HOSTILE_THROWS) {
    const hostile = await fabricateOf(async () => {
      throw make();
    }).readCompanionOperation(id);
    assert.ok(isThrownText(hostile.messageData.detail), label);
  }
});

test('the gates echo a string id, and the view carries the recovery status', async () => {
  for (const [ready, isGM, outcome] of [
    [true, false, 'gmOnly'],
    [false, true, 'notReady'],
  ]) {
    globalThis.game.user = { isGM };
    try {
      const fabricate = { ...fabricateOf(), ready };
      const answer = await fabricate.submitCompanionOperation({ operationId: OPERATION_ID });
      assert.deepEqual([answer.outcome, answer.operationId], [outcome, OPERATION_ID]);
    } finally {
      globalThis.game.user = { isGM: true };
    }
  }
  const record = createCompanionOperationRecord({ operationId: OPERATION_ID, plan: plan() }, 1);
  const fabricate = fabricateOf(async () => ({
    status: 'accepted',
    operationId: OPERATION_ID,
    record,
  }));
  fabricate.companionOperations.recoveryStatus = () => ({ retained: OPERATION_ID });
  const answer = await fabricate.submitCompanionOperation({
    operationId: OPERATION_ID,
    plan: plan(),
  });
  assert.equal(answer.operation.recovery.retained, true);
});

test('a plan over either published cap is refused data-too-large, with nothing sent', async () => {
  const { planEffects, planCharacters } = COMPANION_OPERATION_FEATURES.limits;
  const grants = (count) =>
    Array.from({ length: count }, (_, index) => [`e${index}`, 'recipeKnowledgeGrant', {}]);
  const filler = (length) => [['big', 'recipeKnowledgeGrant', { text: 'x'.repeat(length) }]];
  const size = (effects) => JSON.stringify(rewardPlan(effects)).length;
  const fits = filler(planCharacters - size(filler(0)));
  const over = filler(planCharacters - size(filler(0)) + 1);
  for (const [effects, refused] of [
    [grants(planEffects), false],
    [grants(planEffects + 1), true],
    [fits, false],
    [over, true],
  ]) {
    const fabricate = fabricateOf();
    const plan = rewardPlan(effects);
    const answer = await fabricate.submitCompanionOperation({ operationId: OPERATION_ID, plan });
    assert.equal(answer.reason === 'data-too-large', refused, `${effects.length} effects`);
    assert.equal(fabricate.sent.length, refused ? 0 : 1);
  }
});
