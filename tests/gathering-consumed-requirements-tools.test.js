/**
 * Consumed Requirements beside a task's Tools, through the real resolver, availability and matcher
 * (`gathering-and-harvesting` § Gathering Consumed Requirements, requirement 2): every item the
 * gatherer holds that a required Tool or any member of an any-one-of group matches is spared,
 * whichever one the start uses, at the listing and the start alike; a companion's copy may pay.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import {
  companion,
  consumedWorld,
  holdItem,
  withRealTools,
} from './helpers/gatheringConsumedWorld.js';

const LURE = { type: 'tags', tags: ['lure'], tagMatch: 'any' };
const library = [{ id: 'tool-rod' }, { id: 'tool-net' }, { id: 'tool-spear' }];
// A rod is required; a net or a spear will do. Each held Tool also reads as a lure.
const tools = {
  library,
  toolIds: ['tool-rod'],
  toolAlternatives: [{ id: 'catch', toolIds: ['tool-net', 'tool-spear'] }],
};
const heldTools = ['tool-rod', 'tool-net', 'tool-spear'].map((toolId) => ({
  id: toolId,
  toolId,
  tags: ['lure'],
}));

function lureWorld() {
  const world = consumedWorld({ requirements: [{ options: [{ quantity: 1, match: LURE }] }] });
  for (const spec of heldTools) holdItem(world.world.actor, spec);
  return withRealTools(world, tools);
}

const heldIds = (actor) => actor.items.map((item) => item.id);

test("the gatherer's Tools, each member of a group included, are spared at the start", async () => {
  const world = lureWorld();

  const refused = await world.start();

  assert.equal(refused.blockedReasons[0].code, 'CONSUMED_BLOCKED');
  assert.deepEqual(heldIds(world.world.actor), ['tool-rod', 'tool-net', 'tool-spear']);
  assert.equal(world.world.runManager.getActiveRuns(world.world.actor).length, 0);
});

test("a companion's copy of a Tool may pay, while the gatherer's own are spared", async () => {
  const world = lureWorld();
  const friend = companion();
  holdItem(friend, { id: 'spare-net', toolId: 'tool-net', tags: ['lure'] });

  const started = await world.start({ sources: [friend] });

  assert.equal(started.accepted, true);
  assert.deepEqual(heldIds(world.world.actor), ['tool-rod', 'tool-net', 'tool-spear']);
  assert.deepEqual(heldIds(friend), []);
});

test("the listing spares the gatherer's Tools as the start does", async () => {
  const world = lureWorld();

  const listing = await world.world.engine.listForActor({
    viewer: playerViewer,
    actor: world.world.actor,
  });

  const [row] = listing.environments[0].tasks;
  assert.ok(row.blockedReasons.some((reason) => reason.code === 'CONSUMED_BLOCKED'));
});
