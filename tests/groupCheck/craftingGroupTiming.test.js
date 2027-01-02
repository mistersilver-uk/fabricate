/**
 * What a group command reads, and when: the host is a world character, the world time is read
 * once before the roll and judged at the commit, the host run is read afresh past the store's
 * cache and its history, and the party and record are judged again whenever they move.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { HOST, HOST_RUN, OWN, SECOND, groupCommandWorld, hostRun } from './groupCommandWorld.js';
import { closedAs, contribution } from './openCheckFixtures.js';

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

const open = (options = {}) => {
  world = groupCommandWorld(options);
  return world;
};
const help = (actorUuid, host = HOST) =>
  world.send({
    actorUuid,
    runId: HOST_RUN,
    expectedRevision: 0,
    action: 'contribute',
    payload: { host: { actorUuid: host }, contributionKey: `help:${actorUuid}` },
  });
const confirm = () => ({ confirmed: true, rollMode: 'publicroll', advantage: 'normal' });
const untouched = () => [world.calls.evaluated, world.runs.writes];
const patchRecord = (fields) =>
  world.runs.patch(HOST, HOST_RUN, { groupCheck: { ...world.record(), ...fields } });

describe('the host of a group command', () => {
  for (const [name, document] of [
    ['an Item carrying a forged run', { documentName: 'Item', uuid: 'Item.forged', id: 'forged' }],
    [
      'a compendium actor',
      { documentName: 'Actor', pack: 'world.heroes', uuid: 'Compendium.world.heroes.Actor.x' },
    ],
  ]) {
    it(`is not found when it is ${name}`, async () => {
      open({ extraActors: [{ ...document, id: document.id ?? 'x' }] });
      world.runs.seed(document.uuid, hostRun(world.record()));
      const reply = await help(OWN, document.uuid);
      assert.equal(reply.reason, 'host-not-found');
      assert.deepEqual(untouched(), [0, 0]);
    });
  }
});

describe('the world time of a group roll', () => {
  it('is read before the roll, so expiry reached during the roll does not refuse it', async () => {
    open({ record: { expiresAt: 600 } });
    world.calls.onEvaluate = () => {
      world.clock.worldTime = 700;
    };
    const reply = await help(OWN);
    assert.equal(reply.success, true, reply.reason);
    assert.equal(world.record().contributions[0].recordedAt, 500);
  });

  it('that cannot be read refuses the roll before it is made', async () => {
    open({ worldTime: Number.NaN });
    const reply = await help(OWN);
    assert.equal(reply.reason, 'world-time-unknown');
    assert.deepEqual(untouched(), [0, 0]);
  });

  it('reached past expiry between the prompt and the settle refuses the roll unmade', async () => {
    open({ record: { expiresAt: 600 } });
    const reply = await world.prompted(
      'contribute',
      OWN,
      { contributionKey: `help:${OWN}` },
      () => {
        world.clock.worldTime = 700;
        return confirm();
      }
    );
    assert.equal(reply.reason, 'check-expired');
    assert.deepEqual(untouched(), [0, 0]);
  });
});

describe('a public roll refused at the commit', () => {
  const rollPublicly = () =>
    world.prompted('contribute', OWN, { contributionKey: `help:${OWN}` }, confirm);

  it('answers no roll handoff and no check, though a landed one answers its roll', async () => {
    open();
    const landed = await rollPublicly();
    assert.equal(landed.success, true, landed.reason);
    assert.ok(landed.rollHandoff || landed.check, 'a landed public roll answers its roll');
    world.restore();
    open();
    world.calls.onEvaluate = () => patchRecord(closedAs('cancelled'));
    const refused = await rollPublicly();
    assert.equal(refused.reason, 'check-closed');
    assert.ok(!('rollHandoff' in refused) && !('check' in refused));
  });
});

describe('the host run as read now', () => {
  it('is read past the store’s cache, so a check closed elsewhere is seen', async () => {
    open();
    assert.equal((await help(OWN)).success, true);
    patchRecord(closedAs('cancelled'));
    assert.equal((await help(SECOND)).reason, 'check-closed');
    assert.deepEqual(untouched(), [1, 1]);
  });

  it('answers check-closed for a record stored finished', async () => {
    open({ record: closedAs('finished') });
    assert.equal((await help(OWN)).reason, 'check-closed');
    assert.deepEqual(untouched(), [0, 0]);
  });

  it('answers check-closed once the host run has moved to history', async () => {
    open();
    world.runs.archive(HOST, HOST_RUN);
    assert.equal((await help(OWN)).reason, 'check-closed');
    assert.deepEqual(untouched(), [0, 0]);
  });
});

describe('a party or record that moves under a roll', () => {
  const leaveParty = () => {
    world.parties[0].memberActorUuids = [HOST, SECOND];
  };

  it('refuses a character who left the party between the preparation and the settle', async () => {
    open();
    world.calls.onDescribe = leaveParty;
    assert.equal((await help(OWN)).reason, 'not-eligible');
    assert.deepEqual(untouched(), [0, 0]);
  });

  it('refuses at the commit a character who left the party during the roll', async () => {
    open();
    world.calls.onEvaluate = leaveParty;
    assert.equal((await help(OWN)).reason, 'not-eligible');
    assert.deepEqual(untouched(), [1, 0]);
  });

  it('refuses a deleted character the party still lists', async () => {
    open();
    world.worldActors.splice(world.worldActors.indexOf(world.actor), 1);
    assert.equal((await help(OWN)).reason, 'not-eligible');
    assert.deepEqual(untouched(), [0, 0]);
  });

  it('refuses at the commit a roll whose check closed while it resolved', async () => {
    open();
    world.calls.onEvaluate = () => patchRecord(closedAs('cancelled'));
    assert.equal((await help(OWN)).reason, 'check-closed');
    assert.deepEqual(untouched(), [1, 0]);
  });

  it('keeps another character’s roll that landed during the roll', async () => {
    open();
    world.calls.onEvaluate = () => patchRecord({ contributions: [contribution('help', SECOND)] });
    assert.equal((await help(OWN)).success, true);
    assert.equal(world.record().contributions.length, 2);
  });
});
