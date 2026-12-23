/** The run completion hook smoke's timed recipe is one the world clock may finish. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { timedRecipeData } from '../scripts/foundry-smoke/scenarios/phase-e-run-completed-hook.mjs';

let minted = 0;
Object.assign(globalThis, {
  foundry: { utils: { randomID: () => `minted-${(minted += 1)}` } },
  game: { user: { id: 'gm' } },
});

const { Recipe } = await import('../src/models/Recipe.js');
const { ResolutionModeService } = await import('../src/systems/ResolutionModeService.js');
const { automaticStageBlocker } = await import('../src/systems/automaticStageBlocker.js');

const SYSTEM = {
  id: 'forge',
  resolutionMode: 'simple',
  craftingCheck: { enabled: false, simple: { rollFormula: '' } },
  components: [{ id: 'charm' }],
};

test('the timed recipe is complete and world time may resolve its one stage', () => {
  const recipe = new Recipe(timedRecipeData({ systemId: 'forge', charmComponentId: 'charm' }, ''));
  assert.deepEqual(recipe.validate().issues, []);
  const modes = new ResolutionModeService({ getSystem: () => SYSTEM });
  assert.deepEqual(modes.validateRecipe(recipe).errors, []);
  const steps = recipe.getExecutionSteps();
  assert.equal(steps.length, 1);
  const [step] = steps;
  assert.ok(step.timeRequirement.minutes > 0);
  const run = { completionMode: 'worldTime' };
  const [selectedSet] = step.ingredientSets;
  assert.equal(automaticStageBlocker({ run, recipe, step, selectedSet, system: SYSTEM }), null);
});
