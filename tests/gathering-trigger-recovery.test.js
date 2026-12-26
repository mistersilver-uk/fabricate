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

async function crashedTerminal(crash, options = OPTIONS) {
  const economy = economyWorld(options);
  const started = await economy.start();
  const crashed = crashAt(economy, crash);
  void economy.execute(started);
  await crashed;
  return economy;
}

/** The refund receipt the live path writes for the same attempt, with no crash. */
async function liveRefundReceipt(options = OPTIONS) {
  const economy = economyWorld(options);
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

// A failed on-success run whose trigger takes a node unit and spends 2 more under a half spend.
const SWEEP = {
  timed: true,
  passes: false,
  depletionTiming: 'onSuccess',
  policy: { failureStamina: 'half' },
  triggers: [
    { ...SPEND_MORE, id: 'uses-node', stamina: undefined, depletesNode: true },
    SPEND_MORE,
  ],
};
const NODE_MAX = 2;

for (const nth of [1, 2, 3, 4, 5, 6]) {
  for (const landed of [true, false]) {
    test(`a crash at journal write ${nth}, ${landed ? 'landed' : 'lost'}, recovers once`, async () => {
      const economy = await crashedTerminal({ kind: 'journal', nth, landed }, SWEEP);
      await bootRecovery(economy.world);
      await bootRecovery(economy.world);
      const run = onlyRun(economy);
      const refund = economy.effect(run.id, 'refund');
      const pools = [economy.stamina().current, economy.node()?.current ?? NODE_MAX];
      if (nth === 1 && !landed) {
        // The terminal plan never persisted: recovery completes the start alone, settling nothing.
        assert.deepEqual(pools, [7, NODE_MAX]);
        assert.equal(refund, undefined);
        return;
      }
      assert.deepEqual(pools, [6, NODE_MAX - 1]);
      assert.deepEqual(refund.receipt, await liveRefundReceipt(SWEEP));
    });
  }
}

// A forced event is not keyed: a crash leaves it for the GM, and recovery never applies it again.
const QUAKE = { id: 'event-quake', name: 'Quake', dropRate: 0, enabled: true };
const FORCES = { ...SPEND_MORE, id: 'forces', stamina: undefined, forceEventId: QUAKE.id };
const FORCED = { timed: true, passes: true, events: [QUAKE], eventPolicy: 'failureWithEvent' };

/** A forced-event world whose scene-event seam counts each event it applies. */
function countingWorld() {
  const economy = economyWorld({ ...FORCED, triggers: [FORCES] });
  const applied = [];
  economy.world.engine.eventSceneTrigger = {
    apply: async ({ events }) => {
      applied.push(...events.map(({ id }) => id));
      return { applied: true };
    },
  };
  return { economy, applied };
}

test('a live attempt applies its forced event once', async () => {
  const { economy, applied } = countingWorld();
  await economy.execute(await economy.start());
  assert.deepEqual(applied, [QUAKE.id]);
});

for (const nth of [1, 2, 3, 4]) {
  for (const landed of [true, false]) {
    test(`a crash at journal write ${nth}, ${landed ? 'landed' : 'lost'}, never replays a forced event`, async () => {
      const { economy, applied } = countingWorld();
      const started = await economy.start();
      const crashed = crashAt(economy, { kind: 'journal', nth, landed });
      void economy.execute(started);
      await crashed;
      economy.check.simple.checkBreakage.triggers = [];
      await bootRecovery(economy.world);
      await bootRecovery(economy.world);
      const journal = onlyRun(economy).executionJournal;
      assert.deepEqual(applied, [], 'no forced event is applied after the crash');
      if (nth === 1 && !landed) {
        // The terminal plan never persisted: recovery completes the start alone.
        assert.equal(journal.status, 'committed');
        return;
      }
      assert.equal(journal.status, 'recoveryRequired', 'the GM settles it');
      assert.equal(journal.intent.status, 'failed', 'as forced, not re-read');
    });
  }
}
