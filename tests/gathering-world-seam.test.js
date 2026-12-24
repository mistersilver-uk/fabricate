/**
 * The manager store's one gathering world seam: each read goes to its service, and each answers
 * null or empty when the service, or every service, is absent, as it is outside Foundry.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { gatheringWorldSeam } from '../src/ui/svelte/stores/gatheringWorldSeam.js';

test('each read goes to its service, with its argument', () => {
  const calls = [];
  const clock = { day: 3, hour: 9, minute: 0 };
  const pools = [{ actorId: 'a1', value: 2, max: 5 }];
  const world = gatheringWorldSeam({
    getSetting: (key) => {
      calls.push(['getSetting', key]);
      return '1.38.0';
    },
    getWorldTimeComponents: (...args) => {
      calls.push(['getWorldTimeComponents', ...args]);
      return clock;
    },
    getGatheringStaminaState: (query) => {
      calls.push(['getGatheringStaminaState', query]);
      return pools;
    },
  });

  assert.equal(world.getSetting('migrationVersion'), '1.38.0');
  assert.equal(world.worldClock(), clock);
  assert.equal(world.staminaPools('sys-1'), pools);
  assert.deepEqual(calls, [
    ['getSetting', 'migrationVersion'],
    ['getWorldTimeComponents'],
    ['getGatheringStaminaState', { systemId: 'sys-1' }],
  ]);
});

test('outside Foundry, with no services at all, every read answers null or empty', () => {
  for (const services of [undefined, null, {}]) {
    const world = gatheringWorldSeam(services);
    assert.equal(world.getSetting('migrationVersion'), undefined);
    assert.equal(world.worldClock(), null);
    assert.deepEqual(world.staminaPools('sys-1'), []);
  }
});

test('a service that answers nothing reads as null or empty, not undefined', () => {
  const world = gatheringWorldSeam({
    getWorldTimeComponents: () => undefined,
    getGatheringStaminaState: () => null,
  });
  assert.equal(world.worldClock(), null);
  assert.deepEqual(world.staminaPools('sys-1'), []);
});

test('the seam reads its services when called, so a service installed later is used', () => {
  const services = {};
  const world = gatheringWorldSeam(services);
  assert.equal(world.worldClock(), null);
  services.getWorldTimeComponents = () => ({ day: 1 });
  assert.deepEqual(world.worldClock(), { day: 1 });
});
