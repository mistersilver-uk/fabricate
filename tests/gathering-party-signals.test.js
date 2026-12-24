/**
 * The two party change signals over a real `GatheringPartyStore`, the real setting bridge, the real
 * location service and the viewer-redacted party read: when each fires, for whom, and what it
 * carries.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createGatheringPartySignals,
  touchesPartyReading,
} from '../src/bootstrap/gatheringPartySignals.js';
import { GATHERING_HOOKS } from '../src/config/hooks.js';
import { handleFabricateSettingChange } from '../src/config/settingChangeBridge.js';
import { GatheringLocationService } from '../src/systems/GatheringLocationService.js';
import { resolvePartyCurrentRealmsForViewer } from '../src/systems/gatheringPartyCurrentRealms.js';
import { GatheringPartyStore } from '../src/systems/GatheringPartyStore.js';

const GM = { id: 'gm', isGM: true };
const PLAYER = { id: 'player', isGM: false };
const PARTIES_KEY = 'fabricate.gatheringParties';
const TRAVEL_KEY = 'fabricate.travelConfig';
const { PARTY_MEMBERSHIP_CHANGED: MEMBERSHIP, PARTY_REALMS_CHANGED: REALMS } = GATHERING_HOOKS;

const REALMS_LIST = [
  { id: 'realm-wood', name: 'Wood', secret: false, sceneMappings: [{ sceneRegionUuid: 'R.wood' }] },
  {
    id: 'realm-vault',
    name: 'Vault',
    secret: true,
    sceneMappings: [{ sceneRegionUuid: 'R.vault' }],
  },
];

/** An actor `ownerIds` own, carrying `discovered` realm ids in its discovery flag. */
function member(id, ownerIds = [], discovered = []) {
  const flags = {
    discoveredGatheringRealms: Object.fromEntries(
      discovered.map((realmId) => [realmId, { source: 'manual', discoveredAt: 0 }])
    ),
  };
  return {
    id,
    uuid: `Actor.${id}`,
    flags,
    // `getFabricateFlag` reads the doubly nested `fabricate.<key>`.
    getFlag: (scope, key) =>
      scope === 'fabricate' ? flags[String(key).replace(/^fabricate\./, '')] : undefined,
    testUserPermission: (user, level) =>
      level === 'OWNER' && (user?.isGM === true || ownerIds.includes(user?.id)),
  };
}

const party = (id, memberActorUuids, extra = {}) => ({
  id,
  name: id,
  enabled: true,
  memberActorUuids,
  travelActorUuid: null,
  currentRealmOverride: null,
  ...extra,
});

/** One client of `viewer`, its stores seeded with `parties`, recording what its hooks fire. */
function client(viewer, parties, actors) {
  let stored = structuredClone(parties);
  const sensed = new Map();
  const byUuid = new Map(actors.map((actor) => [actor.uuid, actor]));
  const partyStore = new GatheringPartyStore({
    getSetting: () => structuredClone(stored),
    setSetting: async () => {},
  });
  const locationService = new GatheringLocationService({
    partyStore,
    travelStore: { list: () => REALMS_LIST },
    senseSceneRegions: (uuid) => sensed.get(uuid) ?? [],
  });
  const fired = [];
  const scheduled = new Set();
  const resolveActor = (uuid) => byUuid.get(uuid) ?? null;
  const signals = createGatheringPartySignals({
    partyStore,
    resolveActor,
    viewer: () => viewer,
    readRealms: (partyId) =>
      resolvePartyCurrentRealmsForViewer({
        partyId,
        viewer,
        partyStore,
        locationService,
        realmsEnabled: true,
        resolveActor,
      }),
    callAll: (hook, payload) => {
      fired.push([hook, payload]);
    },
    // Scene Region compares wait for `settle()`, so a test steps the debounce by hand.
    schedule: (run) => {
      scheduled.add(run);
      return run;
    },
    cancel: (run) => scheduled.delete(run),
  });
  return {
    fired,
    signals,
    scheduled,
    settle() {
      for (const run of scheduled) {
        scheduled.delete(run);
        run();
      }
    },
    /** The actor `uuid` deleted from the world. */
    deleteActor(uuid) {
      const actor = byUuid.get(uuid);
      byUuid.delete(uuid);
      signals.onActorPresence(actor);
    },
    /** A Scene Region edit that leaves the marker `uuid` in `regions`. */
    editRegion(uuid, regions) {
      sensed.set(uuid, regions);
      signals.onRegionChange();
    },
    /** A replicated `gatheringParties` write, through the setting bridge first, as `hooks.js` does. */
    write(next) {
      stored = structuredClone(next);
      handleFabricateSettingChange(PARTIES_KEY, { gatheringPartyStore: partyStore });
      signals.onSettingChange(PARTIES_KEY);
    },
    /** The travel marker `uuid` settling in `regions`. */
    move(uuid, regions) {
      sensed.set(uuid, regions);
      signals.onTravelMarkerMove(uuid);
    },
    of: (hook) => fired.filter(([name]) => name === hook).map(([, payload]) => payload),
  };
}

const vex = member('vex', [PLAYER.id]);
const ana = member('ana');
const bo = member('bo');
const ACTORS = [vex, ana, bo];

describe('partyMembershipChanged', () => {
  it('names both parties and the actor when a member moves', () => {
    const gm = client(GM, [party('a', [ana.uuid]), party('b', [bo.uuid])], ACTORS);
    gm.write([party('a', []), party('b', [bo.uuid, ana.uuid])]);
    assert.deepEqual(gm.of(MEMBERSHIP), [{ partyIds: ['a', 'b'], actorUuids: [ana.uuid] }]);
    assert.ok(Object.isFrozen(gm.of(MEMBERSHIP)[0]));
  });

  it('fires when a party goes from no members to one, and when a party is disabled', () => {
    const gm = client(GM, [party('a', [])], ACTORS);
    gm.write([party('a', [ana.uuid])]);
    gm.write([party('a', [ana.uuid], { enabled: false })]);
    assert.deepEqual(gm.of(MEMBERSHIP), [
      { partyIds: ['a'], actorUuids: [ana.uuid] },
      { partyIds: ['a'], actorUuids: [ana.uuid] },
    ]);
  });

  it('fires nothing for a write that moves no member', () => {
    const gm = client(GM, [party('a', [ana.uuid])], ACTORS);
    gm.write([party('a', [ana.uuid], { name: 'Renamed' })]);
    assert.deepEqual(gm.of(MEMBERSHIP), []);
  });

  it('tells a player only about a party holding an actor they own', () => {
    const before = [party('mine', [vex.uuid]), party('other', [ana.uuid, bo.uuid])];
    const player = client(PLAYER, before, ACTORS);
    player.write([party('mine', [vex.uuid]), party('other', [bo.uuid])]);
    assert.deepEqual(player.of(MEMBERSHIP), [], 'a party they are not in is not named');
    player.write([party('mine', [vex.uuid, bo.uuid]), party('other', [])]);
    assert.deepEqual(player.of(MEMBERSHIP), [{ partyIds: ['mine'], actorUuids: [bo.uuid] }]);
  });
});

describe('partyRealmsChanged', () => {
  it('fires with the party id alone when its realm override changes, for a GM and a member', () => {
    const start = [party('mine', [vex.uuid]), party('other', [ana.uuid])];
    const placed = (id) => ({
      mode: 'manual',
      realmIds: [id],
      updatedAt: 1,
      updatedByUserId: 'gm',
    });
    const next = [
      party('mine', [vex.uuid], { currentRealmOverride: placed('realm-wood') }),
      party('other', [ana.uuid], { currentRealmOverride: placed('realm-wood') }),
    ];
    const gm = client(GM, start, ACTORS);
    const player = client(PLAYER, start, ACTORS);
    gm.write(next);
    player.write(next);
    assert.deepEqual(gm.of(REALMS), [{ partyId: 'mine' }, { partyId: 'other' }]);
    assert.deepEqual(player.of(REALMS), [{ partyId: 'mine' }], 'never a party they are not in');
    assert.deepEqual(Object.keys(player.of(REALMS)[0]), ['partyId'], 'no realm id rides along');
  });

  it('fires when the travel marker settles in another realm, and not for another token', () => {
    const marker = 'Actor.marker';
    const gm = client(GM, [party('a', [ana.uuid], { travelActorUuid: marker })], ACTORS);
    gm.move('Actor.someone-else', ['R.wood']);
    assert.deepEqual(gm.of(REALMS), []);
    gm.move(marker, ['R.wood']);
    gm.move(marker, ['R.wood']);
    gm.move(marker, ['R.vault']);
    assert.deepEqual(gm.of(REALMS), [{ partyId: 'a' }, { partyId: 'a' }]);
  });

  it("fires on a member's discovery in every update form, and not for an unrelated write", () => {
    const scout = member('scout', [PLAYER.id]);
    const player = client(PLAYER, [party('a', [scout.uuid])], [...ACTORS, scout]);
    player.signals.onActorUpdate(scout, { flags: { fabricate: { fabricate: { notes: 1 } } } });
    assert.deepEqual(player.of(REALMS), []);
    const forms = [
      'discoveredGatheringRealms',
      '==discoveredGatheringRealms',
      '-=discoveredGatheringRealms',
    ];
    for (const [index, key] of forms.entries()) {
      scout.flags.discoveredGatheringRealms = {
        [`realm-${index}`]: { source: 'manual', discoveredAt: index },
      };
      player.signals.onActorUpdate(scout, { flags: { fabricate: { fabricate: { [key]: {} } } } });
    }
    assert.equal(player.of(REALMS).length, forms.length);
    player.signals.onActorUpdate(ana, {
      flags: { fabricate: { fabricate: { discoveredGatheringRealms: {} } } },
    });
    assert.equal(player.of(REALMS).length, forms.length, 'an actor in no party is not compared');
  });

  it('fires after a realm setting reloads, and not when nothing it reads changed', () => {
    const marker = 'Actor.marker';
    const gm = client(GM, [party('a', [ana.uuid], { travelActorUuid: marker })], ACTORS);
    gm.signals.onSettingChange(TRAVEL_KEY);
    assert.deepEqual(gm.of(REALMS), []);
    gm.move(marker, ['R.vault']);
    gm.signals.onSettingChange('fabricate.recipes');
    assert.deepEqual(gm.of(REALMS), [{ partyId: 'a' }]);
  });

  it('tells a player outside the party nothing when it moves', () => {
    const marker = 'Actor.marker';
    const outsider = client(PLAYER, [party('a', [ana.uuid], { travelActorUuid: marker })], ACTORS);
    outsider.move(marker, ['R.wood']);
    outsider.write([party('a', [ana.uuid, bo.uuid], { travelActorUuid: marker })]);
    assert.deepEqual(outsider.fired, []);
  });
});

describe('partyRealmsChanged, the less common triggers', () => {
  const marker = 'Actor.marker';

  it("fires when a member is deleted, since that member's discoveries go with it", () => {
    const scout = member('scout', [PLAYER.id], ['realm-vault']);
    const lone = member('lone', [PLAYER.id]);
    const player = client(PLAYER, [party('a', [scout.uuid, lone.uuid])], [...ACTORS, scout, lone]);
    player.deleteActor(bo.uuid);
    assert.deepEqual(player.of(REALMS), [], 'an actor in no party is not compared');
    player.deleteActor(scout.uuid);
    assert.deepEqual(player.of(REALMS), [{ partyId: 'a' }]);
  });

  it('compares once per burst of Scene Region edits, and only when the reading moved', () => {
    const gm = client(GM, [party('a', [ana.uuid], { travelActorUuid: marker })], ACTORS);
    gm.editRegion(marker, ['R.wood']);
    gm.editRegion(marker, ['R.wood']);
    assert.equal(gm.scheduled.size, 1, 'a burst schedules one compare');
    assert.deepEqual(gm.of(REALMS), [], 'nothing fires before the burst settles');
    gm.settle();
    assert.deepEqual(gm.of(REALMS), [{ partyId: 'a' }]);
    gm.editRegion(marker, ['R.wood']);
    gm.settle();
    assert.deepEqual(gm.of(REALMS), [{ partyId: 'a' }], 'an edit that moved no reading is quiet');
  });

  it('schedules no region compare in a world with no travel marker', () => {
    const gm = client(GM, [party('a', [ana.uuid])], ACTORS);
    gm.signals.onRegionChange();
    assert.equal(gm.scheduled.size, 0);
  });

  it('compares on a delete or replace of every namespace above the discovery flag', () => {
    const scout = member('scout', [PLAYER.id]);
    const player = client(PLAYER, [party('a', [scout.uuid])], [...ACTORS, scout]);
    const diffs = [
      { flags: { fabricate: { '-=fabricate': null } } },
      { flags: { fabricate: { '==fabricate': {} } } },
      { flags: { '-=fabricate': null } },
      { flags: { '==fabricate': {} } },
      { '-=flags': null },
      { '==flags': {} },
      { '==ownership': { default: 0 } },
    ];
    for (const [index, diff] of diffs.entries()) {
      scout.flags.discoveredGatheringRealms = { [`realm-${index}`]: { discoveredAt: index } };
      player.signals.onActorUpdate(scout, diff);
    }
    assert.equal(player.of(REALMS).length, diffs.length);
    player.signals.onActorUpdate(scout, { flags: { other: { note: 1 } } });
    player.signals.onActorUpdate(scout, { flags: { fabricate: { fabricate: { runs: {} } } } });
    assert.equal(player.of(REALMS).length, diffs.length, 'a plain write of another flag is quiet');
    assert.deepEqual(
      [
        { flags: { other: { note: 1 } } },
        { flags: { fabricate: { fabricate: { runs: {} } } } },
      ].map(touchesPartyReading),
      [false, false],
      'neither write is compared at all'
    );
  });

  it('answers whether a uuid is a travel marker, the test asked before a move settles', () => {
    const gm = client(GM, [party('a', [ana.uuid], { travelActorUuid: marker })], ACTORS);
    assert.deepEqual(
      [marker, ana.uuid, null].map((uuid) => gm.signals.isMarker(uuid)),
      [true, false, false]
    );
  });
});

describe('the setting bridge', () => {
  it('reloads the party store on a replicated gatheringParties write', () => {
    let stored = [party('a', [])];
    const store = new GatheringPartyStore({ getSetting: () => stored, setSetting: async () => {} });
    assert.equal(store.list().length, 1);
    stored = [party('a', []), party('b', [])];
    assert.equal(handleFabricateSettingChange(PARTIES_KEY, { gatheringPartyStore: store }), true);
    assert.deepEqual(
      store.list().map((entry) => entry.id),
      ['a', 'b']
    );
  });
});
