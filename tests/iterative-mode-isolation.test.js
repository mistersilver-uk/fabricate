/** Iterative readiness reaches the system report and nothing else, and differs from progressive. */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { hydrateSystem } = await import('./helpers/hydrateSystem.js');
const { ResolutionModeService } = await import('../src/systems/ResolutionModeService.js');
const { validateRecipeForPersistence } = await import('../src/systems/recipeValidation.js');
const { validateCraft } = await import('../src/systems/rolledAmountResolver.js');
const { computeSystemVisibility, evaluateSystemValidation } =
  await import('../src/systems/systemValidation.js');
const { ITERATIVE_CRAFT_REFUSAL } = await import('../src/systems/iterative/iterativeCraftGate.js');

/** A normalized system in `resolutionMode` carrying the same iterative library. */
const hydratedIn = (resolutionMode, iterative) =>
  hydrateSystem({
    id: 'sys-it',
    name: 'Forge',
    resolutionMode,
    components: [{ id: 'blade', name: 'Blade', difficulty: 2 }],
    ...(iterative !== undefined && { iterative }),
  });

const LIBRARY = {
  counters: [
    { id: 'heat', label: 'Heat' },
    { id: 'cold', label: 'Cold', limit: 'sideways' },
  ],
  actions: [{ id: 'stoke', label: '  ', check: 'never' }],
  sessionSupply: { mode: 'time', every: 0 },
};

/** Two ingredient sets, an unrollable amount and no Counter Instance. */
const recipe = () =>
  new Recipe({
    id: 'r-blade',
    name: 'Blade',
    craftingSystemId: 'sys-it',
    iterative: {
      step: { success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 3 }] },
    },
    ingredientSets: [
      { id: 'set-1', ingredientGroups: [] },
      { id: 'set-2', ingredientGroups: [] },
    ],
    resultGroups: [
      {
        id: 'g',
        name: 'Blade',
        results: [{ id: 'res', componentId: 'blade', quantity: 1, quantityFormula: 'nonsense' }],
        producedWhen: [{ end: 'success' }],
      },
    ],
  });

const report = (system) =>
  evaluateSystemValidation(system, { recipes: [recipe()], components: [] });
const codesOf = (issues) => issues.map((issue) => issue.code);
const ITERATIVE_CODE = /^iterative/u;

describe('the system report carries every iterative issue in full', () => {
  let issues;
  before(async () => {
    issues = report(await hydratedIn('iterative', LIBRARY)).issues.filter((issue) =>
      ITERATIVE_CODE.test(issue.code)
    );
  });

  it('the premise: the iterative system raises recipe and library issues', () => {
    assert.ok(issues.some((issue) => issue.kind === 'recipe'));
    assert.ok(issues.some((issue) => issue.kind === 'system'));
  });

  it('gives each issue the full shape and English that is not its code', () => {
    for (const issue of issues) {
      const address = issue.kind === 'recipe' ? ['stepId', 'stepIndex'] : [];
      // A recipe issue may name its counter or action, always as an id and name pair.
      const named = [];
      if (issue.kind === 'recipe' && Object.hasOwn(issue, 'counterId'))
        named.push('counterId', 'counterName');
      if (issue.kind === 'recipe' && Object.hasOwn(issue, 'actionId'))
        named.push('actionId', 'actionName');
      const byName = (a, b) => a.localeCompare(b);
      assert.deepEqual(
        Object.keys(issue).sort(byName),
        [
          'blocks',
          'code',
          'entityId',
          'entityKind',
          'entityName',
          'kind',
          'message',
          'nav',
          'severity',
          ...address,
          ...named,
        ].sort(byName),
        issue.code
      );
      assert.ok(['recipe', 'system'].includes(issue.kind));
      const entityKinds = issue.kind === 'recipe' ? ['recipe'] : ['counter', 'action', 'system'];
      assert.ok(entityKinds.includes(issue.entityKind), `${issue.code} ${issue.entityKind}`);
      assert.ok(['critical', 'warning'].includes(issue.severity));
      assert.ok([undefined, 'enable'].includes(issue.blocks), issue.code);
      assert.ok(issue.entityName.length > 0);
      assert.ok(issue.message.length > 0 && issue.message !== issue.code, issue.code);
      assert.ok(/^[A-Z][^.]*\.$/u.test(issue.message), issue.message);
      assert.equal(typeof issue.nav.view, 'string');
    }
  });

  it("names a library issue by the counter's or action's label, else its id", () => {
    const library = issues.filter((issue) => issue.kind === 'system');
    assert.deepEqual(
      library.map((issue) => [issue.entityId, issue.entityName, issue.code]),
      [
        [null, 'Forge', 'iterativeSessionSupplyInvalid'],
        ['cold', 'Cold', 'iterativeInvalidEntry'],
        ['stoke', 'stoke', 'iterativeInvalidEntry'],
      ]
    );
  });
});

describe('iterative issues never hide the system or a recipe', () => {
  it('reports iterativeNoCounters while visibility blocks nothing', async () => {
    const system = await hydratedIn('iterative', LIBRARY);
    assert.ok(codesOf(report(system).issues).includes('iterativeNoCounters'));
    assert.equal(report(system).blocksSystem, false);
    const visibility = computeSystemVisibility(system, { recipes: [recipe()], components: [] });
    assert.equal(visibility.blocksSystem, false);
    assert.equal(visibility.hiddenEntityIds.size, 0);
  });

  it('raises nothing for inert iterative data in a simple system', async () => {
    const inert = await hydratedIn('simple', LIBRARY);
    assert.deepEqual(inert.iterative.sessionSupply, LIBRARY.sessionSupply, 'the policy is kept');
    const withData = codesOf(report(inert).issues);
    assert.deepEqual(withData, codesOf(report(await hydratedIn('simple', undefined)).issues));
    assert.ok(withData.every((code) => !ITERATIVE_CODE.test(code)));
  });

  it('keeps the Action Adjustment, Character Prerequisite and component rule keys inert in a simple system, one kept as authored included', async () => {
    const extensions = {
      actions: [{ id: 'stoke', label: 'Stoke', prerequisiteIds: 'strong' }],
      actionAdjustments: [{ id: 'odd', op: 'divide', target: 'cost', amount: '1' }],
      componentRules: [{ componentId: 'blade', rules: [{ id: 'warm', op: 'x' }] }],
    };
    const inert = await hydratedIn('simple', { ...LIBRARY, ...extensions });
    for (const key of ['actionAdjustments', 'componentRules']) {
      assert.equal(inert.iterative[key].length, 1, `${key} is kept`);
    }
    assert.equal(inert.iterative.actions[0].prerequisiteIds, 'strong');
    const withData = codesOf(report(inert).issues);
    assert.deepEqual(withData, codesOf(report(await hydratedIn('simple', undefined)).issues));
  });

  it('keeps the circumstances inert in a simple system, a block kept as authored included', async () => {
    const rule = { source: 'circumstance', op: 'in', circumstanceIds: ['fair'] };
    for (const circumstances of [
      {
        enabled: true,
        startId: 'fair',
        list: [{ id: 'good', label: '', range: { min: 9, max: 1 } }],
      },
      { enabled: 'yes', list: 'good' },
    ]) {
      const actions = [{ id: 'stoke', label: 'Stoke', availability: { rules: [rule] } }];
      const inert = await hydratedIn('simple', { ...LIBRARY, actions, circumstances });
      assert.ok(inert.iterative.circumstances, 'the block is kept');
      const withData = codesOf(report(inert).issues);
      assert.deepEqual(withData, codesOf(report(await hydratedIn('simple', undefined)).issues));
    }
  });
});

describe('the Workpiece Status and Every-session Effect keys stay inert outside iterative', () => {
  const E4_KEYS = {
    statuses: [
      { id: 'molten', label: '', maxStacks: 0 },
      { id: 'brittle', label: 'Brittle' },
    ],
    everySession: [{ id: 'cool', target: { kind: 'counter', counterId: 'gone' }, op: 'x' }],
  };

  it('keeps both lists, one entry kept as authored, and raises nothing a simple system lacks', async () => {
    const inert = await hydratedIn('simple', { ...LIBRARY, ...E4_KEYS });
    assert.equal(inert.iterative.statuses.length, 2, 'statuses are kept');
    assert.equal(inert.iterative.statuses[0].maxStacks, 0, 'kept as authored');
    assert.equal(inert.iterative.everySession.length, 1, 'everySession is kept');
    const withData = codesOf(report(inert).issues);
    assert.deepEqual(withData, codesOf(report(await hydratedIn('simple', undefined)).issues));
    assert.ok(withData.every((code) => !ITERATIVE_CODE.test(code)));
  });

  it('raises their issues once the same system is iterative', async () => {
    const codes = codesOf(report(await hydratedIn('iterative', { ...LIBRARY, ...E4_KEYS })).issues);
    for (const code of ['iterativeStatusNameInvalid', 'iterativeInvalidEntry']) {
      assert.ok(codes.includes(code), code);
    }
  });
});

describe('iterative differs from progressive for the same recipe', () => {
  const service = (system) => new ResolutionModeService({ getSystem: () => system });

  it('validateRecipe asks one set per step and nothing progressive', async () => {
    const iterative = service(await hydratedIn('iterative', LIBRARY)).validateRecipe(recipe());
    const progressive = service(await hydratedIn('progressive', LIBRARY)).validateRecipe(recipe());
    assert.deepEqual(codesOf(iterative.issues), ['stepIngredientSetCountExact']);
    assert.ok(codesOf(progressive.issues).includes('stepIngredientSetCountExact'));
  });

  it('evaluateSystemValidation raises iterative codes and no progressiveNoCheck', async () => {
    const iterative = codesOf(report(await hydratedIn('iterative', LIBRARY)).issues);
    const progressive = codesOf(report(await hydratedIn('progressive', LIBRARY)).issues);
    assert.ok(iterative.some((code) => ITERATIVE_CODE.test(code)));
    assert.ok(!iterative.includes('progressiveNoCheck'));
    assert.ok(progressive.includes('progressiveNoCheck'));
    assert.ok(progressive.every((code) => !ITERATIVE_CODE.test(code)));
  });

  it('validateRecipeForPersistence applies the amount floor, which progressive waives (guard)', async () => {
    class UnrollableRoll {
      constructor() {
        throw new Error('unrollable');
      }
    }
    class RollableRoll {
      total = null;

      evaluateSync() {
        this.total = 1;
        return this;
      }
    }
    const persistence = (system, roll) =>
      validateRecipeForPersistence(recipe(), {
        system: () => system,
        essencesOfSystem: () => [],
        roll,
        resolutionMode: (candidate, options) => service(system).validateRecipe(candidate, options),
      });
    const added = async (mode) => {
      const system = await hydratedIn(mode, LIBRARY);
      const rollable = persistence(system, RollableRoll).errors;
      return persistence(system, UnrollableRoll).errors.filter(
        (error) => !rollable.includes(error)
      );
    };
    assert.equal((await added('iterative')).length, 1, 'iterative adds exactly the amount floor');
    assert.deepEqual(await added('progressive'), [], 'progressive waives the amount floor');
  });

  it('validateCraft refuses through a real ResolutionModeService over the normalized system', async () => {
    const iterative = validateCraft(
      recipe(),
      null,
      service(await hydratedIn('iterative', LIBRARY))
    );
    assert.deepEqual(iterative, { valid: false, errors: [ITERATIVE_CRAFT_REFUSAL] });
    const progressive = validateCraft(
      recipe(),
      null,
      service(await hydratedIn('progressive', LIBRARY))
    );
    assert.ok(!progressive.errors.includes(ITERATIVE_CRAFT_REFUSAL));
  });
});
