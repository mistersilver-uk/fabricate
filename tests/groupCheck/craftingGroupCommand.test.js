/**
 * The Journal command each public group check action sends (`craftingGroupCommand`).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { craftingGroupCommand } from '../../src/systems/groupCheck/craftingGroupCommand.js';

const actor = { uuid: 'Actor.ana' };
const host = { uuid: 'Actor.smith' };
const hostRun = { runRevision: 4, componentSourceActorUuids: ['Actor.smith', 'Actor.ana'] };

test('an open starts the recipe for the actor with its component sources and station', () => {
  const station = { systemId: 'forge', toolIds: ['anvil'] };
  const command = craftingGroupCommand('open', {
    actor: host,
    host,
    hostRun: null,
    runId: '',
    sources: [host, actor],
    options: { recipeId: 'blade', group: { asked: ['Actor.ana'] }, presentTools: station },
  });
  assert.deepEqual(command, {
    action: 'start',
    runType: 'crafting',
    actorUuid: host.uuid,
    runId: '',
    expectedRevision: 0,
    payload: {
      recipeId: 'blade',
      group: { asked: ['Actor.ana'] },
      sourceActorUuids: [host.uuid, actor.uuid],
      presentTools: station,
    },
  });
  const alone = craftingGroupCommand('open', { actor: host, host, hostRun: null, runId: '' });
  assert.deepEqual(alone.payload.sourceActorUuids, [host.uuid]);
});

test('a host command is addressed to the host and binds its revision; a roll never does', () => {
  for (const action of ['openGroup', 'finish', 'cancel']) {
    const command = craftingGroupCommand(action, { actor, host, hostRun, runId: 'r1' });
    assert.deepEqual(
      [command.action, command.actorUuid, command.runId, command.expectedRevision],
      [action, host.uuid, 'r1', 4]
    );
  }
  for (const action of ['contribute', 'decline']) {
    const command = craftingGroupCommand(action, {
      actor,
      host,
      hostRun,
      runId: 'r1',
      options: { contributionKey: 'final' },
    });
    assert.deepEqual(
      [
        command.actorUuid,
        command.expectedRevision,
        command.payload.host,
        command.payload.contributionKey,
      ],
      [actor.uuid, 0, { actorUuid: host.uuid }, 'final']
    );
    assert.deepEqual(command.payload.sourceActorUuids, hostRun.componentSourceActorUuids);
  }
});

test('its commands open, help, finish and cancel a check through the Journal service', async () => {
  const { groupCraftWorld, USERS } = await import('./groupCraftWorld.js');
  const world = groupCraftWorld({
    ore: 4,
    group: { help: { min: 1 } },
    skills: { starter: 5, ana: 5 },
  });
  const { starter, ana } = world;
  const build = (action, actor, options) =>
    craftingGroupCommand(action, {
      actor,
      host: starter,
      hostRun: world.hostRun(),
      runId: world.runId ?? '',
      options,
    });
  const opened = await world.send(
    USERS.p1,
    build('open', starter, { recipeId: 'blade', group: { asked: [ana.uuid] } })
  );
  assert.equal(opened.success, true, opened.reason);
  world.runId = opened.runId;
  const help = `help:${ana.uuid}`;
  const helped = await world.send(USERS.p2, build('contribute', ana, { contributionKey: help }));
  assert.equal(helped.success, true, helped.reason);
  const rolled = await world.send(
    USERS.p1,
    build('contribute', starter, { contributionKey: 'final' })
  );
  assert.equal(rolled.detail.finished, true, rolled.detail.finishReason);
  assert.equal(world.blades(), 1);

  const second = await world.send(
    USERS.p1,
    build('open', starter, { recipeId: 'blade', group: { asked: [ana.uuid] } })
  );
  world.runId = second.runId;
  // A cancel built for another acting character still reaches the host run.
  const cancelled = await world.send(USERS.gm, build('cancel', ana, {}));
  assert.deepEqual([cancelled.success, cancelled.refunded], [true, true], cancelled.reason);
  const ore = Object.values(world.ore()).reduce((sum, quantity) => sum + quantity, 0);
  assert.equal(ore, 4 - 2, 'the first check spent two ore and the second returned its two');
});
