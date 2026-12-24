/** `runPooledHoldingsTake`: its hooks, claim and drift checks and internal markers, over the real leaf. */

import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import {
  POOLED_CONSUME_LINES_MAX,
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

const SYSTEM = { id: 'sys', components: [{ id: 'hide' }, { id: 'ore' }] };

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
      { actorUuid: idrin.uuid, documentUuid: kept.uuid, remaining: 4 },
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
      { actorUuid: idrin.uuid, documentUuid: stack.uuid, remaining: savedQuantity(stack) },
    ]);
    assert.notEqual(answer.saved[0].remaining, 5 - 2, 'not the remainder the plan expected');
  });

  it("stops before any write when a planned stack changed or went, keeping the player's value", async () => {
    const changes = {
      changed: (stack) => {
        stack._source.system.count.value = 7;
      },
      gone: (stack) => {
        stack.parent.items.pop();
      },
    };
    for (const [label, change] of Object.entries(changes)) {
      const log = [];
      const idrin = new TakeActor('Idrin', log);
      const stack = addStack(idrin, 'i1', 5);
      const intent = () => {
        change(stack);
        return true;
      };

      const answer = await takeWith([idrin], [component(2)], makeHooks(log, { intent }));

      assert.equal(answer.drifted, true, label);
      assert.deepEqual(log, ['beforeWrite', 'continueTaking'], `${label}: nothing was written`);
      assert.equal(savedQuantity(stack), label === 'changed' ? 7 : 5, label);
      assert.deepEqual(answer.result.ledger[0].takes, [], label);
    }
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
