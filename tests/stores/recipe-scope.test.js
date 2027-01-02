import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

describe('recipe scope state', () => {
  let compiler;
  let create;
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-recipe-scope-');
    ({ createRecipeScope: create } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/recipeScope.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  it('starts every change over, whichever it is', () => {
    const scope = create();
    const steps = [
      () => scope.setSearch('a'),
      () => scope.setReady('almost'),
      () => scope.setSystem('s'),
      () => scope.setCategories(['s/c']),
      () => scope.setCategories([]),
      () => scope.setTimes(['30']),
      () => scope.setSort('name'),
      () => scope.clear(),
    ];
    let epoch = scope.epoch;
    for (const step of steps) {
      step();
      assert.ok(scope.epoch > epoch);
      epoch = scope.epoch;
    }
  });

  it('reads unknown values as the default, and clear keeps the sort', () => {
    const scope = create();
    scope.setReady('nonsense');
    scope.setSort('nonsense');
    scope.setTimes(['30', 'nonsense']);
    assert.equal(scope.view.ready, 'all');
    assert.equal(scope.view.sort, 'manual');
    assert.deepEqual(scope.view.times, ['30']);
    scope.setSort('name');
    scope.setSearch('x');
    scope.clear();
    assert.equal(scope.view.search, '');
    assert.equal(scope.view.sort, 'name');
  });
});
