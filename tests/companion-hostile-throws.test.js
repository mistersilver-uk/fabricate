/**
 * What each durable path stores or answers when a foreign seam throws a value Core cannot trust:
 * the text is always capped text, nothing throws out of the walk, and the store accepts it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';

import {
  OPERATION_ID,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from './helpers/companionRewardWorld.js';
import { HOSTILE_THROWS, isThrownText } from './helpers/hostileThrows.js';

const SYSTEM = Object.freeze({ id: 'sys-1', name: 'Test System' });
const LADDER = [
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
];
const MACROS = { canAfford: 'Macro.afford', decrement: 'Macro.dec', increment: 'Macro.inc' };
const credit = [
  'e0',
  'currencyCredit',
  { unitId: 'gp', recipients: [{ actorId: 'hero', amount: 3 }] },
];
const grant = [
  'e0',
  'recipeKnowledgeGrant',
  { grantedBy: 'Quest', recipients: [{ actorId: 'hero', recipeIds: ['recipe-a'] }] },
];

/** Run one effect against a hero whose seams are `overrides`, and answer its stored subwrite. */
async function settle(effect, overrides) {
  const hero = makeWorldActor('hero', { system: { currency: { gp: 1 } } });
  const world = rewardWorld();
  const plan = rewardPlan([effect]);
  assert.equal(
    (await world.store().accept({ operationId: OPERATION_ID, plan })).status,
    'accepted'
  );
  const seams = {
    resolveActor: (id) => (id === 'hero' ? hero : null),
    resolveSystem: () => SYSTEM,
    resolveRecipe: (id) => ({ id }),
    resolveRecipeSystem: () => SYSTEM,
    isKnowledgeObservable: () => true,
    readFlag: (actor, key, fallback) => actor._source.flags.fabricate?.fabricate?.[key] ?? fallback,
    writeFlag: (actor, key, value) => actor.update({ [`flags.fabricate.fabricate.${key}`]: value }),
    getCurrencyConfig: () => ({ spendStrategy: 'actorProperty', units: LADDER, macros: MACROS }),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
    ...overrides,
    clock: world.clock,
  };
  const { record } = await world.store().read(OPERATION_ID);
  const executor = createCompanionOperationEffectExecutor(seams);
  await executor({ record, heldClaim: world.heldClaim() });
  return world.record().effectStates[0].evidence.subwrites[0];
}

const thrower = (make) => () => {
  throw make();
};
const inventory = (refund) => ({
  getCurrencyConfig: () => ({ spendStrategy: 'actorInventory', units: LADDER }),
  actorInventoryCoinSpender: {
    readCoins: () => ({ valid: true, copperValue: 100 }),
    check: () => ({ valid: true }),
    refund,
  },
});

describe('a foreign throw inside a reward effect', () => {
  for (const [label, make] of HOSTILE_THROWS) {
    it(`stores text for ${label} from a currency write, an Increment check and a recipe write`, async () => {
      const write = await settle(credit, inventory(thrower(make)));
      assert.equal(write.failure.reason, 'writeThrew');
      assert.ok(isThrownText(write.failure.detail));

      const macro = await settle(credit, {
        getCurrencyConfig: () => ({ spendStrategy: 'macro', units: LADDER, macros: MACROS }),
        resolveMacro: thrower(make),
        runMacro: async () => true,
      });
      assert.equal(macro.failure.reason, 'writeRefused');
      assert.ok(isThrownText(macro.failure.detail));

      const read = await settle(grant, { readFlag: thrower(make) });
      assert.equal(read.failure.reason, 'preflightThrew');
      assert.ok(isThrownText(read.failure.detail));

      const learned = await settle(grant, { writeFlag: thrower(make) });
      assert.equal(learned.failure.reason, 'writeThrew');
      assert.ok(isThrownText(learned.failure.detail));
    });
  }
});

describe('a foreign throw out of the executor', () => {
  for (const [label, make] of HOSTILE_THROWS) {
    it(`answers text for ${label}, and the request settles recoveryRequired`, async () => {
      const world = rewardWorld();
      const { companion } = world.realm('gm', { executor: thrower(make) });
      const effect = ['e0', 'componentAward', { systemId: SYSTEM.id, recipients: [] }];
      const plan = rewardPlan([effect]);
      const answer = await companion.submit({ operationId: OPERATION_ID, plan });
      assert.equal(answer.reason, 'executor-failed');
      assert.ok(isThrownText(answer.message));
      const requests = Object.values(world.ledger.state.requests);
      assert.equal(requests.at(-1).status, 'recoveryRequired');
    });
  }
});
