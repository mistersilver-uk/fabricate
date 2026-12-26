/**
 * A GM's crash part-way through settling a trigger's extra stamina charge, then the next GM's
 * boot recovery. The signed write lands once under its Pool Write Key, recovery records the same
 * receipt the live path writes, and recovery replays the plan, never the triggers.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';
import { bootRecovery, crashAt, onlyRun, phases } from './helpers/gatheringEffectCrash.js';

const POOL_MAX = 10;
const EXTRA = 2;
const SPEND_MORE = {
  id: 'spend-more',
  condition: { type: 'rollTotal', operator: '>=', value: 1 },
  outcome: 'none',
  breakTools: false,
  stamina: { mode: 'change', amount: EXTRA },
};
const OPTIONS = { timed: true, passes: true, triggers: [SPEND_MORE] };
const SETTLED = POOL_MAX - COST - EXTRA;

async function crashedTerminal(crash) {
  const economy = economyWorld(OPTIONS);
  const started = await economy.start();
  const crashed = crashAt(economy, crash);
  void economy.execute(started);
  await crashed;
  return economy;
}

/** The refund receipt the live path writes for the same attempt, with no crash. */
async function liveRefundReceipt() {
  const economy = economyWorld(OPTIONS);
  const started = await economy.start();
  await economy.execute(started);
  return economy.effect(started.runId, 'refund').receipt;
}

/** Every stored copy of the run's start triggers now asks for far more stamina. */
function rewriteStoredTriggers(economy) {
  for (const run of Object.values(economy.world.actor.flags.fabricate.gatheringRuns.active)) {
    for (const slot of Object.values(run.economyEvidence?.runtimeSnapshot?.check ?? {})) {
      for (const trigger of slot?.checkBreakage?.triggers ?? []) trigger.stamina.amount = 9;
    }
  }
  for (const slot of ['simple', 'routed', 'progressive']) {
    economy.check[slot].checkBreakage.triggers = [
      { ...SPEND_MORE, stamina: { mode: 'change', amount: 9 } },
    ];
  }
}

test('a crash before the extra charge lands settles it once, as the live path would', async () => {
  // Write 2 is `[economy applied, refund applying]`: the pool has not moved yet.
  const economy = await crashedTerminal({ kind: 'journal', nth: 2, landed: true });
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  rewriteStoredTriggers(economy);

  await bootRecovery(economy.world);
  await bootRecovery(economy.world);

  const run = onlyRun(economy);
  assert.equal(phases(run).refund, 'applied');
  assert.equal(economy.stamina().current, SETTLED, 'the planned charge, not a re-read trigger');
  assert.deepEqual(economy.effect(run.id, 'refund').receipt, await liveRefundReceipt());
});

test('a crash after the extra charge landed does not charge again', async () => {
  // Write 3, `[refund applied, ...]`, never lands: the pool moved, the journal says `applying`.
  const economy = await crashedTerminal({ kind: 'journal', nth: 3 });
  assert.equal(economy.stamina().current, SETTLED);

  await bootRecovery(economy.world);
  await bootRecovery(economy.world);

  const run = onlyRun(economy);
  assert.equal(economy.stamina().current, SETTLED, 'the pool moves once');
  assert.deepEqual(economy.effect(run.id, 'refund').receipt, await liveRefundReceipt());
});
