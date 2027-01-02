/**
 * The group check Journal commands through both realms over a seeded host run: a `contribute` is
 * described, evaluated and recorded on the GM for the rolling character, each rule refuses before
 * any roll, and every other action on the host run is held back while its check is open.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  DC,
  HOST,
  HOST_RUN,
  OUTSIDER,
  OWN,
  ROLLED,
  SECOND,
  groupCommandWorld,
  hostRun,
} from './groupCommandWorld.js';
import { closedAs, contribution, groupSettings, stagedSettings } from './openCheckFixtures.js';

let world = null;
afterEach(() => {
  world?.restore();
  world = null;
});

const open = (options = {}) => {
  world = groupCommandWorld(options);
  return world;
};
const help = (actorUuid, payload = {}) =>
  world.group('contribute', actorUuid, { contributionKey: `help:${actorUuid}`, ...payload });
const stageRoll = (actorUuid, stageId) =>
  world.group('contribute', actorUuid, { contributionKey: `stage:${stageId}` });

describe('a contribution', () => {
  it('is described and evaluated for the roller, against the starter, and recorded once', async () => {
    open();
    const reply = await help(OWN);
    assert.equal(reply.success, true, reply.reason);
    assert.deepEqual(world.calls.described, [OWN, HOST], 'the roller, then the anchor');
    assert.equal(world.calls.evaluated, 1);
    assert.equal(world.runs.read(HOST, HOST_RUN).runRevision, 4, 'one write advanced the run');
    const [stored] = world.record().contributions;
    assert.equal(stored.key, `help:${OWN}`);
    assert.equal(stored.role, 'help');
    assert.equal(stored.actorUuid, OWN);
    assert.equal(stored.userId, 'player', 'the attested sender, not the executing GM');
    assert.equal(stored.total, ROLLED);
    assert.equal(stored.recordedAt, 500);
    assert.deepEqual(reply.detail, { contributionKey: `help:${OWN}`, complete: false });
  });

  it('stores a private roll without its verdict, help or dice, and no target rolling high', async () => {
    open();
    await help(OWN);
    const [stored] = world.record().contributions;
    assert.equal(stored.private, true, 'an unprompted roll is a self roll');
    for (const field of ['passed', 'adds', 'diceGroups', 'target']) {
      assert.ok(!(field in stored), `${field} is not stored`);
    }
  });

  it('is private when the roller may not see the subject', async () => {
    open({ visible: false });
    await help(OWN);
    assert.equal(world.record().contributions[0].private, true);
  });

  it('keeps its own target on a roll-under check', async () => {
    open({ check: { evaluation: { product: 'sum', direction: 'under' } } });
    const reply = await help(OWN);
    assert.equal(reply.success, true, reply.reason);
    assert.equal(world.record().contributions[0].target, DC);
  });

  it('ignores every fact the client sends', async () => {
    open();
    await help(OWN, {
      contributionKey: `help:${SECOND}`,
      total: 99,
      adds: 9,
      passed: true,
      disadvantage: false,
      private: false,
      role: 'final',
      modifierIds: ['other'],
    });
    const [stored] = world.record().contributions;
    assert.equal(stored.key, `help:${OWN}`, 'a help key names the roller');
    assert.equal(stored.role, 'help');
    assert.equal(stored.total, ROLLED);
    assert.equal(stored.private, true);
  });

  it('answers already-contributed to a replay, rolling and writing nothing', async () => {
    open();
    await help(OWN);
    const reply = await help(OWN);
    assert.equal(reply.reason, 'already-contributed');
    assert.equal(reply.detail, undefined, 'an unprompted self roll’s total is not repeated');
    assert.ok(!reply.rollHandoff && !reply.checkRequired, 'no roll was prepared or handed back');
    assert.equal(world.calls.evaluated, 1);
    assert.equal(world.runs.writes, 1);
  });

  it('answers a retried stage with that stage’s own total, not another the character rolled', async () => {
    open({ record: { settings: stagedSettings(['a', 'b']), asked: [] } });
    const rolled = [
      contribution('stage', OWN, { stageId: 'a', total: 3 }),
      contribution('stage', OWN, { stageId: 'b', total: 9 }),
    ];
    world.runs.patch(HOST, HOST_RUN, { groupCheck: { ...world.record(), contributions: rolled } });
    const reply = await stageRoll(OWN, 'b');
    assert.equal(reply.reason, 'already-contributed');
    assert.deepEqual(reply.detail, { total: 9 });
  });

  it('answers slot-taken to a stage another character rolled, before any roll', async () => {
    open({ record: { settings: stagedSettings(['a', 'b']), asked: [] } });
    assert.equal((await stageRoll(OWN, 'a')).success, true);
    const reply = await stageRoll(SECOND, 'a');
    assert.equal(reply.reason, 'slot-taken');
    assert.equal(world.calls.evaluated, 1);
  });

  it('lets a character who declined a staged check roll a stage open to anyone', async () => {
    open({ record: { settings: stagedSettings(['a', 'b']), asked: [] } });
    assert.equal((await world.group('decline', SECOND)).success, true);
    assert.deepEqual(world.record().declined, [SECOND]);
    const reply = await stageRoll(SECOND, 'a');
    assert.equal(reply.success, true, reply.reason);
  });

  it('records a decline, after which the character may not help', async () => {
    open();
    assert.equal((await world.group('decline', SECOND)).success, true);
    assert.equal((await help(SECOND)).reason, 'helper-declined');
    assert.equal(world.calls.evaluated, 0);
  });

  it('refuses the final roll until enough characters have helped', async () => {
    open({ hostOwner: 'player', record: { settings: groupSettings({ help: { min: 1 } }) } });
    const final = () =>
      world.group('contribute', HOST, { contributionKey: 'final' }).then((reply) => reply.reason);
    assert.equal(await final(), 'helpers-needed');
    await help(OWN);
    assert.equal(await final(), null);
    assert.equal(world.record().contributions.length, 2);
  });

  it('closes the check to the other asked helper once the final roll follows one help', async () => {
    open({ hostOwner: 'player', record: { settings: groupSettings({ help: { min: 1 } }) } });
    await help(OWN);
    const final = await world.group('contribute', HOST, { contributionKey: 'final' });
    assert.equal(final.detail.complete, true);
    assert.equal((await help(SECOND)).reason, 'check-complete');
    assert.equal(world.record().contributions.length, 2);
  });

  it('answers complete once the roll that completes the check is recorded', async () => {
    open({ hostOwner: 'player' });
    const reply = await world.group('contribute', HOST, { contributionKey: 'final' });
    assert.equal(reply.detail.complete, true);
    assert.equal((await help(OWN)).reason, 'check-complete');
  });
});

describe('the command’s sender and authority', () => {
  it('records the GM’s own user id when a GM answers for a character', async () => {
    open();
    const reply = await world.groupAsGm('contribute', OWN, { contributionKey: `help:${OWN}` });
    assert.equal(reply.success, true, reply.reason);
    assert.equal(world.record().contributions[0].userId, 'gm');
  });

  it('refuses a sender the GM cannot resolve, writing nothing', async () => {
    open();
    const resolve = world.users.get;
    world.users.get = (id) => (id === 'player' ? null : resolve(id));
    assert.equal((await help(OWN)).reason, 'unknown-sender');
    assert.equal(world.runs.writes, 0);
  });

  it('answers active-gm-missing with no active GM, persisting nothing and leaving the check open', async () => {
    open();
    world.users.activeGM = null;
    assert.equal((await help(OWN)).reason, 'active-gm-missing');
    assert.equal(world.runs.writes, 0);
    assert.equal(world.record().status, 'open');
  });

  it('refuses a synthetic token actor whose id equals its base actor’s', async () => {
    const token = {
      uuid: 'Scene.s.Token.t.Actor.b',
      id: 'b',
      isToken: true,
      hasPlayerOwner: true,
      items: [],
      getRollData: () => ({}),
      testUserPermission: (user, level) => level === 'OWNER' && user?.id === 'player',
    };
    open({ extraActors: [token], record: { asked: [OWN, SECOND, token.uuid] } });
    const reply = await world.group('contribute', token.uuid, {
      contributionKey: `help:${token.uuid}`,
    });
    assert.equal(reply.reason, 'token-actor-refused');
    assert.equal(world.calls.evaluated, 0);
  });
});

describe('the guard before the roll', () => {
  for (const [name, record, reason] of [
    ['a cancelled check', closedAs('cancelled'), 'check-closed'],
    ['an expired check', { expiresAt: 400 }, 'check-expired'],
    ['a character not asked', { asked: [SECOND] }, 'not-asked'],
  ]) {
    it(`refuses ${name} with ${reason}, rolling nothing`, async () => {
      open({ record });
      assert.equal((await help(OWN)).reason, reason);
      assert.equal(world.calls.evaluated, 0);
      assert.equal(world.runs.writes, 0);
    });
  }

  it('re-reads the host under the claim, so a check closed after the prompt takes no roll', async () => {
    open();
    world.calls.onDescribe = () => {
      world.calls.onDescribe = null;
      world.runs.patch(HOST, HOST_RUN, {
        groupCheck: { ...world.record(), ...closedAs('cancelled') },
      });
    };
    const reply = await help(OWN);
    assert.equal(reply.reason, 'check-closed');
    assert.equal(world.calls.evaluated, 0, 'no roll was evaluated');
    assert.ok(!reply.rollHandoff, 'no roll was handed back');
  });

  it('runs the rules again at the commit, so a slot filled during the roll is not written', async () => {
    open();
    world.calls.onEvaluate = () => {
      world.calls.onEvaluate = null;
      const taken = contribution('help', OWN, { userId: 'other-tab' });
      world.runs.patch(HOST, HOST_RUN, {
        groupCheck: { ...world.record(), contributions: [taken] },
      });
    };
    const reply = await help(OWN);
    assert.equal(reply.reason, 'already-contributed');
    assert.equal(world.calls.evaluated, 1);
    assert.equal(world.runs.writes, 0);
    assert.equal(world.record().contributions[0].userId, 'other-tab');
  });

  it('is not bound to the host revision', async () => {
    open();
    world.runs.patch(HOST, HOST_RUN, { runRevision: 40 });
    assert.equal((await help(OWN)).success, true);
  });

  it('refuses a roller addressed to an actor the sender does not own', async () => {
    open();
    assert.equal((await help(HOST)).reason, 'owner-required');
  });

  it('refuses a token actor as contributor and as starter', async () => {
    open();
    world.second.isToken = true;
    assert.equal((await help(SECOND)).reason, 'token-actor-refused');
    world.second.isToken = false;
    world.host.isToken = true;
    assert.equal((await help(OWN)).reason, 'token-actor-refused');
    assert.equal(world.calls.evaluated, 0);
  });

  it('refuses a character who is in no party with the starter', async () => {
    open({ record: { asked: [OWN, SECOND, OUTSIDER] } });
    assert.equal((await help(OUTSIDER)).reason, 'not-eligible');
  });

  it('answers host-not-found when the host actor is gone', async () => {
    open();
    const reply = await world.send({
      actorUuid: OWN,
      runId: HOST_RUN,
      expectedRevision: 0,
      action: 'contribute',
      payload: { host: { actorUuid: 'Actor.gone' }, contributionKey: `help:${OWN}` },
    });
    assert.equal(reply.reason, 'host-not-found');
  });
});

describe('the host run while its check is open', () => {
  const host = (action, payload = {}) =>
    world.send({ actorUuid: HOST, runId: HOST_RUN, expectedRevision: 3, action, payload });

  for (const [action, payload] of [
    ['execute', { trigger: 'manual' }],
    ['execute', { trigger: 'worldTime' }],
    ['setSelection', { stepIndex: 0, selectionPlan: { selectedIngredientSetId: 'set' } }],
    ['cancel', {}],
    ['pause', {}],
    ['takeAction', { actionId: 'hammer', attemptId: 'attempt-1' }],
    ['settleRest', {}],
    ['advanceTime', {}],
  ]) {
    it(`refuses ${action} ${JSON.stringify(payload)} with group-check-open`, async () => {
      open({ hostOwner: 'player' });
      assert.equal((await host(action, payload)).reason, 'group-check-open');
      assert.equal(world.runs.writes, 0);
    });
  }

  /** `action`'s refusal, reason and code, on a host run that never held a check. */
  async function ordinaryRefusal(action, payload) {
    const plain = groupCommandWorld({ hostOwner: 'player' });
    plain.runs.seed(HOST, hostRun(null));
    try {
      const reply = await plain.send({
        actorUuid: HOST,
        runId: HOST_RUN,
        expectedRevision: 3,
        action,
        payload,
      });
      return [reply.reason, reply.code];
    } finally {
      plain.restore();
    }
  }
  const refusalOf = (reply) => [reply.reason, reply.code];

  it('answers the ordinary reasons once the run holds no check', async () => {
    const ordinary = await ordinaryRefusal('pause', {});
    open({ hostOwner: 'player' });
    world.runs.patch(HOST, HOST_RUN, { groupCheck: undefined });
    assert.deepEqual(refusalOf(await host('pause')), ordinary);
  });

  it('leaves an award choice to its own authorization', async () => {
    const payload = { choiceId: 'c', picks: [] };
    const ordinary = await ordinaryRefusal('chooseAward', payload);
    open({ hostOwner: 'player' });
    assert.deepEqual(refusalOf(await host('chooseAward', payload)), ordinary);
  });

  it('lets a prepared roll be released, which spends nothing', async () => {
    const payload = { prepareToken: 'stale', releases: 'execute' };
    open({ hostOwner: 'player' });
    assert.equal((await host('releaseCheck', payload)).reason, 'prepare-token-invalid');
    assert.equal(world.runs.writes, 0);
  });

  for (const action of ['openGroup', 'finish']) {
    it(`answers ${action} unsupported-operation until checks can open and finish`, async () => {
      open({ hostOwner: 'player' });
      const reply = await host(action, { host: { actorUuid: HOST } });
      assert.equal(reply.reason, 'unsupported-operation');
      assert.equal(world.runs.writes, 0);
    });
  }
});

describe('a stage assignment', () => {
  const assigned = (assignments) =>
    open({ record: { settings: stagedSettings(['a', 'b']), asked: [], assignments } });

  it('refuses another character the stage assigned to someone else', async () => {
    assigned({ a: SECOND });
    assert.equal((await stageRoll(OWN, 'a')).reason, 'stage-assigned');
    assert.equal(world.calls.evaluated, 0);
    assert.equal((await stageRoll(SECOND, 'a')).success, true);
  });

  it('reads as open to anyone once it names a character no longer eligible', async () => {
    assigned({ a: OUTSIDER });
    const reply = await stageRoll(OWN, 'a');
    assert.equal(reply.success, true, reply.reason);
  });
});

describe('the host run lookup', () => {
  it('reads a stage contribution only once the check holds it', async () => {
    open({ record: { settings: stagedSettings(['a', 'b']), asked: [] } });
    world.runs.patch(HOST, HOST_RUN, {
      groupCheck: {
        ...world.record(),
        contributions: [contribution('stage', SECOND, { stageId: 'a' })],
      },
    });
    assert.equal((await stageRoll(OWN, 'a')).reason, 'slot-taken');
    assert.equal((await stageRoll(OWN, 'b')).success, true);
  });
});
