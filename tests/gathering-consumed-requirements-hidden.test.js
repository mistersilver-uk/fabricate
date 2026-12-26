/**
 * Who pays in a hidden place (`gathering-and-harvesting` § Gathering Consumed Requirements): a
 * blind task its player cannot read by name is paid for by the gatherer's own items alone, in the
 * listing, the blind draw and the start, which refuse with the reason that names nothing and
 * record no source; a discovered task, read by name, still takes a companion's items.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';

import { BLIND_ENVIRONMENT_ID, BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import { BAIT, companion, consumedWorld, holdItem } from './helpers/gatheringConsumedWorld.js';

const one = (quantity, match) => ({ options: [{ quantity, match }] });

/** A blind place whose one task consumes 3 Bait, which only a companion holds. */
function hiddenWorld() {
  const world = consumedWorld({ requirements: [one(3, BAIT)], selectionMode: 'blind' });
  const friend = companion();
  const theirs = holdItem(friend, { id: 'friend-bait', quantity: 5, componentId: 'comp-bait' });
  return { world, friend, theirs };
}

const unnamed = (reason) => reason?.data === null || reason?.data === undefined;

test('an opaque row a companion alone could pay for is blocked, naming nothing', async () => {
  const { world, friend } = hiddenWorld();

  const listing = await world.world.engine.listForActor({
    viewer: playerViewer,
    actor: world.world.actor,
    componentSourceActors: [friend],
  });

  const [row] = listing.environments[0].tasks;
  assert.equal(row.attemptable, false, 'the companion does not unblock it');
  assert.deepEqual(
    row.blockedReasons.map((reason) => reason.code),
    ['BLIND_NO_CANDIDATE']
  );
  assert.ok(row.blockedReasons.every(unnamed), 'the reason names nothing');
});

test('the blind draw passes over it, and spends nothing of the companion', async () => {
  const { world, friend, theirs } = hiddenWorld();

  const refused = await world.start({ sources: [friend] });

  assert.equal(refused.accepted, false);
  assert.ok(unnamed(refused.blockedReasons?.[0]), 'the refusal names nothing');
  assert.equal(world.quantity(theirs), 5);
});

test('a draw of every matching task refuses it at the start, naming nothing', async () => {
  const { world, friend, theirs } = hiddenWorld();
  const { settings } = world.world;
  const config = structuredClone(settings.get(SETTING_KEYS.GATHERING_CONFIG));
  config.systems[BLIND_SYSTEM_ID].rules = { blindCandidateGate: 'allMatching' };
  settings.set(SETTING_KEYS.GATHERING_CONFIG, config);

  const refused = await world.start({ sources: [friend] });

  const [reason] = refused.blockedReasons;
  assert.equal(reason.code, 'CONSUMED_BLOCKED');
  assert.ok(unnamed(reason), 'the refusal names nothing');
  assert.equal(world.quantity(theirs), 5);
  assert.equal(world.world.runManager.getActiveRuns(world.world.actor).length, 0);
});

test('a discovered task, read by name, still takes the companion and names it', async () => {
  const { world, friend, theirs } = hiddenWorld();
  world.world.engine.richState.listRevealedTaskIds = () => [world.task().id];

  const started = await world.world.engine.startVersionedRun({
    viewer: playerViewer,
    actor: world.world.actor,
    environmentId: BLIND_ENVIRONMENT_ID,
    taskId: world.task().id,
    componentSourceActors: [friend],
    executionGrant: { token: 'discovered' },
    requestId: 'request-discovered',
  });

  assert.equal(started.accepted, true);
  assert.equal(world.quantity(theirs), 2);
  assert.ok(world.run(started.runId).componentSourceActorUuids.includes(friend.uuid));
});
