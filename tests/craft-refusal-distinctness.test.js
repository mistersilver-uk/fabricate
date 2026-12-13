/** Refusals whose effect journals are identical still tell the caller apart by message. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { craftProbe } from './helpers/craftPipelineProbe.js';

const ACCESS_REASONS = [
  'missing-system',
  'system-invalid',
  'visibility',
  'knowledge',
  'locked',
  'unmapped',
];

const messageOf = (result) => {
  assert.equal(result.success, false);
  return result.message;
};

test('each recipe-access guard reason refuses with its own message, never the bare reason id', async () => {
  const messages = [];
  for (const reason of ACCESS_REASONS) {
    const world = craftProbe({ visibilityGuard: { craftable: false, reason } });
    const message = messageOf(await world.craft());
    assert.notEqual(message, reason);
    messages.push(message);
  }
  assert.equal(new Set(messages).size, ACCESS_REASONS.length);
});

test('the three input refusals each refuse with their own message', async () => {
  const refusals = [
    (world) => world.craftWith(null, [world.sourceActor]),
    (world) => world.craftWith(world.craftingActor, []),
    (world) => world.craft(),
  ];
  const specs = [{}, {}, { recipeValid: false }];
  const messages = [];
  for (const [index, refuse] of refusals.entries()) {
    messages.push(messageOf(await refuse(craftProbe(specs[index]))));
  }
  assert.equal(new Set(messages).size, refusals.length);
});
