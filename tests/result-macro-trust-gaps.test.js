/** Gap tests for `resultMacroTrust.js`: mutants the other macro-trust suites let live. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import {
  isRunRecord,
  linkedResultMacros,
  markRunRecord,
  resultMacroLinked,
} from '../src/systems/resultMacroTrust.js';
import { resolveRunRecipe, withAcceptedCraftingCheck } from '../src/systems/runTerms.js';
import { buildStepRecipeView } from '../src/systems/stepRecipeView.js';

Object.assign(globalThis, {
  foundry: globalThis.foundry ?? { utils: { randomID: () => 'rid' } },
  game: globalThis.game ?? { user: { isGM: false } },
});

const component = (id, propertyMacroUuid = null) => ({
  id,
  componentId: id,
  quantity: 1,
  propertyMacroUuid,
});

const liveRecipe = (macroUuid = 'Macro.step') =>
  Recipe.fromJSON({
    id: 'r-live',
    name: 'Live tonic',
    craftingSystemId: 'sys',
    steps: [
      {
        id: 'brew',
        name: 'Brew',
        resultGroups: [{ id: 'g', results: [component('tonic', macroUuid)] }],
      },
    ],
  });

const noReport = () => {};

/** The systems and recipes the engine hands `withAcceptedCraftingCheck`. */
const world = (system, live) => [{ getSystem: () => system }, { getRecipe: () => live }];

test('the live recipe is looked up once, by the terms recipe id alone', () => {
  const asked = [];
  const live = liveRecipe();
  const recipes = {
    getRecipe: (id) => {
      asked.push(id);
      return live;
    },
  };
  const terms = markRunRecord({ id: 'r-live', name: 'Snapshot', craftingSystemId: 'other-sys' });
  const row = { ...component('tonic'), recipeId: 'r-decoy' };
  assert.equal(resultMacroLinked('Macro.step', terms, row, recipes, noReport), true);
  assert.deepEqual(asked, ['r-live']);
});

test('a macro uuid that only coerces to a linked one is never linked', () => {
  const live = liveRecipe();
  const recipes = { getRecipe: () => live };
  const terms = markRunRecord({ id: 'r-live' });
  assert.equal(resultMacroLinked(['Macro.step'], terms, null, recipes, noReport), false);
  const coerces = { toString: () => 'Macro.step' };
  assert.equal(resultMacroLinked(coerces, terms, null, recipes, noReport), false);
  assert.equal(resultMacroLinked(' Macro.step', terms, null, recipes, noReport), false);
});

test('a step view keeps the mark and accepted check; one terms recipe reports once', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const live = liveRecipe();
  const system = { id: 'sys', craftingCheck: { simple: { macroUuid: 'Macro.dc' } } };
  const terms = resolveRunRecipe(
    {
      recipeId: live.id,
      termsSnapshot: {
        recipe: live.toJSON(),
        craftingCheck: { simple: { macroUuid: 'Macro.evil', rollFormula: '1d20' } },
      },
    },
    { getRecipe: () => live }
  );
  const view = buildStepRecipeView(terms, live.getExecutionSteps()[0]);
  assert.equal(isRunRecord(view), true, 'the projection keeps the run-record mark');
  const viaView = withAcceptedCraftingCheck(system, view, ...world(system, live));
  assert.equal(viaView.craftingCheck.simple.macroUuid, null, 'the view reads the accepted check');
  assert.equal(viaView.craftingCheck.simple.rollFormula, '1d20');
  withAcceptedCraftingCheck(system, terms, ...world(system, live));
  withAcceptedCraftingCheck(system, { ...terms }, ...world(system, live));
  assert.equal(warn.mock.calls.length, 1, 'the drop is reported once across the views');
  assert.equal(system.craftingCheck.simple.macroUuid, 'Macro.dc', 'the live check is not edited');
  assert.equal(isRunRecord(live), false, 'the live recipe is never marked');
});

test('3175 F1: a live recipe stored with a padded uuid links the trimmed uuid a run record names', () => {
  const live = liveRecipe('  Macro.step  ');
  assert.deepEqual([...linkedResultMacros(live)], ['Macro.step']);
  const terms = markRunRecord({ id: 'r-live' });
  const recipes = { getRecipe: () => live };
  assert.equal(resultMacroLinked('Macro.step', terms, null, recipes, noReport), true);
});
