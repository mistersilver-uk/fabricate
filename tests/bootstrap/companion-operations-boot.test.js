/**
 * The companion operation service the real boot composes, reached on the lab world's run ledger:
 * the elected GM's submission runs its effects through the executor bootstrap wires, and a GM
 * browser that is not elected answers nothing and writes nothing.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ASSISTANT_GM, asLabUser } from '../helpers/bootContractProbes.js';
import { applyDocumentUpdate, rewardPlan } from '../helpers/companionRewardWorld.js';
import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';

const OPERATION_ID = 'BootWiredOp00001';
const ACTOR_ID = 'lab-actor-brenna';
const RECIPE_ID = 'hb-r-healing';
const LEDGER_ID = 'lab-run-authority';
const REQUEST_KIND = 'fabricate.companionOperation.request';

/**
 * The lab ledger lacks the page update and server read an operation record needs; this stands in
 * for both over the same in-memory pages.
 */
function serveLedger(ledger) {
  ledger.updateEmbeddedDocuments = async (_type, updates) =>
    updates.map((update) => {
      const page = ledger.pages.get(update._id);
      applyDocumentUpdate(page, update);
      return page;
    });
  globalThis.CONFIG.DatabaseBackend = { get: async () => [ledger] };
}

const recordOf = (ledger) =>
  ledger.pages.get(OPERATION_ID)?.flags?.fabricate?.companionOperationRecord ?? null;
const learned = (actor) => actor.getFlag('fabricate', 'fabricate.learnedRecipes')?.[RECIPE_ID];

test(
  'the composed service runs an elected GM submission through the wired executor',
  {
    timeout: 300_000,
  },
  async () => {
    await withFabricateLifecycleReplay(async ({ world }) => {
      const { companionOperations } = world.fabricate;
      const ledger = globalThis.game.journal.get(LEDGER_ID);
      const actor = globalThis.game.actors.get(ACTOR_ID);
      serveLedger(ledger);
      assert.equal(learned(actor), undefined, 'the fixture actor does not know the recipe yet');
      const plan = rewardPlan([
        [
          'grant',
          'recipeKnowledgeGrant',
          { grantedBy: 'Quest', recipients: [{ actorId: ACTOR_ID, recipeIds: [RECIPE_ID] }] },
        ],
      ]);

      const request = {
        kind: REQUEST_KIND,
        operationId: OPERATION_ID,
        plan,
        requestId: 'assistant-request',
        sessionId: 'assistant-session',
      };
      const unelected = await asLabUser(ASSISTANT_GM, () =>
        companionOperations.handleSocketMessage(request, 'user-lab-gm')
      );
      assert.equal(unelected, null);
      assert.equal(recordOf(ledger), null, 'a browser that is not elected writes no record');
      assert.equal(learned(actor), undefined);

      const answer = await companionOperations.submit({ operationId: OPERATION_ID, plan });
      assert.equal(answer.record.state, 'completed');
      const [state] = recordOf(ledger).effectStates;
      assert.equal(state.phase, 'applied');
      assert.deepEqual(state.evidence.subwrites[0].receipt, { result: 'granted' });
      assert.equal(learned(actor).granted, true);
    });
  }
);
