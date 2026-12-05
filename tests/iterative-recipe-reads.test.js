/**
 * Which routes watch the store's run memo: the iterative editors in an iterative system, and
 * Crafting Settings in every mode, because a switch into `iterative` is refused while runs are
 * active; and the Requirements names the readiness input carries.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const MODULE_PATH = 'src/ui/svelte/apps/manager/iterative/iterativeRecipeReads.svelte.js';

describe('createIterativeRecipeReads', () => {
  let compiler;
  let createIterativeRecipeReads;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-iterative-recipe-reads-');
    ({ createIterativeRecipeReads } = await compiler.loadWithClosure(MODULE_PATH));
  });

  after(() => compiler.cleanup());

  /** The flags `watchRuns(view)` writes, then its teardown, in a `resolutionMode` system. */
  function watched(resolutionMode, view) {
    const flags = [];
    const reads = createIterativeRecipeReads({
      section: () => ({
        watchActiveRuns: (on) => {
          flags.push(on);
        },
      }),
      selectedSystem: () => ({ id: 'sys1', resolutionMode }),
      currentView: () => view,
    });
    reads.watchRuns(view)();
    return flags;
  }

  it('watches Crafting Settings whatever the system’s mode', () => {
    for (const mode of ['simple', 'routedByCheck', 'iterative']) {
      assert.deepEqual(watched(mode, 'crafting-settings'), [true, false], mode);
    }
  });

  it('watches the editors in an iterative system only, and no other route', () => {
    assert.deepEqual(watched('iterative', 'recipe-edit'), [true, false]);
    assert.deepEqual(watched('iterative', 'iterative-action-edit'), [true, false]);
    assert.deepEqual(watched('simple', 'recipe-edit'), [false, false]);
    for (const mode of ['simple', 'iterative']) {
      assert.deepEqual(watched(mode, 'recipes'), [false, false], mode);
    }
  });

  /** The Requirements names the reads resolve for a recipe holding `prerequisiteIds` (issue 3205). */
  function namesFor(prerequisiteIds) {
    const reads = createIterativeRecipeReads({
      section: () => null,
      selectedSystem: () => ({ id: 'sys1', resolutionMode: 'iterative', iterative: {} }),
      currentView: () => 'recipe-edit',
      inputs: { references: { characterPrerequisites: [{ id: 'smith', name: 'Smithing' }] } },
    });
    const recipe = { id: 'r1', resultGroups: [], iterative: { prerequisiteIds } };
    return reads.recipeReadinessInput(recipe).prerequisiteNames;
  }

  it('names the recipe’s prerequisites from the route’s library, and none it cannot resolve', () => {
    assert.deepEqual(namesFor(['smith']), ['Smithing']);
    assert.equal(namesFor(['gone']), null);
    assert.deepEqual(namesFor([]), []);
  });
});
