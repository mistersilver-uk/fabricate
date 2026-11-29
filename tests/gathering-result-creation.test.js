/**
 * Issue 780: a GATHERED AWARD item must carry the durable per-system component identity
 * (`flags.fabricate.roles[systemId].componentId`) of the awarded component at creation, so a
 * gathered part resolves to its OWN component through the identity tier once #601 removes the
 * name-fallback match tier — instead of degrading to name-only when the awarding component has no
 * registered source item.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

function getProperty(object, path) {
  if (!object || !path) return undefined;
  return String(path)
    .split('.')
    .reduce((value, key) => (value == null ? undefined : value[key]), object);
}
function setProperty(object, path, value) {
  const parts = String(path).split('.');
  let cur = object;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

globalThis.foundry = {
  utils: { getProperty, setProperty, deepClone: (v) => JSON.parse(JSON.stringify(v)) },
};

const { createGatheringResultCreator } = await import('../src/gatheringResultCreation.js');
const { seededRollClass, withRoll } = await import('./helpers/seededRoll.js');
const { itemReceipt } = await import('../src/systems/runHistoryEvidence.js');

const SYSTEM_ID = 'sys-780';

// A component whose display item is a REGISTERED source Item — the case where a
// mis-implementation could stamp `source.id` (a Foundry Item id) instead of the component id.
const REGISTERED_COMPONENT = {
  id: 'comp-registered',
  name: 'Raw Hide',
  registeredItemUuid: 'Item.raw-hide-src',
  originItemUuid: null,
  aliasItemUuids: [],
};
// A component with NO registered source item — the degenerate case #601 would break.
const SOURCELESS_COMPONENT = {
  id: 'comp-sourceless',
  name: 'Wild Berries',
  registeredItemUuid: null,
  originItemUuid: null,
  aliasItemUuids: [],
};
const COMPONENTS = [REGISTERED_COMPONENT, SOURCELESS_COMPONENT];

// The registered source Item resolved from REGISTERED_COMPONENT.registeredItemUuid. Its
// `id` differs from the component id so a `source.id` mis-stamp is observable.
const REGISTERED_SOURCE_ITEM = {
  uuid: 'Item.raw-hide-src',
  id: 'foundry-item-id-999',
  // A live source Item exposes getFlag; the gathering stack-guard resolves the source's
  // own component identity through it (its uuid matches the component's registeredItemUuid).
  getFlag: () => undefined,
  toObject: () => ({
    name: 'Raw Hide',
    type: 'loot',
    img: 'icons/svg/item-bag.svg',
    system: { quantity: 1 },
    flags: {},
  }),
};

function managerWith(system) {
  return { getSystem: (id) => (id === system.id ? system : null) };
}

function capturingActor(items = []) {
  const captured = [];
  return {
    captured,
    uuid: 'Actor.a',
    items,
    calls: [],
    async createEmbeddedDocuments(_type, dataArray, options) {
      this.calls.push({ call: 'create', count: dataArray.length, options });
      captured.push(...dataArray);
      return dataArray.map((data, i) => ({ ...data, id: data._id, _source: structuredClone(data), parent: this, uuid: `Actor.a.Item.new-${i}` }));
    },
    async updateEmbeddedDocuments(_type, updates) {
      this.calls.push({ call: 'update', count: updates.length });
      return Promise.all(updates.map(({ _id, ...patch }) => items.find((item) => item.id === _id)?.update(patch)));
    },
  };
}

test('780: a registered-source award stamps the AUTHORED component id (not source.id), keeps flags.core.sourceId', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = (uuid) =>
    uuid === REGISTERED_COMPONENT.registeredItemUuid ? REGISTERED_SOURCE_ITEM : null;

  const actor = capturingActor();
  const resultGroups = [{ results: [{ componentId: REGISTERED_COMPONENT.id, quantity: 2, resultRowId: 'registered-row' }] }];
  const [receipt] = await createGatheringResultCreator(managerWith(system)).create({ actor, system, resultGroups });
  assert.equal(receipt.sourceItemUuid, REGISTERED_SOURCE_ITEM.uuid);
  assert.notEqual(receipt.itemUuid, receipt.sourceItemUuid);
  assert.equal(receipt.resultRowId, 'registered-row');

  assert.equal(actor.captured.length, 1, 'exactly one award item is created');
  const itemData = actor.captured[0];
  assert.equal(
    itemData.flags?.fabricate?.fabricate?.roles?.[SYSTEM_ID]?.componentId,
    REGISTERED_COMPONENT.id,
    'the award carries the AUTHORED component id in roles[systemId].componentId'
  );
  assert.notEqual(
    itemData.flags?.fabricate?.fabricate?.roles?.[SYSTEM_ID]?.componentId,
    REGISTERED_SOURCE_ITEM.id,
    'the stamp is NEVER the registered source Item id'
  );
  assert.equal(
    itemData.flags?.core?.sourceId,
    REGISTERED_SOURCE_ITEM.uuid,
    'the existing flags.core.sourceId write is preserved'
  );
});

test('780: an award for a component with NO registered source still stamps its component identity', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;

  const actor = capturingActor();
  // systemItemId (not componentId) authored the result — the id is derived from either.
  const resultGroups = [{ results: [{ systemItemId: SOURCELESS_COMPONENT.id, quantity: 1 }] }];
  await createGatheringResultCreator(managerWith(system)).create({ actor, system, resultGroups });

  assert.equal(actor.captured.length, 1);
  assert.equal(
    actor.captured[0].flags?.fabricate?.fabricate?.roles?.[SYSTEM_ID]?.componentId,
    SOURCELESS_COMPONENT.id,
    'a no-registered-source award still resolves by identity — exactly the #601 gap this closes'
  );
});

test('780: an itemUuid-resolved result carrying a STRAY componentId stamps NO roles leaf', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  const FREEFORM = {
    uuid: 'Item.freeform',
    id: 'freeform-id',
    toObject: () => ({ name: 'Freeform Loot', type: 'loot', system: { quantity: 1 }, flags: {} }),
  };
  globalThis.fromUuidSync = (uuid) => (uuid === 'Item.freeform' ? FREEFORM : null);

  const actor = capturingActor();
  // resolveGatheringResultSource returns the itemUuid source BEFORE component resolution,
  // so the stray componentId names no managed component and must NOT be stamped.
  const resultGroups = [
    { results: [{ itemUuid: 'Item.freeform', componentId: REGISTERED_COMPONENT.id, quantity: 1 }] },
  ];
  await createGatheringResultCreator(managerWith(system)).create({ actor, system, resultGroups });

  assert.equal(actor.captured.length, 1, 'the itemUuid award is still created');
  assert.equal(
    actor.captured[0].flags?.fabricate?.fabricate?.roles,
    undefined,
    'an itemUuid-resolved result stamps NO roles leaf, stray componentId notwithstanding'
  );
});

test('780: a dotted systemId leaves the gathered award unstamped', async () => {
  const dottedSystemId = 'sys.with.dots';
  const system = { id: dottedSystemId, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;

  const actor = capturingActor();
  const resultGroups = [{ results: [{ componentId: SOURCELESS_COMPONENT.id, quantity: 1 }] }];
  await createGatheringResultCreator(managerWith(system)).create({ actor, system, resultGroups });

  assert.equal(actor.captured.length, 1);
  assert.equal(
    actor.captured[0].flags?.fabricate?.fabricate?.roles,
    undefined,
    'a dotted system id can never be a roles map key, so nothing is stamped'
  );
});

test('780: the stack/existing.update branch stamps NO roles leaf (create-only)', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = (uuid) =>
    uuid === REGISTERED_COMPONENT.registeredItemUuid ? REGISTERED_SOURCE_ITEM : null;

  // An owned stackable item that resolves to the SAME registered component via its
  // duplicate-source ref, so findStackableMatch folds the award onto it.
  let updatePayload = null;
  const existing = {
    id: 'owned',
    uuid: 'Item.owned',
    _stats: { duplicateSource: REGISTERED_SOURCE_ITEM.uuid },
    system: { quantity: 3 },
    update: async (payload) => {
      updatePayload = payload;
      existing.system.quantity = payload['system.quantity'];
      return existing;
    },
  };
  const actor = capturingActor([existing]);
  const resultGroups = [{ results: [{ componentId: REGISTERED_COMPONENT.id, quantity: 2 }] }];
  await createGatheringResultCreator(managerWith(system)).create({ actor, system, resultGroups });

  assert.equal(actor.captured.length, 0, 'no new document is created — the award stacked');
  assert.deepEqual(
    updatePayload,
    { 'system.quantity': 5 },
    'the existing item receives ONLY a quantity update — no roles leaf'
  );
  assert.equal(existing.flags, undefined, 'the stacked item is never stamped with a roles map');
});

test('the real gathering creator retains per-row and per-run deltas on one reused stack', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = (uuid) => uuid === REGISTERED_SOURCE_ITEM.uuid ? REGISTERED_SOURCE_ITEM : null;
  const existing = { id: 'stack', uuid: 'Actor.a.Item.stack', name: 'Owned Hide', _stats: { duplicateSource: REGISTERED_SOURCE_ITEM.uuid },
    system: { quantity: 999 }, _source: { system: { quantity: 5 } },
    async update(payload) { this._source.system.quantity = payload['system.quantity']; return this; },
  };
  const actor = capturingActor([existing]);
  existing.parent = actor;
  const creator = createGatheringResultCreator(managerWith(system));
  const resultGroups = [{ results: [2, 3].map((quantity, index) => ({ componentId: REGISTERED_COMPONENT.id, quantity, resultRowId: `row-${index}` })) }];
  const first = await creator.create({ actor, system, resultGroups });
  const second = await creator.create({ actor, system, resultGroups });
  assert.deepEqual(first.map((entry) => entry.quantity), [2, 3]);
  assert.deepEqual(second.map((entry) => entry.quantity), [2, 3]);
  assert.equal(existing._source.system.quantity, 15);
  assert.equal(existing.system.quantity, 999, 'prepared data does not determine the delta');
  assert.equal(actor.captured.length, 0);
});

for (const result of [[], undefined, [{ uuid: 'Actor.other.Item.wrong', quantity: 1 }]]) {
  test(`the gathering creator refuses an unacknowledged create shape ${JSON.stringify(result)}`, async () => {
    const actor = capturingActor();
    actor.createEmbeddedDocuments = async () => result;
    const system = { id: SYSTEM_ID, components: COMPONENTS };
    globalThis.fromUuidSync = () => null;
    await assert.rejects(createGatheringResultCreator(managerWith(system)).create({ actor, system,
      resultGroups: [{ results: [{ componentId: SOURCELESS_COMPONENT.id, quantity: 1 }] }],
    }), (error) => error.code === 'HISTORY_EFFECT_UNCERTAIN' && error.receipts.length === 0);
  });
}

// The award seam must never drop a result in silence. A gathering attempt that reports success and
// then quietly awards nothing is indistinguishable from a broken module: the node and stamina are
// already spent and nobody is told why.

test('an itemUuid that fails to resolve FALLS BACK to the row component instead of vanishing', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  // The uuid resolves to nothing — a deleted item, or one this client cannot see.
  globalThis.fromUuidSync = () => null;

  const actor = capturingActor();
  const resultGroups = [
    { results: [{ itemUuid: 'Item.gone', componentId: SOURCELESS_COMPONENT.id, quantity: 2 }] },
  ];
  const created = await createGatheringResultCreator(managerWith(system)).create({
    actor,
    system,
    resultGroups,
  });

  assert.equal(actor.captured.length, 1, 'the award is still created via the component fallback');
  assert.equal(actor.captured[0].name, SOURCELESS_COMPONENT.name, 'it is the component award');
  assert.equal(created.length, 1, 'and it is reported back to the caller');
});

test('a uuid-fallback award STAMPS identity — it really is that managed component', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;

  const actor = capturingActor();
  const resultGroups = [
    { results: [{ itemUuid: 'Item.gone', componentId: SOURCELESS_COMPONENT.id, quantity: 1 }] },
  ];
  await createGatheringResultCreator(managerWith(system)).create({ actor, system, resultGroups });

  // The old gate read `!result.itemUuid` off the ROW, so a row that fell back to its
  // component would have skipped the stamp. The gate is now how the award RESOLVED.
  assert.equal(
    actor.captured[0].flags?.fabricate?.fabricate?.roles?.[SYSTEM_ID]?.componentId,
    SOURCELESS_COMPONENT.id,
    'a component-resolved award stamps its identity even when the row also named a uuid'
  );
});

test('plan reports an unresolvable result as a DIAGNOSTIC, not a short list', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;

  const planned = await createGatheringResultCreator(managerWith(system)).plan({
    actor: capturingActor(),
    system,
    resultGroups: [{ results: [{ itemUuid: 'Item.gone', quantity: 1 }] }],
  });

  assert.ok(Array.isArray(planned?.diagnostics), 'plan returns diagnostics');
  assert.equal(planned.diagnostics.length, 1);
  assert.equal(planned.diagnostics[0].code, 'RESULT_SOURCE_UNRESOLVED');
  assert.ok(
    planned.diagnostics[0].message.includes('Item.gone'),
    'the diagnostic names the unresolved reference'
  );
});

test('create REFUSES a partial award when a result cannot be resolved', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = (uuid) =>
    uuid === REGISTERED_COMPONENT.registeredItemUuid ? REGISTERED_SOURCE_ITEM : null;

  const actor = capturingActor();
  const resultGroups = [
    {
      results: [
        { componentId: REGISTERED_COMPONENT.id, quantity: 1 },
        { itemUuid: 'Item.gone', quantity: 1 },
      ],
    },
  ];

  await assert.rejects(
    () => createGatheringResultCreator(managerWith(system)).create({ actor, system, resultGroups }),
    (error) => error.code === 'RESULT_SOURCE_UNRESOLVED',
    'the whole award is refused'
  );
  assert.equal(
    actor.captured.length,
    0,
    'NOTHING is created — a half-granted gather is worse than a loud refusal'
  );
});

test('a planned component award carries componentId so it survives to the card and journal', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;

  const planned = await createGatheringResultCreator(managerWith(system)).plan({
    actor: capturingActor(),
    system,
    resultGroups: [{ results: [{ componentId: SOURCELESS_COMPONENT.id, quantity: 3 }] }],
  });

  assert.equal(planned.length, 1, 'the planned award is not discarded');
  // A component award has NO uuid before its document exists. Identity by uuid alone is
  // what emptied the chat card and run journal for exactly this shape of award.
  assert.equal(planned[0].itemUuid, null, 'no uuid yet — the document does not exist');
  assert.equal(planned[0].componentId, SOURCELESS_COMPONENT.id, 'componentId is the identity');
  assert.equal(planned[0].quantity, 3);
});

test('1645: a gathering attempt rolls each amount once across plan() and create()', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;
  const { Roll, calls } = seededRollClass({ totals: { '1d4+2': 5, '1d6': 2 } });
  await withRoll(Roll, async () => {
    const actor = capturingActor();
    const resultGroups = [
      {
        results: [
          { id: 'ore-row', componentId: SOURCELESS_COMPONENT.id, quantity: 1, quantityFormula: '1d4+2' },
          { id: 'clay-row', componentId: SOURCELESS_COMPONENT.id, quantity: 9, quantityFormula: '1d6' },
        ],
      },
    ];
    const creator = createGatheringResultCreator(managerWith(system));
    const planned = await creator.plan({ actor, system, resultGroups });
    const created = await creator.create({ actor, system, resultGroups });

    assert.deepEqual(
      calls.map((call) => call.formula),
      ['1d4+2', '1d6'],
      'ONE roll per result across both passes — create() consumes the plan'
    );
    assert.deepEqual(planned.map((ref) => ref.quantity), [5, 2], 'the plan states the roll');
    assert.deepEqual(planned[0].rolled, { formula: '1d4+2', total: 5 });
    assert.deepEqual(created.map((receipt) => receipt.quantity), [5, 2], 'and the award matches');
    assert.deepEqual(created[0].rolled, { formula: '1d4+2', total: 5 }, 'the receipt carries it too');
  });
});

test('1645: a structurally equal clone of the planned row consumes the plan, never a second roll', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;
  const { Roll, calls } = seededRollClass({ totals: { '1d4+2': 5 } });
  await withRoll(Roll, async () => {
    const row = () => ({
      id: 'ore-row',
      resultRowId: 'group:ore-row:0',
      componentId: SOURCELESS_COMPONENT.id,
      quantity: 1,
      quantityFormula: '1d4+2',
    });
    const creator = createGatheringResultCreator(managerWith(system));
    // The run reloads between plan and award, so the awarded row is an equal COPY of the planned one.
    const planned = await creator.plan({ actor: capturingActor(), system, resultGroups: [{ results: [row()] }] });
    const created = await creator.create({ actor: capturingActor(), system, resultGroups: [{ results: [row()] }] });

    assert.equal(calls.length, 1, 'ONE roll for one authored row');
    assert.equal(planned[0].quantity, 5);
    assert.equal(created[0].quantity, 5, 'the awarded stack is the planned integer');
  });
});

test('1645: a gathered amount that rolls to zero creates no item', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;
  const { Roll } = seededRollClass({ totals: { '1d4-8': -3 } });
  await withRoll(Roll, async () => {
    const actor = capturingActor();
    const created = await createGatheringResultCreator(managerWith(system)).create({
      actor,
      system,
      resultGroups: [
        { results: [{ componentId: SOURCELESS_COMPONENT.id, quantity: 4, quantityFormula: '1d4-8' }] },
      ],
    });
    assert.equal(actor.captured.length, 0, 'nothing is created for an empty award');
    assert.equal(created.length, 0, 'and no receipt claims one was');
  });
});

test('1645: a planned roll survives the run-item normalizer that rebuilds every entry', async () => {
  const system = { id: SYSTEM_ID, components: COMPONENTS };
  globalThis.fromUuidSync = () => null;
  const { Roll } = seededRollClass({ totals: { '1d4+2': 5 } });
  await withRoll(Roll, async () => {
    const [planned] = await createGatheringResultCreator(managerWith(system)).plan({
      actor: capturingActor(),
      system,
      resultGroups: [
        {
          results: [
            { componentId: SOURCELESS_COMPONENT.id, quantity: 1, quantityFormula: '1d4+2' },
          ],
        },
      ],
    });
    // `normalizeRunItems` rebuilds each entry through `itemReceipt`, which carries only the keys it
    // names — so the journal sees the roll only because the receipt shape carries it (issue 1645).
    assert.deepEqual(itemReceipt(planned).rolled, { formula: '1d4+2', total: 5 });
  });
});

// Batched awards (issue 3072): every amount and target is resolved before the first write, then new
// items go out in one create call and existing stacks in one update call.

const GEAR_COMPONENT = {
  id: 'comp-gear',
  name: 'Sword',
  registeredItemUuid: 'Item.sword-src',
  originItemUuid: null,
  aliasItemUuids: [],
};
const GEAR_SOURCE_ITEM = {
  uuid: 'Item.sword-src',
  id: 'sword-src',
  getFlag: () => undefined,
  // No stack quantity at all: unique gear, which never folds.
  toObject: () => ({ name: 'Sword', type: 'weapon', img: 'icons/svg/sword.svg', system: {}, flags: {} }),
};

function batchSystem() {
  return { id: SYSTEM_ID, components: [...COMPONENTS, GEAR_COMPONENT] };
}

function sourcesResolve() {
  // ratchet-exempt(lint): every test in this file installs its `fromUuidSync` double on the global
  globalThis.fromUuidSync = (uuid) =>
    ({ [REGISTERED_SOURCE_ITEM.uuid]: REGISTERED_SOURCE_ITEM, [GEAR_SOURCE_ITEM.uuid]: GEAR_SOURCE_ITEM })[uuid] ?? null;
}

function ownedStack(actorRef, quantity = 5) {
  return {
    id: 'stack',
    parent: actorRef,
    uuid: 'Actor.a.Item.stack',
    name: 'Owned Hide',
    _stats: { duplicateSource: REGISTERED_SOURCE_ITEM.uuid },
    system: { quantity },
    _source: { system: { quantity } },
    async update(payload) {
      this._source.system.quantity = payload['system.quantity'];
      this.system.quantity = payload['system.quantity'];
      return this;
    },
  };
}

const row = (componentId, quantity, resultRowId) => ({ componentId, quantity, resultRowId });
const create = (actor, system, results) =>
  createGatheringResultCreator(managerWith(system)).create({
    actor,
    system,
    resultGroups: [{ results }],
  });

test('two new items and one existing stack cost one create call and one update call', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();
  const stack = ownedStack(actor);
  actor.items.push(stack);

  const receipts = await create(actor, system, [
    row(SOURCELESS_COMPONENT.id, 1, 'berries-a'),
    row(REGISTERED_COMPONENT.id, 2, 'hide'),
    row(SOURCELESS_COMPONENT.id, 3, 'berries-b'),
  ]);

  assert.deepEqual(actor.calls.map((call) => [call.call, call.count]), [['create', 2], ['update', 1]]);
  assert.equal(actor.calls[0].options.keepId, true);
  assert.equal(stack._source.system.quantity, 7);
  assert.deepEqual(
    Object.fromEntries(receipts.map((entry) => [entry.resultRowId, entry.quantity])),
    { 'berries-a': 1, 'berries-b': 3, hide: 2 }
  );
  assert.equal(new Set(actor.captured.map((data) => data._id)).size, 2, 'each new item has its own _id');
});

test('two awards that findStackableMatch would stack fold onto one new item, one receipt each', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();

  const receipts = await create(actor, system, [
    row(REGISTERED_COMPONENT.id, 2, 'row-0'),
    row(REGISTERED_COMPONENT.id, 3, 'row-1'),
  ]);

  assert.equal(actor.captured.length, 1, 'one document is created for both awards');
  assert.equal(actor.captured[0].system.quantity, 5);
  assert.deepEqual(receipts.map((entry) => [entry.resultRowId, entry.quantity]), [
    ['row-0', 2],
    ['row-1', 3],
  ]);
  assert.equal(new Set(receipts.map((entry) => entry.itemUuid)).size, 1);
});

test('two awards onto one existing stack are one update at the total, one receipt each', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();
  const stack = ownedStack(actor, 5);
  actor.items.push(stack);

  const receipts = await create(actor, system, [
    row(REGISTERED_COMPONENT.id, 2, 'row-0'),
    row(REGISTERED_COMPONENT.id, 3, 'row-1'),
  ]);

  assert.deepEqual(actor.calls.map((call) => [call.call, call.count]), [['update', 1]]);
  assert.equal(stack._source.system.quantity, 10);
  assert.deepEqual(receipts.map((entry) => entry.quantity), [2, 3]);
});

test('gear without a stack quantity is never folded: one item per award', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();

  const receipts = await create(actor, system, [
    { componentId: GEAR_COMPONENT.id, resultRowId: 'gear-0' },
    { componentId: GEAR_COMPONENT.id, resultRowId: 'gear-1' },
  ]);

  assert.deepEqual(actor.calls.map((call) => [call.call, call.count]), [['create', 2]]);
  assert.equal(receipts.length, 2);
  assert.notEqual(receipts[0].itemUuid, receipts[1].itemUuid);
});

test('a hook vetoing one create in a batch records only what was acknowledged, then throws uncertain', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();
  const createDocuments = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (...args) => (await createDocuments(...args)).slice(1);

  await assert.rejects(
    create(actor, system, [
      row(SOURCELESS_COMPONENT.id, 1, 'berries-a'),
      row(SOURCELESS_COMPONENT.id, 3, 'berries-b'),
    ]),
    (error) =>
      error.code === 'HISTORY_EFFECT_UNCERTAIN' &&
      error.receipts.map((entry) => entry.resultRowId).join(',') === 'berries-b'
  );
});

test('a rejected batch records no receipt and throws uncertain', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();
  actor.createEmbeddedDocuments = async () => {
    throw new Error('create rejected');
  };

  await assert.rejects(
    create(actor, system, [row(SOURCELESS_COMPONENT.id, 1, 'berries-a')]),
    (error) => error.code === 'HISTORY_EFFECT_UNCERTAIN' && error.receipts.length === 0
  );
});

test('a stack-quantity path refusal is definite and dispatches nothing, not even the creates', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();
  const stack = ownedStack(actor, 5);
  // The prepared document holds an object where the configured path points.
  stack.system.quantity = { value: 5 };
  actor.items.push(stack);

  await assert.rejects(
    create(actor, system, [
      row(SOURCELESS_COMPONENT.id, 1, 'berries-a'),
      row(REGISTERED_COMPONENT.id, 2, 'hide'),
    ]),
    (error) => error.code === 'STACK_QUANTITY_PATH_REFUSED' && !error.receipts
  );
  assert.deepEqual(actor.calls, [], 'no create and no update was dispatched');
});

test('a folded create that lands short records one receipt at the observed delta, then throws uncertain', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();
  const createDocuments = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (...args) =>
    (await createDocuments(...args)).map((item) => {
      item.system = { ...item.system, quantity: 4 };
      item._source.system.quantity = 4;
      return item;
    });

  await assert.rejects(
    create(actor, system, [row(REGISTERED_COMPONENT.id, 2, 'row-0'), row(REGISTERED_COMPONENT.id, 3, 'row-1')]),
    (error) =>
      error.code === 'HISTORY_EFFECT_UNCERTAIN' &&
      error.receipts.map((entry) => `${entry.resultRowId}:${entry.quantity}`).join(',') === 'row-0:4'
  );
});

test('two components resolving to one source item never fold onto one new item', async () => {
  // A second component that names REGISTERED_COMPONENT's source item as an alias, its own
  // registered source unresolvable, so its award is the component itself.
  const twin = {
    ...REGISTERED_COMPONENT,
    id: 'comp-twin',
    name: 'Twin Hide',
    registeredItemUuid: 'Item.twin-missing',
    aliasItemUuids: [REGISTERED_SOURCE_ITEM.uuid],
  };
  const system = { ...batchSystem(), components: [...batchSystem().components, twin] };
  sourcesResolve();
  const actor = capturingActor();

  const receipts = await create(actor, system, [row(REGISTERED_COMPONENT.id, 3, 'hide'), row(twin.id, 2, 'twin')]);

  assert.deepEqual(actor.calls.map((call) => [call.call, call.count]), [['create', 2]]);
  assert.notEqual(receipts[0].itemUuid, receipts[1].itemUuid);
});

test('a vetoed stack update records no receipt and throws uncertain', async () => {
  const system = batchSystem();
  sourcesResolve();
  const actor = capturingActor();
  const stack = ownedStack(actor, 5);
  actor.items.push(stack);
  actor.updateEmbeddedDocuments = async () => [];

  await assert.rejects(
    create(actor, system, [row(REGISTERED_COMPONENT.id, 2, 'hide')]),
    (error) =>
      error.code === 'HISTORY_EFFECT_UNCERTAIN' &&
      /did not acknowledge/.test(error.cause?.message) &&
      error.receipts.length === 0
  );
  assert.equal(stack._source.system.quantity, 5);
});
