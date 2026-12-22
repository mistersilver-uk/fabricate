/**
 * Recording a hidden result once a character makes it (`data-models` § Discovered Results Flag):
 * what the award records, what it never records, the reply that carries it, and the deletions
 * recipe removal and a knowledge reset make.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { deletedKey } from './helpers/forcedDeletion.js';

function setPath(object, path, value) {
  const parts = String(path).split('.');
  let cursor = object;
  for (const key of parts.slice(0, -1)) {
    if (cursor[key] == null || typeof cursor[key] !== 'object') cursor[key] = {};
    cursor = cursor[key];
  }
  const last = parts.at(-1);
  const deleted = deletedKey(last, value);
  if (deleted === null) cursor[last] = value;
  else delete cursor[deleted];
}
const getPath = (object, path) =>
  String(path ?? '')
    .split('.')
    .reduce((value, key) => value?.[key], object);

const SYSTEM_ID = 'sys-disc';
const HIDDEN = { id: 'gem', name: 'Sentinel Gem', registeredItemUuid: 'Item.gem-src' };
const PLAIN = { id: 'ore', name: 'Iron Ore', registeredItemUuid: 'Item.ore-src' };
const SYSTEM = { id: SYSTEM_ID, components: [HIDDEN, PLAIN], features: {} };
Object.assign(globalThis, {
  foundry: { utils: { randomID: () => 'rid', setProperty: setPath, getProperty: getPath } },
  ui: { notifications: { info() {}, warn() {}, error() {} } },
  game: {
    actors: [],
    fabricate: { getCraftingSystemManager: () => ({ getSystem: () => SYSTEM }) },
  },
  fromUuid: async (uuid) => {
    const component = [HIDDEN, PLAIN].find((entry) => entry.registeredItemUuid === uuid);
    if (!component) return null;
    const data = { name: component.name, type: 'loot', system: { quantity: 1 }, flags: {} };
    return { uuid, toObject: () => structuredClone(data) };
  },
});

const { CraftingEngine } = await import('../src/systems/CraftingEngine.js');
const { AwardChoiceSettler } = await import('../src/systems/awardChoiceSettle.js');
const { RecipeVisibilityService } = await import('../src/systems/RecipeVisibilityService.js');
const { createItemReceiptCollector } = await import('../src/systems/runHistoryEvidence.js');
const { versionedTransitionResult } = await import('../src/systems/versionedCommandResults.js');
const { serializedOperationResult } = await import('../src/systems/journalRunReply.js');
const discovered = await import('../src/systems/discoveredResults.js');

const FLAG = 'fabricate.discoveredResults';

/** An owned actor whose `update` applies dotted paths, forced deletions included. */
function makeActor({ flags = {}, failUpdate = false, failCreateAfter = Infinity } = {}) {
  let created = 0;
  const actor = {
    id: 'actor-1',
    uuid: 'Actor.actor-1',
    isOwner: true,
    items: [],
    updates: [],
    _flags: { fabricate: { fabricate: structuredClone(flags) } },
    getRollData: () => ({}),
    getFlag(scope, key) {
      return getPath(this._flags[scope], key);
    },
    async update(changes) {
      if (failUpdate) throw new Error('refused');
      this.updates.push(changes);
      for (const [path, value] of Object.entries(changes)) setPath(actor, path, value);
      return this;
    },
    async createEmbeddedDocuments(_type, dataArray) {
      if (created >= failCreateAfter) throw new Error('create failed');
      return dataArray.map((data) => {
        created += 1;
        return {
          ...structuredClone(data),
          parent: actor,
          uuid: `${actor.uuid}.Item.made-${created}`,
        };
      });
    },
  };
  Object.defineProperty(actor, 'flags', {
    get: () => actor._flags,
  });
  return actor;
}

const hiddenRow = (id = 'r-gem', extra = {}) => ({
  id,
  componentId: HIDDEN.id,
  quantity: 1,
  disclosure: { hidden: true, hiddenName: 'Odd stone' },
  ...extra,
});
const plainRow = (id = 'r-ore') => ({ id, componentId: PLAIN.id, quantity: 1 });
const RECIPE = { id: 'recipe-1', craftingSystemId: SYSTEM_ID, transferEffects: false };
const engine = () => new CraftingEngine({ canCraft: () => ({ canCraft: false }) }, null, null);
const award = (actor, results) =>
  engine()._createResultItems(
    actor,
    RECIPE,
    { resultGroups: [{ id: 'g', results }] },
    null,
    [],
    []
  );
const entriesOf = (actor) => actor.getFlag('fabricate', FLAG) ?? {};

test('making a hidden result records it for that character, recipe and component alone', async () => {
  const actor = makeActor();
  const { items } = await award(actor, [hiddenRow(), plainRow()]);

  assert.deepEqual(Object.keys(entriesOf(actor)), [RECIPE.id]);
  assert.deepEqual(Object.keys(entriesOf(actor)[RECIPE.id]), [HIDDEN.id], 'the plain row is not');
  assert.equal(typeof entriesOf(actor)[RECIPE.id][HIDDEN.id].discoveredAt, 'number');
  assert.equal(actor.updates.length, 1, 'one update writes the new leaves');
  assert.deepEqual(items.discoveries, [
    { resultId: 'r-gem', componentId: HIDDEN.id, hiddenName: hiddenRow().disclosure.hiddenName },
  ]);
});

test('an award that makes nothing hidden, or a zero amount, records nothing', async () => {
  const plain = makeActor();
  await award(plain, [plainRow()]);
  assert.equal(plain.updates.length, 0, 'no hidden result');

  const none = makeActor();
  const { items } = await award(none, []);
  assert.deepEqual(items.discoveries, [], 'an award of nothing');

  const zero = makeActor();
  await award(zero, [hiddenRow('r-gem', { quantity: 0 })]);
  assert.equal(zero.updates.length, 0, 'a zero amount creates nothing and records nothing');
});

test('a component already recorded under the recipe is not written again', async () => {
  const actor = makeActor({
    flags: { discoveredResults: { [RECIPE.id]: { gem: { discoveredAt: 1 } } } },
  });
  const { items } = await award(actor, [hiddenRow()]);
  assert.equal(actor.updates.length, 0);
  assert.deepEqual(items.discoveries, []);
});

test('a partly failed award still records what it created', async () => {
  const actor = makeActor({ failCreateAfter: 1 });
  await assert.rejects(() =>
    award(actor, [hiddenRow(), hiddenRow('r-gem-2', { componentId: PLAIN.id })])
  );
  assert.deepEqual(Object.keys(entriesOf(actor)[RECIPE.id]), [HIDDEN.id]);
});

test('a failed write is logged and leaves the award succeeded', async () => {
  const actor = makeActor({ failUpdate: true });
  const errors = [];
  const original = console.error;
  console.error = (...args) => {
    errors.push(args);
  };
  try {
    const { items } = await award(actor, [hiddenRow()]);
    assert.equal(items.historyReceipts.length, 1, 'the item was still awarded');
    assert.deepEqual(items.discoveries, []);
    assert.equal(errors.length, 1);
  } finally {
    console.error = original;
  }
});

test('a component id that is not a writable flag segment stays unrecorded', async () => {
  const actor = makeActor();
  const answer = await discovered.recordDiscoveredResults(actor, RECIPE, [
    { result: hiddenRow('r', { componentId: 'has.dot' }), componentId: 'has.dot', quantity: 1 },
    { result: hiddenRow('p', { componentId: '__proto__' }), componentId: '__proto__', quantity: 1 },
  ]);
  assert.deepEqual(answer, []);
  assert.equal(actor.updates.length, 0);
});

test('a settled pick records from the snapshot it was owed under, whatever the live recipe says', async () => {
  const actor = makeActor();
  const settler = new AwardChoiceSettler({
    seams: {},
    awardComponent: async (target, row, _recipe, { receiptCollector }) => {
      const item = { uuid: `${target.uuid}.Item.pick`, parent: target, name: 'x', img: '' };
      receiptCollector.record(item, 1, { componentId: row.componentId });
      return item;
    },
  });
  const liveRecipe = { id: RECIPE.id, results: [plainRow('r-gem')] };
  const items = await settler._awardPicks(
    { rows: [hiddenRow()], plan: [] },
    { actor, recipe: liveRecipe, run: { id: 'run', steps: [] }, stepIndex: 0 }
  );
  assert.deepEqual(Object.keys(entriesOf(actor)[RECIPE.id]), [HIDDEN.id]);
  assert.equal(items.discoveries.length, 1);
});

test('the tracker attributes each receipt to the award call that left it', async () => {
  const collector = createItemReceiptCollector();
  const tracker = discovered.createDiscoveryTracker(collector);
  const item = (n) => ({ uuid: `Actor.a.Item.${n}`, parent: { uuid: 'Actor.a' } });
  tracker.begin(plainRow());
  collector.record(item(1), 2, { componentId: PLAIN.id });
  tracker.begin(hiddenRow());
  collector.record(item(2), 1, { componentId: HIDDEN.id });
  const actor = makeActor();
  const answer = await tracker.record(actor, RECIPE);
  assert.deepEqual(
    answer.map((entry) => entry.resultId),
    ['r-gem']
  );
});

test('both reply whitelists carry discoveries, and a legacy reply lifts them from its Items', () => {
  const discoveries = [{ resultId: 'r', componentId: 'c', hiddenName: '' }];
  const run = { id: 'run', status: 'succeeded', runRevision: 2, currentStepIndex: null };
  const transition = versionedTransitionResult(run, { success: true, discoveries });
  assert.deepEqual(transition.discoveries, discoveries);
  assert.ok(
    !('discoveries' in versionedTransitionResult(run, { success: true })),
    'absent when none'
  );

  assert.deepEqual(serializedOperationResult(transition).discoveries, discoveries);
  assert.ok(!('discoveries' in serializedOperationResult(transition, { secret: true })));

  const results = [];
  Object.defineProperty(results, 'discoveries', { value: discoveries });
  assert.deepEqual(
    discovered.withCraftDiscoveries({ success: true, results }).discoveries,
    discoveries
  );
  assert.deepEqual(
    discovered.discoveryRecords([
      { resultId: 'r' },
      { resultId: 'r', componentId: 'c', hiddenName: 7 },
    ]),
    [{ resultId: 'r', componentId: 'c', hiddenName: '' }]
  );
});

function serviceFor(recipes) {
  return new RecipeVisibilityService(
    { getRecipes: () => recipes, getRecipe: (id) => recipes.find((r) => r.id === id) ?? null },
    { getSystem: () => SYSTEM }
  );
}

test('recipe deletion and the startup prune drop the recipe entry, learned entry or not', async () => {
  const actor = makeActor({
    flags: {
      discoveredResults: { gone: { gem: { discoveredAt: 1 } }, kept: { gem: { discoveredAt: 1 } } },
    },
  });
  globalThis.game.actors = [actor];
  try {
    await serviceFor([]).cleanupLearnedRecipes(new Set(['kept']));
    assert.deepEqual(Object.keys(entriesOf(actor)), ['kept']);
    await serviceFor([]).forgetDeletedRecipes(['kept']);
    assert.deepEqual(Object.keys(entriesOf(actor)), []);
  } finally {
    globalThis.game.actors = [];
  }
});

test('a reset clears the scoped recipes discoveries and a per-recipe erase leaves them', async () => {
  const recipes = [
    { id: 'mine', craftingSystemId: SYSTEM_ID },
    { id: 'other', craftingSystemId: 'elsewhere' },
  ];
  const flags = {
    learnedRecipes: { mine: { learnedAt: 1 } },
    discoveredResults: { mine: { gem: { discoveredAt: 1 } }, other: { gem: { discoveredAt: 1 } } },
  };
  const erased = makeActor({ flags });
  await serviceFor(recipes).forgetLearnedRecipes(erased, ['mine'], { clearDiscovery: false });
  assert.deepEqual(new Set(Object.keys(entriesOf(erased))), new Set(['mine', 'other']));

  const scoped = makeActor({ flags });
  await serviceFor(recipes).forgetSystemLearnedRecipes(scoped, SYSTEM_ID, {
    freeLearnBudget: false,
  });
  assert.deepEqual(Object.keys(entriesOf(scoped)), ['other']);

  const all = makeActor({ flags: { discoveredResults: flags.discoveredResults } });
  const answer = await serviceFor(recipes).forgetAllLearnedRecipes(all, { freeLearnBudget: false });
  assert.deepEqual(entriesOf(all), {});
  assert.equal(answer.count, 0, 'the count stays the learned entries cleared');
});
