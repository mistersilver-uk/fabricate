/**
 * The Journal command each public group check action sends (`craftingGroupCommand`).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { craftingGroupCommand } from '../../src/systems/groupCheck/craftingGroupCommand.js';

const actor = { uuid: 'Actor.ana' };
const host = { uuid: 'Actor.smith' };
const hostRun = { runRevision: 4, componentSourceActorUuids: ['Actor.smith', 'Actor.ana'] };

test('an open starts the recipe for the actor with the group payload', () => {
  const command = craftingGroupCommand('open', {
    actor: host,
    host,
    hostRun: null,
    runId: '',
    options: { recipeId: 'blade', group: { asked: ['Actor.ana'] } },
  });
  assert.deepEqual(command, {
    action: 'start',
    runType: 'crafting',
    actorUuid: host.uuid,
    runId: '',
    expectedRevision: 0,
    payload: { recipeId: 'blade', group: { asked: ['Actor.ana'] }, sourceActorUuids: [host.uuid] },
  });
});

test('a host command binds the host run revision, and a roll never does', () => {
  for (const action of ['openGroup', 'finish', 'cancel']) {
    const command = craftingGroupCommand(action, { actor: host, host, hostRun, runId: 'r1' });
    assert.deepEqual([command.action, command.runId, command.expectedRevision], [action, 'r1', 4]);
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
