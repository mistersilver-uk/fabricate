/**
 * Which commands the Journal run command service lets make their own execution grants in the
 * claimed command: only a group `contribute` and `finish`, whose craft needs them.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { createJournalRunCommandService } from '../../src/systems/journalRunCommands.js';

it('hands a grant maker to contribute and finish only', async () => {
  const gm = { id: 'gm', isGM: true };
  const actor = { uuid: 'Actor.a', testUserPermission: () => true };
  const run = { id: 'run-1', lifecycleVersion: 1, runRevision: 3, status: 'inProgress' };
  const seen = {};
  const record = (action) => async (command) => {
    seen[action] = typeof command.createExecutionGrant === 'function';
    return { success: true };
  };
  const actions = ['execute', 'cancel', 'contribute', 'finish', 'openGroup', 'decline'];
  const service = createJournalRunCommandService({
    authority: {
      availability: () => ({ available: true, reason: null }),
      run: async (_request, handler) =>
        handler({
          createExecutionGrant: () => ({ grant: true }),
          issuePrepareToken: () => 'token',
          consumePrepareToken: () => ({}),
          releasePrepareToken: () => true,
        }),
      consumeExecutionGrant: (grant) => grant?.grant === true,
    },
    currentUser: () => gm,
    activeGM: () => gm,
    getUser: (id) => (id === 'gm' ? gm : null),
    resolveUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
    emit: () => {},
    randomId: () => 'id',
    operations: {
      crafting: {
        getRun: () => run,
        ...Object.fromEntries(actions.map((action) => [action, record(action)])),
      },
    },
  });
  for (const action of actions) {
    await service.handleRequest(
      {
        sessionId: 's',
        requestId: `req-${action}`,
        actorUuid: actor.uuid,
        runType: 'crafting',
        runId: run.id,
        expectedRevision: ['contribute', 'decline'].includes(action) ? 0 : 3,
        action,
        payload: { host: { actorUuid: actor.uuid }, contributionKey: 'final' },
      },
      'gm'
    );
  }
  assert.deepEqual(seen, {
    execute: false,
    cancel: false,
    contribute: true,
    finish: true,
    openGroup: false,
    decline: false,
  });
});
