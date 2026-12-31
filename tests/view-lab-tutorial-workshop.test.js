/** The specialist tutorial videos' worlds load through the real managers, before and after the GM. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { withTutorialState } from './helpers/tutorialWorldState.js';
import { makeGetFlag, makeSetFlag } from './view-lab/world/labFlags.js';

/** What a scene opens on: its system, its recipes' names, and what the character holds. */
async function read(state) {
  let found;
  await withTutorialState(state, ({ content, systems, recipes }) => {
    found = {
      system: systems.getSystem(content.systems[0].id),
      recipes: recipes.getRecipes({}).map((recipe) => recipe.name),
    };
  });
  return found;
}

test('each specialist lesson opens in its own mode, and its GM scene opens in Simple', async () => {
  const lessons = [
    ['goldsmith', 'unpriced', 'progressive'],
    ['gems', 'unset', 'routedByIngredients'],
    ['legend', 'unforgedLegend', 'iterative'],
  ];
  for (const [player, gm, mode] of lessons) {
    const [done, blank] = [await read(player), await read(gm)];
    assert.equal(done.system.resolutionMode, mode, player);
    assert.ok(done.recipes.length > 0, player);
    assert.equal(blank.system.resolutionMode, 'simple', gm);
    assert.deepEqual(blank.recipes, [], `${gm}: the GM writes them on camera`);
  }
});

test('the wyvern salvages part by part, and has nothing set up before the GM says so', async () => {
  const salvaging = ({ system }) => system.components.filter((entry) => entry.salvage?.enabled);
  const [carcass, blank] = [await read('wyvern'), await read('unharvested')];
  assert.equal(carcass.system.salvageResolutionMode, 'progressive');
  const [wyvern, ...others] = salvaging(carcass);
  assert.equal(wyvern.name, 'Dead Wyvern');
  assert.deepEqual(others, []);
  assert.equal(wyvern.salvage.resultGroups[0].results.length, 3);
  assert.deepEqual(salvaging(blank), []);
  assert.equal(blank.system.salvageResolutionMode, 'simple');
});

test('the ale takes three steps, and the cellar starts with steps switched off', async () => {
  await withTutorialState('brewery', ({ recipes }) => {
    assert.equal(recipes.getRecipes({})[0].steps.length, 3);
  });
  const { system } = await read('unbrewed');
  assert.equal(system.features.multiStepRecipes, false);
});

test('the pantry cannot cover the feast, so there is something to shop for', async () => {
  await withTutorialState('feast', ({ recipes, actors }) => {
    const pantry = new Map(
      [...actors[0].items].map((item) => [item.uuid.replace('Item.', ''), item.system.quantity])
    );
    const needed = new Map();
    for (const recipe of recipes.getRecipes({})) {
      for (const { options } of recipe.ingredientSets[0].ingredientGroups) {
        const [{ componentId, quantity }] = options;
        needed.set(componentId, (needed.get(componentId) ?? 0) + quantity);
      }
    }
    const short = [...needed].filter(([id, amount]) => (pantry.get(id) ?? 0) < amount);
    assert.ok(short.length > 0 && short.length < needed.size, JSON.stringify(short));
  });
});

test('a flag written under a dotted key is read back through its path, as in Foundry', async () => {
  const document = { flags: {} };
  await makeSetFlag(document)('fabricate', 'fabricate.sessions', { spent: 2 });
  assert.deepEqual(document.flags.fabricate, { fabricate: { sessions: { spent: 2 } } });
  assert.deepEqual(makeGetFlag(document)('fabricate', 'fabricate'), { sessions: { spent: 2 } });
});

test('the torch takes one fuel or a pair, and the chest is picked by the player or by a roll', async () => {
  await withTutorialState('torches', ({ recipes }) => {
    const groups = recipes.getRecipes({})[0].ingredientSets[0].ingredientGroups;
    const [oil, pair] = groups.find((group) => group.options.length > 1).options;
    assert.equal(oil.componentId, 'tut-oil');
    assert.deepEqual(
      pair.allOf.map((part) => part.componentId),
      ['tut-pitch', 'tut-rag']
    );
  });
  for (const [state, chooser] of [
    ['hoard', 'playerChooses'],
    ['rolledHoard', 'rolled'],
  ]) {
    await withTutorialState(state, ({ recipes }) => {
      const [treasure] = recipes.getRecipes({})[0].resultGroups[0].results;
      assert.equal(treasure.alternatives.length, 3, state);
      assert.equal(treasure.chooser ?? 'playerChooses', chooser, state);
    });
  }
  for (const state of ['unprepared', 'unguarded'])
    assert.deepEqual((await read(state)).recipes, [], state);
});
