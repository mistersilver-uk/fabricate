/**
 * A gathering start that consumes items (`gathering-and-harvesting` § Gathering Consumed
 * Requirements): `consume` runs first and once, the gatherer pays before any Component Source, a
 * start the sources cannot cover spends nothing, and a refusal found at apply clears the run it
 * made. Every assertion reads the stored actor flags, items and pools.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import {
  BAIT,
  companion,
  consumedWorld,
  holdItem,
  WORM,
} from './helpers/gatheringConsumedWorld.js';

const one = (quantity, match) => ({ options: [{ quantity, match }] });
const bait = (quantity) => ({ id: 'bait', quantity, componentId: 'comp-bait' });
const worm = (quantity) => ({ id: 'worm', quantity, componentId: 'comp-worm' });
const itemOf = (world, id) => world.world.actor.items.find((item) => item.id === id);

test('a start uses the items up once, as its first effect, and its run names them', async () => {
  const world = consumedWorld({ requirements: [one(2, BAIT)], items: [bait(3)] });

  const started = await world.start();

  assert.equal(started.accepted, true);
  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
  const stored = world.run(started.runId);
  assert.deepEqual(
    stored.executionJournal.effects.map((effect) => [effect.effectId, effect.phase]),
    [
      ['consume', 'applied'],
      ['economy', 'applied'],
    ]
  );
  assert.deepEqual(
    stored.economyEvidence.consumed.items.map(({ itemUuid, quantity }) => [itemUuid, quantity]),
    [['Actor.actor-blind.Item.bait', 2]]
  );
  assert.deepEqual(stored.componentSourceActorUuids, ['Actor.actor-blind']);
});

test('a start the items cannot cover spends nothing and names what is short', async () => {
  const world = consumedWorld({
    requirements: [
      {
        options: [
          { quantity: 2, match: BAIT },
          { quantity: 3, match: WORM },
        ],
      },
    ],
    items: [bait(1)],
  });

  const refused = await world.start();

  assert.equal(refused.accepted, false);
  const [reason] = refused.blockedReasons;
  assert.equal(reason.code, 'CONSUMED_BLOCKED');
  const options = ['Option(2,Bait)', 'Option(3,Worm)'].map(
    (o) => `FABRICATE.Gathering.Consumed.${o}`
  );
  const label = new Intl.ListFormat(undefined, { type: 'disjunction' }).format(options);
  assert.deepEqual(reason.data.missing, [{ groupId: 'consumed-1', have: 1, need: 2, label }]);
  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
  assert.equal(world.stamina().current, 10);
  assert.equal(world.world.runManager.getActiveRuns(world.world.actor).length, 0);
});

test('an any-one-of group uses the first option the items cover', async () => {
  const world = consumedWorld({
    requirements: [
      {
        options: [
          { quantity: 2, match: BAIT },
          { quantity: 1, match: WORM },
        ],
      },
    ],
    items: [bait(1), worm(4)],
  });

  await world.start();

  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
  assert.equal(world.quantity(itemOf(world, 'worm')), 3);
});

test('a Component Source pays only what the gatherer cannot, and the run records it', async () => {
  const world = consumedWorld({ requirements: [one(3, BAIT)], items: [bait(2)] });
  const friend = companion();
  const theirs = holdItem(friend, { id: 'friend-bait', quantity: 5, componentId: 'comp-bait' });
  const mine = itemOf(world, 'bait');

  const started = await world.start({ sources: [friend] });

  assert.equal(world.quantity(mine), 0);
  assert.equal(world.quantity(theirs), 4);
  assert.deepEqual(world.run(started.runId).componentSourceActorUuids, [
    'Actor.actor-blind',
    'Actor.companion',
  ]);
});

test('a start without a run lifecycle version is refused before anything is spent', async () => {
  const world = consumedWorld({ requirements: [one(1, BAIT)], items: [bait(1)] });

  const refused = await world.world.engine.startAttempt({
    viewer: playerViewer,
    actor: world.world.actor,
    environmentId: 'env-blind',
    taskId: 'task-silver',
  });

  assert.equal(refused.code, 'LIFECYCLE_VERSION_REQUIRED');
  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
  assert.equal(world.stamina().current, 10);
});

test('items gone when consume applies clear the run, spend nothing and refuse', async () => {
  const world = consumedWorld({ requirements: [one(2, BAIT)], items: [bait(2)] });
  const { runManager } = world.world;
  const createRun = runManager.createRun.bind(runManager);
  runManager.createRun = async (...args) => {
    const run = await createRun(...args);
    await itemOf(world, 'bait').update({ 'system.quantity': 1 });
    return run;
  };

  const refused = await world.start();

  assert.equal(refused.blockedReasons[0].code, 'CONSUMED_BLOCKED');
  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
  assert.equal(world.stamina().current, 10);
  assert.equal(runManager.getActiveRuns(world.world.actor).length, 0);
});

test('a consumption interrupted after a write leaves the run for the GM to recover', async () => {
  const world = consumedWorld({
    requirements: [one(1, BAIT), one(1, WORM)],
    items: [bait(2), worm(2)],
  });
  itemOf(world, 'worm').update = async () => {
    throw new Error('socket closed');
  };

  await assert.rejects(world.start(), { code: 'RECOVERY_REQUIRED' });

  const [stored] = world.world.runManager.getActiveRuns(world.world.actor);
  assert.equal(stored.executionJournal.status, 'recoveryRequired');
  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
  assert.equal(world.stamina().current, 10);
});

test('an essence total draws on several carriers, and an all-tags option on one item', async () => {
  const world = consumedWorld({
    requirements: [
      one(1, { type: 'essence', essenceId: 'water', amount: 3 }),
      one(1, { type: 'tags', tags: ['lure', 'fly'], tagMatch: 'all' }),
    ],
    items: [
      { id: 'kelp', quantity: 1, essences: { water: 2 } },
      { id: 'reed', quantity: 1, essences: { water: 1 } },
      { id: 'lure', quantity: 1, tags: ['lure'] },
      { id: 'fly-lure', quantity: 1, tags: ['lure', 'fly'] },
    ],
  });

  await world.start();

  const left = world.world.actor.items.map((item) => item.id);
  assert.deepEqual(left, ['lure']);
});

test('an opaque blind start records counts only, in its run and its journal', async () => {
  const world = consumedWorld({
    requirements: [one(2, BAIT)],
    items: [bait(2)],
    selectionMode: 'blind',
  });

  const started = await world.start();

  assert.equal(started.accepted, true);
  const [stored] = world.world.runManager.getActiveRuns(world.world.actor);
  assert.deepEqual(stored.economyEvidence.consumed, { count: 1 });
  assert.equal('componentSourceActorUuids' in stored, false);
  const consume = stored.executionJournal.effects.find((effect) => effect.effectId === 'consume');
  assert.deepEqual([consume.planned, consume.receipt], [{ count: 1 }, { count: 1 }]);
});

const blind = (requirements, items) =>
  consumedWorld({ requirements, items, selectionMode: 'blind' });

test('an opaque start interrupted after a write keeps a count, never an item', async () => {
  const world = blind([one(1, BAIT), one(1, WORM)], [bait(2), worm(2)]);
  itemOf(world, 'worm').update = async () => {
    throw new Error('socket closed');
  };

  await assert.rejects(world.start(), { code: 'RECOVERY_REQUIRED' });

  const [stored] = world.world.runManager.getActiveRuns(world.world.actor);
  const consume = stored.executionJournal.effects.find((effect) => effect.effectId === 'consume');
  assert.deepEqual(consume.receipt, { count: 1, uncertain: true });
  assert.equal(JSON.stringify(stored).includes('.Item.'), false, 'no stored field names an item');
  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
});

test('two groups drawing on one stack are checked against their summed take', async () => {
  const world = consumedWorld({ requirements: [one(2, BAIT), one(2, BAIT)], items: [bait(4)] });
  const { runManager } = world.world;
  const createRun = runManager.createRun.bind(runManager);
  runManager.createRun = async (...args) => {
    const run = await createRun(...args);
    await itemOf(world, 'bait').update({ 'system.quantity': 3 });
    return run;
  };

  const refused = await world.start();

  assert.equal(refused.blockedReasons[0].code, 'CONSUMED_BLOCKED');
  assert.equal(world.quantity(itemOf(world, 'bait')), 3);
  assert.equal(runManager.getActiveRuns(world.world.actor).length, 0);
});

test('an opaque refusal names nothing, at the listing or when the items run short', async () => {
  const world = blind([one(3, BAIT)], [bait(3)]);
  const { runManager } = world.world;
  const createRun = runManager.createRun.bind(runManager);
  runManager.createRun = async (...args) => {
    const run = await createRun(...args);
    await itemOf(world, 'bait').update({ 'system.quantity': 2 });
    return run;
  };

  const refused = await world.start();
  const listing = await world.world.engine.listForActor({
    viewer: playerViewer,
    actor: world.world.actor,
  });

  const [reason] = refused.blockedReasons;
  assert.equal(reason.code, 'CONSUMED_BLOCKED');
  assert.ok(reason.data === null || reason.data === undefined, 'the refusal carries no data');
  assert.match(
    reason.messageKey ?? reason.message,
    /ConsumedBlockedUnnamed$/,
    'no unfilled template'
  );
  assert.equal(
    JSON.stringify(listing).includes('Consumed.Option'),
    false,
    'the listing names none'
  );
  assert.equal(world.quantity(itemOf(world, 'bait')), 2);
});

test('a refused consumption whose run will not clear is left for the GM and still refused', async () => {
  const world = consumedWorld({ requirements: [one(2, BAIT)], items: [bait(2)] });
  const { runManager } = world.world;
  const createRun = runManager.createRun.bind(runManager);
  runManager.createRun = async (...args) => {
    const run = await createRun(...args);
    await itemOf(world, 'bait').update({ 'system.quantity': 1 });
    return run;
  };
  let clears = 0;
  runManager.clearActiveRun = async () => {
    clears += 1;
    throw new Error('socket closed');
  };

  const refused = await world.start();

  assert.equal(refused.blockedReasons[0].code, 'CONSUMED_BLOCKED');
  assert.equal(clears, 2, 'the clear is tried once more');
  const [stored] = runManager.getActiveRuns(world.world.actor);
  assert.equal(stored.executionJournal.status, 'recoveryRequired');
  assert.equal(world.quantity(itemOf(world, 'bait')), 1);
});
