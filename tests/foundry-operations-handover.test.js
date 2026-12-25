import assert from 'node:assert/strict';
import test from 'node:test';

import { handoffDroppedWriteScenario } from '../scripts/foundry-operations/scenarios/handover.mjs';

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
