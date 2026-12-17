/**
 * `game.fabricate.gathering.getPartyCurrentRealms` through the real facade: the owned-member
 * discovery union, `partyNotFound` for an unknown party or one holding none of the caller's actors,
 * the disabled cases, and a deep scan of the serialised answer for every secret id and name.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { bindFabricateGlobal } from '../src/bootstrap/publicApi.js';
import { GatheringLocationService } from '../src/systems/GatheringLocationService.js';
import { GATHERING_REALM_REVEAL_MODES } from '../src/systems/gatheringRealms.js';

import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';

const PLAYER = { id: 'player', isGM: false };
const OTHER = { id: 'other', isGM: false };
const GM = { id: 'gm', isGM: true };

const REALMS = [
  { id: 'realm-open', name: 'Open Meadow', secret: false },
  { id: 'realm-hidden', name: 'Hidden Grotto', secret: true },
  { id: 'realm-found', name: 'Found Spire', secret: true },
  { id: 'realm-theirs', name: 'Their Vault', secret: true },
];
const STALE_SECRET_ID = 'realm-deleted-secret';
const SECRETS = ['realm-hidden', 'Hidden Grotto', 'realm-theirs', 'Their Vault', STALE_SECRET_ID];

const manual = (realmIds) => ({ mode: 'manual', realmIds });
const PARTIES = [
  {
    id: 'party-main',
    enabled: true,
    memberActorUuids: ['Actor.mine', 'Actor.theirs', 'Actor.broken'],
    currentRealmOverride: manual([...REALMS.map((realm) => realm.id), STALE_SECRET_ID]),
  },
  { id: 'party-foreign', enabled: true, memberActorUuids: ['Actor.theirs'] },
  {
    id: 'party-empty',
    enabled: true,
    memberActorUuids: [],
    currentRealmOverride: manual(['realm-open']),
  },
  { id: 'party-nowhere', enabled: true, memberActorUuids: ['Actor.mine'] },
  {
    id: 'party-travel-only',
    enabled: true,
    travelActorUuid: 'Actor.mine',
    memberActorUuids: ['Actor.theirs'],
    currentRealmOverride: manual(['realm-open']),
  },
  {
    id: 'party-index-entry',
    enabled: true,
    memberActorUuids: ['Actor.index'],
    currentRealmOverride: manual(['realm-open']),
  },
  {
    id: 'party-disabled',
    enabled: false,
    memberActorUuids: ['Actor.mine'],
    currentRealmOverride: manual(['realm-open']),
  },
];

const realmSystem = (id, enabled) => ({ id, gatheringRealmSettings: { enabled } });

function stand({
  user = PLAYER,
  realmsEnabled = true,
  revealMode = 'manual',
  systems = [realmSystem('sys', realmsEnabled)],
} = {}) {
  const found = { discoveredAt: 1, source: 'manual' };
  const actors = [
    makeFacadeActor('mine', {
      ownerUserIds: ['player'],
      discoveredRealms: { 'realm-found': found },
    }),
    makeFacadeActor('theirs', {
      ownerUserIds: ['other'],
      discoveredRealms: { 'realm-theirs': found },
    }),
  ];
  // A compendium-style index entry: no `testUserPermission`, no `getFlag`.
  const indexEntry = { _id: 'index', name: 'Index Entry', uuid: 'Actor.index' };
  installFacadeGame({ user, actors, documents: [indexEntry], throwingUuids: ['Actor.broken'] });
  const partyStore = {
    get: (id) => structuredClone(PARTIES.find((party) => party.id === id) ?? null),
  };
  const facade = new FabricateFacadeUnderTest({
    ready: true,
    craftingSystemManager: {
      getSystems: () => systems,
    },
    gatheringPartyStore: partyStore,
    gatheringRealmStore: { get: () => ({ revealMode, realms: REALMS }) },
    gatheringLocationService: new GatheringLocationService({
      partyStore,
      travelStore: { list: () => structuredClone(REALMS) },
    }),
  });
  bindFabricateGlobal(facade, {});
  return (partyId) => globalThis.game.fabricate.gathering.getPartyCurrentRealms({ partyId });
}

function assertNoSecret(answer) {
  const serialised = JSON.stringify(answer);
  for (const secret of SECRETS) assert.ok(!serialised.includes(secret), `leaked ${secret}`);
}

const disclosedIds = (answer) => answer.realms.filter((realm) => realm.id).map((realm) => realm.id);

describe('gathering.getPartyCurrentRealms', () => {
  it('discloses to a player only what the members they own discovered', () => {
    const answer = stand()('party-main');
    assert.equal(answer.source, 'manualOverride');
    assert.deepEqual(disclosedIds(answer), ['realm-open', 'realm-found']);
    assert.equal(answer.realms.filter((realm) => realm.placeholder).length, 2);
    assert.deepEqual(answer.realmIds, []);
    assert.deepEqual(answer.staleRealmIds, []);
    assertNoSecret(answer);
  });

  it('gives the GM the unredacted summary, a secret stale realm included', () => {
    const answer = stand({ user: GM })('party-main');
    assert.deepEqual(
      disclosedIds(answer),
      REALMS.map((realm) => realm.id)
    );
    assert.deepEqual(answer.staleRealmIds, [STALE_SECRET_ID]);
  });

  for (const revealMode of GATHERING_REALM_REVEAL_MODES) {
    it(`redacts by the world reveal mode ${revealMode}`, () => {
      const answer = stand({ revealMode })('party-main');
      const expected =
        revealMode === 'alwaysVisible'
          ? REALMS.map((realm) => realm.id)
          : ['realm-open', 'realm-found'];
      assert.deepEqual(disclosedIds(answer), expected);
      assert.deepEqual(answer.staleRealmIds, []);
      assert.ok(!JSON.stringify(answer).includes(STALE_SECRET_ID));
      if (revealMode !== 'alwaysVisible') assertNoSecret(answer);
    });
  }

  it('answers a player outside the party exactly as an unknown party', () => {
    const read = stand();
    assert.deepEqual(read('party-foreign'), { outcome: 'partyNotFound' });
    assert.deepEqual(read('party-foreign'), read('party-unknown'));
    assert.deepEqual(stand({ user: OTHER })('party-empty'), { outcome: 'partyNotFound' });
  });

  it('answers partyNotFound to a player for a party with zero members, and resolves it for the GM', () => {
    assert.deepEqual(stand()('party-empty'), { outcome: 'partyNotFound' });
    assert.equal(stand({ user: GM })('party-empty').source, 'manualOverride');
  });

  it('does not count owning only the travel actor as membership', () => {
    assert.deepEqual(stand()('party-travel-only'), { outcome: 'partyNotFound' });
  });

  it('skips a member that resolves to an index entry rather than an actor', () => {
    assert.deepEqual(stand()('party-index-entry'), { outcome: 'partyNotFound' });
  });

  it('resolves while any crafting system has realms on, not only the first', () => {
    const systems = [realmSystem('off', false), realmSystem('on', true)];
    assert.equal(stand({ systems })('party-main').source, 'manualOverride');
  });

  it('tells a party with no current realm apart from an unknown party', () => {
    for (const user of [PLAYER, GM]) {
      const read = stand({ user });
      const nowhere = read('party-nowhere');
      assert.equal(nowhere.source, 'unresolved');
      assert.equal(nowhere.resolved, false);
      assert.deepEqual(read('party-unknown'), { outcome: 'partyNotFound' });
      assert.deepEqual(read(null), { outcome: 'partyNotFound' });
    }
  });

  it('resolves a disabled party, or realms disabled in every system, to unresolved', () => {
    for (const user of [PLAYER, GM]) {
      const disabledParty = stand({ user })('party-disabled');
      assert.equal(disabledParty.source, 'unresolved');
      assert.deepEqual(disabledParty.realms, []);
      const realmsOff = stand({ user, realmsEnabled: false })('party-main');
      assert.equal(realmsOff.source, 'unresolved');
      assert.deepEqual(realmsOff.realms, []);
      assert.deepEqual(realmsOff.staleRealmIds, []);
    }
  });
});
