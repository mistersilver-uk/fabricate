/** `runPooledHoldingsTake`: its hooks, claim and drift checks and internal markers, over the real leaf. */

import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import {
  POOLED_CONSUME_LINES_MAX,
  consumePooledHoldings,
  runPooledHoldingsTake,
} from '../src/systems/companionPooledConsumption.js';
import {
  configureItemStackQuantityPath,
  resetItemStackQuantityPath,
} from '../src/systems/itemStackQuantity.js';

import { POOLED_MACROS, PooledActorFake, pooledSeams } from './helpers/pooled-currency-fixtures.js';

const QUANTITY_PATH = 'system.count.value';

before(() => {
  configureItemStackQuantityPath(QUANTITY_PATH);
  // Every fault below is logged by the leaf; the assertions read the answer instead.
  mock.method(console, 'error', () => {});
});
after(() => {
  resetItemStackQuantityPath();
  mock.restoreAll();
});

// Fixtures

/** An owned stack whose saved data is its `_source`, as a Foundry document's is. */
function addStack(actor, id, quantity, componentId = 'hide') {
  const item = {
    id,
    uuid: `${actor.uuid}.Item.${id}`,
    parent: actor,
    componentId,
    _source: { _id: id, componentId, system: { count: { value: quantity } } },
    get system() {
      return this._source.system;
    },
    toObject: () => structuredClone(item._source),
  };
  actor.items.push(item);
  return item;
}

const savedQuantity = (item) => item._source.system.count.value;

/**
 * An actor whose embedded writes keep Foundry's order: `preUpdate` may change a change, the batch
 * is saved, then answered. `faults[method]` holds one entry per call: `refused` rejects before the
 * save and `saved` after it. `dropIds` are left out, unsaved, as a vetoed document is.
 */
class TakeActor extends PooledActorFake {
  constructor(name, log, currency = {}) {
    super(name, currency);
    this.log = log;
    this.faults = { update: [], delete: [], create: [] };
    this.dropIds = new Set();
    this.preUpdate = (value) => value;
  }

  async update(payload) {
    this.log.push(`coin:${this.name}`);
    return super.update(payload);
  }

  async write(method, entries, apply) {
    this.log.push(`${method}:${this.name}`);
    const fault = this.faults[method].shift() ?? null;
    if (fault === 'refused') throw new Error('refused before saving');
    const kept = entries.filter((entry) => !this.dropIds.has(entry?._id ?? entry));
    const answer = kept.map((entry) => apply(entry));
    if (fault === 'saved') throw new Error('saved, then a server handler threw');
    return answer;
  }

  updateEmbeddedDocuments(type, updates) {
    return this.write('update', updates, (update) => {
      const item = this.items.find((candidate) => candidate.id === update._id);
      item._source.system.count.value = this.preUpdate(update[QUANTITY_PATH]);
      return item;
    });
  }

  deleteEmbeddedDocuments(type, ids) {
    const remove = (id) =>
      this.items.splice(
        this.items.findIndex((item) => item.id === id),
        1
      )[0];
    return this.write('delete', ids, remove);
  }

  createEmbeddedDocuments(type, payloads) {
    const restore = (data) => addStack(this, data._id, data.system.count.value, data.componentId);
    return this.write('create', payloads, restore);
  }
}

const SYSTEM = {
  id: 'sys',
  tags: ['pelt'],
  components: [{ id: 'hide', tags: ['pelt'] }, { id: 'ore' }],
};

function takeSeams({ world, ...overrides } = {}) {
  return {
    isElectedExecutor: () => true,
    resolveSystem: (systemId) => (systemId === SYSTEM.id ? SYSTEM : null),
    resolveComponent: (system, componentId) =>
      system.components.find((entry) => entry.id === componentId) ?? null,
    findComponentItems: (actor, wanted) =>
      actor.items.filter((item) => item.componentId === wanted.id),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
    ...pooledSeams(world),
    ...overrides,
  };
}

/** Hooks that log each call; `claim(n)` answers the n-th claim check. */
function makeHooks(log, { intent = () => true, claim = () => true } = {}) {
  const hooks = { intents: [], checks: 0 };
  hooks.beforeWrite = async (planned) => {
    log.push('beforeWrite');
    hooks.intents.push(planned);
    return intent(planned);
  };
  hooks.continueTaking = async () => {
    log.push('continueTaking');
    hooks.checks += 1;
    return claim(hooks.checks);
  };
  return hooks;
}

const component = (quantity, componentId = 'hide') => ({
  type: 'component',
  systemId: SYSTEM.id,
  componentId,
  quantity,
});
const coin = (amount) => ({ type: 'currency', unitId: 'gp', amount });
const pelt = (quantity) => ({ type: 'tag', systemId: SYSTEM.id, tag: 'pelt', quantity });

const takeWith = (actors, costs, hooks, seams = takeSeams()) =>
  runPooledHoldingsTake(actors, { callSite: 'gmAction', costs }, seams, hooks);

/** One unconfirmed line: a stack's, or with no document a coin payer's in the base unit. */
const line = (actorUuid, documentUuid, quantity) => {
  return { actorUuid, documentUuid, unitId: documentUuid ? null : 'cp', quantity };
};
const stackLine = (item, quantity) => line(item.parent.uuid, item.uuid, quantity);

/** Idrin with a stack the take deletes (`spent`, 2) and one it reduces (`kept`, 5 less 1). */
function reduceAndDelete(log, currency = {}) {
  const idrin = new TakeActor('Idrin', log, currency);
  return { idrin, spent: addStack(idrin, 'i1', 2), kept: addStack(idrin, 'i2', 5) };
}

const CHECKED_BATCHES = ['continueTaking', 'update:Idrin', 'continueTaking', 'delete:Idrin'];

// The hooks

describe('the intent and claim hooks', () => {
  it('calls beforeWrite once with the intent, then checks the claim before each batch', async () => {
    const log = [];
    const { idrin, spent, kept } = reduceAndDelete(log, { gp: 2 });
    const hooks = makeHooks(log);

    const answer = await takeWith([idrin], [component(3), coin(1)], hooks);

    assert.equal(answer.result.outcome, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(log, ['beforeWrite', ...CHECKED_BATCHES, 'continueTaking', 'coin:Idrin']);
    const planned = (item, available, quantity, deletes) => {
      return { actorUuid: idrin.uuid, documentUuid: item.uuid, available, quantity, deletes };
    };
    const echo = { systemId: null, componentId: null, tag: null, unitId: null };
    assert.deepEqual(hooks.intents, [
      {
        actorUuids: [idrin.uuid],
        rows: [
          {
            ...echo,
            index: 0,
            type: 'component',
            systemId: SYSTEM.id,
            componentId: 'hide',
            requested: 3,
            planned: [planned(spent, 2, 2, true), planned(kept, 5, 1, false)],
          },
          {
            ...echo,
            index: 1,
            type: 'currency',
            unitId: 'gp',
            requested: 1,
            planned: { requiredBase: 100, baseUnitId: 'cp', strategy: 'actorProperty' },
          },
        ],
      },
    ]);
    assert.deepEqual(answer.saved, [
      { actorUuid: idrin.uuid, documentUuid: kept.uuid, planned: 4, remaining: 4 },
    ]);
    assert.deepEqual(answer.unconfirmed, []);
    assert.equal(answer.notAttempted || answer.aborted || answer.drifted || answer.tooLarge, false);
  });

  it('writes nothing when beforeWrite answers false or throws, and marks the throw', async () => {
    const answers = { false: () => false, throw: () => assert.fail('the intent was not saved') };
    for (const [label, intent] of Object.entries(answers)) {
      const log = [];
      const { idrin } = reduceAndDelete(log, { gp: 2 });

      const answer = await takeWith([idrin], [component(3), coin(1)], makeHooks(log, { intent }));

      assert.deepEqual(log, ['beforeWrite'], `${label}: no claim check and no write`);
      assert.equal(answer.notAttempted, true, label);
      assert.equal(answer.hookThrew, label === 'throw', label);
      assert.equal(answer.result.outcome, COMPANION_OUTCOMES.consumeFailed, label);
      assert.deepEqual(
        answer.result.ledger.map((row) => row.attempted),
        [false, false],
        label
      );
    }
  });

  it('stops at a claim check answering false or throwing, and gives back unchecked', async () => {
    const claims = {
      false: (check) => check < 2,
      throw: (check) => check < 2 || assert.fail('the claim could not be read'),
    };
    for (const [label, claim] of Object.entries(claims)) {
      const log = [];
      const { idrin, kept } = reduceAndDelete(log, { gp: 2 });

      const answer = await takeWith([idrin], [component(3), coin(1)], makeHooks(log, { claim }));

      assert.equal(answer.aborted, true, label);
      assert.deepEqual(
        log,
        ['beforeWrite', ...CHECKED_BATCHES.slice(0, 3), 'update:Idrin'],
        `${label}: the reduction is restored with no further claim check`
      );
      assert.equal(savedQuantity(kept), 5, label);
      assert.equal(idrin.totalCopper(), 200, `${label}: no coin was taken`);
      assert.deepEqual(answer.result.ledger[0].takes, [], `${label}: nothing is outstanding`);
    }
  });

  it('counts one claim check per batch that writes, and none before an empty batch', async () => {
    const log = [];
    const idrin = new TakeActor('Idrin', log, { gp: 1 });
    const sera = new TakeActor('Sera', log);
    addStack(idrin, 'i1', 5);
    addStack(sera, 's1', 2, 'ore');
    const hooks = makeHooks(log);
    const costs = [component(1), component(2, 'ore'), coin(1)];

    const answer = await takeWith([idrin, sera], costs, hooks);

    assert.equal(answer.result.outcome, COMPANION_OUTCOMES.consumed);
    assert.equal(hooks.checks, 3, 'Idrin only reduces, Sera only deletes, and one coin cost');
    const batches = ['update:Idrin', 'delete:Sera', 'coin:Idrin'];
    assert.deepEqual(log, [
      'beforeWrite',
      ...batches.flatMap((batch) => ['continueTaking', batch]),
    ]);
  });

  it('gives a coin cost back when the take stops before the next, even after an election flip', async () => {
    for (const flips of [false, true]) {
      const log = [];
      const idrin = new TakeActor('Idrin', log, { gp: 5 });
      let elected = true;
      const claim = (check) => {
        if (check > 1 && flips) elected = false;
        return check === 1;
      };
      const seams = takeSeams({ isElectedExecutor: () => elected });

      const answer = await takeWith([idrin], [coin(1), coin(2)], makeHooks(log, { claim }), seams);

      const label = flips ? 'after a flip' : 'while elected';
      assert.equal(answer.aborted, true, label);
      assert.deepEqual(
        log,
        ['beforeWrite', 'continueTaking', 'coin:Idrin', 'continueTaking', 'coin:Idrin'],
        label
      );
      assert.equal(idrin.totalCopper(), 500, `${label}: the give-back is credited`);
      assert.deepEqual(answer.result.ledger[0].takes, [], `${label}: nothing is outstanding`);
    }
  });
});

// Unconfirmed writes

describe('writes whose effect is unknown', () => {
  it('lists a batch that rejected after saving as unconfirmed, and reads a short one as conclusive', async () => {
    const faults = {
      rejected: ({ idrin }) => {
        idrin.faults.delete = ['saved'];
      },
      short: ({ idrin, spent }) => {
        idrin.dropIds = new Set([spent.id]);
      },
    };
    for (const [label, fault] of Object.entries(faults)) {
      const log = [];
      const fixture = reduceAndDelete(log);
      const { idrin, spent, kept } = fixture;
      fault(fixture);

      const answer = await takeWith([idrin], [component(3)], makeHooks(log));

      const rejected = label === 'rejected';
      assert.deepEqual(answer.unconfirmed, rejected ? [stackLine(spent, 2)] : [], label);
      assert.equal(idrin.items.includes(spent), !rejected, `${label}: what the server saved`);
      assert.equal(savedQuantity(kept), 5, `${label}: the reduction was given back`);
      assert.equal(answer.result.outcome, COMPANION_OUTCOMES.consumeFailed, label);
    }
  });

  it('lists a give-back batch that rejected as unconfirmed, and keeps its take outstanding', async () => {
    const log = [];
    const { idrin, spent, kept } = reduceAndDelete(log);
    idrin.faults.delete = ['refused'];
    idrin.faults.update = [null, 'refused'];

    const answer = await takeWith([idrin], [component(3)], makeHooks(log));

    assert.deepEqual(answer.unconfirmed, [stackLine(spent, 2), stackLine(kept, 1)]);
    assert.equal(answer.result.ledger[0].takes.length, 2, 'the failed bucket keeps its allocation');
  });

  it('lists a give-back re-create that rejected after saving as unconfirmed', async () => {
    const log = [];
    const idrin = new TakeActor('Idrin', log);
    const sera = new TakeActor('Sera', log);
    const spent = addStack(idrin, 'i1', 2);
    const short = addStack(sera, 's1', 5);
    sera.dropIds = new Set([short.id]);
    idrin.faults.create = ['saved'];

    const answer = await takeWith([idrin, sera], [component(3)], makeHooks(log));

    assert.deepEqual(answer.unconfirmed, [stackLine(spent, 2)]);
    assert.ok(
      idrin.items.some((item) => item.id === spent.id),
      'the re-create was in fact saved'
    );
    assert.equal(answer.result.ledger[0].takes.length, 2, 'the take stays outstanding');
  });

  it("lists only the second payer's debit that threw, and refunds the first", async () => {
    const log = [];
    const idrin = new TakeActor('Idrin', log, { gp: 1 });
    const sera = new TakeActor('Sera', log, { gp: 5 });
    const base = new ActorPropertyCoinSpender();
    const actorPropertyCoinSpender = {
      readCoins: (actor, ctx) => base.readCoins(actor, ctx),
      refund: (actor, requirement, ctx) => base.refund(actor, requirement, ctx),
      spend: async (actor, requirement, ctx) => {
        const spent = await base.spend(actor, requirement, ctx);
        if (actor === sera) throw new Error('the sheet threw after the debit');
        return spent;
      },
    };

    const seams = takeSeams({ actorPropertyCoinSpender });
    const answer = await takeWith([idrin, sera], [coin(3)], makeHooks(log), seams);

    assert.deepEqual(answer.unconfirmed, [line(sera.uuid, null, 200)]);
    assert.equal(idrin.totalCopper(), 100, 'the first payer was refunded');
    assert.equal(sera.totalCopper(), 300, 'the debit that threw landed');
  });

  it('lists a spend that debited then threw, a non-clean macro and an inconclusive refusal', async () => {
    const base = new ActorPropertyCoinSpender();
    const debitThenThrow = {
      readCoins: (actor, ctx) => base.readCoins(actor, ctx),
      refund: (actor, requirement, ctx) => base.refund(actor, requirement, ctx),
      spend: async (actor, requirement, ctx) => {
        await base.spend(actor, requirement, ctx);
        throw new Error('the sheet threw after the debit');
      },
    };
    // An empty `decrement` never runs and answers `wroteNothing`, which a macro world cannot prove.
    const macro = (decrement) => ({
      world: { spendStrategy: 'macro', macros: POOLED_MACROS },
      runMacro: async (uuid) => (uuid === POOLED_MACROS.balance ? 500 : false),
      resolveMacro: async (uuid) => {
        return { type: 'script', command: uuid === POOLED_MACROS.decrement ? decrement : 'x;' };
      },
    });
    const inventory = (refusal) => ({
      world: { spendStrategy: 'actorInventory' },
      actorInventoryCoinSpender: {
        readCoins: () => ({ valid: true, copperValue: 500 }),
        spend: async () => ({ valid: false, message: 'refused', ...refusal }),
        refund: async () => ({ valid: true }),
      },
    });
    const cases = [
      ['a debit that threw', { actorPropertyCoinSpender: debitThenThrow }, true],
      ['a macro debit answering false', macro('return false;'), true],
      ['a macro debit that never ran', macro(''), true],
      ['an actorInventory refusal', inventory({}), true],
      ['a provable actorInventory refusal', inventory({ wroteNothing: true }), false],
    ];
    for (const [label, seams, unconfirmed] of cases) {
      const log = [];
      const idrin = new TakeActor('Idrin', log, { gp: 5 });

      const answer = await takeWith([idrin], [coin(1)], makeHooks(log), takeSeams(seams));

      assert.equal(answer.result.outcome, COMPANION_OUTCOMES.consumeFailed, label);
      assert.deepEqual(answer.unconfirmed, unconfirmed ? [line(idrin.uuid, null, 100)] : [], label);
    }
  });
});

// What the take saved, and what it re-reads

describe('saved quantities, the drift check and the line cap', () => {
  it('records the saved quantity from the returned _source, which a preUpdate hook may change', async () => {
    const log = [];
    const idrin = new TakeActor('Idrin', log);
    const stack = addStack(idrin, 'i1', 5);
    idrin.preUpdate = (value) => value + 1;

    const answer = await takeWith([idrin], [component(2)], makeHooks(log));

    assert.equal(answer.result.outcome, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(answer.saved, [
      { actorUuid: idrin.uuid, documentUuid: stack.uuid, planned: 3, remaining: 4 },
    ]);
    assert.equal(savedQuantity(stack), 4);
  });

  it('pairs each saved quantity with its planned remainder, entry by entry', async () => {
    const cases = {
      'two costs reducing one stack': [component(2), pelt(1)],
      'one document split over two rows': [component(1), component(2)],
    };
    const expected = {
      'two costs reducing one stack': [4, 3],
      'one document split over two rows': [3],
    };
    for (const [label, costs] of Object.entries(cases)) {
      const log = [];
      const idrin = new TakeActor('Idrin', log);
      const stack = addStack(idrin, 'i1', 6);

      const answer = await takeWith([idrin], costs, makeHooks(log));

      assert.equal(answer.result.outcome, COMPANION_OUTCOMES.consumed, label);
      const entry = (remaining) => ({
        actorUuid: idrin.uuid,
        documentUuid: stack.uuid,
        planned: remaining,
        remaining,
      });
      assert.deepEqual(
        answer.saved,
        expected[label].map((remaining) => entry(remaining)),
        label
      );
    }
  });

  it("stops before any write when a planned stack changed or went, keeping the player's value", async () => {
    const reduceOnly = (log) => {
      const idrin = new TakeActor('Idrin', log);
      return { idrin, edited: addStack(idrin, 'i1', 5), costs: [component(2)] };
    };
    const mixed = (log, pick) => {
      const fixture = reduceAndDelete(log);
      return { idrin: fixture.idrin, edited: fixture[pick], costs: [component(3)] };
    };
    const grow = (stack) => {
      stack._source.system.count.value += 4;
    };
    const remove = (stack) => {
      stack.parent.items.splice(stack.parent.items.indexOf(stack), 1);
    };
    const cases = [
      ['a reduce-only actor', reduceOnly, grow],
      ['a stack that went', reduceOnly, remove],
      ['a delete-only actor', (log) => ({ ...mixed(log, 'spent'), costs: [component(2)] }), grow],
      ['a mixed group with the delete line edited', (log) => mixed(log, 'spent'), grow],
      ['two stacks with only the second edited', (log) => mixed(log, 'kept'), grow],
    ];
    for (const [label, build, change] of cases) {
      const log = [];
      const { idrin, edited, costs } = build(log);
      const before = savedQuantity(edited);
      const intent = () => {
        change(edited);
        return true;
      };

      const answer = await takeWith([idrin], costs, makeHooks(log, { intent }));

      assert.equal(answer.drifted, true, label);
      assert.deepEqual(log, ['beforeWrite', 'continueTaking'], `${label}: nothing was written`);
      const kept = label === 'a stack that went' ? before : before + 4;
      assert.equal(savedQuantity(edited), kept, `${label}: the player's value stands`);
      assert.ok(
        answer.result.ledger.every((row) => row.takes.length === 0),
        label
      );
    }
  });

  it('re-reads the stacks it deletes just before the delete batch, after the reduction', async () => {
    const log = [];
    const { idrin, spent, kept } = reduceAndDelete(log);
    const claim = (check) => {
      if (check === 2) spent._source.system.count.value = 4;
      return true;
    };

    const answer = await takeWith([idrin], [component(3)], makeHooks(log, { claim }));

    assert.equal(answer.drifted, true);
    assert.deepEqual(log, ['beforeWrite', ...CHECKED_BATCHES.slice(0, 3), 'update:Idrin']);
    assert.equal(savedQuantity(kept), 5, 'the reduction was given back');
    assert.ok(idrin.items.includes(spent), 'the grown stack survives');
    assert.equal(savedQuantity(spent), 4);
  });

  it('refuses more planned lines than the cap before beforeWrite, writing nothing', async () => {
    for (const lines of [POOLED_CONSUME_LINES_MAX, POOLED_CONSUME_LINES_MAX + 1]) {
      const log = [];
      const idrin = new TakeActor('Idrin', log);
      for (let index = 0; index < lines; index += 1) addStack(idrin, `i${index}`, 1);
      const hooks = makeHooks(log, { intent: () => false });

      const answer = await takeWith([idrin], [component(lines)], hooks);

      const refused = lines > POOLED_CONSUME_LINES_MAX;
      assert.equal(answer.tooLarge, refused, `${lines} lines`);
      assert.deepEqual(log, refused ? [] : ['beforeWrite'], `${lines} lines`);
      assert.equal(idrin.items.length, lines, `${lines} lines: nothing was taken`);
    }
  });
});

// The public member is the internal take run without hooks

/** Fresh fixtures per run, so the two entry points meet identical state. */
const PARITY_CASES = {
  'a component, a split and a coin cost': (log) => {
    const idrin = new TakeActor('Idrin', log, { gp: 1 });
    const sera = new TakeActor('Sera', log, { gp: 2 });
    addStack(idrin, 'i1', 2);
    addStack(idrin, 'i2', 3);
    addStack(sera, 's1', 4);
    return { actors: [idrin, sera], costs: [component(6), coin(2)] };
  },
  'a delete answering short': (log) => {
    const { idrin, spent } = reduceAndDelete(log);
    idrin.dropIds = new Set([spent.id]);
    return { actors: [idrin], costs: [component(3)] };
  },
  'a rejected delete': (log) => {
    const { idrin } = reduceAndDelete(log);
    idrin.faults.delete = ['refused'];
    return { actors: [idrin], costs: [component(3)] };
  },
  'a failed give-back': (log) => {
    const idrin = new TakeActor('Idrin', log);
    const sera = new TakeActor('Sera', log);
    addStack(idrin, 'i1', 2);
    sera.dropIds = new Set([addStack(sera, 's1', 5).id]);
    idrin.faults.create = ['refused'];
    return { actors: [idrin, sera], costs: [component(3)] };
  },
  'a shortfall': (log) => {
    const { idrin } = reduceAndDelete(log, { gp: 1 });
    return { actors: [idrin], costs: [component(2), coin(5)] };
  },
  'an unrecognised call site': (log) => ({
    actors: [reduceAndDelete(log).idrin],
    costs: [component(1)],
    callSite: 'somewhere',
  }),
  'a throwing resolver': (log) => {
    const findComponentItems = () => {
      throw new TypeError('the resolver failed');
    };
    const seams = takeSeams({ findComponentItems });
    return { actors: [reduceAndDelete(log).idrin], costs: [component(1)], seams };
  },
};

/** Run one parity case through `run`, answering its result and every write it made. */
async function runParityCase(build, run) {
  const log = [];
  const { actors, costs, callSite = 'gmAction', seams = takeSeams() } = build(log);
  const result = await run(actors, { callSite, costs }, seams);
  return { result, log, coins: actors.map((actor) => actor.updates) };
}

describe('the public member and the internal take without hooks', () => {
  it('answer deep-equal results with identical write logs', async () => {
    for (const [label, build] of Object.entries(PARITY_CASES)) {
      const internal = await runParityCase(build, async (...args) => {
        const answer = await runPooledHoldingsTake(...args);
        assert.equal(answer.notAttempted || answer.aborted || answer.drifted, false, label);
        return answer.result;
      });
      const published = await runParityCase(build, consumePooledHoldings);
      assert.deepEqual(published.result, internal.result, label);
      assert.deepEqual(published.log, internal.log, `${label}: the item writes`);
      assert.deepEqual(published.coins, internal.coins, `${label}: the coin writes`);
      assert.ok(Object.isFrozen(published.result), label);
    }
  });

  it('takes more than the hooked line cap, which the public path does not apply', async () => {
    const idrin = new TakeActor('Idrin', []);
    const lines = POOLED_CONSUME_LINES_MAX + 1;
    for (let index = 0; index < lines; index += 1) addStack(idrin, `i${index}`, 1);

    const costs = [component(lines)];
    const result = await consumePooledHoldings(
      [idrin],
      { callSite: 'gmAction', costs },
      takeSeams()
    );

    assert.equal(result.outcome, COMPANION_OUTCOMES.consumed);
    assert.equal(idrin.items.length, 0);
  });

  it('writes over a stack changed after planning, since the public path has no drift check', async () => {
    const idrin = new TakeActor('Idrin', [], { gp: 1 });
    const stack = addStack(idrin, 'i1', 5);
    const base = new ActorPropertyCoinSpender();
    // The first coin read prices the cost, after the component plan and before any write.
    let reads = 0;
    const actorPropertyCoinSpender = {
      readCoins: (actor, ctx) => {
        reads += 1;
        if (reads === 1) stack._source.system.count.value = 9;
        return base.readCoins(actor, ctx);
      },
      spend: (actor, requirement, ctx) => base.spend(actor, requirement, ctx),
      refund: (actor, requirement, ctx) => base.refund(actor, requirement, ctx),
    };

    const costs = [component(2), coin(1)];
    const seams = takeSeams({ actorPropertyCoinSpender });
    const result = await consumePooledHoldings([idrin], { callSite: 'gmAction', costs }, seams);

    assert.equal(result.outcome, COMPANION_OUTCOMES.consumed);
    assert.equal(savedQuantity(stack), 3, 'the planned remainder overwrote the changed stack');
  });
});
