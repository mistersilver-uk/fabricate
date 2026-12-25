/**
 * The companion operation service the real boot composes, reached on the lab world's run ledger:
 * the elected GM's submission runs its effects through the executor bootstrap wires, and a GM
 * browser that is not elected answers nothing and writes nothing.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SETTING_KEYS } from '../../src/config/settings.js';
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

/** Run `ready` with a stand-in `recover`, recording settings reads, it and `fabricate.ready`. */
async function readyWith({ world, ready }, recover) {
  const order = [];
  const { game, Hooks } = globalThis;
  const { get } = game.settings;
  const { callAll } = Hooks;
  game.settings.get = (scope, key) => {
    order.push(key);
    return get.call(game.settings, scope, key);
  };
  Hooks.callAll = (name, ...args) => {
    if (name === 'fabricate.ready') order.push(name);
    return callAll.call(Hooks, name, ...args);
  };
  // `initialize()` composes the service afresh during `ready`, so the stand-in wraps each one.
  let composed = world.fabricate.companionOperations;
  const service = (value) =>
    value && {
      ...value,
      recover: () => {
        order.push('recover');
        return recover();
      },
    };
  Object.defineProperty(world.fabricate, 'companionOperations', {
    configurable: true,
    get: () => service(composed),
    set: (value) => {
      composed = value;
    },
  });
  try {
    await ready();
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    game.settings.get = get;
    Hooks.callAll = callAll;
    const field = { value: composed, writable: true, enumerable: true, configurable: true };
    Object.defineProperty(world.fabricate, 'companionOperations', field);
  }
  return order;
}

test(
  'the ready check runs after the remap passes, unawaited, and its failures never fail ready',
  { timeout: 300_000 },
  async (t) => {
    const errors = t.mock.method(console, 'error', () => {});
    await withFabricateLifecycleReplay(async (context) => {
      let reject = null;
      const order = await readyWith(context, () => new Promise((_, fail) => (reject = fail)));
      const remap = order.lastIndexOf(SETTING_KEYS.WORLD_ESSENCE_MERGE_FLAG_VERSION);
      assert.ok(remap !== -1 && remap < order.indexOf('recover'), 'after the last remap pass');
      assert.ok(order.includes('fabricate.ready'), 'ready did not wait for the pending check');
      reject(new Error('recovery failed'));
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(errors.mock.callCount(), 1, 'the rejection is logged, never unhandled');

      const thrown = await readyWith(context, () => {
        throw new Error('recovery threw');
      });
      assert.ok(thrown.includes('recover') && thrown.includes('fabricate.ready'));
      assert.equal(errors.mock.callCount(), 2);
    });
  }
);
