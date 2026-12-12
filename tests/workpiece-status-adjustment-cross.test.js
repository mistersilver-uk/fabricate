/** A Modifier's While rule may test a status, and an every-session amount may read `@status`. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');

const statusRule = (...statusIds) => ({ source: 'status', op: 'in', statusIds });

const library = () => ({
  counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
  actions: [
    {
      id: 'stoke',
      label: 'stoke',
      check: 'none',
      availability: { rules: [] },
      costs: [{ id: 'fuel', counterId: 'heat', amount: '2' }],
      effects: [],
    },
    { id: 'tap', label: 'tap', check: 'none', availability: { rules: [] }, costs: [], effects: [] },
  ],
  statuses: [{ id: 'molten', label: 'Molten' }],
  actionAdjustments: [
    {
      id: 'thrift',
      name: 'Thrift',
      op: 'subtract',
      target: 'cost',
      counterId: 'heat',
      from: { kind: 'action', actionId: 'stoke' },
      amount: '1',
      when: { combine: 'all', rules: [statusRule('molten')] },
    },
  ],
  everySession: [
    { id: 'cool', target: { kind: 'counter', counterId: 'heat' }, op: 'subtract', amount: '1' },
  ],
});

const recipe = (actionIds) => ({
  id: `r-${actionIds.join('-')}`,
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: {
    counters: [{ counterId: 'heat', start: 2, target: 12 }],
    step: {
      actions: { mode: 'only', actionIds },
      success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
    },
  },
  ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
  resultGroups: [{ id: 'g', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] }],
});

function world(edit = () => {}, recipes = [recipe(['stoke']), recipe(['tap'])]) {
  const lib = library();
  edit(lib);
  const system = {
    id: 'sys-it',
    name: 'Forge',
    resolutionMode: 'iterative',
    features: { multiStepRecipes: true },
    craftingCheck: { routed: {} },
    iterative: normalizeIterativeLibrary(lib),
  };
  const issues = evaluateIterativeReadiness(
    system,
    recipes.map((entry) => new Recipe(structuredClone(entry)))
  );
  return { system, issues };
}

const tags = (issues) =>
  issues.map((issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`);
const blockersOf = ({ system, issues }, entry) =>
  tags(iterativeStartBlockers(issues, new Recipe(structuredClone(entry)), system));

describe('a Modifier While rule that tests a status', () => {
  it('raises nothing while the status exists', () => {
    assert.deepEqual(tags(world().issues), []);
  });

  it('warns that a Modifier whose While also names a missing status matches nothing', () => {
    const ghost = world((lib) => {
      lib.actionAdjustments[0].when.rules.push(statusRule('ghost'));
    });
    assert.deepEqual(tags(ghost.issues), [
      'iterativeAdjustmentMatchesNothing@actionAdjustment:thrift',
    ]);
    assert.equal(ghost.issues[0].severity, 'warning');
  });

  it('ignores a Modifier whose While names only a missing status, since no status owns it', () => {
    const orphan = world((lib) => (lib.actionAdjustments[0].when.rules = [statusRule('ghost')]));
    assert.deepEqual(tags(orphan.issues), []);
  });

  it('reaches the status through the While rules of a Modifier the recipe carries', () => {
    const broken = (lib) => (lib.statuses[0].maxStacks = 0);
    const reached = world(broken);
    assert.deepEqual(blockersOf(reached, recipe(['stoke'])), [
      'iterativeInvalidEntry@status:molten',
    ]);
    assert.deepEqual(blockersOf(reached, recipe(['tap'])), [], 'tap carries no Modifier');
    const unreached = world((lib) => {
      broken(lib);
      lib.actionAdjustments[0].when.rules = [];
    });
    assert.deepEqual(blockersOf(unreached, recipe(['stoke'])), []);
  });
});

describe('an every-session amount that reads a status', () => {
  it('raises nothing for a status that exists', () => {
    const read = world((lib) => (lib.everySession[0].amount = '@status.molten'));
    assert.deepEqual(tags(read.issues), []);
  });

  it('raises iterativeUnknownStatus, critical, and refuses every start', () => {
    const ghost = world((lib) => (lib.everySession[0].amount = '@status.ghost'));
    assert.deepEqual(tags(ghost.issues), ['iterativeUnknownStatus@everySession:cool']);
    assert.equal(ghost.issues[0].severity, 'critical');
    assert.equal(blockersOf(ghost, recipe(['stoke'])).length, 1);
    assert.equal(blockersOf(ghost, recipe(['tap'])).length, 1);
  });
});
