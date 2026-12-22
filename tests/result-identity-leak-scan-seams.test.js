/**
 * The hidden-result leak scan over every authored seam. Readers fail closed, so a seam that lost
 * its reader still masks; only the shown-after-discovery and shown-for-a-GM arms catch it. Each
 * seam asserts all three: masked before discovery, named after it and named for a GM.
 */
import { describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';

import {
  allOfOf,
  assertMasked,
  assertShown,
  character,
  choiceGroupOf,
  craftingDetail,
  GM,
  hiddenResult,
  journalListing,
  maker,
  plainResult,
  recipe,
  routedByCheckRecipe,
  routedByCheckSystem,
  routedByIngredientsRecipe,
  routedByIngredientsSystem,
  twoStepRecipe,
} from './helpers/leakScanWorld.js';

/** Scan `read(options)` masked for a stranger, named for the maker and for a GM. */
function scanSeam(label, read) {
  it(`${label}: masked before discovery, named after it and for a GM`, () => {
    assertMasked(read({ actor: character() }), `${label} before discovery`);
    assertShown(read({ actor: maker() }), `${label} after discovery`);
    assertShown(read({ viewer: GM }), `${label} for a GM`);
  });
}

const hidden = hiddenResult();

describe('leak scan seams: Crafting detail', () => {
  const detail = (options, pick) => pick(craftingDetail(options));

  scanSeam('routedByCheck outcome tiers', (options) =>
    detail(
      {
        ...options,
        target: routedByCheckRecipe([hidden, plainResult]),
        sys: routedByCheckSystem(),
      },
      (model) => model.outcomeTiers
    )
  );

  scanSeam('routedByIngredients set products', (options) =>
    detail(
      {
        ...options,
        target: routedByIngredientsRecipe([hidden, plainResult]),
        sys: routedByIngredientsSystem(),
      },
      (model) => model.ingredientSets.map((set) => set.products)
    )
  );

  const stepRead = (options, pick) =>
    detail({ ...options, target: twoStepRecipe([hidden, plainResult], [plainResult]) }, (model) =>
      model.steps.map(pick)
    );
  scanSeam('a multi-step simple recipe step products', (options) =>
    stepRead(options, (step) => step.products)
  );
  scanSeam('a multi-step simple recipe step set products', (options) =>
    stepRead(options, (step) => step.ingredientSets.map((set) => set.products))
  );

  scanSeam('a hidden choice-group member', (options) =>
    detail(
      {
        ...options,
        target: routedGroup(choiceGroupOf([hidden, plainResult])),
      },
      (model) => model.result.items
    )
  );

  scanSeam('a hidden All-of part', (options) =>
    detail(
      { ...options, target: routedGroup(allOfOf([hidden, plainResult])) },
      (model) => model.result.items
    )
  );
});

const routedGroup = (carrier) => recipe([{ id: 'g1', name: 'Default', results: [carrier] }]);

describe('leak scan seams: Journal', () => {
  const steps = (listing) => listing.activeRuns.find((run) => run.id === 'run-1').steps;

  scanSeam('a future step yield preview', (options) =>
    steps(
      journalListing({
        ...options,
        terms: twoStepRecipe([plainResult], [hidden, plainResult]),
      })
    ).map((step) => step.yieldPreview)
  );

  scanSeam('a routed future step route', (options) =>
    steps(
      journalListing({
        ...options,
        sys: routedByIngredientsSystem(),
        terms: twoStepRoutedRecipe(),
      })
    ).map((step) => step.yieldPreview)
  );

  scanSeam('a routed current step tier', (options) =>
    steps(
      journalListing({
        ...options,
        sys: routedByCheckSystem(),
        terms: routedByCheckRecipe([hidden, plainResult]),
      })
    ).map((step) => step.craftingYield)
  );
});

function twoStepRoutedRecipe() {
  const base = twoStepRecipe([plainResult], [hidden, plainResult]).toJSON();
  return Recipe.fromJSON({
    ...base,
    resultSelection: { provider: 'ingredientSet' },
    steps: base.steps.map((step) => ({
      ...step,
      ingredientSets: step.ingredientSets.map((set) => ({
        ...set,
        resultGroupId: step.resultGroups[0].id,
      })),
    })),
  });
}
