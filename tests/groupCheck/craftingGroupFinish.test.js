/**
 * The craft a complete crafting group check applies, through the real Journal command service and
 * engine (`data-models/spec.md` § Group Check Open, Finish and Cancel, and `resolution-modes/spec.md`
 * § Combined Group Result).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { countEvaluation } from '../helpers/countFixtures.js';

import { ANVIL_STATION, groupCraftWorld, USERS } from './groupCraftWorld.js';
import { once } from './groupFaults.js';

const TIERS = [
  { id: 'fine', name: 'Fine', success: true, breakTools: false, dc: 0 },
  { id: 'botch', name: 'Botch', success: false, breakTools: false, dc: -5 },
];
const BANDS = [
  { id: 'low', name: 'Low', start: 1, end: 13, success: false },
  { id: 'high', name: 'High', start: 14, end: 60, success: true },
];
const UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };

/** Each check family, as world options. */
const FAMILIES = {
  over: {},
  under: { check: { evaluation: UNDER } },
  count: { countFaces: [9, 3], check: { rollFormula: '', evaluation: countEvaluation() } },
  'relative routed': {
    mode: 'relative',
    check: { type: 'relative', relativeOutcomes: TIERS, fixedOutcomes: [] },
    groups: ['Fine', 'Botch'],
  },
  'fixed routed': {
    mode: 'fixed',
    check: { type: 'fixed', relativeOutcomes: [], fixedOutcomes: BANDS },
    groups: ['Low', 'High'],
  },
  progressive: { mode: 'progressive', check: { awardMode: 'equal' } },
};

/** The verdict of a graded check, without the roll that made it. */
function verdict(result) {
  const { success, outcome, value, data } = result ?? {};
  return {
    success,
    outcome,
    value,
    target: data?.target,
    margin: data?.margin,
    id: data?.outcomeId,
  };
}

/** The archived run's graded check. */
const graded = (world) => world.historyRun()?.steps?.[0]?.lastCheckResult;

/** A one-roll check asking Ana, opened by the starter. */
async function openOneRoll(world) {
  const started = await world.start({ asked: [world.ana.uuid] });
  assert.equal(started.success, true, started.reason);
  return started;
}

describe('the finish grades the combined roll as the engine grades a craft', () => {
  for (const [family, options] of Object.entries(FAMILIES)) {
    it(`grades a ${family} check as a solo craft of the same roll`, async () => {
      const group = groupCraftWorld({
        ...options,
        group: { help: { min: 0 } },
        skills: { starter: 5 },
      });
      await openOneRoll(group);
      const rolled = await group.contribute(group.starter, 'final', USERS.p1);
      assert.equal(rolled.detail.finished, true);
      const solo = groupCraftWorld({ ...options, skills: { starter: 5 } });
      await solo.start(null);
      await solo.onHost(USERS.p1, 'execute', {
        trigger: 'manual',
        sourceActorUuids: [solo.starter.uuid],
      });
      assert.ok(graded(solo), 'the solo craft is graded');
      assert.deepEqual(verdict(graded(group)), verdict(graded(solo)));
      assert.equal(group.historyRun().status, solo.historyRun().status);
    });
  }

  it('includes the help a helper rolled', async () => {
    const world = groupCraftWorld({ group: { help: { min: 1 } }, skills: { starter: 0, ana: 10 } });
    await openOneRoll(world);
    await world.contribute(world.ana, `help:${world.ana.uuid}`, USERS.p2);
    await world.contribute(world.starter, 'final', USERS.p1);
    const [, final] = world.historyRun().groupCheck.contributions;
    const { amount } = world.historyRun().groupCheck.settings.help;
    // Ana's roll passes the DC, so her help adds the fixed amount to the starter's total.
    assert.equal(graded(world).value, final.total + amount);
  });
});

describe('the completing roll', () => {
  it('crafts once in the same command, under a grant for the host and the recorded revision', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } }, skills: { starter: 5 } });
    await openOneRoll(world);
    const recorded = [];
    const update = world.manager.updateRun.bind(world.manager);
    world.manager.updateRun = async (actor, run, options) => {
      const written = await update(actor, run, options);
      if (written?.groupCheck?.contributions?.length) recorded.push(written.runRevision);
      return written;
    };
    const consumed = [];
    const authority = world.engine.versionedRunAuthority;
    const consume = authority.consumeExecutionGrant;
    authority.consumeExecutionGrant = (grant, expected) => {
      consumed.push({ ...expected, actor: expected.actor?.uuid });
      return consume(grant, expected);
    };
    const reply = await world.contribute(world.starter, 'final', USERS.p1);
    assert.equal(reply.detail.finished, true);
    const execute = consumed.filter((entry) => entry.operation === 'execute');
    assert.equal(execute.length, 1, 'one craft');
    assert.deepEqual(
      [execute[0].actor, execute[0].runId, execute[0].expectedRevision],
      [world.starter.uuid, world.runId, recorded.at(-1)]
    );
    assert.equal(world.blades(), 1);
    assert.equal(world.historyRun().groupCheck.status, 'finished');
    assert.equal(world.historyRun().groupCheck.closeReason, 'finished');
  });

  it('leaves the check open and complete when the craft is refused, and finish crafts once', async () => {
    const world = groupCraftWorld({
      group: { rollShape: 'stages', stages: [{ id: 'a' }, { id: 'b' }] },
      skills: { starter: 5, ana: 5 },
    });
    assert.equal((await world.start({})).success, true);
    await world.contribute(world.ana, 'stage:a', USERS.p2);
    const execute = world.engine.executeVersionedStage;
    world.engine.executeVersionedStage = async () => ({ success: false, reason: 'refused-once' });
    const last = await world.contribute(world.starter, 'stage:b', USERS.p1);
    world.engine.executeVersionedStage = execute;
    assert.deepEqual([last.success, last.detail.finished], [true, false]);
    assert.equal(world.record().status, 'open');
    assert.equal((await world.contribute(world.ben, 'stage:a', USERS.p2)).reason, 'slot-taken');
    assert.equal((await world.finish(USERS.p2)).success, false, 'a helper may not finish');
    const finished = await world.finish(USERS.p1);
    assert.deepEqual([finished.success, finished.detail.finished], [true, true]);
    assert.equal(world.blades(), 1);
    assert.equal((await world.finish(USERS.gm)).reason, 'check-closed');
    assert.equal(world.blades(), 1, 'one craft');
    assert.equal(
      (await world.contribute(world.ben, `help:${world.ben.uuid}`, USERS.p2)).reason,
      'check-closed'
    );
  });

  it('lets any GM finish a complete check after its expiry, and a cancel then forfeits', async () => {
    for (const close of ['finish', 'cancel']) {
      const world = groupCraftWorld({ group: { help: { min: 0 } }, skills: { starter: 5 } });
      await openOneRoll(world);
      const execute = world.engine.executeVersionedStage;
      world.engine.executeVersionedStage = async () => ({ success: false });
      await world.contribute(world.starter, 'final', USERS.p1);
      world.engine.executeVersionedStage = execute;
      const run = world.hostRun();
      await world.manager.updateRun(world.starter, {
        ...run,
        groupCheck: { ...run.groupCheck, expiresAt: 1500 },
      });
      world.clock.worldTime = 2000;
      const before = world.ore();
      const reply = close === 'finish' ? await world.finish(USERS.gm) : await world.cancel();
      assert.equal(reply.success, true, `${close}: ${reply.reason} ${reply.message}`);
      if (close === 'finish') assert.equal(world.blades(), 1);
      else assert.deepEqual([world.ore(), world.blades(), reply.refunded], [before, 0, false]);
    }
  });
});

describe('a finish sent by another user', () => {
  it('grades as the user who opened the check, whoever sends it', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } }, skills: { starter: 5 } });
    await world.start({ asked: [world.ana.uuid] });
    once(world.engine, 'executeVersionedStage', async () => ({ success: false }));
    await world.contribute(world.starter, 'final', USERS.p1);
    const viewers = [];
    const visible = world.visibility.getVisibleRecipes;
    world.visibility.getVisibleRecipes = (args) => {
      viewers.push(args.viewer?.id);
      return visible(args);
    };
    const finished = await world.finish(USERS.gm);
    assert.equal(finished.detail.finished, true);
    assert.deepEqual([...new Set(viewers)], [USERS.p1.id]);
  });
});

describe('a Tool station', () => {
  /** A contribute or finish on the host run, carrying `presentTools` when it is given. */
  const onHost = (world, action, presentTools, extra = {}) =>
    world.send(USERS.p1, {
      actorUuid: world.starter.uuid,
      runId: world.runId,
      expectedRevision: action === 'finish' ? world.hostRun().runRevision : 0,
      action,
      payload: {
        host: { actorUuid: world.starter.uuid },
        ...extra,
        ...(presentTools && { presentTools }),
      },
    });

  it('supplies the Tool an open takes its materials under', async () => {
    const bare = groupCraftWorld({ station: true, group: { help: { min: 0 } } });
    assert.equal((await bare.start({ asked: [bare.ana.uuid] })).success, false);
    const world = groupCraftWorld({ station: true, group: { help: { min: 0 } } });
    const opened = await world.start(
      { asked: [world.ana.uuid] },
      { payload: { presentTools: ANVIL_STATION } }
    );
    assert.equal(opened.success, true, opened.message);
    assert.deepEqual(world.ore(), { 'smith-ore': 3 });
  });

  it('is what the finish crafts under, and what the final roll takes under', async () => {
    const world = groupCraftWorld({
      station: true,
      group: { help: { min: 0 }, setAside: false },
      skills: { starter: 10 },
    });
    await world.start({ asked: [world.ana.uuid] });
    const bare = await onHost(world, 'contribute', null, { contributionKey: 'final' });
    assert.equal(bare.reason, 'materials-unavailable');
    const rolled = await onHost(world, 'contribute', ANVIL_STATION, { contributionKey: 'final' });
    assert.deepEqual([rolled.detail.finished, world.blades()], [true, 1]);
  });

  it('lets a finish carry the station the completing roll lacked', async () => {
    const world = groupCraftWorld({
      station: true,
      group: { help: { min: 0 } },
      skills: { starter: 10 },
    });
    await world.start({ asked: [world.ana.uuid] }, { payload: { presentTools: ANVIL_STATION } });
    const rolled = await onHost(world, 'contribute', null, { contributionKey: 'final' });
    assert.deepEqual([rolled.detail.finished, world.blades()], [false, 0]);
    const finished = await onHost(world, 'finish', ANVIL_STATION);
    assert.deepEqual([finished.detail.finished, world.blades()], [true, 1]);
  });
});

describe('a timed stage', () => {
  it('takes its inputs once when it begins, and opens its check once it is ready', async () => {
    const world = groupCraftWorld({
      time: { minutes: 0, hours: 1, days: 0 },
      group: { help: { min: 0 }, setAside: false },
      skills: { starter: 5 },
    });
    const started = await world.start({ asked: [world.ana.uuid] });
    assert.equal(started.success, true, started.reason);
    assert.deepEqual(world.ore(), { 'smith-ore': 3 });
    assert.equal(world.record(), null);
    const early = await world.onHost(USERS.p1, 'openGroup', { group: { asked: [world.ana.uuid] } });
    assert.equal(early.reason, 'group-stage-not-ready');
    world.clock.worldTime += 3600;
    const opened = await world.onHost(USERS.p1, 'openGroup', {
      group: { asked: [world.ana.uuid] },
    });
    assert.equal(opened.success, true, opened.reason);
    assert.equal(world.record().materialsTaken, true);
    const again = await world.onHost(USERS.p1, 'openGroup', { group: { asked: [world.ana.uuid] } });
    assert.deepEqual(
      [again.reason, again.detail?.checkId],
      ['already-open', opened.detail.checkId]
    );
    await world.contribute(world.starter, 'final', USERS.p1);
    assert.deepEqual([world.ore(), world.blades()], [{ 'smith-ore': 3 }, 1]);
  });
});
