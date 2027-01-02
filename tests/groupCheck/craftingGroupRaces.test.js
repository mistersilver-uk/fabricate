/**
 * Group check commands that meet on one host run: rolls settled together land once per slot, a
 * roll another lands between a preparation and its settle is judged on the record as it is now,
 * and a preparation the record has since moved is prepared again before any roll.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { HOST, HOST_RUN, OWN, SECOND, groupCommandWorld } from './groupCommandWorld.js';
import { contribution, groupSettings, stagedSettings } from './openCheckFixtures.js';

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

const open = (options = {}) => {
  world = groupCommandWorld(options);
  return world;
};
const help = (actorUuid) =>
  world.group('contribute', actorUuid, { contributionKey: `help:${actorUuid}` });
const stageRoll = (actorUuid, stageId) =>
  world.group('contribute', actorUuid, { contributionKey: `stage:${stageId}` });
const staged = (overrides = {}) => ({
  record: { settings: stagedSettings(['a', 'b'], overrides), asked: [] },
});

/** While the next roll is described, `entry` lands on the host record, as another settle would. */
function landsWhileDescribing(entry) {
  world.calls.onDescribe = () => {
    world.calls.onDescribe = null;
    const record = world.record();
    const contributions = [...record.contributions, entry];
    world.runs.patch(HOST, HOST_RUN, { groupCheck: { ...record, contributions } });
  };
}

/** The replies' refusal codes in order, a landed roll as ''. */
const reasons = (replies) =>
  replies.map((reply) => reply.reason ?? '').toSorted((left, right) => left.localeCompare(right));

describe('rolls settled together', () => {
  it('land once on a stage open to anyone, and the other answers slot-taken', async () => {
    open(staged());
    const replies = await Promise.all([stageRoll(OWN, 'a'), stageRoll(SECOND, 'a')]);
    assert.deepEqual(reasons(replies), ['', 'slot-taken']);
    assert.equal(world.record().contributions.length, 1);
    assert.equal(world.calls.evaluated, 1, 'the refused roll was never evaluated');
  });

  it('land once when one help is left', async () => {
    open({ record: { settings: groupSettings({ help: { max: 1 } }) } });
    const replies = await Promise.all([help(OWN), help(SECOND)]);
    assert.deepEqual(reasons(replies), ['', 'help-full']);
    assert.equal(world.record().contributions.length, 1);
  });

  it('both land when the check has room for both', async () => {
    open();
    const replies = await Promise.all([help(OWN), help(SECOND)]);
    assert.deepEqual(reasons(replies), ['', '']);
    assert.equal(world.record().contributions.length, 2);
    assert.equal(world.runs.read(HOST, HOST_RUN).runRevision, 5);
  });
});

describe('a roll that lands between a preparation and its settle', () => {
  it('leaves another character’s roll to land', async () => {
    open();
    landsWhileDescribing(contribution('help', SECOND));
    assert.equal((await help(OWN)).success, true);
    assert.equal(world.record().contributions.length, 2);
  });

  it('takes the slot the preparation was for, refused before any roll', async () => {
    open(staged());
    landsWhileDescribing(contribution('stage', SECOND, { stageId: 'a' }));
    assert.equal((await stageRoll(OWN, 'a')).reason, 'slot-taken');
    assert.equal(world.calls.evaluated, 0);
  });

  it('refuses the same character’s second stage when the check refuses it', async () => {
    open(staged({ sameCharacter: 'refused' }));
    landsWhileDescribing(contribution('stage', OWN, { stageId: 'a' }));
    assert.equal((await stageRoll(OWN, 'b')).reason, 'same-character-refused');
    assert.equal(world.calls.evaluated, 0);
  });

  it('prepares the same character’s second stage again, under disadvantage', async () => {
    open({ ...staged({ sameCharacter: 'disadvantage' }), check: { rollFormula: '1d20 + 4' } });
    landsWhileDescribing(contribution('stage', OWN, { stageId: 'a' }));
    assert.equal((await stageRoll(OWN, 'b')).reason, 'prepare-token-invalid');
    assert.equal(world.calls.evaluated, 0, 'the stale preparation rolled nothing');
    const again = await stageRoll(OWN, 'b');
    assert.equal(again.success, true, again.reason);
    assert.equal(world.record().contributions[1].disadvantage, true);
    assert.match(world.calls.formulas.join(','), /^2d20kl/, 'the roll took disadvantage');
  });
});
