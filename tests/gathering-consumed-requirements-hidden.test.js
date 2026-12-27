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
import { gmViewer, playerViewer } from './helpers/gatheringAttemptHarness.js';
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

/** Draws from every matching task, so a draw reaches the start's own check. */
function drawFromEveryMatch({ settings }) {
  const config = structuredClone(settings.get(SETTING_KEYS.GATHERING_CONFIG));
  config.systems[BLIND_SYSTEM_ID].rules = { blindCandidateGate: 'allMatching' };
  settings.set(SETTING_KEYS.GATHERING_CONFIG, config);
}

/** Asserts `refused` kept the companion's stack whole, stored no run and gave its reason's code. */
function assertRefusedUnpaid({ world, theirs }, refused) {
  const [reason] = refused.blockedReasons ?? [];
  assert.equal(reason?.code, 'CONSUMED_BLOCKED');
  assert.equal(world.quantity(theirs), 5);
  assert.equal(world.world.runManager.getActiveRuns(world.world.actor).length, 0);
  return reason;
}

test('a draw of every matching task refuses it at the start, naming nothing', async () => {
  const hidden = hiddenWorld();
  drawFromEveryMatch(hidden.world.world);
  const refused = await hidden.world.start({ sources: [hidden.friend] });
  assert.ok(unnamed(assertRefusedUnpaid(hidden, refused)), 'the refusal names nothing');
});

test('a draw that lands on a discovered task still reads the gatherer alone', async () => {
  const hidden = hiddenWorld();
  drawFromEveryMatch(hidden.world.world);
  hidden.world.world.engine.richState.listRevealedTaskIds = () => [hidden.world.task().id];
  assertRefusedUnpaid(hidden, await hidden.world.start({ sources: [hidden.friend] }));
});

test('a hidden task a player starts by id is refused, naming nothing', async () => {
  const hidden = hiddenWorld();
  const { engine, actor } = hidden.world.world;
  const refused = await engine.startVersionedRun({
    viewer: playerViewer,
    actor,
    environmentId: BLIND_ENVIRONMENT_ID,
    taskId: hidden.world.task().id,
    componentSourceActors: [hidden.friend],
    executionGrant: { token: 'hidden' },
    requestId: 'request-hidden',
  });
  assert.ok(unnamed(assertRefusedUnpaid(hidden, refused)), 'the refusal names nothing');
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

/** The listing, and a blind draw, for a viewer who reads the task by name, with the companion. */
async function readByName(viewer) {
  const { world, friend, theirs } = hiddenWorld();
  const { engine, actor } = world.world;
  engine.listingBuilder._resolveRevealPolicy = () => ({ policy: 'onAttempt', scope: 'actor' });
  engine.listingBuilder._listRevealedTaskIds = () => [world.task().id];
  const listing = await engine.listForActor({ viewer, actor, componentSourceActors: [friend] });
  const draw = await engine.startVersionedRun({
    viewer,
    actor,
    environmentId: BLIND_ENVIRONMENT_ID,
    taskId: null,
    componentSourceActors: [friend],
    executionGrant: { token: 'draw' },
    requestId: 'request-draw',
  });
  return { place: listing.environments[0], draw, spent: 5 - world.quantity(theirs) };
}

for (const [who, viewer, rows, why] of [
  ['a GM', gmViewer, 'tasks', 'CONSUMED_BLOCKED'],
  ['a player who discovered it', playerViewer, 'discoveredTasks', 'BLIND_NO_CANDIDATE'],
]) {
  test(`for ${who}, the place's Attempt reads the gatherer alone while the row takes the companion`, async () => {
    const { place, draw, spent } = await readByName(viewer);

    assert.equal(place[rows][0].attemptable, true, 'the row, started by id, takes the companion');
    assert.equal(place.attemptable, false, "the place's Attempt draws on the gatherer alone");
    const codes = place.blockedReasons.map((reason) => reason.code);
    assert.deepEqual(codes, [why], 'the header names why, as its viewer may read it');
    assert.equal(draw.accepted, false);
    assert.equal(spent, 0);
  });
}
