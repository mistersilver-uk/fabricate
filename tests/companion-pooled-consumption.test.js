// ratchet-exempt(file-size): the parity cases replay this file's own fixtures through the internal take, so they sit beside them
/** `consumePooledHoldings`' behaviour — the pooled holdings consume. */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  COMPANION_OUTCOMES,
  POOLED_ACTORS_MAX,
  POOLED_COSTS_MAX,
  POOLED_HOLDINGS_CONSUME_MESSAGE_KEYS,
} from '../src/systems/companionContract.js';
import {
  POOLED_CONSUME_LINES_MAX,
  consumePooledHoldings,
  runPooledHoldingsTake,
} from '../src/systems/companionPooledConsumption.js';
import {
  configureItemStackQuantityPath,
  resetItemStackQuantityPath,
} from '../src/systems/itemStackQuantity.js';

import {
  assertLocalizationKey,
  assertMessageDataCovers,
  assertMessageIsFromTable,
} from './helpers/companionContractOutcomes.js';
import {
  POOLED_LADDER,
  POOLED_MACROS,
  PooledActorFake,
  pooledSeams,
} from './helpers/pooled-currency-fixtures.js';

/**
 * A `game` global, because `resolveCoinSpender` reads a BARE `game.fabricate?.…` on its accessor
 * fallbacks. Under Foundry the global always exists, so this models production.
 */
globalThis.game = globalThis.game ?? { fabricate: {} };

/**
 * The configured path, spelled as a LITERAL everywhere below and never as
 * `itemStackQuantityPath()`: comparing an implementation's answer against the live module default
 * is satisfied by an implementation that hardcodes that default.
 */
const QUANTITY_PATH = 'system.count.value';

before(() => configureItemStackQuantityPath(QUANTITY_PATH));
after(() => resetItemStackQuantityPath());

// Fixtures

/** Write a flattened `{ 'a.b.c': value }` update payload onto a fake document. */
function applyFlattened(target, update) {
  for (const [key, value] of Object.entries(update)) {
    if (key === '_id') continue;
    const segments = key.split('.');
    let node = target;
    for (const segment of segments.slice(0, -1)) node = node[segment];
    node[segments.at(-1)] = value;
  }
}

/**
 * One owned item, carrying flags and an active effect so a restore can be checked for FIDELITY
 * rather than merely for existence.
 */
function makeItem(actor, id, componentId, quantity, { snapshotable = true, systems } = {}) {
  const item = {
    id,
    name: `${componentId} (${id})`,
    uuid: `${actor.uuid}.Item.${id}`,
    parent: actor,
    componentId,
    systems: systems ?? ['sys-a', 'sys-b'],
    system: { count: { value: quantity } },
    flags: { fabricate: { roles: { 'sys-a': { componentId } } } },
    effects: [{ _id: `eff-${id}`, name: 'Blessed' }],
  };
  if (snapshotable) {
    item.toObject = () => ({
      _id: item.id,
      name: item.name,
      componentId: item.componentId,
      system: structuredClone(item.system),
      flags: structuredClone(item.flags),
      effects: structuredClone(item.effects),
    });
  }
  actor.items.push(item);
  return item;
}

/** An actor that owns items and coins and can REFUSE a write. */
class ConsumptionActor extends PooledActorFake {
  constructor(name, currency = {}) {
    super(name, currency);
    this.itemWrites = [];
    this.denyUpdate = false;
    this.denyDelete = false;
    this.denyCreate = false;
    this.rejectUpdate = false;
    this.rejectDelete = false;
    this.rejectCreate = false;
    this.answersIds = false;
    this.dropUpdateIds = new Set();
    this.dropDeleteIds = new Set();
    this.created = 0;
  }

  writesOfKind(method) {
    return this.itemWrites.filter((write) => write.method === method);
  }

  /** What a write answers with: the documents themselves, or their bare ids. */
  answer(documents) {
    return this.answersIds ? documents.map((document) => document.id) : documents;
  }

  async updateEmbeddedDocuments(type, updates, options) {
    this.itemWrites.push({ method: 'update', type, updates: structuredClone(updates), options });
    if (this.rejectUpdate) throw new Error('The document [i1] does not exist in the Actor');
    if (this.denyUpdate) return [];
    const applied = [];
    for (const update of updates) {
      if (this.dropUpdateIds.has(update._id)) continue;
      const item = this.items.find((candidate) => candidate.id === update._id);
      if (!item) continue;
      applyFlattened(item, update);
      applied.push(item);
    }
    return this.answer(applied);
  }

  async deleteEmbeddedDocuments(type, ids, options) {
    this.itemWrites.push({ method: 'delete', type, ids: [...ids], options });
    if (this.rejectDelete) throw DELETE_REJECTION;
    if (this.denyDelete) return [];
    const removed = [];
    for (const id of ids) {
      if (this.dropDeleteIds.has(id)) continue;
      const index = this.items.findIndex((item) => item.id === id);
      if (index !== -1) removed.push(...this.items.splice(index, 1));
    }
    return this.answer(removed);
  }

  async createEmbeddedDocuments(type, data, options) {
    this.itemWrites.push({ method: 'create', type, data: structuredClone(data), options });
    if (this.rejectCreate) throw new Error('The _id [i1] already exists within the parent');
    if (this.denyCreate) return [];
    return data.map((payload) => {
      const keeps = options?.keepId === true && Boolean(payload._id);
      const id = keeps ? payload._id : `regenerated-${(this.created += 1)}`;
      if (this.items.some((item) => item.id === id)) {
        throw new Error(`The _id [${id}] already exists within the parent collection`);
      }
      const restored = makeItem(this, id, payload.componentId, 0);
      restored.name = payload.name;
      restored.system = structuredClone(payload.system);
      restored.flags = structuredClone(payload.flags);
      restored.effects = structuredClone(payload.effects);
      return restored;
    });
  }
}

const SYSTEMS = {
  'sys-a': { id: 'sys-a', name: 'Alpha', components: [{ id: 'hide' }, { id: 'ore' }] },
  'sys-b': { id: 'sys-b', name: 'Beta', components: [{ id: 'hide' }] },
};

/** The component, currency and election seams one call is given. */
function makeSeams(overrides = {}) {
  const { world, ...rest } = overrides;
  return {
    isElectedExecutor: () => true,
    resolveSystem: (systemId) => SYSTEMS[systemId] ?? null,
    resolveComponent: (system, componentId) =>
      (system?.components ?? []).find((component) => component.id === componentId) ?? null,
    // System-AWARE, because component identity is per system: the same component id can name
    // different physical items in two crafting systems, and the shipped resolver reads a durable
    // role keyed by system id.
    findComponentItems: (actor, component, system) =>
      actor.items.filter(
        (item) => item.componentId === component.id && item.systems.includes(system.id)
      ),
    ...pooledSeams({ units: POOLED_LADDER, ...world }),
    ...rest,
  };
}

const componentCost = (componentId, quantity, systemId = 'sys-a') => ({
  type: 'component',
  systemId,
  componentId,
  quantity,
});

const currencyCost = (amount, unitId = 'gp') => ({ type: 'currency', unitId, amount });

const take = (actors, costs, seams = makeSeams(), callSite = 'gmAction') =>
  consumePooledHoldings(actors, { callSite, costs }, seams);

/** Every ledger row's `attempted`, so "nothing was attempted" is asserted as data. */
const attempts = (result) => result.ledger.map((row) => row.attempted);

/** Every item write any actor in the pool received. */
const allWrites = (actors) => actors.flatMap((actor) => actor.itemWrites);

/** The stack count an item currently stores at the configured path. */
const stackOf = (item) => item.system.count.value;

const DELETE_REJECTION = new Error('The document [i1] does not exist in the Actor');

/** Whether a captured `console.error` line carries `error` as its structured argument. */
const reports = (errors, error) => errors.some(([, logged]) => logged === error);

/**
 * Run one call with `console.error` captured, so a logged throw is provable rather than assumed.
 */
async function withCapturedErrors(run) {
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args);
  try {
    return { result: await run(), errors };
  } finally {
    console.error = originalError;
  }
}

/** Assert an answer is a frozen, table-owned, resolvable contract answer. */
function assertConsumeAnswer(result, outcome) {
  assert.ok(Object.isFrozen(result), 'a contract answer crosses the boundary frozen');
  assert.equal(result.outcome, outcome);
  assertMessageIsFromTable(result, POOLED_HOLDINGS_CONSUME_MESSAGE_KEYS, `the ${outcome} answer`);
  assertLocalizationKey(result.message, `the ${outcome} message`);
  assertMessageDataCovers(result, `the ${outcome} answer`);
}

// The gates, none of which reach a cost at all

describe('the gates that refuse before a single cost is read', () => {
  it('refuses an undeclared or unrecognised call site, and a broadcast this client is not elected for', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    makeItem(actors[0], 'i1', 'hide', 5);

    // Called through the export directly rather than through the local helper, whose default
    // argument would silently supply a valid call site for the omitted case.
    for (const callSite of [null, undefined, 'gmaction', 'somewhere']) {
      const result = await consumePooledHoldings(
        actors,
        { callSite, costs: [componentCost('hide', 1)] },
        makeSeams()
      );
      assertConsumeAnswer(result, COMPANION_OUTCOMES.invalidCallSite);
    }

    const notElected = await take(
      actors,
      [componentCost('hide', 1)],
      makeSeams({ isElectedExecutor: () => false }),
      'broadcast'
    );
    assertConsumeAnswer(notElected, COMPANION_OUTCOMES.notElected);
    assert.deepEqual(allWrites(actors), [], 'a refused call site writes nothing at all');
  });

  it('refuses an unusable actor set, echoing the bound the string interpolates', async () => {
    const costs = [componentCost('hide', 1)];
    const overBound = Array.from(
      { length: POOLED_ACTORS_MAX + 1 },
      (_, index) => new ConsumptionActor(`a${index}`)
    );

    for (const pool of [null, undefined, 'Actor.Idrin', [], overBound, [null], [42]]) {
      const result = await take(pool, costs);
      assertConsumeAnswer(result, COMPANION_OUTCOMES.invalidActorUuids);
      assert.deepEqual(result.messageData, { max: POOLED_ACTORS_MAX });
      assert.deepEqual(result.ledger, [], 'no cost was examined, so there is no ledger');
      assert.equal(result.consumed, null, 'and a sum over an empty ledger is vacuous, not zero');
    }
  });

  it('refuses an unusable cost list, and a malformed entry with it', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    const overBound = Array.from({ length: POOLED_COSTS_MAX + 1 }, () => componentCost('hide', 1));

    for (const costs of [null, undefined, {}, [], overBound, [null], ['hide'], [[]]]) {
      const result = await take(actors, costs);
      assertConsumeAnswer(result, COMPANION_OUTCOMES.invalidCosts);
      assert.deepEqual(result.messageData, { max: POOLED_COSTS_MAX });
      assert.equal(result.consumed, null);
    }
    assert.deepEqual(allWrites(actors), []);
  });
});

// The pre-check: every refusal below writes nothing

describe('the whole-call pre-check', () => {
  it('gives every unresolvable cost its own row token and reports the rest as notAttempted', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    makeItem(actors[0], 'i1', 'hide', 5);
    const cases = [
      [
        { type: 'components', componentId: 'hide', quantity: 1 },
        COMPANION_OUTCOMES.invalidCostType,
      ],
      [{ type: 'tool', name: 'Hammer' }, COMPANION_OUTCOMES.costTypeUnsupported],
      [{ type: 'essence', name: 'Fire', quantity: 1 }, COMPANION_OUTCOMES.costTypeUnsupported],
      [componentCost('hide', 0), COMPANION_OUTCOMES.invalidQuantity],
      [componentCost('hide', 2.5), COMPANION_OUTCOMES.invalidQuantity],
      [componentCost('hide', 1, 'sys-missing'), COMPANION_OUTCOMES.systemNotFound],
      [componentCost('nothing', 1), COMPANION_OUTCOMES.componentNotFound],
    ];

    for (const [cost, expected] of cases) {
      const result = await take(actors, [cost, componentCost('hide', 1)]);
      assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
      assert.equal(result.ledger[0].outcome, expected, JSON.stringify(cost));
      assert.equal(result.ledger[1].outcome, COMPANION_OUTCOMES.notAttempted);
      assert.deepEqual(attempts(result), [false, false]);
      assert.equal(result.consumed, 0, 'every cost was examined, so zero is PROVABLE');
    }
    assert.deepEqual(allWrites(actors), [], 'not one write was issued on any of those');
    assert.equal(stackOf(actors[0].items[0]), 5);
  });

  it('refuses a pool short of one cost as insufficient, taking nothing for any of them', async () => {
    const actors = [new ConsumptionActor('Idrin'), new ConsumptionActor('Sera')];
    makeItem(actors[0], 'i1', 'hide', 2);
    makeItem(actors[1], 's1', 'hide', 1);
    makeItem(actors[1], 's2', 'ore', 4);

    const result = await take(actors, [componentCost('ore', 2), componentCost('hide', 4)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.insufficient);
    assert.deepEqual(attempts(result), [false, false]);
    assert.equal(result.ledger[0].outcome, COMPANION_OUTCOMES.notAttempted);
    assert.equal(result.ledger[1].outcome, COMPANION_OUTCOMES.insufficient);
    assert.equal(result.consumed, 0);
    assert.deepEqual(allWrites(actors), [], 'the affordable cost was NOT taken first');
  });

  it('sums two costs naming one component before deciding, so neither can be double-planned', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    makeItem(actors[0], 'i1', 'hide', 3);

    // Either cost alone fits in the pool of three; together they need four.
    const result = await take(actors, [componentCost('hide', 2), componentCost('hide', 2)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.insufficient);
    assert.deepEqual(
      result.ledger.map((row) => row.outcome),
      [COMPANION_OUTCOMES.insufficient, COMPANION_OUTCOMES.insufficient]
    );
    assert.deepEqual(allWrites(actors), []);
  });

  it('keeps a component id per crafting system, so two systems are two pools', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    // Both systems declare a component called `hide`, and each resolves to its OWN item.
    makeItem(actors[0], 'i1', 'hide', 1, { systems: ['sys-a'] });
    makeItem(actors[0], 'i2', 'hide', 1, { systems: ['sys-b'] });

    const result = await take(actors, [
      componentCost('hide', 1, 'sys-a'),
      componentCost('hide', 1, 'sys-b'),
    ]);

    // A system-blind bucket would sum the two costs into one drain of two against whichever
    // system it happened to bucket first, whose pool holds exactly one.
    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.equal(result.consumed, 2);
    assert.equal(actors[0].items.length, 0, 'one document paid each cost');
  });

  it('never plans one document into two costs, even when two components both match it', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    // ONE stack of two, carrying a role in both systems — a component in each can register the
    // same source item. Two plans over it would write the second reduction over the first.
    makeItem(actors[0], 'i1', 'hide', 2, { systems: ['sys-a', 'sys-b'] });

    const result = await take(actors, [
      componentCost('hide', 1, 'sys-a'),
      componentCost('hide', 1, 'sys-b'),
    ]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.insufficient);
    assert.deepEqual(allWrites(actors), []);
    assert.equal(stackOf(actors[0].items[0]), 2, 'and the stack is untouched');
  });
});

// The component arm

describe('the component arm', () => {
  it('batches one update and one delete per actor, and names every document that paid', async () => {
    const idrin = new ConsumptionActor('Idrin');
    const sera = new ConsumptionActor('Sera');
    const first = makeItem(idrin, 'i1', 'hide', 2);
    const second = makeItem(idrin, 'i2', 'hide', 3);
    const third = makeItem(sera, 's1', 'hide', 4);
    const actors = [idrin, sera];

    const result = await take(actors, [componentCost('hide', 6)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.equal(result.success, true);
    assert.equal(result.consumed, 6);
    assert.deepEqual(result.actorUuids, ['Actor.Idrin', 'Actor.Sera']);
    assert.deepEqual(
      result.ledger[0].takes.map((line) => [line.actorUuid, line.documentUuid, line.quantity]),
      [
        ['Actor.Idrin', first.uuid, 2],
        ['Actor.Idrin', second.uuid, 3],
        ['Actor.Sera', third.uuid, 1],
      ],
      'first-fit in the POOLED order: whoever comes first pays first'
    );
    // Idrin's two items are both exhausted, so ONE delete carries both ids and no update runs.
    assert.deepEqual(
      idrin.itemWrites.map((write) => write.method),
      ['delete']
    );
    assert.deepEqual(idrin.writesOfKind('delete')[0].ids, ['i1', 'i2']);
    // Sera's single stack survives smaller, so ONE update runs and no delete does.
    assert.deepEqual(
      sera.itemWrites.map((write) => write.method),
      ['update']
    );
    assert.deepEqual(sera.writesOfKind('update')[0].updates, [{ _id: 's1', [QUANTITY_PATH]: 3 }]);
    assert.equal(stackOf(third), 3);
  });

  it('splits one drain across the two costs that share a component', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    const first = makeItem(actors[0], 'i1', 'hide', 4);
    const second = makeItem(actors[0], 'i2', 'hide', 4);

    const result = await take(actors, [componentCost('hide', 3), componentCost('hide', 2)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(
      result.ledger.map((row) => row.takes.map((line) => [line.documentUuid, line.quantity])),
      [
        [[first.uuid, 3]],
        [
          [first.uuid, 1],
          [second.uuid, 1],
        ],
      ],
      'a single take is split across the rows it pays for'
    );
    assert.deepEqual(
      result.ledger.map((row) => row.consumed),
      [3, 2]
    );
    assert.equal(result.consumed, 5);
    // FIVE units left one document each — a per-row plan would have drained eight.
    assert.equal(stackOf(second), 3);
    assert.equal(actors[0].items.length, 1, 'the exhausted stack is gone, the other survives');
  });

  it('reduces before it deletes, so the cheap inverse is the one already committed', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    makeItem(actors[0], 'i1', 'hide', 3);
    makeItem(actors[0], 'i2', 'hide', 3);

    await take(actors, [componentCost('hide', 4)]);

    assert.deepEqual(
      actors[0].itemWrites.map((write) => write.method),
      ['update', 'delete'],
      'the reduction — whose inverse is another reduction — is issued first'
    );
  });
});

// The rollback

describe('the rollback', () => {
  it('restores a reduced stack to the value the plan read when a later delete is refused', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    makeItem(actors[0], 'i1', 'hide', 3);
    const survivor = makeItem(actors[0], 'i2', 'hide', 3);
    actors[0].denyDelete = true;

    const result = await take(actors, [componentCost('hide', 4)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.consumed, 0, 'everything taken was given back');
    assert.deepEqual(result.ledger[0].takes, []);
    assert.equal(result.ledger[0].attempted, true, 'a write WAS issued for this cost');
    assert.equal(stackOf(survivor), 3, 'the reduction was put back exactly, not incremented');
    assert.deepEqual(
      actors[0].writesOfKind('update').at(-1).updates,
      [{ _id: 'i2', [QUANTITY_PATH]: 3 }],
      'the restore writes the value the plan read, through the configured path'
    );
  });

  it('re-creates a deleted document with its own id, flags and effects intact', async () => {
    const idrin = new ConsumptionActor('Idrin');
    const sera = new ConsumptionActor('Sera');
    const doomed = makeItem(idrin, 'i1', 'hide', 2);
    const snapshot = doomed.toObject();
    makeItem(sera, 's1', 'hide', 5);
    const actors = [idrin, sera];
    // Idrin's delete lands; Sera's reduction is DROPPED, the empty-diff shape a stack-quantity
    // path outside the item's data model produces. So the undo has a real delete to reverse.
    sera.dropUpdateIds = new Set(['s1']);

    const result = await take(actors, [componentCost('hide', 4)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    const created = idrin.writesOfKind('create');
    assert.equal(created.length, 1, 'exactly one restore was issued');
    assert.deepEqual(created[0].options, { keepId: true, keepEmbeddedIds: true });
    assert.deepEqual(created[0].data, [snapshot], 'the payload is the pre-delete snapshot, whole');
    const restored = idrin.items.find((item) => item.id === 'i1');
    assert.ok(Boolean(restored), 'the document is back');
    assert.equal(
      restored.uuid,
      doomed.uuid,
      'and under its original uuid, because the _id was kept'
    );
    assert.deepEqual(restored.flags, doomed.flags);
    assert.deepEqual(restored.effects, doomed.effects);
    assert.equal(result.consumed, 0);
  });

  it('re-creates only what the delete answered with, because core rejects a kept id that still exists', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    makeItem(actors[0], 'i1', 'hide', 2);
    makeItem(actors[0], 'i2', 'hide', 2);
    makeItem(actors[0], 'i3', 'hide', 5);
    // `i2` survives the delete — a `preDelete` refusal — so the batch is partial.
    actors[0].dropDeleteIds = new Set(['i2']);

    const result = await take(actors, [componentCost('hide', 4)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    const created = actors[0].writesOfKind('create');
    assert.deepEqual(
      created[0].data.map((payload) => payload._id),
      ['i1'],
      'restoring i2 as well would collide with the copy the delete refused to remove'
    );
    assert.equal(result.consumed, 0, 'and the collision never happened, so the give-back stands');
    assert.ok(
      actors[0].items.some((item) => item.id === 'i1'),
      'the document that WAS deleted came back'
    );
  });

  it('keeps the take lines when the give-back itself fails, so consumed is what is still missing', async () => {
    const idrin = new ConsumptionActor('Idrin');
    const sera = new ConsumptionActor('Sera');
    makeItem(idrin, 'i1', 'hide', 2);
    makeItem(sera, 's1', 'hide', 5);
    const actors = [idrin, sera];
    sera.dropUpdateIds = new Set(['s1']);
    idrin.denyCreate = true;

    const result = await take(actors, [componentCost('hide', 4)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.consumed, 4, 'the answer does not claim a give-back that did not happen');
    assert.equal(result.ledger[0].takes.length, 2);
    assert.ok(
      idrin.items.every((item) => item.id !== 'i1'),
      'and the document really is gone'
    );
  });

  it('never deletes what it cannot first snapshot', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    makeItem(actors[0], 'i1', 'hide', 2, { snapshotable: false });
    makeItem(actors[0], 'i2', 'hide', 5);

    const result = await take(actors, [componentCost('hide', 4)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.deepEqual(
      actors[0].writesOfKind('delete'),
      [],
      'a document with no toObject is a delete with no inverse, so no delete is issued'
    );
    assert.equal(actors[0].items.length, 2);
    assert.equal(result.consumed, 0);
  });

  it('refuses a reduction whose configured path resolves an object, before writing it', async () => {
    const actors = [new ConsumptionActor('Idrin')];
    const item = makeItem(actors[0], 'i1', 'hide', 5);
    // A structured value at the configured path that still COERCES to a number, which is the only
    // shape that reaches the reduction branch at all: anything the drain reads as NaN prices the
    // stack at one and takes the delete branch instead.
    item.system.count.value = [5];

    const result = await take(actors, [componentCost('hide', 1)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.deepEqual(actors[0].writesOfKind('update'), []);
    assert.equal(result.consumed, 0);
  });
});

// The currency arm

describe('the currency arm', () => {
  const macroWorldWithoutIncrement = {
    spendStrategy: 'macro',
    macros: { ...POOLED_MACROS, increment: '' },
  };

  it('refuses a world that publishes no give-back UP FRONT, before the component arm writes', async () => {
    const actors = [new ConsumptionActor('Idrin', { gp: 10 })];
    makeItem(actors[0], 'i1', 'hide', 5);
    const seams = makeSeams({
      world: macroWorldWithoutIncrement,
      runMacro: () => assert.fail('no macro may run on a refusal decided by world configuration'),
    });

    // The COMPONENT cost is first in the list, so a member that settled costs in list order
    // would already have deleted an item by the time it discovered this.
    const result = await take(actors, [componentCost('hide', 2), currencyCost(1)], seams);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.creditNotConfigured);
    assert.deepEqual(allWrites(actors), [], 'nothing was taken');
    assert.deepEqual(attempts(result), [false, false]);
    assert.equal(result.consumed, 0);
  });

  it('refuses a currency shortfall before the component arm writes', async () => {
    const actors = [new ConsumptionActor('Idrin', { gp: 1 })];
    makeItem(actors[0], 'i1', 'hide', 5);

    const result = await take(actors, [componentCost('hide', 2), currencyCost(5)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.insufficient);
    assert.deepEqual(allWrites(actors), []);
    assert.equal(result.ledger[1].outcome, COMPANION_OUTCOMES.insufficient);
    assert.equal(result.ledger[0].outcome, COMPANION_OUTCOMES.notAttempted);
  });

  it('gives a currency cost its own row token for a unit and an amount it cannot use', async () => {
    const actors = [new ConsumptionActor('Idrin', { gp: 10 })];

    const missing = await take(actors, [currencyCost(1, 'zorkmid')]);
    assertConsumeAnswer(missing, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(missing.ledger[0].outcome, COMPANION_OUTCOMES.unitNotFound);

    const fractional = await take(actors, [currencyCost(2.5)]);
    assertConsumeAnswer(fractional, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(fractional.ledger[0].outcome, COMPANION_OUTCOMES.invalidQuantity);
    assert.equal(fractional.ledger[0].requested, null, 'an unusable quantity echoes as null');
  });

  it('settles components first and currency second, in the terminal base unit', async () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 1 });
    const sera = new ConsumptionActor('Sera', { sp: 5 });
    makeItem(idrin, 'i1', 'hide', 3);
    const actors = [idrin, sera];

    const result = await take(actors, [currencyCost(1), componentCost('hide', 2)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    // Reported in the CALLER's order even though currency was settled last.
    assert.deepEqual(
      result.ledger.map((row) => row.type),
      ['currency', 'component']
    );
    // 1 gp is 100 cp on this ladder, and Idrin covers all of it.
    assert.deepEqual(result.ledger[0].takes, [
      {
        actorUuid: 'Actor.Idrin',
        documentUuid: null,
        quantity: 100,
        unitId: 'cp',
        share: [{ unitId: 'gp', unitLabel: 'gp', amount: 1 }],
      },
    ]);
    assert.equal(result.ledger[0].requested, 1, 'the ECHO is in the caller`s own denomination');
    assert.equal(result.ledger[0].consumed, 100, 'while the takes are coins, and coins are exact');
    assert.equal(idrin.totalCopper(), 0);
    assert.equal(sera.totalCopper(), 50, 'the first payer covered it, so the second paid nothing');
    assert.equal(result.consumed, 102);
  });

  it('splits a currency cost across payers and names each of them', async () => {
    const idrin = new ConsumptionActor('Idrin', { sp: 5 });
    const sera = new ConsumptionActor('Sera', { gp: 1 });
    const actors = [idrin, sera];

    const result = await take(actors, [currencyCost(1)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(
      result.ledger[0].takes.map((line) => [line.actorUuid, line.quantity]),
      [
        ['Actor.Idrin', 50],
        ['Actor.Sera', 50],
      ]
    );
    assert.equal(idrin.totalCopper(), 0);
    assert.equal(sera.totalCopper(), 50, 'and the gold piece was broken for change');
  });

  it('gives every component back when the currency arm fails afterwards', async () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 1 });
    const survivor = { current: null };
    makeItem(idrin, 'i1', 'hide', 2);
    survivor.current = makeItem(idrin, 'i2', 'hide', 5);
    const actors = [idrin];
    const seams = makeSeams({
      actorPropertyCoinSpender: {
        readCoins: () => ({ valid: true, copperValue: 100 }),
        spend: async () => ({ valid: false, message: 'The purse would not open.' }),
        refund: async () => ({ valid: true }),
      },
    });

    const result = await take(actors, [componentCost('hide', 4), currencyCost(1)], seams);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.consumed, 0, 'the whole take was given back');
    assert.deepEqual(result.ledger[0].takes, []);
    assert.equal(stackOf(survivor.current), 5, 'the reduced stack is whole again');
    assert.ok(
      idrin.items.some((item) => item.id === 'i1'),
      'and the deleted document is back under its own id'
    );
  });

  it('gives an already-settled currency cost back when a later one fails', async () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 3 });
    const actors = [idrin];
    let spends = 0;
    const seams = makeSeams({
      actorPropertyCoinSpender: {
        readCoins: () => ({ valid: true, copperValue: idrin.totalCopper() }),
        spend: async (actor, requirement) => {
          spends += 1;
          if (spends === 2) return { valid: false, message: 'The second purse jammed.' };
          idrin.system.currency.cp = idrin.totalCopper() - requirement.amount;
          idrin.system.currency.gp = 0;
          idrin.system.currency.sp = 0;
          return { valid: true };
        },
        refund: async (actor, requirement) => {
          idrin.system.currency.cp = idrin.totalCopper() + requirement.amount;
          return { valid: true };
        },
      },
    });

    const result = await take(actors, [currencyCost(1), currencyCost(1)], seams);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(idrin.totalCopper(), 300, 'the first cost was credited back in full');
    assert.equal(result.consumed, 0);
    assert.deepEqual(result.ledger[0].takes, []);
  });

  it('reports a pool that became unreadable as notAttempted, not as an issued write', async () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 5 });
    makeItem(idrin, 'i1', 'hide', 2);
    const actors = [idrin];
    let reads = 0;
    const seams = makeSeams({
      actorPropertyCoinSpender: {
        // Readable while the pre-check prices the cost, unreadable by the time the debit reads
        // the pool for itself. The leg refuses having invoked no spender at all.
        readCoins: () => {
          reads += 1;
          return reads === 1
            ? { valid: true, copperValue: 500 }
            : { valid: false, message: 'gone' };
        },
        spend: async () => assert.fail('no spend may be attempted against an unreadable pool'),
        refund: async () => ({ valid: true }),
      },
    });

    const result = await take(actors, [componentCost('hide', 2), currencyCost(1)], seams);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.ledger[1].outcome, COMPANION_OUTCOMES.notAttempted);
    assert.deepEqual(attempts(result), [true, false], 'only the component arm issued a write');
    assert.equal(result.consumed, 0, 'and that write was given back');
    assert.ok(
      idrin.items.some((item) => item.id === 'i1'),
      'the component is back on the sheet'
    );
  });

  it('keeps the coin lines when the currency leg could not give its own take back', async () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 1 });
    const sera = new ConsumptionActor('Sera', { gp: 1 });
    const actors = [idrin, sera];
    let spends = 0;
    const seams = makeSeams({
      actorPropertyCoinSpender: {
        readCoins: (actor) => ({ valid: true, copperValue: actor.totalCopper() }),
        spend: async () => {
          spends += 1;
          return spends === 1 ? { valid: true } : { valid: false, message: 'jammed' };
        },
        refund: async () => ({ valid: false, message: 'and the refund jammed too' }),
      },
    });

    const result = await take(actors, [currencyCost(2)], seams);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.consumed, 100, 'one payer`s hundred copper is genuinely still gone');
    assert.deepEqual(result.ledger[0].takes, [
      {
        actorUuid: 'Actor.Idrin',
        documentUuid: null,
        quantity: 100,
        unitId: 'cp',
        share: [{ unitId: 'gp', unitLabel: 'gp', amount: 1 }],
      },
    ]);
  });
});

// The guards no fixture used to reach

describe('the guards between a plan and a write', () => {
  it('refuses a pool that is not a SET, and one whose entries cannot be echoed', async () => {
    // The repeat is the one that costs a player items rather than merely refusing.
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 5);
    const sera = new ConsumptionActor('Sera');

    for (const [label, pool] of [
      ['the same document twice', [idrin, idrin]],
      ['a repeat buried in a larger party', [idrin, sera, idrin]],
      // The READ's floor has always required a `uuid`; this one only required an object.
      ['an entry with no uuid at all', [idrin, { items: [] }]],
      ['an entry whose uuid is empty', [idrin, { uuid: '', items: [] }]],
    ]) {
      const result = await take(pool, [componentCost('hide', 8)]);
      assertConsumeAnswer(result, COMPANION_OUTCOMES.invalidActorUuids, label);
      assert.deepEqual(result.messageData, { max: POOLED_ACTORS_MAX }, label);
      assert.deepEqual(result.ledger, [], label);
    }
    assert.deepEqual(allWrites([idrin, sera]), [], 'and not one write was issued');
    assert.equal(stackOf(idrin.items[0]), 5, 'the stack is untouched');
  });

  it('refuses a take with no owning document as notAttempted, never as an issued write', async () => {
    // `planFirstFitDrain` records `parent: null` for an item with no owner.
    const idrin = new ConsumptionActor('Idrin');
    const orphan = makeItem(idrin, 'i1', 'hide', 5);
    orphan.parent = null;

    const result = await take([idrin], [componentCost('hide', 2)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.ledger[0].outcome, COMPANION_OUTCOMES.notAttempted);
    assert.deepEqual(attempts(result), [false]);
    assert.deepEqual(allWrites([idrin]), [], 'the refusal is taken BEFORE the first write');
    assert.equal(result.consumed, 0);
  });

  it('publishes notAttempted for a bucket refused before its first write, and consumeFailed after one', async () => {
    // The two halves of the same rule, side by side, because only the pair proves the branch is a
    // branch.
    const refused = new ConsumptionActor('Idrin');
    const item = makeItem(refused, 'i1', 'hide', 5);
    // A structured value at the configured path that still coerces to a number: `reduceStacks`
    // refuses the whole group before writing anything.
    item.system.count.value = [5];

    const before = await take([refused], [componentCost('hide', 1)]);
    assert.equal(before.ledger[0].outcome, COMPANION_OUTCOMES.notAttempted);
    assert.deepEqual(attempts(before), [false]);
    assert.deepEqual(allWrites([refused]), []);

    const wrote = new ConsumptionActor('Sera');
    makeItem(wrote, 'i1', 'hide', 5);
    makeItem(wrote, 'i2', 'hide', 5);
    wrote.dropDeleteIds.add('i1');

    const after = await take([wrote], [componentCost('hide', 10)]);
    assert.equal(after.ledger[0].outcome, COMPANION_OUTCOMES.consumeFailed);
    assert.deepEqual(attempts(after), [true], 'this one really did issue a write');
    assert.equal(after.consumed, 0, 'and it was given back');
  });

  it('reads a write that answers bare IDS exactly as one that answers documents', async () => {
    // `writtenIds` is `typeof entry === 'string' ? entry : entry?.id`, and nothing drove the first
    // half.
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 3);
    makeItem(idrin, 'i2', 'hide', 5);
    idrin.answersIds = true;

    const result = await take([idrin], [componentCost('hide', 5)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.equal(result.consumed, 5);
    assert.equal(idrin.items.length, 1, 'the exhausted stack is gone');
    assert.equal(stackOf(idrin.items[0]), 3, 'and the survivor carries the remainder');
    assert.deepEqual(idrin.writesOfKind('create'), [], 'nothing was rolled back');
  });

  it('treats a REJECTED write as a failed one, and gives back what the earlier write moved', async () => {
    // A silent short answer and a rejection are different failures.
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 3);
    makeItem(idrin, 'i2', 'hide', 5);
    idrin.rejectDelete = true;

    const { result, errors } = await withCapturedErrors(() =>
      take([idrin], [componentCost('hide', 5)])
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.consumed, 0);
    assert.equal(idrin.items.length, 2, 'the rejected delete removed nothing');
    assert.equal(stackOf(idrin.items[1]), 5, 'and the reduction that DID apply was restored');
    assert.ok(reports(errors, DELETE_REJECTION), 'the rejection was reported, not swallowed');
  });
});

// The candidate list, whose two stated properties no fixture could see

describe('the candidate list a component cost drains', () => {
  it('drops an item the resolver returns that NOBODY in the pool owns', async () => {
    // Membership is tested by object IDENTITY against the pooled item order, and the property is
    // invisible to the default seam — `actor.items.filter(...)` is an order-preserving subsequence,
    // so the filter is the identity function on every other fixture in this file.
    const outsider = new ConsumptionActor('Outsider');
    const stranger = makeItem(outsider, 'x1', 'hide', 3);
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 3);

    const result = await take(
      [idrin],
      [componentCost('hide', 3)],
      makeSeams({ findComponentItems: (actor) => [stranger, ...actor.items] })
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(allWrites([outsider]), [], 'the outsider was never written to');
    assert.equal(outsider.items.length, 1, 'and still holds their own stack');
    assert.equal(idrin.items.length, 0, 'the pool paid, in full, from its own documents');
    assert.deepEqual(
      result.ledger[0].takes.map((line) => line.actorUuid),
      ['Actor.Idrin']
    );
  });

  it('drains in the POOLED order even when the resolver answers a different one', async () => {
    // The order is `pooledItemOrder`'s and nothing else's, because first-fit means whoever comes
    // first pays first — so which DOCUMENT is destroyed depends on it.
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 3);
    makeItem(idrin, 'i2', 'hide', 3);

    const result = await take(
      [idrin],
      [componentCost('hide', 4)],
      makeSeams({ findComponentItems: (actor) => [...actor.items].toReversed() })
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(
      result.ledger[0].takes.map((line) => [line.documentUuid, line.quantity]),
      [
        ['Actor.Idrin.Item.i1', 3],
        ['Actor.Idrin.Item.i2', 1],
      ],
      'i1 was exhausted first because it comes first in the ACTOR’s own item order'
    );
    assert.deepEqual(
      idrin.items.map((item) => item.id),
      ['i2']
    );
  });
});

// Two currency costs on one balance

describe('two currency costs drawing on one balance', () => {
  /** A spender that fails the test if it is ever asked to move coin. */
  const refuseToSpend = (available) => ({
    actorPropertyCoinSpender: {
      readCoins: () => ({ valid: true, copperValue: available }),
      spend: async () => assert.fail('a pre-check refusal must be taken before any spend'),
      refund: async () => assert.fail('and nothing may be given back that was never taken'),
    },
  });

  it('sums two costs in ONE unit before deciding, exactly as the component arm does', async () => {
    // The component arm has always bucketed two costs naming one component and summed them before
    // planning.
    const idrin = new ConsumptionActor('Idrin', { gp: 3 });

    const result = await take(
      [idrin],
      [currencyCost(2), currencyCost(2)],
      makeSeams(refuseToSpend(300))
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.insufficient);
    assert.deepEqual(
      result.ledger.map((row) => row.outcome),
      [COMPANION_OUTCOMES.insufficient, COMPANION_OUTCOMES.insufficient],
      'the costs are jointly unaffordable, so neither is singled out'
    );
    assert.deepEqual(attempts(result), [false, false]);
    assert.equal(result.consumed, 0);
    assert.equal(idrin.totalCopper(), 300, 'and the purse is untouched');
    assert.deepEqual(idrin.updates, [], 'no debit and no matching credit ever happened');
  });

  it('sums two costs in DIFFERENT units on one ladder branch, keyed by the terminal base', async () => {
    // Grouping by the caller's own `unitId` would leave this case exactly as broken. 2 gp and
    // 150 cp are two claims on the same coin: 200 + 150 against a pool of 300.
    const idrin = new ConsumptionActor('Idrin', { gp: 3 });

    const result = await take(
      [idrin],
      [currencyCost(2, 'gp'), currencyCost(150, 'cp')],
      makeSeams(refuseToSpend(300))
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.insufficient);
    assert.deepEqual(attempts(result), [false, false]);
    assert.equal(idrin.totalCopper(), 300);
  });

  it('still settles two costs the summed balance DOES cover', async () => {
    // The positive control the refusals above need: the grouping must not refuse an affordable
    // pair, and each row still reports its own take lines.
    const idrin = new ConsumptionActor('Idrin', { gp: 3 });

    const result = await take([idrin], [currencyCost(1), currencyCost(2)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(
      result.ledger.map((row) => row.consumed),
      [100, 200],
      'each row reports its own share, in the terminal base unit'
    );
    assert.equal(result.consumed, 300);
    assert.equal(idrin.totalCopper(), 0);
  });

  it('answers insufficient when the pool moves between the pre-check and the settle', async () => {
    // The one route to a CALL-level `insufficient` that the pre-check cannot take, because the
    // pre-check already passed.
    const idrin = new ConsumptionActor('Idrin', { gp: 5 });
    makeItem(idrin, 'i1', 'hide', 2);
    let reads = 0;
    const seams = makeSeams({
      actorPropertyCoinSpender: {
        readCoins: () => {
          reads += 1;
          return { valid: true, copperValue: reads === 1 ? 500 : 100 };
        },
        spend: async () => assert.fail('a pool short at settle time must not be spent from'),
        refund: async () => ({ valid: true }),
      },
    });

    const result = await take([idrin], [componentCost('hide', 2), currencyCost(2)], seams);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.insufficient);
    assert.equal(result.ledger[1].outcome, COMPANION_OUTCOMES.insufficient);
    assert.equal(result.consumed, 0, 'and the component take was given back');
    assert.ok(
      idrin.items.some((item) => item.id === 'i1'),
      'the component is back on the sheet'
    );
  });
});

// A stable member may not throw

describe('a seam that THROWS', () => {
  it('becomes a refusal, on every bare seam the pre-check reaches', async () => {
    // `callActorWrite` and `unwind` carried the only `try`s in this module, so every other seam was
    // bare — and optional chaining guards an ABSENT method, never a throwing one.
    const failure = new TypeError('actor.items is not iterable');
    const boom = () => {
      throw failure;
    };
    const CASES = [
      ['resolveSystem', { resolveSystem: boom }, [componentCost('hide', 1)]],
      ['resolveComponent', { resolveComponent: boom }, [componentCost('hide', 1)]],
      ['findComponentItems', { findComponentItems: boom }, [componentCost('hide', 1)]],
      ['the currency ladder', { getCurrencyConfig: boom }, [currencyCost(1)]],
    ];

    for (const [label, overrides, costs] of CASES) {
      const idrin = new ConsumptionActor('Idrin', { gp: 5 });
      makeItem(idrin, 'i1', 'hide', 5);

      const { result, errors } = await withCapturedErrors(() =>
        take([idrin], costs, makeSeams(overrides))
      );

      assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed, label);
      assert.equal(result.ledger[0].outcome, COMPANION_OUTCOMES.notAttempted, label);
      assert.deepEqual(attempts(result), [false], label);
      assert.deepEqual(allWrites([idrin]), [], `${label}: nothing was written`);
      assert.ok(reports(errors, failure), `${label}: the throw is reported, not swallowed`);
    }
  });

  it('UNWINDS what it already took before it publishes the refusal', async () => {
    // A throw between two writes is exactly the state the undo stack exists for.
    const idrin = new ConsumptionActor('Idrin', { gp: 5 });
    makeItem(idrin, 'i1', 'hide', 2);
    let componentsWritten = false;
    const deleteItems = idrin.deleteEmbeddedDocuments.bind(idrin);
    idrin.deleteEmbeddedDocuments = async (...args) => {
      componentsWritten = true;
      return deleteItems(...args);
    };
    const seams = makeSeams({
      getCurrencyConfig: () => {
        if (componentsWritten) throw new TypeError('the ladder vanished mid-call');
        return { spendStrategy: 'actorProperty', providerId: '', macros: {}, units: POOLED_LADDER };
      },
    });

    const { result } = await withCapturedErrors(() =>
      take([idrin], [componentCost('hide', 2), currencyCost(1)], seams)
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.consumed, 0, 'nothing is claimed');
    assert.deepEqual(result.ledger[0].takes, [], 'because the component take was given back');
    assert.equal(result.ledger[1].outcome, COMPANION_OUTCOMES.notAttempted);
    assert.ok(
      idrin.items.some((item) => item.id === 'i1'),
      'and the document is back on the sheet, under its own id'
    );
  });

  it('keeps a row outstanding when the GIVE-BACK itself throws', async () => {
    // `unwind`'s own `catch`, which nothing reached: every undo step runs through `callActorWrite`,
    // which catches for itself.
    const idrin = new ConsumptionActor('Idrin', { gp: 3 });
    const vanished = new TypeError('the ladder vanished during the give-back');
    let spends = 0;
    let unwinding = false;
    const seams = makeSeams({
      getCurrencyConfig: () => {
        if (unwinding) throw vanished;
        return { spendStrategy: 'actorProperty', providerId: '', macros: {}, units: POOLED_LADDER };
      },
      actorPropertyCoinSpender: {
        readCoins: () => ({ valid: true, copperValue: idrin.totalCopper() }),
        spend: async (actor, requirement) => {
          spends += 1;
          if (spends === 2) {
            unwinding = true;
            return { valid: false, message: 'The second purse jammed.' };
          }
          idrin.system.currency.cp = idrin.totalCopper() - requirement.amount;
          idrin.system.currency.gp = 0;
          idrin.system.currency.sp = 0;
          return { valid: true };
        },
        refund: async () => ({ valid: true }),
      },
    });

    const { result, errors } = await withCapturedErrors(() =>
      take([idrin], [currencyCost(1), currencyCost(1)], seams)
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumeFailed);
    assert.ok(reports(errors, vanished), 'the failed give-back is reported');
    assert.equal(result.consumed, 100, 'the coin is genuinely still gone, and the ledger says so');
    assert.deepEqual(result.ledger[0].takes, [
      {
        actorUuid: 'Actor.Idrin',
        documentUuid: null,
        quantity: 100,
        unitId: 'cp',
        share: [{ unitId: 'gp', unitLabel: 'gp', amount: 1 }],
      },
    ]);
  });
});

// The public member is the internal take run without hooks

/** Fresh fixtures per run, so the two entry points meet identical state. */
const PARITY_CASES = {
  'a component, a split and a coin cost': () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 1 });
    const sera = new ConsumptionActor('Sera', { gp: 2 });
    makeItem(idrin, 'i1', 'hide', 2);
    makeItem(idrin, 'i2', 'hide', 3);
    makeItem(sera, 's1', 'hide', 4);
    return { actors: [idrin, sera], costs: [componentCost('hide', 6), currencyCost(2)] };
  },
  'a refused delete and its restore': () => {
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 3);
    makeItem(idrin, 'i2', 'hide', 3);
    idrin.denyDelete = true;
    return { actors: [idrin], costs: [componentCost('hide', 4)] };
  },
  'a rejected delete': () => {
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 3);
    makeItem(idrin, 'i2', 'hide', 5);
    idrin.rejectDelete = true;
    return { actors: [idrin], costs: [componentCost('hide', 5)] };
  },
  'a short answer and a failed give-back': () => {
    const idrin = new ConsumptionActor('Idrin');
    const sera = new ConsumptionActor('Sera');
    makeItem(idrin, 'i1', 'hide', 2);
    makeItem(sera, 's1', 'hide', 5);
    sera.dropUpdateIds = new Set(['s1']);
    idrin.denyCreate = true;
    return { actors: [idrin, sera], costs: [componentCost('hide', 4)] };
  },
  'a shortfall': () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 1 });
    makeItem(idrin, 'i1', 'hide', 5);
    return { actors: [idrin], costs: [componentCost('hide', 2), currencyCost(5)] };
  },
  'an unrecognised call site': () => ({
    actors: [new ConsumptionActor('Idrin')],
    costs: [componentCost('hide', 1)],
    callSite: 'somewhere',
  }),
  'a throwing resolver': () => {
    const idrin = new ConsumptionActor('Idrin');
    makeItem(idrin, 'i1', 'hide', 5);
    const findComponentItems = () => {
      throw new TypeError('the resolver failed');
    };
    return {
      actors: [idrin],
      costs: [componentCost('hide', 1)],
      seams: makeSeams({ findComponentItems }),
    };
  },
};

/** Run one parity case through `run`, answering its result and every write it made. */
async function runParityCase(build, run) {
  const { actors, costs, callSite = 'gmAction', seams = makeSeams() } = build();
  const { result } = await withCapturedErrors(() => run(actors, { callSite, costs }, seams));
  const writes = actors.map((actor) => [actor.itemWrites, actor.updates]);
  return { result, writes };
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
      assert.deepEqual(published.writes, internal.writes, `${label}: the write log`);
      assert.ok(Object.isFrozen(published.result), label);
    }
  });

  it('takes more than the hooked line cap, which the public path does not apply', async () => {
    const idrin = new ConsumptionActor('Idrin');
    const lines = POOLED_CONSUME_LINES_MAX + 1;
    for (let index = 0; index < lines; index += 1) makeItem(idrin, `i${index}`, 'hide', 1);

    const result = await take([idrin], [componentCost('hide', lines)]);

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.equal(result.ledger[0].takes.length, lines);
  });

  it('writes over a stack changed after planning, since the public path has no drift check', async () => {
    const idrin = new ConsumptionActor('Idrin', { gp: 1 });
    const stack = makeItem(idrin, 'i1', 'hide', 5);
    // The first coin read prices the cost, after the component plan and before any write.
    let reads = 0;
    const actorPropertyCoinSpender = {
      readCoins: () => {
        reads += 1;
        if (reads === 1) stack.system.count.value = 9;
        return { valid: true, copperValue: idrin.totalCopper() };
      },
      spend: async () => ({ valid: true }),
      refund: async () => ({ valid: true }),
    };

    const result = await take(
      [idrin],
      [componentCost('hide', 2), currencyCost(1)],
      makeSeams({ actorPropertyCoinSpender })
    );

    assertConsumeAnswer(result, COMPANION_OUTCOMES.consumed);
    assert.equal(stackOf(stack), 3, 'the planned remainder overwrote the changed stack');
  });
});
