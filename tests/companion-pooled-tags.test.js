/** The pooled tag axis on both leaves: `readPooledHoldings` and `consumePooledHoldings`. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import { consumePooledHoldings } from '../src/systems/companionPooledConsumption.js';
import { readPooledHoldings } from '../src/systems/companionPooledHoldings.js';

import { POOLED_LADDER, POOLED_MACROS, pooledSeams } from './helpers/pooled-currency-fixtures.js';

// `resolveCoinSpender` reads a bare `game.fabricate?.…`, as it always exists under Foundry.
Reflect.set(globalThis, 'game', globalThis.game ?? { fabricate: {} });

/** One held stack; `flagTags` lands where `getFabricateFlag(item, 'tags')` reads it. */
function stack(actor, id, name, quantity, flagTags = null) {
  const item = {
    id,
    name,
    uuid: `${actor.uuid}.Item.${id}`,
    parent: actor,
    system: { quantity },
    flags: flagTags ? { fabricate: { fabricate: { tags: flagTags } } } : {},
    getFlag: (scope, key) =>
      key.split('.').reduce((node, part) => node?.[part], item.flags?.[scope]),
    toObject: () => ({ _id: id, name, system: structuredClone(item.system), flags: item.flags }),
  };
  actor.items.push(item);
  return item;
}

/** An actor whose embedded writes apply to its own list and are recorded in order. */
function party(name) {
  const actor = { uuid: `Actor.${name}`, name, items: [], writes: [] };
  const answer = (method, payload, apply) => {
    actor.writes.push([method, structuredClone(payload)]);
    return payload.map((entry) => apply(entry)).filter(Boolean);
  };
  actor.updateEmbeddedDocuments = async (_type, updates) =>
    answer('update', updates, (update) => {
      const item = actor.items.find((candidate) => candidate.id === update._id);
      if (item) item.system.quantity = update['system.quantity'];
      return item;
    });
  actor.deleteEmbeddedDocuments = async (_type, ids) =>
    answer('delete', ids, (id) => {
      const index = actor.items.findIndex((item) => item.id === id);
      return index === -1 ? null : actor.items.splice(index, 1)[0];
    });
  actor.createEmbeddedDocuments = async (_type, data) =>
    answer('create', data, (entry) => stack(actor, entry._id, entry.name, entry.system.quantity));
  return actor;
}

/** Iron carries `metal` on its component; anything flagged `metal` carries it on its own. */
const FORGE = {
  id: 'forge',
  name: 'The Forge',
  itemTags: ['metal', 'Fuel', 'fuel'],
  components: [
    { id: 'iron', name: 'Iron Ingot', tags: ['metal'] },
    { id: 'coal', name: 'Coal', tags: [] },
  ],
  tools: [],
};
const KILN = { id: 'kiln', name: 'The Forge', itemTags: ['metal'], components: [], tools: [] };

/** The read's seams: the matcher answers each component's stacks by name. */
function readSeams({ systems = [FORGE], isGm = true, ...rest } = {}) {
  return {
    isGm,
    listSystems: () => systems,
    findComponentItems: (actor, component) =>
      actor.items.filter((item) => item.name === component.name),
    ...pooledSeams(rest),
  };
}

/** The consume's seams: systems and components resolve by id alone. */
function consumeSeams(overrides = {}) {
  return {
    isElectedExecutor: () => true,
    resolveSystem: (systemId) => [FORGE].find((system) => system.id === systemId) ?? null,
    resolveComponent: (system, componentId) =>
      system.components.find((component) => component.id === componentId) ?? null,
    findComponentItems: (actor, component) =>
      actor.items.filter((item) => item.name === component.name),
    ...pooledSeams(),
    ...overrides,
  };
}

const tagRead = (tag, quantity, systemId = 'forge') => ({ type: 'tag', tag, systemId, quantity });
const tagTake = (tag, quantity, systemId = 'forge') => ({ type: 'tag', systemId, tag, quantity });
const componentRead = (name, quantity) => ({ type: 'component', name, quantity });
const componentTake = (componentId, quantity) => ({
  type: 'component',
  systemId: 'forge',
  componentId,
  quantity,
});

const read = (actors, costs, seams = readSeams()) => readPooledHoldings(actors, { costs }, seams);
const take = (actors, costs, seams = consumeSeams()) =>
  consumePooledHoldings(actors, { callSite: 'gmAction', costs }, seams);

/** `[outcome, tag, available, sufficient, ambiguous]` per reading. */
const tagged = (result) =>
  result.readings.map((reading) => [
    reading.outcome,
    reading.tag,
    reading.available,
    reading.sufficient,
    reading.ambiguous,
  ]);

describe('readPooledHoldings — the tag axis', () => {
  it('counts a stack by its own flag tag and by its component’s tag, summed over the party', async () => {
    const idrin = party('idrin');
    const sera = party('sera');
    stack(idrin, 'i1', 'Iron Ingot', 2);
    stack(sera, 's1', 'Bronze Scrap', 3, ['metal']);
    stack(sera, 's2', 'Coal', 4);

    const result = await read([idrin, sera], [tagRead('metal', 5)]);

    assert.equal(result.outcome, COMPANION_OUTCOMES.read);
    assert.deepEqual(tagged(result), [[COMPANION_OUTCOMES.read, 'metal', 5, true, false]]);
    assert.equal(result.readings[0].systemId, 'forge');
    assert.equal(result.readings[0].requested, 5);
  });

  it('reads each tag over the stock the request’s component costs leave', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 5);

    const result = await read([idrin], [tagRead('metal', 4), componentRead('Iron Ingot', 2)]);

    assert.deepEqual(tagged(result)[0], [COMPANION_OUTCOMES.read, 'metal', 3, false, false]);
    assert.equal(result.readings[1].available, 5, 'a component reading is not reduced by a tag');
  });

  it('accepts a name or an id for the tag and the system, the id winning', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Coal', 1, ['fuel']);
    stack(idrin, 'i2', 'Peat', 2, ['Fuel']);

    const result = await read(
      [idrin],
      [tagRead('METAL', 1, 'the forge'), tagRead('fuel', 1), tagRead('FUEL', 1)]
    );

    assert.deepEqual(tagged(result), [
      [COMPANION_OUTCOMES.read, 'metal', 0, false, false],
      [COMPANION_OUTCOMES.read, 'fuel', 1, true, false],
      [COMPANION_OUTCOMES.read, 'Fuel', 2, true, true],
    ]);
  });

  it('reports a system name answering in two systems as ambiguous, reading the first', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Bronze Scrap', 1, ['metal']);

    const result = await read([idrin], [tagRead('metal', 1, 'The Forge')], {
      ...readSeams({ systems: [FORGE, KILN] }),
    });

    assert.deepEqual(tagged(result), [[COMPANION_OUTCOMES.read, 'metal', 1, true, true]]);
    assert.equal(result.readings[0].systemId, 'forge');
  });

  it('answers tagNotFound for an unknown tag, an unknown system or a non-string, per reading', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 1);

    const result = await read(
      [idrin],
      [
        tagRead('wood', 1),
        tagRead('metal', 1, 'no-such-system'),
        tagRead(7, 1),
        componentRead('Iron Ingot', 1),
      ]
    );

    assert.equal(result.outcome, COMPANION_OUTCOMES.read);
    assert.deepEqual(
      result.readings.map((reading) => [reading.outcome, reading.tag, reading.available]),
      [
        [COMPANION_OUTCOMES.tagNotFound, null, null],
        [COMPANION_OUTCOMES.tagNotFound, null, null],
        [COMPANION_OUTCOMES.tagNotFound, null, null],
        [COMPANION_OUTCOMES.read, null, 1],
      ]
    );
  });

  it('refuses a tag cost spelled with the named axes’ keys as invalidCosts', async () => {
    const result = await read([party('idrin')], [{ type: 'tag', name: 'metal', quantity: 1 }]);
    assert.equal(result.outcome, COMPANION_OUTCOMES.invalidCosts);
  });

  it('refuses a tag quantity per reading', async () => {
    const result = await read([party('idrin')], [tagRead('metal', 0)]);
    assert.equal(result.readings[0].outcome, COMPANION_OUTCOMES.invalidQuantity);
  });
});

describe('readPooledHoldings — a non-GM under the macro strategy', () => {
  // `isGm` is set after the spread, so an absent one stays absent rather than taking a default.
  const macroWorld = (runs, isGm) => ({
    ...readSeams({
      spendStrategy: 'macro',
      macros: POOLED_MACROS,
      units: POOLED_LADDER,
      runMacro: async (uuid) => {
        runs.push(uuid);
        return 900;
      },
      resolveMacro: async () => ({ type: 'script', command: 'return 900;' }),
    }),
    isGm,
  });

  for (const isGm of [false, undefined, 'true', 1]) {
    it(`reads currency as unreadable and runs no balance macro for isGm ${String(isGm)}`, async () => {
      const runs = [];
      const result = await read(
        [party('idrin')],
        [{ type: 'currency', name: 'gp', quantity: 1 }],
        macroWorld(runs, isGm)
      );
      assert.deepEqual(
        result.readings.map((reading) => [reading.outcome, reading.available, reading.unitId]),
        [[COMPANION_OUTCOMES.balanceNotConfigured, null, 'gp']]
      );
      assert.deepEqual(runs, [], 'no balance macro ran');
    });
  }

  it('still names an unknown unit for a non-GM, before any balance', async () => {
    const runs = [];
    const result = await read(
      [party('idrin')],
      [{ type: 'currency', name: 'zorkmid', quantity: 1 }],
      macroWorld(runs, false)
    );
    assert.equal(result.readings[0].outcome, COMPANION_OUTCOMES.unitNotFound);
    assert.deepEqual(runs, []);
  });

  it('runs the balance macro for a GM, the positive control', async () => {
    const runs = [];
    const result = await read(
      [party('idrin')],
      [{ type: 'currency', name: 'gp', quantity: 1 }],
      macroWorld(runs, true)
    );
    assert.deepEqual(runs, [POOLED_MACROS.balance]);
    assert.equal(result.readings[0].available, 9);
  });

  it('reads a non-GM’s purse in full outside the macro strategy', async () => {
    const idrin = party('idrin');
    idrin.system = { currency: { gp: 3, sp: 0, cp: 0 } };
    const result = await read(
      [idrin],
      [{ type: 'currency', name: 'gp', quantity: 1 }],
      readSeams({ isGm: false })
    );
    assert.equal(result.readings[0].available, 3);
  });
});

describe('consumePooledHoldings — the tag axis', () => {
  it('takes a tag in actor order, then item order, from flag and component tags alike', async () => {
    const idrin = party('idrin');
    const sera = party('sera');
    stack(sera, 's1', 'Bronze Scrap', 2, ['metal']);
    stack(idrin, 'i1', 'Iron Ingot', 1);
    stack(idrin, 'i2', 'Bronze Scrap', 3, ['metal']);

    const result = await take([idrin, sera], [tagTake('metal', 3)]);

    assert.equal(result.outcome, COMPANION_OUTCOMES.consumed);
    const [row] = result.ledger;
    assert.equal(row.tag, 'metal');
    assert.equal(row.consumed, 3);
    assert.deepEqual(
      row.takes.map((line) => [line.documentUuid, line.quantity]),
      [
        ['Actor.idrin.Item.i1', 1],
        ['Actor.idrin.Item.i2', 2],
      ]
    );
    assert.deepEqual(
      idrin.items.map((item) => [item.id, item.system.quantity]),
      [['i2', 1]]
    );
    assert.deepEqual(sera.writes, [], 'the second actor was never reached');
  });

  it('draws a tag only from what a component cost on the same stack left', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 5);

    const result = await take([idrin], [tagTake('metal', 3), componentTake('iron', 2)]);

    assert.equal(result.outcome, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(
      result.ledger.map((row) => row.consumed),
      [3, 2]
    );
    assert.deepEqual(idrin.items, [], 'five taken from a stack of five, never more');
    assert.deepEqual(
      idrin.writes.map(([method, payload]) => [method, payload]),
      [
        ['update', [{ _id: 'i1', 'system.quantity': 3 }]],
        ['delete', ['i1']],
      ]
    );
  });

  it('passes over a stack a component cost exhausts, taking the tag from the next', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 2);
    stack(idrin, 'i2', 'Bronze Scrap', 1, ['metal']);

    const result = await take([idrin], [componentTake('iron', 2), tagTake('metal', 1)]);

    assert.equal(result.outcome, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(
      result.ledger[1].takes.map((line) => line.documentUuid),
      ['Actor.idrin.Item.i2']
    );
    assert.deepEqual(
      idrin.writes.map(([method, payload]) => [method, payload]),
      [
        ['delete', ['i1']],
        ['delete', ['i2']],
      ]
    );
  });

  it('refuses a tag short by one, touching nothing and reporting no take', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 5);

    const result = await take([idrin], [componentTake('iron', 2), tagTake('metal', 4)]);

    assert.equal(result.outcome, COMPANION_OUTCOMES.insufficient);
    assert.equal(result.consumed, 0);
    assert.deepEqual(
      result.ledger.map((row) => [row.outcome, row.attempted, row.takes.length]),
      [
        [COMPANION_OUTCOMES.notAttempted, false, 0],
        [COMPANION_OUTCOMES.insufficient, false, 0],
      ]
    );
    assert.deepEqual(idrin.writes, []);
    assert.equal(idrin.items[0].system.quantity, 5);
  });

  it('never lets two tag costs drain one stack twice', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Bronze Scrap', 3, ['metal', 'fuel']);

    const short = await take([idrin], [tagTake('metal', 2), tagTake('fuel', 2)]);
    assert.equal(short.outcome, COMPANION_OUTCOMES.insufficient);
    assert.deepEqual(idrin.writes, []);

    const paid = await take([idrin], [tagTake('metal', 2), tagTake('fuel', 1)]);
    assert.equal(paid.outcome, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(idrin.items, []);
  });

  it('takes ids only: a system or tag named by name is refused, writing nothing', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Bronze Scrap', 3, ['metal']);

    const cases = [
      [tagTake('metal', 1, 'The Forge'), COMPANION_OUTCOMES.systemNotFound],
      [tagTake('METAL', 1), COMPANION_OUTCOMES.tagNotFound],
      [tagTake(['metal'], 1), COMPANION_OUTCOMES.tagNotFound],
      [tagTake('metal', 1.5), COMPANION_OUTCOMES.invalidQuantity],
    ];
    for (const [cost, outcome] of cases) {
      const result = await take([idrin], [cost]);
      assert.equal(result.outcome, COMPANION_OUTCOMES.consumeFailed, JSON.stringify(cost));
      assert.equal(result.ledger[0].outcome, outcome, JSON.stringify(cost));
    }
    assert.deepEqual(idrin.writes, []);
  });

  it('gives a shared stack back exactly when a later tag write fails', async () => {
    const idrin = party('idrin');
    const sera = party('sera');
    stack(idrin, 'i1', 'Iron Ingot', 5);
    stack(sera, 's1', 'Coal', 4, ['fuel']);
    sera.updateEmbeddedDocuments = async () => [];

    const result = await take(
      [idrin, sera],
      [componentTake('iron', 2), tagTake('metal', 3), tagTake('fuel', 1)]
    );

    assert.equal(result.outcome, COMPANION_OUTCOMES.consumeFailed);
    assert.equal(result.consumed, 0, 'everything taken was given back');
    assert.deepEqual(
      idrin.items.map((item) => [item.id, item.system.quantity]),
      [['i1', 5]]
    );
    assert.deepEqual(
      idrin.writes.map(([method]) => method),
      ['update', 'delete', 'create', 'update'],
      'the tag restore lands first, then the component restore writes the original count'
    );
  });
});

describe('pooled tags — a short plan takes nothing', () => {
  it('reports only the short tag row insufficient, whichever order the rows come in', async () => {
    for (const order of [
      [tagTake('metal', 5), tagTake('Fuel', 1)],
      [tagTake('Fuel', 1), tagTake('metal', 5)],
    ]) {
      const idrin = party('idrin');
      stack(idrin, 'i1', 'Bronze Scrap', 3, ['metal', 'Fuel']);
      const result = await take([idrin], order);
      assert.equal(result.outcome, COMPANION_OUTCOMES.insufficient);
      assert.deepEqual(
        result.ledger.map((row) => [row.tag, row.outcome]),
        order.map((cost) => [
          cost.tag,
          cost.tag === 'metal' ? COMPANION_OUTCOMES.insufficient : COMPANION_OUTCOMES.notAttempted,
        ])
      );
      assert.deepEqual(idrin.writes, []);
    }
  });

  it('withdraws nothing a short component cost planned from a later tag row', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 3);
    const result = await take([idrin], [componentTake('iron', 5), tagTake('metal', 1)]);
    assert.deepEqual(
      result.ledger.map((row) => row.outcome),
      [COMPANION_OUTCOMES.insufficient, COMPANION_OUTCOMES.notAttempted]
    );
  });

  it('leaves a short component cost’s stacks to a later component cost', async () => {
    const smelter = {
      ...FORGE,
      components: [
        { id: 'forgeIron', name: 'Iron Ingot', tags: [] },
        { id: 'smelterIron', name: 'Iron Ingot', tags: [] },
      ],
    };
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 3);
    const result = await take(
      [idrin],
      [componentTake('forgeIron', 5), componentTake('smelterIron', 2)],
      consumeSeams({ resolveSystem: (systemId) => (systemId === 'forge' ? smelter : null) })
    );
    assert.deepEqual(
      result.ledger.map((row) => row.outcome),
      [COMPANION_OUTCOMES.insufficient, COMPANION_OUTCOMES.notAttempted]
    );
    assert.deepEqual(idrin.writes, []);
  });

  it('reads a tag over the whole stock when the component cost before it is short', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 3);
    const result = await read([idrin], [componentRead('Iron Ingot', 5), tagRead('metal', 1)]);
    assert.deepEqual(
      result.readings.map((reading) => [reading.available, reading.sufficient]),
      [
        [3, false],
        [3, true],
      ]
    );
  });

  it('judges overlapping tag costs by the consume alone: each reading sees the whole stack', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Bronze Scrap', 3, ['metal', 'Fuel']);
    const costs = [tagRead('metal', 2), tagRead('Fuel', 2)];
    const result = await read([idrin], costs);
    assert.deepEqual(
      result.readings.map((reading) => [reading.available, reading.sufficient]),
      [
        [3, true],
        [3, true],
      ]
    );
    const refused = await take([idrin], [tagTake('metal', 2), tagTake('Fuel', 2)]);
    assert.equal(refused.outcome, COMPANION_OUTCOMES.insufficient);
  });
});

describe('pooled tags — membership and the system’s tag list', () => {
  const SMELTER = {
    id: 'smelter',
    name: 'The Smelter',
    tags: ['metal'],
    components: [{ id: 'iron', name: 'Iron Ingot', tags: [] }],
    tools: [],
  };
  const onlySystem = (system) => ({
    read: readSeams({ systems: [system] }),
    take: consumeSeams({ resolveSystem: (id) => (id === system.id ? system : null) }),
  });

  it('matches a component through the published matcher, never a looser name tier', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'iron ingot', 4);
    stack(idrin, 'i2', 'Iron Ingot', 1);
    const result = await read([idrin], [tagRead('metal', 1)]);
    assert.equal(result.readings[0].available, 1, 'the lower-cased stack carries no tag');
    const paid = await take([idrin], [tagTake('metal', 1)]);
    assert.equal(paid.outcome, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(
      idrin.items.map((item) => [item.id, item.system.quantity]),
      [['i1', 4]]
    );
  });

  it('asks the matcher only of the named system’s tagged components', async () => {
    const asked = [];
    const seams = readSeams({ systems: [SMELTER, FORGE] });
    const matcher = seams.findComponentItems;
    seams.findComponentItems = (actor, component, system) => {
      asked.push([system.id, component.id]);
      return matcher(actor, component, system);
    };
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Iron Ingot', 2);
    stack(idrin, 'i2', 'Bronze Scrap', 1, ['metal']);
    const result = await read([idrin], [tagRead('metal', 1, 'smelter')], seams);
    assert.deepEqual(asked, [], 'the smelter has no component tagged metal');
    assert.equal(result.readings[0].available, 1, 'only the flagged stack carries it there');
    const forged = await read([idrin], [tagRead('metal', 1, 'forge')], seams);
    assert.deepEqual(asked, [['forge', 'iron']]);
    assert.equal(forged.readings[0].available, 3);
  });

  it('takes the legacy `tags` alias when a system has no `itemTags`', async () => {
    const idrin = party('idrin');
    stack(idrin, 'i1', 'Bronze Scrap', 2, ['metal']);
    const seams = onlySystem(SMELTER);
    const result = await read([idrin], [tagRead('metal', 2, 'smelter')], seams.read);
    assert.deepEqual(tagged(result), [[COMPANION_OUTCOMES.read, 'metal', 2, true, false]]);
    const paid = await take([idrin], [tagTake('metal', 2, 'smelter')], seams.take);
    assert.equal(paid.outcome, COMPANION_OUTCOMES.consumed);
    assert.deepEqual(idrin.items, []);
  });

  for (const [label, off] of [
    ['enableTags', { enableTags: false }],
    ['features.enableTags', { features: { enableTags: false } }],
  ]) {
    it(`answers tagNotFound on both members when ${label} is false`, async () => {
      const idrin = party('idrin');
      stack(idrin, 'i1', 'Iron Ingot', 2, ['metal']);
      const seams = onlySystem({ ...FORGE, ...off });
      const result = await read([idrin], [tagRead('metal', 1)], seams.read);
      assert.equal(result.readings[0].outcome, COMPANION_OUTCOMES.tagNotFound);
      const refused = await take([idrin], [tagTake('metal', 1)], seams.take);
      assert.equal(refused.ledger[0].outcome, COMPANION_OUTCOMES.tagNotFound);
      assert.deepEqual(idrin.writes, []);
    });
  }
});
