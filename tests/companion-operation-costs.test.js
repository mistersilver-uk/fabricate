/**
 * The pooled consume effect composed with the real record, store, executor and run authorities
 * over the in-memory ledger: each settlement as stored, what a resubmission does, and the faults a
 * take can meet between its intent and its receipt.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import { createCompanionOperationStore } from '../src/systems/companionOperationStore.js';
import { POOLED_CONSUME_LINES_MAX } from '../src/systems/companionPooledConsumption.js';
import {
  configureItemStackQuantityPath,
  resetItemStackQuantityPath,
} from '../src/systems/itemStackQuantity.js';

import { CLAIM, OPERATION_ID, rewardPlan, rewardWorld } from './helpers/companionRewardWorld.js';
import { POOLED_MACROS, makePooledSpenderSpy } from './helpers/pooled-currency-fixtures.js';
import {
  QUANTITY_PATH,
  TakeActor,
  addStack,
  coin,
  component,
  savedQuantity,
  takeSeams,
} from './helpers/pooled-take-fixtures.js';

before(() => {
  configureItemStackQuantityPath(QUANTITY_PATH);
  mock.method(console, 'error', () => {});
});
after(() => {
  resetItemStackQuantityPath();
  mock.restoreAll();
});

// Fixtures

const consume = (effectId, payers, costs) => [
  effectId,
  'pooledHoldingsConsume',
  { payerActorIds: payers.map((actor) => actor.id), costs },
];

/**
 * One world whose payers share `log`, with an executor over the pooled take's seams. The take's
 * election follows the world's, so a call site that consults it would see a flip.
 */
function costWorld(payers, overrides = {}) {
  const world = rewardWorld();
  let elected = 'gm';
  const elect = (id) => {
    elected = id;
    world.elect(id);
  };
  const seams = takeSeams({
    resolveActor: (id) => payers.find((actor) => actor.id === id) ?? null,
    isElectedExecutor: () => elected === 'gm',
    ...overrides,
  });
  const executor = createCompanionOperationEffectExecutor({ ...seams, clock: world.clock });
  return { world, seams, executor, elect };
}

function payersWith(...specs) {
  const log = [];
  return { log, payers: specs.map(([name, currency]) => new TakeActor(name, log, currency)) };
}

/** Idrin with a stack the take deletes (`spent`, 2) and one it reduces (`kept`, 5 less 1). */
function idrinWorld() {
  const { log, payers } = payersWith(['Idrin']);
  const [idrin] = payers;
  const spent = addStack(idrin, 'd1', 2);
  const kept = addStack(idrin, 'h1', 5);
  return { ...costWorld(payers), log, idrin, spent, kept };
}

async function accept(world, effects) {
  const plan = rewardPlan(effects);
  const answer = await world.store().accept({ operationId: OPERATION_ID, plan });
  assert.equal(answer.status, 'accepted');
  return plan;
}

/** Run the executor directly over the stored record, under a claim `held(call)` decides. */
async function runOnce({ world, executor }, held = () => true) {
  const stored = await world.store().read(OPERATION_ID);
  const claim = world.heldClaim(held);
  return executor({ record: stored.record, heldClaim: claim });
}

/** Submit through the companion authority of a fresh browser of the elected GM. */
function submit({ world, executor }, plan) {
  return world.realm('gm', { executor }).companion.submit({ operationId: OPERATION_ID, plan });
}

const take = (world, index = 0) => world.record().effectStates[index].evidence?.subwrites[0];
const settledPhase = (update) => {
  const record = Object.entries(update).find(([key]) =>
    key.endsWith('companionOperationRecord')
  )?.[1];
  const phase = record?.effectStates[0].evidence?.subwrites[0].phase;
  return phase && phase !== 'pending' && phase !== 'applying';
};
const failReceipt = (world) => {
  world.hooks.beforeUpdate = (update) => {
    if (settledPhase(update)) throw new Error('socket closed');
  };
};
const takenLines = (subwrite) =>
  subwrite.failure.detail.rows.flatMap(({ takes }) =>
    takes.map(({ actorUuid, documentUuid, unitId }) => [actorUuid, documentUuid, unitId])
  );

// Exactly once

describe('a pooled consume takes once', () => {
  it('persists the intent before any write and the receipt before completing', async () => {
    const fixture = idrinWorld();
    const { world, log, kept } = fixture;
    world.hooks.afterUpdate = (_update, record) => {
      const subwrite = record.effectStates[0].evidence?.subwrites[0];
      log.push(subwrite ? `record:${subwrite.phase}` : `record:${record.state}`);
    };
    const plan = await accept(world, [consume('e0', [fixture.idrin], [component(3)])]);
    const summary = await runOnce(fixture, () => {
      log.push('claim');
      return true;
    });

    assert.equal(summary.status, 'completed');
    assert.deepEqual(log, [
      'claim',
      'record:applying',
      'claim',
      'claim',
      'update:Idrin',
      'claim',
      'delete:Idrin',
      'record:applied',
      'claim',
      'record:applied',
    ]);
    assert.equal(savedQuantity(kept), 4);
    assert.deepEqual(world.record().outcome.effects[0].subwrites[0].receipt, take(world).receipt);

    const again = await submit(fixture, plan);
    assert.equal(again.status, 'duplicate');
    assert.equal(again.continued, false);
    assert.equal(savedQuantity(kept), 4, 'a resubmission after applied takes nothing');
  });

  it('takes once for equal submissions from two browsers and after a reload', async () => {
    const fixture = idrinWorld();
    const { world, log, kept } = fixture;
    const plan = rewardPlan([consume('e0', [fixture.idrin], [component(3)])]);
    const answers = await Promise.all([submit(fixture, plan), submit(fixture, plan)]);

    assert.ok(answers.some((answer) => answer.record?.state === 'completed'));
    assert.equal(world.record().state, 'completed');
    const reloaded = await submit(fixture, plan);
    assert.equal(reloaded.record.state, 'completed');
    assert.deepEqual(log, ['update:Idrin', 'delete:Idrin']);
    assert.equal(savedQuantity(kept), 4);
  });

  it('completes after a crash between the receipt and completion, without a second take', async () => {
    const fixture = idrinWorld();
    const { world, log, kept } = fixture;
    const plan = await accept(world, [consume('e0', [fixture.idrin], [component(3)])]);
    // Checks: the subwrite, after the intent, two batches, then completion.
    const crashed = await runOnce(fixture, (call) => call < 5);
    assert.equal(crashed.reason, 'claimLost');
    assert.equal(world.record().effectStates[0].phase, 'applied');

    const resumed = await submit(fixture, plan);
    assert.equal(resumed.record.state, 'completed');
    assert.deepEqual(log, ['update:Idrin', 'delete:Idrin']);
    assert.equal(savedQuantity(kept), 4);
  });
});

// Observation-only

describe('a take left applying', () => {
  const hangs = {
    'a crash after applying': (fixture, reached) => (call) => {
      if (call < 3) return true;
      reached();
      return new Promise(() => {});
    },
    'a write that never settles': ({ idrin }, reached) => {
      idrin.updateEmbeddedDocuments = () => {
        reached();
        return new Promise(() => {});
      };
      return () => true;
    },
  };
  for (const [label, hang] of Object.entries(hangs)) {
    it(`stays observation-only after ${label}, and an equal resubmission takes nothing`, async () => {
      const fixture = idrinWorld();
      const { world, log, kept } = fixture;
      const plan = await accept(world, [consume('e0', [fixture.idrin], [component(3)])]);
      let reached;
      const stuck = new Promise((resolve) => (reached = resolve));
      void runOnce(fixture, hang(fixture, reached));
      await stuck;
      const before = structuredClone(world.record());
      assert.equal(take(world).phase, 'applying');

      const again = await submit(fixture, plan);
      assert.equal(again.status, 'duplicate');
      assert.equal(again.continued, false);
      assert.deepEqual(world.record(), before);
      assert.deepEqual(log, []);
      assert.equal(savedQuantity(kept), 5);
      const where = { record: world.record(), effectId: 'e0', subwriteId: 'take' };
      assert.deepEqual(await fixture.executor.probe(where), { status: 'uncertain', receipt: null });
    });
  }
});

// Settlements as stored

describe('a take whose writes are unconfirmed', () => {
  const base = new ActorPropertyCoinSpender();
  const debitThenThrow = {
    readCoins: (actor, ctx) => base.readCoins(actor, ctx),
    refund: (actor, requirement, ctx) => base.refund(actor, requirement, ctx),
    spend: async (actor, requirement, ctx) => {
      await base.spend(actor, requirement, ctx);
      throw new Error('the sheet threw after the debit');
    },
  };
  const coinCases = {
    'a spender that throws after debiting': { actorPropertyCoinSpender: debitThenThrow },
    'a non-clean macro debit': {
      world: { spendStrategy: 'macro', macros: POOLED_MACROS },
      runMacro: async (uuid) => (uuid === POOLED_MACROS.balance ? 500 : false),
      resolveMacro: async () => ({ type: 'script', command: 'return false;' }),
    },
    'an inconclusive invalid spend': {
      world: { spendStrategy: 'actorInventory' },
      actorInventoryCoinSpender: {
        readCoins: () => ({ valid: true, copperValue: 500 }),
        spend: async () => ({ valid: false, message: 'refused' }),
        refund: async () => ({ valid: true }),
      },
    },
  };
  const cases = {
    'a batch Foundry saved and then reported as failed': () => {
      const fixture = idrinWorld();
      fixture.idrin.faults.delete = ['saved'];
      return { fixture, payers: [fixture.idrin], costs: [component(3)] };
    },
    ...Object.fromEntries(
      Object.entries(coinCases).map(([label, overrides]) => [
        label,
        () => {
          const { log, payers } = payersWith(['Sera', { gp: 5 }]);
          return { fixture: { ...costWorld(payers, overrides), log }, payers, costs: [coin(1)] };
        },
      ])
    ),
  };
  for (const [label, build] of Object.entries(cases)) {
    it(`reviews ${label}, and an equal resubmission does not charge again`, async () => {
      const { fixture, payers, costs } = build();
      const { world, log } = fixture;
      const plan = rewardPlan([consume('e0', payers, costs)]);

      const first = await submit(fixture, plan);
      assert.equal(first.record.state, 'reviewRequired');
      assert.equal(take(world).phase, 'uncertain');
      assert.equal(take(world).failure.reason, 'writeUnconfirmed');
      assert.notEqual(take(world).failure.detail.unconfirmed.length, 0);
      const writes = [...log];

      const again = await submit(fixture, plan);
      assert.equal(again.status, 'duplicate');
      assert.equal(again.continued, false);
      assert.deepEqual(log, writes, 'no second charge');
    });
  }
});

describe('a take that fails or is given back', () => {
  it('fails a pre-check shortfall known with no intent, writing nothing', async () => {
    const fixture = idrinWorld();
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(9)])]);
    const summary = await runOnce(fixture);
    assert.equal(summary.reason, 'effectNotApplied');
    const subwrite = take(fixture.world);
    assert.equal(subwrite.phase, 'knownFailure');
    assert.equal(subwrite.intent, null);
    assert.equal(subwrite.failure.reason, 'insufficient');
    assert.equal(fixture.world.record().state, 'failed');
    assert.deepEqual(fixture.log, []);
  });

  it('fails a refusal known once it is fully given back', async () => {
    const fixture = idrinWorld();
    fixture.idrin.dropIds.add(fixture.spent.id);
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
    await runOnce(fixture);
    const subwrite = take(fixture.world);
    assert.equal(subwrite.phase, 'knownFailure');
    assert.equal(subwrite.failure.reason, 'consumeFailed');
    assert.equal(subwrite.failure.detail.rolledBack, true);
    assert.equal(fixture.world.record().state, 'failed');
    assert.equal(savedQuantity(fixture.kept), 5);
  });

  it('reviews a failed give-back with what is outstanding per actor, document and currency', async () => {
    const { log, payers } = payersWith(['Idrin'], ['Sera', { gp: 5 }]);
    const [idrin, sera] = payers;
    const kept = addStack(idrin, 'h1', 5);
    idrin.faults.update = [null, 'refused'];
    const spender = makePooledSpenderSpy(new ActorPropertyCoinSpender(), {
      failSpendAt: [2],
      failRefundAt: [1],
    });
    const fixture = { ...costWorld(payers, { actorPropertyCoinSpender: spender }), log };
    await accept(fixture.world, [consume('e0', payers, [component(1), coin(1), coin(1)])]);
    await runOnce(fixture);

    const subwrite = take(fixture.world);
    assert.equal(subwrite.failure.reason, 'compensationIncomplete');
    assert.equal(subwrite.failure.detail.rolledBack, false);
    assert.deepEqual(takenLines(subwrite), [
      [idrin.uuid, kept.uuid, null],
      [sera.uuid, null, 'cp'],
    ]);
    assert.equal(fixture.world.record().state, 'reviewRequired');
    assert.equal(savedQuantity(kept), 4, 'the reduction was not given back');
    assert.equal(sera.totalCopper(), 400, 'the first debit was not credited back');
  });
});

// The claim

describe('a claim lost during a take', () => {
  const claims = {
    'answers false': (call) => call < 4,
    throws: (call) => {
      if (call < 4) return true;
      throw new Error('the claim could not be read');
    },
  };
  for (const [label, held] of Object.entries(claims)) {
    it(`gives back fully and asks for recovery when the claim ${label} between batches`, async () => {
      const fixture = idrinWorld();
      await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
      const summary = await runOnce(fixture, held);

      assert.deepEqual([summary.reason, summary.recoveryRequired], ['claimLost', true]);
      const subwrite = take(fixture.world);
      assert.equal(subwrite.failure.reason, 'claimLostDuringTake');
      assert.equal(subwrite.failure.detail.rolledBack, true);
      assert.equal(savedQuantity(fixture.kept), 5);
      assert.ok(fixture.idrin.items.includes(fixture.spent));
    });
  }

  it('asks for recovery after a lost claim even when its settlement is not recorded', async () => {
    const fixture = idrinWorld();
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
    failReceipt(fixture.world);
    const summary = await runOnce(fixture, claims['answers false']);
    assert.deepEqual([summary.reason, summary.recoveryRequired], ['claimLost', true]);
    assert.equal(take(fixture.world).phase, 'applying');
  });

  it('gives back but records nothing once the claim page is gone, asking for recovery', async () => {
    const fixture = idrinWorld();
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
    const { record } = await fixture.world.store().read(OPERATION_ID);
    const heldClaim = fixture.world.heldClaim(claims['answers false'], () => false);
    const summary = await fixture.executor({ record, heldClaim });
    assert.deepEqual([summary.reason, summary.recoveryRequired], ['claimLost', true]);
    assert.equal(take(fixture.world).phase, 'applying');
    assert.equal(savedQuantity(fixture.kept), 5, 'the give-back still ran');
  });

  it('credits a coin give-back after an election flip, and keeps the run in recovery', async () => {
    const { log, payers } = payersWith(['Sera', { gp: 5 }]);
    const [sera] = payers;
    const fixture = { ...costWorld(payers), log };
    const debit = sera.update.bind(sera);
    sera.update = async (payload) => {
      const answer = await debit(payload);
      fixture.elect('gm2');
      return answer;
    };
    const plan = rewardPlan([consume('e0', payers, [coin(1), coin(2)])]);
    const result = await submit(fixture, plan);

    assert.deepEqual([result.reason, result.recoveryRequired], ['claimLost', true]);
    assert.equal(fixture.world.requests()[0].status, 'recoveryRequired');
    assert.equal(sera.totalCopper(), 500, 'the debit was credited back');
    assert.deepEqual(log, ['coin:Sera', 'coin:Sera']);
    assert.equal(take(fixture.world).failure.reason, 'claimLostDuringTake');
    assert.equal(take(fixture.world).failure.detail.rolledBack, true);
  });

  it('treats a claim check answering anything but true as lost, writing nothing', async () => {
    const fixture = idrinWorld();
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
    const summary = await runOnce(fixture, () => 1);
    assert.deepEqual([summary.reason, summary.subwriteId], ['claimLost', 'take']);
    assert.equal(fixture.world.record().revision, 0, 'no intent was stored');
    assert.deepEqual(fixture.log, []);
  });

  it('asks for recovery when the intent hook throws, leaving the take applying', async () => {
    const fixture = idrinWorld();
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
    const summary = await runOnce(fixture, (call) => {
      if (call === 2) throw new Error('the claim could not be read');
      return true;
    });
    assert.deepEqual([summary.reason, summary.recoveryRequired], ['beforeWriteThrew', true]);
    assert.equal(take(fixture.world).phase, 'applying');
    assert.deepEqual(fixture.log, []);
  });
});

// Drift, saved quantities and the cap

describe('what the take re-reads and saves', () => {
  it("fails a drifted stack holdingsChanged and keeps the player's value", async () => {
    const fixture = idrinWorld();
    fixture.world.hooks.afterUpdate = (_update, record) => {
      const phase = record.effectStates[0].evidence?.subwrites[0].phase;
      if (phase === 'applying') fixture.kept._source.system.count.value = 9;
    };
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
    await runOnce(fixture);
    assert.equal(take(fixture.world).failure.reason, 'holdingsChanged');
    assert.equal(take(fixture.world).phase, 'knownFailure');
    assert.equal(savedQuantity(fixture.kept), 9);
  });

  it('reviews a saved quantity a hook changed as ledgerMismatch', async () => {
    const fixture = idrinWorld();
    fixture.idrin.preUpdate = (value) => value + 1;
    await accept(fixture.world, [consume('e0', [fixture.idrin], [component(3)])]);
    const summary = await runOnce(fixture);
    assert.equal(summary.reason, 'uncertain');
    assert.equal(take(fixture.world).failure.reason, 'ledgerMismatch');
    assert.equal(savedQuantity(fixture.kept), 5, 'the hook kept one more than planned');
    assert.ok(!fixture.idrin.items.includes(fixture.spent));
  });

  it('refuses more lines than the cap with no write', async () => {
    const { log, payers } = payersWith(['Idrin']);
    const lines = POOLED_CONSUME_LINES_MAX + 1;
    for (let index = 0; index < lines; index += 1) addStack(payers[0], `i${index}`, 1);
    const fixture = { ...costWorld(payers), log };
    await accept(fixture.world, [consume('e0', payers, [component(lines)])]);
    await runOnce(fixture);
    assert.equal(take(fixture.world).failure.reason, 'takeTooLarge');
    assert.equal(take(fixture.world).intent, null);
    assert.deepEqual(log, []);
  });
});

// The store's answers and the resumed plan

describe('a settlement the store did not record', () => {
  /** Run `changes` once the take's `applying` is stored. */
  const onApplying = (world, changes) => {
    world.hooks.afterUpdate = (_update, record) => {
      if (record.effectStates[0].evidence?.subwrites[0].phase !== 'applying') return;
      for (const change of changes) change();
    };
  };
  /** The fixture's executor, running `onCheck(call)` after each claim check it makes. */
  const watched = (fixture, onCheck) => async (args) => {
    let calls = 0;
    const claimStillHeld = async () => {
      const held = await args.heldClaim.claimStillHeld();
      calls += 1;
      onCheck(calls);
      return held;
    };
    return fixture.executor({ ...args, heldClaim: { ...args.heldClaim, claimStillHeld } });
  };
  const nothing = () => {};
  // The third claim check guards the first batch, after the intent is stored.
  const stores = {
    stale: ({ world }) => {
      return (call) => {
        if (call === 3) world.record().revision += 1;
      };
    },
    unavailable: ({ world }) => {
      failReceipt(world);
      return nothing;
    },
  };
  const writes = ['update:Idrin', 'delete:Idrin'];
  const settlements = {
    applied: { arrange: () => nothing, writes },
    uncertain: {
      arrange: ({ idrin }) => {
        idrin.preUpdate = (value) => value + 1;
        return nothing;
      },
      writes,
    },
    knownFailure: {
      arrange: ({ kept }) => {
        return () => {
          kept._source.system.count.value = 9;
        };
      },
      writes: [],
    },
  };
  for (const [answer, breakStore] of Object.entries(stores)) {
    for (const [settlement, { arrange, writes: expected }] of Object.entries(settlements)) {
      it(`keeps an unrecorded ${settlement} take applying for recovery when ${answer}`, async () => {
        const fixture = idrinWorld();
        const { world } = fixture;
        const costs = [component(3)];
        const plan = rewardPlan([
          consume('e0', [fixture.idrin], costs),
          consume('e1', [fixture.idrin], costs),
        ]);
        onApplying(world, [arrange(fixture)]);
        const executor = watched(fixture, breakStore(fixture));
        const result = await submit({ world, executor }, plan);

        assert.deepEqual([result.reason, result.recoveryRequired], ['receiptUnrecorded', true]);
        assert.equal(world.pages.has(CLAIM), true, 'the claim is retained');
        assert.equal(world.requests()[0].status, 'recoveryRequired');
        assert.equal(take(world).phase, 'applying');
        assert.deepEqual(fixture.log, expected, 'no further take');
      });
    }
  }

  it('lets a refusal made before the intent run again when it is not recorded', async () => {
    const fixture = idrinWorld();
    const { world } = fixture;
    const plan = rewardPlan([consume('e0', [fixture.idrin], [component(9)])]);
    failReceipt(world);
    const result = await submit(fixture, plan);
    assert.equal(result.recoveryRequired, undefined);
    assert.equal(world.pages.has(CLAIM), false, 'the claim is released');
    assert.equal(world.record().effectStates[0].phase, 'pending');

    world.hooks.beforeUpdate = null;
    await submit(fixture, plan);
    assert.equal(take(world).failure.reason, 'insufficient');
    assert.deepEqual(fixture.log, []);
  });
});

describe('an intent the store did not confirm', () => {
  /** A store whose `applying` transition lands but answers `unavailable`, read through `read`. */
  const unconfirmedIntent = (read) => (deps) => {
    const store = createCompanionOperationStore(deps);
    return {
      read: (id) => read(store, id),
      complete: (id, input) => store.complete(id, input),
      transitionEffect: async (id, input) => {
        const answer = await store.transitionEffect(id, input);
        return input.change.type === 'applying' ? { status: 'unavailable' } : answer;
      },
    };
  };
  const cases = {
    'a reread shows it stored': [unconfirmedIntent((store, id) => store.read(id)), true],
    'the reread is unavailable': [unconfirmedIntent(async () => ({ status: 'unavailable' })), true],
    'a reread shows it pending': [createCompanionOperationStore, false],
  };
  for (const [label, [createStore, recoveryRequired]] of Object.entries(cases)) {
    it(`asks for recovery ${recoveryRequired ? '' : 'only '}when ${label}`, async () => {
      const { log, payers } = payersWith(['Idrin']);
      addStack(payers[0], 'h1', 5);
      const fixture = { ...costWorld(payers, { createStore }), log };
      await accept(fixture.world, [consume('e0', payers, [component(1)])]);
      if (!recoveryRequired) {
        fixture.world.hooks.beforeUpdate = () => {
          throw new Error('socket closed');
        };
      }
      const summary = await runOnce(fixture);
      assert.deepEqual(
        [summary.reason, summary.recoveryRequired],
        ['unavailable', recoveryRequired]
      );
      assert.deepEqual(log, []);
    });
  }
});

describe('a resumed take', () => {
  /** A stored record whose take is pending under evidence naming `actorUuids`. */
  function resumable(world, actorUuids) {
    // Forged: the product stores a take's evidence only with the take already applying.
    const record = world.record();
    const subwrite = { subwriteId: 'take', target: { actorUuids } };
    const empty = { phase: 'pending', intent: null, receipt: null, failure: null, replays: [] };
    const evidence = { evidenceVersion: 1, replayClass: 'structuredObserved', failure: null };
    record.effectStates[0] = {
      ...record.effectStates[0],
      phase: 'applying',
      evidence: { ...evidence, subwrites: [{ ...subwrite, ...empty }] },
    };
    record.revision += 1;
    record.state = 'pending';
  }

  it('fails planChanged on reordered payers, and runs when the order is kept', async () => {
    for (const reordered of [true, false]) {
      const { log, payers } = payersWith(['Idrin'], ['Sera', { gp: 5 }]);
      const fixture = { ...costWorld(payers), log };
      await accept(fixture.world, [consume('e0', payers, [coin(1)])]);
      const uuids = payers.map((actor) => actor.uuid);
      resumable(fixture.world, reordered ? uuids.toReversed() : uuids);
      await runOnce(fixture);

      const subwrite = take(fixture.world);
      if (reordered) {
        assert.equal(subwrite.phase, 'knownFailure');
        assert.deepEqual(subwrite.failure, { reason: 'planChanged', detail: 'target' });
        assert.deepEqual(log, []);
      } else {
        assert.equal(subwrite.phase, 'applied');
        assert.deepEqual(log, ['coin:Sera']);
      }
    }
  });
});
