/**
 * The engine's posted card says a pick is owed when the run holds one, and a run whose card hides
 * its facts, an opaque blind run or one whose task stays hidden from the player, says nothing of it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';

const LINE = 'data-reward-kind="awardChoice"';
const owed = [{ choiceId: 'cg', count: 1, alternatives: [{ id: 'm1' }] }];

/** The content of the one card the engine posts for `run`, under `guards`. */
async function posted(run, guards = {}) {
  const created = [];
  const saved = { game: globalThis.game, ChatMessage: globalThis.ChatMessage };
  Object.assign(globalThis, {
    game: { user: { id: 'user-1' } },
    ChatMessage: {
      create: async (data) => {
        created.push(data);
      },
      getSpeaker: ({ actor } = {}) => ({ alias: actor?.name ?? '' }),
    },
  });
  const engine = new GatheringEngine({ systemManager: { getItems: () => [] } });
  try {
    await engine._postGatheringChatMessage({
      actor: { name: 'Aria', uuid: 'Actor.aria' },
      system: { id: 'sys-1', features: { chatOutput: true } },
      task: { id: 'task-1', name: 'Forage' },
      status: 'succeeded',
      createdResults: [],
      usedTools: [],
      checkResult: { items: [] },
      run,
      ...guards,
    });
  } finally {
    Object.assign(globalThis, saved);
  }
  assert.equal(created.length, 1, 'one card');
  return created[0].content;
}

test('a run still owing a pick posts the pending line, and a settled one does not', async () => {
  assert.equal((await posted({ pendingAwardChoices: owed })).includes(LINE), true);
  const settled = [{ ...owed[0], settledAt: 1, outcome: 'awarded', picks: ['m1'] }];
  assert.equal((await posted({ pendingAwardChoices: settled })).includes(LINE), false);
  assert.equal((await posted({})).includes(LINE), false);
});

test("an opaque blind run's card draws no pending line", async () => {
  const content = await posted({ pendingAwardChoices: owed }, { opaqueBlind: true });
  assert.equal(content.includes(LINE), false);
});

test('a run whose task stays hidden draws no pending line', async () => {
  const content = await posted({ pendingAwardChoices: owed }, { identityHidden: true });
  assert.equal(content.includes(LINE), false);
});
