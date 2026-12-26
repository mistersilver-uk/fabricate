/**
 * A trigger's extra stamina charge announces itself as every pool write does: one
 * `fabricate.gathering.staminaAdjusted` payload, carrying the lowered pool and its signed change.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';

const HOOK = 'fabricate.gathering.staminaAdjusted';

test('an extra charge at settlement fires the stamina hook with a negative change', async () => {
  const economy = economyWorld({
    passes: true,
    triggers: [
      {
        id: 'spend-more',
        condition: { type: 'rollTotal', operator: '>=', value: 1 },
        outcome: 'none',
        breakTools: false,
        stamina: { mode: 'change', amount: 2 },
      },
    ],
  });
  const started = await economy.start();
  const fired = [];
  economy.world.richState.staminaService.callHook = (name, payload) => {
    fired.push({ name, payload });
  };
  await economy.execute(started);

  const adjusted = fired.filter(({ name }) => name === HOOK);
  assert.equal(adjusted.length, 1, 'one write, one hook');
  const [{ payload }] = adjusted;
  assert.equal(payload.actor, economy.world.actor);
  assert.equal(payload.stamina.current, 10 - COST - 2);
  assert.equal(payload.stamina.poolWriteChange, -2, 'the change is signed as spent');
});
