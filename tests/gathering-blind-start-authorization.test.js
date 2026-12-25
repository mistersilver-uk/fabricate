/**
 * A player's blind start runs on the GM's client through the versioned start, whose actor
 * authorization must read the requester, and nothing about whoever is running the code.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { isGatheringActorSelectableByUser } from '../src/config/preferencesCleanup.js';
import { createGatheringSelectableActorsGetter } from '../src/gatheringBootstrapAdapters.js';
import {
  BLIND_ENVIRONMENT_ID,
  BLIND_GM,
  BLIND_PLAYER,
  blindActor,
  makeBlindWorld,
} from './helpers/gathering-blind-runs.js';

/** An authenticated player who owns nothing — the GM-side start's threat model. */
const INTRUDER = Object.freeze({ id: 'user-intruder', isGM: false });

/** Run `body` with `user` installed as the ambient Foundry user, then restore. */
async function withAmbientUser(user, body) {
  const previous = globalThis.game;
  // A real roster, not just the ambient user: `getGatheringRunViewer` resolves a run's
  // OWNER out of `game.users`, and a one-entry stub would silently take the engine's
  // `isGM: false` fallback for every id but one — masking a mis-stamped owner.
  const roster = new Map([BLIND_GM, BLIND_PLAYER, INTRUDER].map((entry) => [entry.id, entry]));
  globalThis.game = { user, users: { get: (id) => roster.get(id) ?? null } };
  try {
    return await body();
  } finally {
    if (previous === undefined) delete globalThis.game;
    else globalThis.game = previous;
  }
}

/** `src/main.js`'s two ambient identity seams for a run, verbatim. */
const PRODUCTION_RUN_IDENTITY = {
  getUserId: () => globalThis.game?.user?.id ?? null,
  getRunViewer: ({ run }) =>
    globalThis.game?.users?.get?.(run?.userId) ?? { id: run?.userId ?? null, isGM: false },
};

/**
 * The engine's two actor seams, wired exactly as `src/main.js` wires them: the predicate verbatim,
 * and the selectable-actor getter composed over the same predicate with the ambient user as its
 * viewer DEFAULT.
 */
function productionActorGates(actor) {
  return {
    isActorSelectable: ({ actor: candidate, viewer }) =>
      isGatheringActorSelectableByUser(candidate, viewer),
    getSelectableActors: createGatheringSelectableActorsGetter({
      getActors: () => [actor],
      getCurrentUser: () => globalThis.game?.user ?? null,
      isSelectable: isGatheringActorSelectableByUser,
    }),
  };
}

/** The GM-side versioned start for `viewer`, as the Journal command service makes it. */
function gmSideStart(world, viewer) {
  world.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (_grant, context) => ({ operationId: `op-${context.requestId}` }),
    // Maturity reaches the run as the command service's world-time execute does.
    requestExecute: ({ actor, runId, expectedRevision, trigger }) =>
      world.engine.executeVersionedStage({
        actor,
        runId,
        expectedRevision,
        trigger,
        executionGrant: 'grant',
        requestId: `execute-${runId}`,
      }),
  });
  return world.engine.startVersionedRun({
    viewer,
    actor: world.actor,
    environmentId: BLIND_ENVIRONMENT_ID,
    // World-time completion, so `mature()` completes the run as the relay's legacy run did.
    completionMode: 'worldTime',
    executionGrant: 'grant',
    requestId: `start-${viewer.id}`,
  });
}

test('a GM-side blind start is refused for a requester who does not own the named actor', async () => {
  const actor = blindActor({ ownerIds: [BLIND_PLAYER.id] });
  const world = makeBlindWorld({ actor, ...productionActorGates(actor) });

  const result = await withAmbientUser(BLIND_GM, () => gmSideStart(world, INTRUDER));

  assert.equal(
    result.accepted,
    false,
    'the requester owns nothing; the GM running the apply owns everything, and only the ' +
      'requester is the subject of the question'
  );
  assert.ok(
    !world.activeRun(),
    'a refused start must leave no waiting run on an actor the requester cannot act as'
  );
  assert.deepEqual(
    Object.keys(world.blindRecords()),
    [],
    'and no secret record, which is the state only a GM may write'
  );
});

test('the actor predicate alone refuses the intruder, though the actor getter offers the actor', async () => {
  const actor = blindActor({ ownerIds: [BLIND_PLAYER.id] });
  const world = makeBlindWorld({
    actor,
    isActorSelectable: productionActorGates(actor).isActorSelectable,
    // The getter offers the actor to anyone, so only `isActorSelectable` stands in the way.
    getSelectableActors: () => [actor],
  });

  const result = await withAmbientUser(BLIND_GM, () => gmSideStart(world, INTRUDER));

  assert.equal(result.accepted, false, 'the requester is asked about, never the ambient GM');
  assert.ok(!world.activeRun(), 'and no run is started');
});

test("the owning player's blind start still starts, applied under a GM identity", async () => {
  const actor = blindActor({ ownerIds: [BLIND_PLAYER.id] });
  const world = makeBlindWorld({ actor, ...productionActorGates(actor) });

  const result = await withAmbientUser(BLIND_GM, () => gmSideStart(world, BLIND_PLAYER));

  assert.equal(
    result.accepted,
    true,
    'the GM-side start must still work for the player it exists for'
  );
  assert.equal(result.runStatus, 'waitingTime');
  assert.equal(result.taskId, null, 'and the run stays opaque to its non-GM requester');
});

test('a GM acting as themselves may still select any actor', async () => {
  // The `user.isGM` early return is deliberate and must survive the fix: what is
  // forbidden is a GM's AMBIENT identity standing in for a relayed requester, not a GM
  // legitimately gathering with an actor nobody owns.
  const actor = blindActor({ ownerIds: [] });
  const world = makeBlindWorld({ actor, ...productionActorGates(actor) });

  const result = await withAmbientUser(BLIND_GM, () => gmSideStart(world, BLIND_GM));

  assert.equal(result.accepted, true, 'a GM selecting an unowned actor is not the defect');
});

test('an explicitly null viewer denies rather than throwing, on the path that defaults to one', async () => {
  // Dropping the `isOwner` disjunct made the second disjunct REACHABLE, and Foundry's
  // `testUserPermission` reads `user.isGM` as its first statement — so an unguarded call throws for
  // every actor whenever the viewer is null.
  const actor = blindActor({ ownerIds: [BLIND_PLAYER.id] });
  const world = makeBlindWorld({ actor, ...productionActorGates(actor) });

  const listing = await withAmbientUser(BLIND_GM, () =>
    world.engine.listForActor({ viewer: null })
  );

  assert.ok(listing, 'the listing resolves; a security predicate that throws is an outage');
  assert.equal(
    listing.state,
    'NO_SELECTABLE_ACTORS',
    'and denies — an unidentified viewer may act as nobody, not as everybody'
  );
  assert.deepEqual(listing.selectableActors, [], 'no actor is offered to a null viewer');
  assert.ok(!listing.selectedActorId, 'and none is selected');
  assert.equal(isGatheringActorSelectableByUser(actor, null), false);
});

test('the ownership predicate reads the passed user only, whatever the ambient user owns', async () => {
  const actor = blindActor({ ownerIds: [BLIND_PLAYER.id] });

  await withAmbientUser(BLIND_GM, () => {
    // Proves the fixture is faithful: without this the cases below could pass simply
    // because the fixture never modelled the GM's world-wide ownership at all.
    assert.equal(actor.isOwner, true, 'Foundry reports a GM as OWNER of every actor');

    assert.equal(
      isGatheringActorSelectableByUser(actor, INTRUDER),
      false,
      'the ambient GM must not authorize a requester who owns nothing'
    );
    assert.equal(
      isGatheringActorSelectableByUser(actor, BLIND_PLAYER),
      true,
      'the real owner is still authorized'
    );
    assert.equal(
      isGatheringActorSelectableByUser(actor, BLIND_GM),
      true,
      'and a GM asking about themselves still is'
    );
    // `fromUuidSync` resolves a compendium uuid to a plain index entry with no
    // `testUserPermission` at all. "I cannot ask" is not "yes".
    assert.equal(
      isGatheringActorSelectableByUser({ id: 'index-entry' }, INTRUDER),
      false,
      'an actor whose permissions cannot be asked fails closed'
    );
  });

  await withAmbientUser(BLIND_PLAYER, () => {
    // The player-client path the predicate was always correct on: `isOwner` there IS
    // `testUserPermission(game.user, 'OWNER')`, so dropping it changed nothing.
    assert.equal(isGatheringActorSelectableByUser(actor, BLIND_PLAYER), true);
    assert.equal(isGatheringActorSelectableByUser(actor, INTRUDER), false);
  });
});

test('a GM-side blind run is OWNED by its requester, so it is still blind at maturity', async () => {
  // The second instance of the same class.
  const actor = blindActor({ ownerIds: [BLIND_PLAYER.id] });
  const world = makeBlindWorld({
    actor,
    ...productionActorGates(actor),
    ...PRODUCTION_RUN_IDENTITY,
  });

  const started = await withAmbientUser(BLIND_GM, () => gmSideStart(world, BLIND_PLAYER));
  assert.equal(started.accepted, true, 'the GM-side start is authorized');
  assert.equal(
    world.activeRun().userId,
    BLIND_PLAYER.id,
    'the run belongs to the requester, not to the GM client that ran it'
  );

  const matured = await withAmbientUser(BLIND_GM, () => world.mature());

  assert.equal(matured.completed.length, 1, 'the run still completes');
  const history = world.runManager.getRunHistory(actor)[0];
  assert.equal(history.taskId, 'blind', 'the terminal history stays opaque');
  assert.equal(
    JSON.stringify(history).includes('task-silver'),
    false,
    'and no part of the player-readable flag names the drawn task'
  );
});
