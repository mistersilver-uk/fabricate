/**
 * The player listing of a gathering task that consumes items (`gathering-and-harvesting` §
 * Gathering Consumed Requirements): crafting's Component Sources count toward what the gatherer
 * lacks, a row read by name says what each attempt spends, and the listing says whether any does,
 * which is when the gathering tab shows the Component Sources bar.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import { BAIT, companion, consumedWorld, holdItem } from './helpers/gatheringConsumedWorld.js';

const one = (quantity, match) => ({ options: [{ quantity, match }] });
const bait = (quantity) => ({ id: 'bait', quantity, componentId: 'comp-bait' });

const list = (world, componentSourceActors = null) =>
  world.world.engine.listForActor({
    viewer: playerViewer,
    actor: world.world.actor,
    componentSourceActors,
  });
const codesOf = (row) => row.blockedReasons.map((reason) => reason.code);

test("a companion's stack covers what the gatherer lacks, so the task is not blocked", async () => {
  const world = consumedWorld({ requirements: [one(3, BAIT)], items: [bait(1)] });
  const friend = companion();
  holdItem(friend, { id: 'friend-bait', quantity: 5, componentId: 'comp-bait' });

  const [alone] = (await list(world)).environments[0].tasks;
  const [helped] = (await list(world, [friend])).environments[0].tasks;

  assert.ok(codesOf(alone).includes('CONSUMED_BLOCKED'), 'the gatherer alone is short');
  assert.equal(codesOf(helped).includes('CONSUMED_BLOCKED'), false);
});

test('a row read by name says what each attempt spends, and the listing that one does', async () => {
  const world = consumedWorld({ requirements: [one(3, BAIT)], items: [bait(5)] });

  const listing = await list(world);

  const [row] = listing.environments[0].tasks;
  assert.equal(row.consumes, 'FABRICATE.Gathering.Consumed.Option(3,Bait)');
  assert.equal(listing.consumesItems, true);
});

test('a task that consumes nothing has no spend, and the listing says none does', async () => {
  const world = consumedWorld({ requirements: [] });

  const listing = await list(world);

  assert.ok(listing.environments[0].tasks[0].consumes === undefined, 'no spend');
  assert.equal(listing.consumesItems, false);
});

test('an opaque blind row names no spend, so the listing does not offer sources', async () => {
  const world = consumedWorld({
    requirements: [one(3, BAIT)],
    items: [bait(5)],
    selectionMode: 'blind',
  });

  const listing = await list(world);

  assert.ok(listing.environments[0].tasks[0].consumes === undefined, 'nothing named');
  assert.equal(listing.consumesItems, false);
});

test("a discovered blind task, read by name, counts the companion's stack too", async () => {
  const world = consumedWorld({
    requirements: [one(3, BAIT)],
    items: [bait(1)],
    selectionMode: 'blind',
  });
  const friend = companion();
  holdItem(friend, { id: 'friend-bait', quantity: 5, componentId: 'comp-bait' });
  const builder = world.world.engine.listingBuilder;
  builder._resolveRevealPolicy = () => ({ policy: 'onAttempt', scope: 'actor' });
  builder._listRevealedTaskIds = () => [world.task().id];

  const [alone] = (await list(world)).environments[0].discoveredTasks;
  const helped = await list(world, [friend]);

  assert.ok(codesOf(alone).includes('CONSUMED_BLOCKED'), 'the gatherer alone is short');
  const [row] = helped.environments[0].discoveredTasks;
  assert.equal(codesOf(row).includes('CONSUMED_BLOCKED'), false);
  assert.equal(helped.consumesItems, true, 'a discovered row names its spend');
});
