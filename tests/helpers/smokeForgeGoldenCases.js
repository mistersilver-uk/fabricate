/**
 * The smoke seeds whose world calls `tests/fixtures/smokeForgeSeeds.golden.json` pins, captured
 * from the seeds as they stood before issue 3173 moved them onto the shared rollback helpers.
 */
import { seedChatCardForge } from '../../scripts/foundry-smoke/pageOps/chatCardCrafts.mjs';
import { seedIterativeRecipe } from '../../scripts/foundry-smoke/pageOps/iterativeForge.mjs';
import { seedAwardForge } from '../../scripts/foundry-smoke/scenarios/phase-e-award-choice.mjs';
import { seedAttemptsForge } from '../../scripts/foundry-smoke/scenarios/phase-e-iterative-attempts.mjs';
import { seedCircumstanceForge } from '../../scripts/foundry-smoke/scenarios/phase-e-iterative-circumstance.mjs';
import { seedRewardForge } from '../../scripts/foundry-smoke/scenarios/phase-e-reward-kind-cards.mjs';

export const CRAFTER_ID = 'crafter';

export const CHAT_FORGE = Object.freeze({
  name: 'Smoke Chat Forge',
  description: 'A chat card forge.',
  tokenName: 'Smoke Chat Token',
  charmName: 'Smoke Chat Charm',
  crafts: 2,
});

export const CHAT_ROUTED_FORGE = Object.freeze({
  ...CHAT_FORGE,
  group: 'Regular',
  outcomeIds: ['under-regular'],
  crafts: 3,
});
export const AWARD_FORGE = Object.freeze({
  name: 'Smoke Award Forge',
  tokenName: 'Smoke Award Token',
  charmName: 'Smoke Award Charm',
});
export const REWARD_FORGE = Object.freeze({
  name: 'Smoke Reward Forge',
  tokenName: 'Smoke Reward Token',
  crafts: 2,
});

/** A system the shared seed adds its recipe to, made before the recorded calls begin. */
export async function sharedForge(world) {
  const csm = world.globals.game.fabricate.getCraftingSystemManager();
  const system = await csm.createSystem({ name: 'Smoke Shared Forge', description: 'Shared.' });
  world.ops.length = 0;
  return system.id;
}

export const RECIPE_NAMES = Object.freeze({
  ingotName: 'Smoke Golden Ingot',
  barName: 'Smoke Golden Bar',
  recipeName: 'Smoke golden bar',
});

/** Each case seeds through `page` with `register` and answers what the seed returned. */
export const GOLDEN_CASES = Object.freeze({
  seedIterativeRecipe: async (page, world, register) =>
    await seedIterativeRecipe(
      page,
      {
        crafterId: CRAFTER_ID,
        systemId: await sharedForge(world),
        names: RECIPE_NAMES,
        description: 'A golden bar.',
        recipeBlock: { counters: [], step: { success: [] } },
        ingotCount: 2,
      },
      register
    ),
  attemptsForge: async (page, _world, register) =>
    await seedAttemptsForge(page, CRAFTER_ID, register),
  circumstanceForge: async (page, _world, register) =>
    await seedCircumstanceForge(page, CRAFTER_ID, register),
  chatCardForge: async (page, _world, register) =>
    await seedChatCardForge(page, CRAFTER_ID, CHAT_FORGE, register),
  chatCardForgeRouted: async (page, _world, register) =>
    await seedChatCardForge(page, CRAFTER_ID, CHAT_ROUTED_FORGE, register),
  awardForge: async (page, _world, register) =>
    await seedAwardForge(page, CRAFTER_ID, AWARD_FORGE, register),
  rewardForge: async (page, _world, register) =>
    await seedRewardForge(page, CRAFTER_ID, REWARD_FORGE, register),
});
