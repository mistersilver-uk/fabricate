/**
 * The `pooledHoldingsConsume` effect kind: its payload grammar, its plan, and how it settles each
 * answer of the pooled take, over the real leaf and through the `runTake` seam, with every settled
 * result carried through the real record transitions.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import {
  COMPANION_OUTCOMES,
  POOLED_ACTORS_MAX,
  POOLED_COSTS_MAX,
  pooledHoldingsConsumeResult,
} from '../src/systems/companionContract.js';
import { createCompanionEffectKinds } from '../src/systems/companionEffectKinds.js';
import {
  createCompanionOperationRecord,
  transitionCompanionOperationEffect,
} from '../src/systems/companionOperationRecord.js';
import { POOLED_CONSUME_LINES_MAX } from '../src/systems/companionPooledConsumption.js';
import {
  configureItemStackQuantityPath,
  resetItemStackQuantityPath,
} from '../src/systems/itemStackQuantity.js';

import { OPERATION_ID, rewardPlan } from './helpers/companionRewardWorld.js';
import { HOSTILE_THROWS, isThrownText } from './helpers/hostileThrows.js';
import { POOLED_MACROS } from './helpers/pooled-currency-fixtures.js';
import {
  QUANTITY_PATH,
  TAKE_SYSTEM as SYSTEM,
  TakeActor,
  addStack,
  coin,
  component,
  pelt,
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

const payer = (name, currency = {}) => new TakeActor(name, [], currency);
const count = (stack) => savedQuantity(stack);
const worldSeams = (actors, seams = {}) =>
  takeSeams({ resolveActor: (id) => actors.find((actor) => actor.id === id) ?? null, ...seams });

const planOf = (seams, payload) =>
  createCompanionEffectKinds(seams).pooledHoldingsConsume.plan(payload);

/** Plan and write once; `intent` answers `beforeWrite`, `claim(n)` the n-th claim check. */
async function settle(actors, costs, options = {}) {
  const { seams = {}, intent = () => true, claim = () => true, context = null } = options;
  const payload = { payerActorIds: actors.map((actor) => actor.id), costs };
  const planned = planOf(worldSeams(actors, seams), payload);
  const [unit] = planned.units;
  const calls = { intents: [], claims: 0 };
  const beforeWrite = async (value) => {
    calls.intents.push(value);
    return intent(value);
  };
  const claimHeld = async () => {
    calls.claims += 1;
    return claim(calls.claims);
  };
  const result = await unit.write(context ?? { marker: null, beforeWrite, claimHeld });
  return { result, calls, unit, payload, replayClass: planned.replayClass };
}

const CHANGE_FIELDS = { applied: 'receipt', knownFailure: 'failure', uncertain: 'failure' };

/** Carry a settled result through the real record transitions, answering the stored subwrite. */
function persisted({ result, unit, payload, replayClass }) {
  const plan = rewardPlan([['e0', 'pooledHoldingsConsume', payload]]);
  let record = createCompanionOperationRecord({ operationId: OPERATION_ID, plan }, 1);
  const skeleton = { replayClass, subwrites: [{ subwriteId: 'take', target: unit.target }] };
  const step = (change) => {
    const input = { effectId: 'e0', subwriteId: 'take', expectedRevision: record.revision };
    record = transitionCompanionOperationEffect(record, { ...input, at: 2, change });
  };
  if (result.intent) step({ type: 'applying', intent: result.intent, skeleton });
  const field = CHANGE_FIELDS[result.status];
  const change = { type: result.status, [field]: result[field] };
  step(result.intent ? change : { ...change, skeleton });
  const [stored] = record.effectStates[0].evidence.subwrites;
  for (const key of ['intent', 'receipt', 'failure']) assert.deepEqual(stored[key], result[key]);
  return stored;
}

const keysOf = (value) => Object.keys(value).sort((left, right) => left.localeCompare(right));
const lineOf = (stack, quantity) => ({
  actorUuid: stack.parent.uuid,
  documentUuid: stack.uuid,
  quantity,
  unitId: null,
  share: [],
});
const takeOf = (stack, quantity, remaining) => ({ ...lineOf(stack, quantity), remaining });
const stackLine = (stack, quantity) => {
  const { share: _share, ...line } = lineOf(stack, quantity);
  return line;
};

/** Idrin with a stack the take deletes (`d1`, 2) and one it reduces (`h1`, 5 less 1). */
function reduceAndDelete() {
  const idrin = payer('Idrin');
  return { idrin, spent: addStack(idrin, 'd1', 2), kept: addStack(idrin, 'h1', 5) };
}

function assertFailure(result, status, reason, expected) {
  assert.equal(result.status, status);
  assert.equal(result.failure.reason, reason);
  assert.deepEqual(keysOf(result.failure.detail), ['message', 'rolledBack', 'rows', 'unconfirmed']);
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual(result.failure.detail[key], value, `${reason}: ${key}`);
  }
}

// The payload and the plan

describe('the payload and the plan', () => {
  const idrin = payer('Idrin');
  const seams = worldSeams([idrin]);
  const valid = { payerActorIds: [idrin.id], costs: [component(1)] };
  const manyIds = (count) => Array.from({ length: count }, (_, index) => `a${index}`);

  it('refuses every payload that is not exactly the grammar', () => {
    const cases = [
      { ...valid, extra: true },
      { costs: valid.costs },
      { ...valid, payerActorIds: [] },
      { ...valid, payerActorIds: [idrin.id, idrin.id] },
      { ...valid, payerActorIds: [' '] },
      { ...valid, payerActorIds: idrin.id },
      { ...valid, payerActorIds: manyIds(POOLED_ACTORS_MAX + 1) },
      { ...valid, costs: [] },
      { ...valid, costs: Array.from({ length: POOLED_COSTS_MAX + 1 }, () => component(1)) },
      { ...valid, costs: [{ ...component(1), tag: 'pelt' }] },
      { ...valid, costs: [component('2')] },
      { ...valid, costs: [component(0)] },
      { ...valid, costs: [component(1.5)] },
      { ...valid, costs: [component(1, '')] },
      { ...valid, costs: [{ type: 'currency', unitId: 'gp', amount: '1' }] },
      { ...valid, costs: [{ type: 'coin', unitId: 'gp', amount: 1 }] },
      { ...valid, costs: [null] },
    ];
    for (const payload of cases) {
      assert.equal(
        planOf(seams, payload).failure?.reason,
        'invalidPayload',
        JSON.stringify(payload)
      );
    }
  });

  it('refuses tool and essence costs, and payers that are not resolved world actors', () => {
    for (const type of ['tool', 'essence']) {
      const planned = planOf(seams, { ...valid, costs: [component(1), { type, toolId: 'x' }] });
      assert.deepEqual(planned.failure, {
        reason: COMPANION_OUTCOMES.costTypeUnsupported,
        detail: type,
      });
    }
    const unknown = planOf(seams, { ...valid, payerActorIds: ['nobody'] });
    assert.deepEqual(unknown.failure, { reason: 'actorNotFound', detail: 'nobody' });
    const token = { id: idrin.id, uuid: 'Scene.s.Token.t.Actor.x', isToken: true };
    const synthetic = planOf({ ...seams, resolveActor: () => token }, valid);
    assert.equal(synthetic.failure?.reason, 'actorNotFound');
  });

  it('plans one take whose target is the payers in payment order, and an uncertain probe', () => {
    const sera = payer('Sera');
    const planned = planOf(worldSeams([idrin, sera]), {
      payerActorIds: [sera.id, idrin.id],
      costs: [component(1)],
    });
    assert.equal(planned.replayClass, 'structuredObserved');
    assert.equal(planned.units.length, 1);
    const [unit] = planned.units;
    assert.equal(unit.subwriteId, 'take');
    assert.deepEqual(unit.target, { actorUuids: [sera.uuid, idrin.uuid] });
    assert.deepEqual(unit.probe({ intent: {} }, null), { status: 'uncertain', receipt: null });
  });

  it('classes a currency cost by the world strategy, and an unpriceable one as opaque', () => {
    const cases = [
      [{}, [coin(1)], 'structuredObserved'],
      [{ world: { spendStrategy: 'macro', macros: POOLED_MACROS } }, [coin(1)], 'opaqueMacro'],
      [{}, [{ type: 'currency', unitId: 'nope', amount: 1 }], 'opaqueMacro'],
    ];
    for (const [world, costs, expected] of cases) {
      const planned = planOf(worldSeams([idrin], world), { payerActorIds: [idrin.id], costs });
      assert.equal(planned.replayClass, expected, JSON.stringify(costs));
    }
  });
});

// Settled over the real leaf

describe('a take that applies', () => {
  it('records the receipt from what the writes answered, and calls the runner as gmAction', async () => {
    const idrin = payer('Idrin');
    const sera = payer('Sera', { gp: 1 });
    const spent = addStack(idrin, 'd1', 1);
    const kept = addStack(idrin, 'h1', 6);

    const settled = await settle([idrin, sera], [component(2), component(2), pelt(1), coin(1)]);
    const { result, calls } = settled;

    assert.equal(result.status, 'applied', JSON.stringify(result.failure));
    assert.deepEqual(result.intent, calls.intents[0]);
    assert.equal(calls.claims, 4, 'the reduction, the delete, the tag reduction and the coin');
    assert.equal(count(kept), 2);
    assert.equal(sera.totalCopper(), 0);
    const [first, second, tag, currency] = result.receipt.rows;
    assert.deepEqual(result.receipt.actorUuids, [idrin.uuid, sera.uuid]);
    // One batch reduced `h1` for both component rows, and a later one for the tag.
    assert.deepEqual(first.takes, [takeOf(spent, 1, null), takeOf(kept, 1, 3)]);
    assert.deepEqual(second.takes, [takeOf(kept, 2, 3)]);
    assert.deepEqual(tag.takes, [takeOf(kept, 1, 2)]);
    assert.equal(currency.consumed, 100);
    const [coinTake] = currency.takes;
    assert.equal(coinTake.actorUuid, sera.uuid);
    assert.equal(coinTake.remaining, null);
    assert.ok(coinTake.share.length > 0);
    for (const share of coinTake.share) assert.deepEqual(keysOf(share), ['amount', 'unitId']);
    const rowKeys = ['componentId', 'consumed', 'index', 'requested', 'systemId', 'tag', 'takes'];
    assert.deepEqual(keysOf(currency), [...rowKeys, 'type', 'unitId']);
    assert.equal(result.claimLost, false);
    persisted(settled);
  });
});

describe('a take refused before its intent was saved', () => {
  const cases = {
    'a shortfall': () => {
      const { idrin } = reduceAndDelete();
      return {
        actors: [idrin],
        costs: [component(9)],
        reason: 'insufficient',
        cause: 'insufficient',
      };
    },
    'an unknown component': () => ({
      actors: [reduceAndDelete().idrin],
      costs: [component(1, 'flint')],
      reason: COMPANION_OUTCOMES.consumeFailed,
      cause: COMPANION_OUTCOMES.componentNotFound,
    }),
    'more lines than the cap': () => {
      const idrin = payer('Idrin');
      const lines = POOLED_CONSUME_LINES_MAX + 1;
      for (let index = 0; index < lines; index += 1) addStack(idrin, `i${index}`, 1);
      return { actors: [idrin], costs: [component(lines)], reason: 'takeTooLarge' };
    },
    'a throwing resolver': () => ({
      actors: [reduceAndDelete().idrin],
      costs: [component(1)],
      seams: {
        findComponentItems: () => {
          throw new TypeError('the resolver failed');
        },
      },
      reason: COMPANION_OUTCOMES.consumeFailed,
    }),
    'a world with no give-back': () => {
      const { canAfford, decrement, balance } = POOLED_MACROS;
      const macros = { canAfford, decrement, balance };
      return {
        actors: [payer('Idrin', { gp: 5 })],
        costs: [coin(1)],
        seams: { world: { spendStrategy: 'macro', macros } },
        reason: COMPANION_OUTCOMES.creditNotConfigured,
      };
    },
  };
  for (const [label, build] of Object.entries(cases)) {
    it(`settles ${label} as a known failure with no intent`, async () => {
      const { actors, costs, seams, reason, cause = null } = build();
      const settled = await settle(actors, costs, { seams });
      const rows = cause ? [{ index: 0, outcome: cause, takes: [] }] : [];
      assertFailure(settled.result, 'knownFailure', reason, {
        rows,
        unconfirmed: [],
        rolledBack: true,
      });
      assert.equal(settled.result.intent, null);
      assert.deepEqual(settled.calls.intents, []);
      assert.deepEqual(
        actors.flatMap((actor) => actor.log),
        []
      );
      persisted(settled);
    });
  }

  it('writes nothing and checks no claim when the context has no claimHeld', async () => {
    const { idrin, kept } = reduceAndDelete();
    let intents = 0;
    const context = { marker: null, beforeWrite: async () => (intents += 1) > 0 };
    const settled = await settle([idrin], [component(3)], { context });
    assertFailure(settled.result, 'knownFailure', 'claimCheckUnavailable', { rolledBack: true });
    assert.equal(intents, 0);
    assert.equal(count(kept), 5);
    persisted(settled);
  });
});

describe('a take whose intent hook refused', () => {
  it('is not attempted, and says whether beforeWrite threw', async () => {
    const intents = {
      false: () => false,
      throw: () => {
        throw new Error('the intent was not saved');
      },
    };
    for (const [label, intent] of Object.entries(intents)) {
      const { idrin, kept } = reduceAndDelete();
      const { result, calls } = await settle([idrin], [component(3)], { intent });
      assert.equal(result.status, 'notAttempted', label);
      assert.equal(result.beforeWriteThrew, label === 'throw', label);
      assert.deepEqual(result.intent, calls.intents[0], label);
      assert.equal(calls.claims, 0, label);
      assert.deepEqual(idrin.log, [], label);
      assert.equal(count(kept), 5, label);
    }
  });
});

describe('a take that wrote and then stopped', () => {
  it('reviews a claim lost or unreadable between batches, even when fully given back', async () => {
    const claims = {
      false: (check) => check < 2,
      throw: (check) => {
        if (check < 2) return true;
        throw new Error('the claim could not be read');
      },
    };
    for (const [label, claim] of Object.entries(claims)) {
      const { idrin, spent, kept } = reduceAndDelete();
      const settled = await settle([idrin], [component(3)], { claim });
      assertFailure(settled.result, 'uncertain', 'claimLostDuringTake', {
        rolledBack: true,
        rows: [],
        unconfirmed: [],
      });
      assert.equal(settled.result.claimLost, true, label);
      assert.equal(count(kept), 5, `${label}: the reduction was given back`);
      assert.ok(idrin.items.includes(spent), label);
      persisted(settled);
    }
  });

  it('reviews a failed give-back, ahead of a lost claim, with every outstanding take', async () => {
    for (const lost of [false, true]) {
      const { idrin, spent, kept } = reduceAndDelete();
      if (!lost) idrin.faults.delete = ['refused'];
      idrin.faults.update = [null, 'refused'];
      const claim = (check) => !lost || check < 2;
      const settled = await settle([idrin], [component(3)], { claim });
      const unconfirmed = lost ? [stackLine(kept, 1)] : [stackLine(spent, 2), stackLine(kept, 1)];
      const takes = [lineOf(spent, 2), lineOf(kept, 1)];
      assertFailure(settled.result, 'uncertain', 'compensationIncomplete', {
        rolledBack: false,
        rows: [{ index: 0, outcome: COMPANION_OUTCOMES.consumeFailed, takes }],
        unconfirmed,
      });
      assert.equal(settled.result.claimLost, lost);
      persisted(settled);
    }
  });

  it('reviews a batch that rejected after saving, and a debit that threw', async () => {
    const { idrin, spent } = reduceAndDelete();
    idrin.faults.delete = ['saved'];
    const rejected = await settle([idrin], [component(3)]);
    assertFailure(rejected.result, 'uncertain', 'writeUnconfirmed', {
      rolledBack: false,
      rows: [],
      unconfirmed: [stackLine(spent, 2)],
    });
    persisted(rejected);

    const sera = payer('Sera', { gp: 5 });
    const base = new ActorPropertyCoinSpender();
    const actorPropertyCoinSpender = {
      readCoins: (actor, ctx) => base.readCoins(actor, ctx),
      refund: (actor, requirement, ctx) => base.refund(actor, requirement, ctx),
      spend: async (actor, requirement, ctx) => {
        await base.spend(actor, requirement, ctx);
        throw new Error('the sheet threw after the debit');
      },
    };
    const threw = await settle([sera], [coin(1)], { seams: { actorPropertyCoinSpender } });
    assertFailure(threw.result, 'uncertain', 'writeUnconfirmed', {
      unconfirmed: [{ actorUuid: sera.uuid, documentUuid: null, unitId: 'cp', quantity: 100 }],
    });
    persisted(threw);
  });

  it('reviews a saved quantity that differs from the planned remainder', async () => {
    const { idrin } = reduceAndDelete();
    idrin.preUpdate = (value) => value + 1;
    const settled = await settle([idrin], [component(3)]);
    assertFailure(settled.result, 'uncertain', 'ledgerMismatch', { rolledBack: false });
    persisted(settled);
  });

  it('reviews a throw after a write, never failing it known', async () => {
    const { idrin, spent, kept } = reduceAndDelete();
    const error = new Error('the item could not be copied');
    spent.toObject = () => {
      idrin.dropIds.add(kept.id);
      throw error;
    };
    const settled = await settle([idrin], [component(3)]);
    assertFailure(settled.result, 'uncertain', 'takeThrew', {
      message: error.message,
      rolledBack: false,
    });
    assert.equal(count(kept), 4, 'the give-back answered nothing, so the reduction stands');
    persisted(settled);
  });

  it('reviews a throw in the currency leg after a debit landed', async () => {
    const sera = payer('Sera', { gp: 1 });
    let debited = false;
    Object.defineProperty(sera, 'name', {
      get: () => {
        if (debited) throw new Error('the sheet could not be read');
        return 'Sera';
      },
    });
    const base = new ActorPropertyCoinSpender();
    const actorPropertyCoinSpender = {
      readCoins: (actor, ctx) => base.readCoins(actor, ctx),
      refund: (actor, requirement, ctx) => base.refund(actor, requirement, ctx),
      spend: async (actor, requirement, ctx) => {
        const spent = await base.spend(actor, requirement, ctx);
        debited = true;
        return spent;
      },
    };
    const settled = await settle([sera], [coin(1)], { seams: { actorPropertyCoinSpender } });
    assertFailure(settled.result, 'uncertain', 'takeThrew', { rolledBack: false });
    assert.equal(typeof settled.result.failure.detail.message, 'string');
    debited = false;
    assert.equal(sera.totalCopper(), 0, 'the debit stands');
    persisted(settled);
  });

  it('reviews a saved quantity that differed even when a later refusal gave it back', async () => {
    const { idrin, spent } = reduceAndDelete();
    let changed = false;
    idrin.preUpdate = (value) => (changed ? value : ((changed = true), value + 1));
    idrin.dropIds.add(spent.id);
    const settled = await settle([idrin], [component(3)]);
    assertFailure(settled.result, 'uncertain', 'ledgerMismatch', { rows: [], unconfirmed: [] });
    persisted(settled);
  });

  it('fails known after a drift or a short delete, with everything given back', async () => {
    const faults = {
      holdingsChanged:
        ({ kept }) =>
        () => {
          kept._source.system.count.value = 9;
          return true;
        },
      [COMPANION_OUTCOMES.consumeFailed]: ({ idrin, spent }) => {
        idrin.dropIds.add(spent.id);
        return () => true;
      },
    };
    for (const [reason, fault] of Object.entries(faults)) {
      const fixture = reduceAndDelete();
      const settled = await settle([fixture.idrin], [component(3)], { intent: fault(fixture) });
      assertFailure(settled.result, 'knownFailure', reason, {
        rolledBack: true,
        rows: [],
        unconfirmed: [],
      });
      assert.deepEqual(settled.result.intent, settled.calls.intents[0], reason);
      const kept = reason === 'holdingsChanged' ? 9 : 5;
      assert.equal(count(fixture.kept), kept, `${reason}: the player's value stands`);
      persisted(settled);
    }
  });
});

// Answers injected through the `runTake` seam

describe('answers only an injected runner can give', () => {
  const idrin = payer('Idrin');
  const documentUuid = `${idrin.uuid}.Item.h1`;
  const planned = {
    actorUuid: idrin.uuid,
    documentUuid,
    available: 5,
    quantity: 2,
    deletes: false,
  };
  const intent = {
    actorUuids: [idrin.uuid],
    rows: [
      {
        index: 0,
        type: 'component',
        systemId: SYSTEM.id,
        componentId: 'hide',
        tag: null,
        unitId: null,
        requested: 2,
        planned: [planned],
      },
    ],
  };
  const take = { actorUuid: idrin.uuid, documentUuid, quantity: 2, unitId: null, share: [] };
  const row = (outcome, takes = [take]) => ({ ...component(2), requested: 2, outcome, takes });
  const answerOf = (outcome, ledger, markers = {}) => ({
    result: pooledHoldingsConsumeResult(outcome, null, { actorUuids: [idrin.uuid], ledger }),
    notAttempted: false,
    hookThrew: false,
    aborted: false,
    drifted: false,
    tooLarge: false,
    unconfirmed: [],
    saved: [{ actorUuid: idrin.uuid, documentUuid, planned: 3, remaining: 3 }],
    ...markers,
  });
  const consumed = (markers = {}) =>
    answerOf(COMPANION_OUTCOMES.consumed, [row('consumed')], markers);
  const failed = (ledger, markers) => answerOf(COMPANION_OUTCOMES.consumeFailed, ledger, markers);

  /** Settle what `script(hooks, request)` answers once the runner is called. */
  async function inject(script) {
    const runTake = async (_actors, request, _seams, hooks) => script(hooks, request);
    return settle([idrin], [component(2)], { seams: { runTake } });
  }
  const cleared = (answer) => async (hooks, request) => {
    assert.equal(request.callSite, 'gmAction');
    assert.equal(await hooks.beforeWrite(intent), true);
    return typeof answer === 'function' ? answer() : answer;
  };

  it('settles a runner that threw by whether the intent was saved', async () => {
    const error = new Error('the runner failed');
    const early = await inject(() => {
      throw error;
    });
    assertFailure(early.result, 'knownFailure', COMPANION_OUTCOMES.consumeFailed, {
      message: error.message,
      rolledBack: true,
    });
    assert.equal(early.result.intent, null);
    persisted(early);

    const late = await inject(
      cleared(() => {
        throw error;
      })
    );
    assertFailure(late.result, 'uncertain', 'takeThrew', { message: error.message });
    persisted(late);

    const refused = await settle([idrin], [component(2)], {
      intent: () => false,
      seams: {
        runTake: async (_actors, _request, _seams, hooks) => {
          await hooks.beforeWrite(intent);
          throw error;
        },
      },
    });
    assert.equal(refused.result.status, 'notAttempted');
  });

  it('stores capped text for whatever a runner or a seam throws', async () => {
    for (const [label, make] of HOSTILE_THROWS) {
      const throwing = () => {
        throw make();
      };
      const early = await inject(throwing);
      const late = await inject(cleared(throwing));
      const seam = await settle([idrin], [component(2)], {
        seams: { findComponentItems: throwing },
      });
      for (const settled of [early, late, seam]) {
        assert.ok(isThrownText(settled.result.failure.detail.message), label);
        persisted(settled);
      }
      assert.deepEqual([early.result.status, late.result.status], ['knownFailure', 'uncertain']);
      assert.equal(seam.result.status, 'knownFailure');
    }
  });

  it('applies a consumed answer whose ledger agrees with the plan and what was saved', async () => {
    const settled = await inject(cleared(consumed({})));
    assert.equal(settled.result.status, 'applied');
    assert.deepEqual(settled.result.receipt.rows[0].takes, [{ ...take, remaining: 3 }]);
    persisted(settled);
  });

  it('reviews a ledger that is missing a row, misplaces one, or was not saved as planned', async () => {
    const wrongIndex = consumed({});
    wrongIndex.result = {
      ...wrongIndex.result,
      ledger: [{ ...wrongIndex.result.ledger[0], index: 1 }],
    };
    const cases = {
      'a missing row': answerOf(COMPANION_OUTCOMES.consumed, []),
      'a refusal missing a row': failed([], {}),
      'a wrong index': wrongIndex,
      'a null remaining': consumed({ saved: [{ ...consumed({}).saved[0], remaining: null }] }),
      'no saved quantity': consumed({ saved: [] }),
      'fewer takes than planned': answerOf(COMPANION_OUTCOMES.consumed, [row('consumed', [])]),
      'a row of the wrong type': answerOf(COMPANION_OUTCOMES.consumed, [
        { ...row('consumed'), type: 'tag', componentId: null, tag: 'pelt' },
      ]),
      'a take off the plan': answerOf(COMPANION_OUTCOMES.consumed, [
        row('consumed', [{ ...take, quantity: 1 }]),
      ]),
    };
    for (const [label, answer] of Object.entries(cases)) {
      const settled = await inject(cleared(answer));
      assert.equal(settled.result.failure?.reason, 'ledgerMismatch', label);
      assert.equal(settled.result.failure.detail.rolledBack, false, label);
      persisted(settled);
    }
  });

  it('orders a lost claim before an unconfirmed write, and that before a ledger mismatch', async () => {
    const unconfirmed = [{ actorUuid: idrin.uuid, documentUuid, unitId: null, quantity: 2 }];
    const cases = [
      ['claimLostDuringTake', failed([row('consumeFailed', [])], { aborted: true, unconfirmed })],
      ['takeThrew', failed([row('consumeFailed', [])], { threw: true, unconfirmed })],
      ['writeUnconfirmed', failed([], { unconfirmed })],
    ];
    for (const [reason, answer] of cases) {
      const settled = await inject(cleared(answer));
      assertFailure(settled.result, 'uncertain', reason, { rolledBack: false, unconfirmed });
      persisted(settled);
    }
  });

  it('keeps a known outstanding take ahead of a throw', async () => {
    const answer = failed([row('consumeFailed')], { threw: true });
    const settled = await inject(cleared(answer));
    assert.equal(settled.result.failure.reason, 'compensationIncomplete');
    persisted(settled);
  });

  it('reviews a lost claim as such, whether the runner then threw or did not mark the abort', async () => {
    const error = new Error('the runner failed');
    const scripts = {
      'a throw': () => {
        throw error;
      },
      'an answer that did not mark the abort': () => failed([row('consumeFailed', [])], {}),
      'an answer that threw': () => failed([row('consumeFailed', [])], { threw: true }),
    };
    for (const [label, script] of Object.entries(scripts)) {
      const settled = await settle([idrin], [component(2)], {
        claim: () => false,
        seams: {
          runTake: async (_actors, _request, _seams, hooks) => {
            await hooks.beforeWrite(intent);
            assert.equal(await hooks.continueTaking(), false, label);
            return script();
          },
        },
      });
      assert.equal(settled.result.failure.reason, 'claimLostDuringTake', label);
      assert.equal(settled.result.claimLost, true, label);
      const unmoved = label === 'an answer that did not mark the abort';
      assert.equal(settled.result.failure.detail.rolledBack, unmoved, label);
      persisted(settled);
    }
  });

  it('trusts neither a notAttempted marker nor an unattempted row once the intent was saved', async () => {
    const answer = failed([row('notAttempted')], { notAttempted: true });
    assert.equal(answer.result.ledger[0].attempted, false);
    const settled = await inject(cleared(answer));
    assertFailure(settled.result, 'uncertain', 'compensationIncomplete', {
      rows: [{ index: 0, outcome: COMPANION_OUTCOMES.notAttempted, takes: [take] }],
    });
    persisted(settled);
  });
});
