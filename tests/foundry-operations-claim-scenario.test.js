import assert from 'node:assert/strict';
import test from 'node:test';

import {
  relayTwoGms,
  twoTabsOneClaim,
} from '../scripts/foundry-operations/scenarios/claimAndRelay.mjs';

import { fakeWorld } from './helpers/foundryOperationsWorld.js';

test('the claim race passes with its witness when the loser is refused as an existing id', async () => {
  const result = await twoTabsOneClaim.run(fakeWorld().ctx);
  assert.deepEqual(result.failures, []);
  assert.equal(result.witness.length, 2);
  assert.ok(result.witness.every((witness) => witness.refusal.includes('already exists')));
  assert.deepEqual(
    result.declaredErrors.map(({ label, max }) => [label, max ?? 1]),
    [
      ['A2', 1],
      ['A1', 1],
    ]
  );
});

const claimMutants = [
  ['a second claim create is accepted', { acceptDuplicate: true }],
  ['the loser is refused for another reason', { refusal: 'You do not have permission' }],
  ['a second record names the operation', { duplicateRecord: true }],
  ['the marker changes twice at the observer', { markTwice: true }],
  ['the losing tab shows no notice', { noNotice: true }],
  ['the award lands as one item of quantity 2', { doubleQuantity: true }],
  ['the award runs twice', { runTwice: true }],
];

for (const [name, faults] of claimMutants) {
  test(`the claim race fails when ${name}`, async () => {
    const result = await twoTabsOneClaim.run(fakeWorld(faults).ctx);
    assert.ok(result.failures.length > 0, 'the scenario reports a failure');
    // Without a refusal that names an existing id, the fault itself is not witnessed.
    if (faults.acceptDuplicate || faults.refusal) assert.equal(result.witness, null);
  });
}

test('the relay passes with both witnesses, and its notice is bounded to the relayed phase', async () => {
  const result = await relayTwoGms.run(fakeWorld().ctx);
  assert.deepEqual(result.failures, []);
  assert.equal(result.witness.relayed.length, 2);
  assert.ok(result.witness.forged.every((entry) => entry.stampedSender === 'wandererPlayer01'));
  const [declared] = result.declaredErrors;
  assert.equal(declared.label, 'A2');
  assert.ok(Number.isInteger(declared.from) && declared.to > declared.from);
});

const relayMutants = [
  ['the sender is taken from the payload', { senderFromPayload: true }, /forged: a record/],
  ['the loser is refused for another reason', { refusal: 'You do not have permission' }, /A2/],
  ['the award lands as one item of quantity 2', { doubleQuantity: true }, /in all, not 1/],
  ['the award runs twice', { runTwice: true }, /markers|items/],
  ['B is told another state than the server holds', { wrongAnswer: true }, /B was told pending/],
  ['the marker changes twice at the observer', { markTwice: true }, /marker/],
];

for (const [name, faults, reason] of relayMutants) {
  test(`the relay fails when ${name}`, async () => {
    const result = await relayTwoGms.run(fakeWorld(faults).ctx);
    assert.match(result.failures.join('; '), reason);
  });
}
