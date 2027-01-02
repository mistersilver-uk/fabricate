/**
 * Opening a crafting group check through the real Journal command service and engine
 * (`data-models/spec.md` § Group Check Commands and § Group Check Participation).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { groupCraftWorld, USERS } from './groupCraftWorld.js';

/** Nothing was written: no run, and the ore as it was. */
function assertNothingWritten(world, label) {
  assert.deepEqual(world.manager.getActiveRuns(world.starter), [], `${label}: no run`);
  assert.deepEqual(world.ore(), { 'smith-ore': 5 }, `${label}: no ore taken`);
}

describe('an open', () => {
  it('writes the record on the new run, as the sender opened it', async () => {
    const world = groupCraftWorld({ group: { help: { min: 1, max: 2 } } });
    world.clock.worldTime = 1234;
    const started = await world.start({ asked: [world.ana.uuid, world.ana.uuid] });
    const record = world.record();
    assert.equal(record.id, started.detail.checkId);
    assert.deepEqual(
      [record.status, record.openedAt, record.openedByUserId, record.asked, record.materialsTaken],
      ['open', 1234, USERS.p1.id, [world.ana.uuid], true]
    );
    assert.equal(world.hostRun().completionMode, 'manual');
    assert.deepEqual(world.ore(), { 'smith-ore': 3 });
  });

  it('answers a second open with the first check and writes nothing', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } } });
    const first = await world.start({ asked: [world.ana.uuid] });
    const runs = world.manager.getActiveRuns(world.starter).length;
    const second = await world.start({ asked: [world.ana.uuid] });
    assert.deepEqual(
      [second.reason, second.detail.checkId],
      ['already-open', first.detail.checkId]
    );
    assert.equal(world.manager.getActiveRuns(world.starter).length, runs);
  });

  for (const [label, arrange, group, reason] of [
    [
      'a synthetic token starter',
      (w) => Object.assign(w.starter, { isToken: true }),
      {},
      'token-actor-refused',
    ],
    [
      'a compendium starter',
      (w) => Object.assign(w.starter, { pack: 'world.cast' }),
      {},
      'host-not-found',
    ],
    [
      'an alchemy subject',
      (w) => Object.assign(w.system, { resolutionMode: 'alchemy' }),
      {},
      'group-check-ineligible',
    ],
    [
      'a check open for a duration',
      () => {},
      { openUntil: 'duration', duration: { hours: 1 } },
      'group-duration-unavailable',
    ],
    ['no one asked', (w) => Object.assign(w, { asked: [] }), {}, 'too-few-asked'],
    [
      'a character outside the party',
      (w) => Object.assign(w, { asked: [w.cal.uuid] }),
      {},
      'not-eligible',
    ],
    [
      'a one-roll check the starter makes alone',
      () => {},
      { starterOnly: true },
      'starter-only-one-roll',
    ],
  ]) {
    it(`refuses ${label} with ${reason}, writing nothing`, async () => {
      const { starterOnly, ...settings } = group;
      const world = groupCraftWorld({ group: { help: { min: 0 }, ...settings } });
      world.asked = [world.ana.uuid];
      arrange(world);
      const reply = await world.start({ asked: world.asked, starterOnly });
      assert.equal(reply.reason, reason);
      assertNothingWritten(world, label);
    });
  }

  it('refuses a multi-step recipe as ineligible', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } } });
    const [set] = world.recipe.ingredientSets;
    world.recipe.steps = [0, 1].map((index) => ({
      id: `step-${index}`,
      name: `Step ${index}`,
      ingredientSets: [set],
      resultGroups: world.recipe.resultGroups,
    }));
    const reply = await world.start({ asked: [world.ana.uuid] });
    assert.equal(reply.reason, 'group-check-ineligible');
  });

  it('keeps an ordinary craft of a group subject as it was', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } }, skills: { starter: 10 } });
    const started = await world.start(null);
    assert.deepEqual([started.success, world.record()], [true, null]);
    const crafted = await world.onHost(USERS.p1, 'execute', {
      trigger: 'manual',
      sourceActorUuids: [world.starter.uuid],
    });
    assert.deepEqual([crafted.success, world.blades()], [true, 1]);
  });
});

describe('a check waiting on helpers', () => {
  it('waits when a decline leaves too few, and its starter cancels it', async () => {
    const world = groupCraftWorld({ group: { help: { min: 2, max: 2 } }, skills: { ana: 10 } });
    await world.start({ asked: [world.ana.uuid, world.ben.uuid] });
    assert.equal((await world.decline(world.ben, USERS.p2)).success, true);
    await world.contribute(world.ana, `help:${world.ana.uuid}`, USERS.p2);
    const final = await world.contribute(world.starter, 'final', USERS.p1);
    assert.equal(final.reason, 'helpers-needed');
    assert.equal(world.record().status, 'open');
    const cancelled = await world.cancel();
    assert.deepEqual([cancelled.success, cancelled.refunded], [true, true]);
    assert.deepEqual(world.ore(), { 'smith-ore': 5 });
  });
});

describe('a roll-under fixed-band check', () => {
  it('grades against the band when the check has no DC', async () => {
    const world = groupCraftWorld({
      mode: 'fixed',
      check: {
        type: 'fixed',
        dc: null,
        evaluation: { product: 'sum', direction: 'under', target: { source: 'fixed' } },
        relativeOutcomes: [],
        fixedOutcomes: [
          { id: 'low', name: 'Low', start: 1, end: 13, success: true },
          { id: 'high', name: 'High', start: 14, end: 60, success: false },
        ],
      },
      groups: ['Low', 'High'],
      group: { help: { min: 1 } },
    });
    await world.start({ asked: [world.ana.uuid] });
    await world.contribute(world.ana, `help:${world.ana.uuid}`, USERS.p2);
    const final = await world.contribute(world.starter, 'final', USERS.p1);
    assert.equal(final.detail.finished, true, final.detail.finishReason);
    // The d20 lands 11 with no skill, inside the 1 to 13 band.
    assert.equal(world.historyRun().steps[0].lastCheckResult.data.outcomeId, 'low');
  });
});
