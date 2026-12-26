/**
 * Who pays for a gathering task's Consumed Requirements at the start command, and how a player
 * reads its refusal: Component Sources are re-checked as the sender's own and handed to the
 * engine, the gatherer alone pays when none are named, and `CONSUMED_BLOCKED` is a "Missing
 * materials" chip, whose refused-start notification alone names what the attempt needs.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { Fabricate } from '../src/bootstrap/Fabricate.js';
import { setGatheringEngine } from '../src/bootstrap/gatheringRuntime.js';
import { withGatheringSources } from '../src/bootstrap/journalOperations.js';
import { installGatheringJournalRunAuthority } from '../src/systems/journalRunCommands.js';
import {
  calloutFor,
  describeBlockedReasons,
  reportRefusal,
} from '../src/ui/svelte/apps/gathering/gatheringBlockedReasons.js';

import { makeFacadeActor } from './helpers/fabricateFacadeHarness.js';

const actorOf = (uuid, owners = []) => ({
  uuid,
  testUserPermission: (user, level) => level === 'OWNER' && owners.includes(user.id),
});
const player = { id: 'player', isGM: false };
const gatherer = actorOf('Actor.gatherer', ['player']);
const pet = actorOf('Actor.pet', ['player']);
const stranger = actorOf('Actor.stranger');

function withActors(actors) {
  Object.assign(globalThis, {
    fromUuid: async (uuid) => actors.find((actor) => actor.uuid === uuid) ?? null,
  });
}

function sourcesOperations() {
  const starts = [];
  const operations = withGatheringSources({
    start: async (args) => {
      starts.push(args.componentSourceActors.map((actor) => actor.uuid));
      return { success: true };
    },
  });
  return { operations, starts };
}

const startContext = (sourceActorUuids = null) => ({
  actor: gatherer,
  sender: player,
  request: { action: 'start' },
  payload: sourceActorUuids ? { sourceActorUuids } : {},
});

test('a start naming a source the sender does not own is refused', async () => {
  withActors([gatherer, pet, stranger]);
  const { operations } = sourcesOperations();

  assert.equal(await operations.authorize(startContext(['Actor.pet'])), true);
  assert.equal(await operations.authorize(startContext(['Actor.stranger'])), false);
  assert.ok((await operations.authorize({ ...startContext(), request: {} })) === null, 'skip');
});

test('the engine receives the named sources, else the gatherer alone', async () => {
  withActors([gatherer, pet]);
  const { operations, starts } = sourcesOperations();

  await operations.start(startContext(['Actor.gatherer', 'Actor.pet']));
  await operations.start(startContext());

  assert.deepEqual(starts, [['Actor.gatherer', 'Actor.pet'], ['Actor.gatherer']]);
});

const gm = { id: 'gm', isGM: true };
const lostSource = startContext(['Actor.pet', 'Actor.gone']);

test('a start naming a source that is gone is refused, never started with fewer', async () => {
  withActors([gatherer, pet]);
  const { operations, starts } = sourcesOperations();

  const authorized = await operations.authorize(lostSource);
  const started = await operations.start(lostSource);

  assert.equal(authorized.success, false);
  assert.equal(started.success, false);
  assert.equal(started.reason, authorized.reason);
  assert.deepEqual(starts, []);
});

test("a compendium's actor is refused as a source, even for a GM", async () => {
  const packed = { ...actorOf('Compendium.world.npcs.Actor.wolf', ['player']), pack: 'world.npcs' };
  withActors([gatherer, packed]);
  const { operations, starts } = sourcesOperations();
  const named = startContext([packed.uuid]);

  for (const sender of [player, gm]) {
    assert.equal((await operations.authorize({ ...named, sender })).success, false);
  }
  assert.equal((await operations.start({ ...named, sender: gm })).success, false);
  assert.deepEqual(starts, []);
});

test("an unlinked token's actor the player owns may pay", async () => {
  const token = actorOf('Scene.s.Token.t.Actor.wolf', ['player']);
  withActors([gatherer, token]);
  const { operations, starts } = sourcesOperations();

  assert.equal(await operations.authorize(startContext([token.uuid])), true);
  await operations.start(startContext([token.uuid]));

  assert.deepEqual(starts, [[token.uuid]]);
});

test('the public start keeps a source it cannot resolve, so the command refuses it', async () => {
  const calls = [];
  setGatheringEngine({
    requestStart: (payload) => {
      calls.push(payload);
      return { success: false, reason: 'probe' };
    },
  });
  const owned = Object.assign(makeFacadeActor('pet', { ownerUserIds: ['player'] }), {
    type: 'character',
  });
  const settings = { lastGatheringActor: 'pet', additionalPlayerCharacterActorTypes: [] };
  Object.assign(globalThis, {
    game: {
      user: player,
      actors: Object.assign([owned], { get: (id) => (id === 'pet' ? owned : null) }),
      settings: { get: (_namespace, key) => settings[key] },
    },
  });
  const facade = Object.assign(new Fabricate(), { ready: true });

  await facade.startGatheringAttempt({ componentSourceActorIds: ['pet', 'gone'] });

  const sources = calls[0].componentSourceActors;
  assert.deepEqual(
    sources.map((source) => source.uuid),
    [owned.uuid, 'gone']
  );
});

test('the listing counts only sources it can resolve, as crafting lists them', async () => {
  const calls = [];
  setGatheringEngine({
    listForActor: (options) => {
      calls.push(options);
    },
  });
  const owned = Object.assign(makeFacadeActor('pet', { ownerUserIds: ['player'] }), {
    type: 'character',
  });
  Object.assign(globalThis, {
    game: {
      user: player,
      actors: Object.assign([owned], { get: (id) => (id === 'pet' ? owned : null) }),
      settings: { get: () => null },
    },
  });
  const facade = Object.assign(new Fabricate(), { ready: true });

  facade.listGatheringForActor({ componentSourceActorIds: ['pet', 'gone'] });
  facade.listGatheringForActor({});

  assert.deepEqual(calls[0].componentSourceActors, [owned]);
  assert.equal('componentSourceActors' in calls[1], false, 'none chosen, the gatherer alone');
});

test('a start request carries its sources as uuids, and none when none are chosen', async () => {
  const sent = [];
  const engine = { installVersionedRunAuthority: (authority) => Object.assign(engine, authority) };
  installGatheringJournalRunAuthority({
    engine,
    service: {
      executeJournalRunCommand: async (command) => {
        sent.push(command.payload);
      },
    },
    evaluatePreparedRunCheck: () => null,
  });

  await engine.requestStart({ actor: gatherer, componentSourceActors: [gatherer, pet] });
  await engine.requestStart({ actor: gatherer });

  assert.deepEqual(sent[0].sourceActorUuids, ['Actor.gatherer', 'Actor.pet']);
  assert.equal('sourceActorUuids' in sent[1], false);
});

const localize = (key, data) => (data ? `${key}|${JSON.stringify(data)}` : key);
const consumed = (data) => ({ code: 'CONSUMED_BLOCKED', data });

test('a consumed refusal is a Missing materials chip; only its notification names items', () => {
  const named = consumed({ taskId: 't', items: '2 Bait', missing: [] });
  const notices = [];

  assert.equal(
    calloutFor('CONSUMED_BLOCKED', localize).label,
    'FABRICATE.App.Gathering.Detail.Chip.MissingMaterials'
  );
  reportRefusal(
    [named],
    localize,
    (message) => {
      notices.push(message);
    },
    false
  );

  const reason = 'FABRICATE.App.Gathering.Detail.Callout.MissingMaterialsNeeded|{"items":"2 Bait"}';
  assert.deepEqual(notices, [
    `FABRICATE.App.Gathering.Detail.CannotAttempt|${JSON.stringify({ reason })}`,
  ]);
  const plain = 'FABRICATE.App.Gathering.Detail.Callout.MissingMaterials';
  assert.equal(
    describeBlockedReasons([named], localize),
    `FABRICATE.App.Gathering.Detail.CannotAttempt|${JSON.stringify({ reason: plain })}`,
    'the callout reads the plain label, since the full requirement is not the shortfall'
  );
});

test('an opaque consumed refusal names nothing', () => {
  const reason = 'FABRICATE.App.Gathering.Detail.Callout.MissingMaterials';
  assert.equal(
    describeBlockedReasons([consumed(null)], localize),
    `FABRICATE.App.Gathering.Detail.CannotAttempt|${JSON.stringify({ reason })}`
  );
});
