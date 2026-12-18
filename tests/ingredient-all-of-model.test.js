/**
 * The All-of Alternative as persisted and validated: normalization, serialization, round trips,
 * and the refusals outside its scope (mode, essence or nested parts, tool repair, iterative
 * materials).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => 'minted', getProperty: () => undefined } },
  game: { user: { isGM: true }, actors: [], fabricate: null },
});

const { Ingredient } = await import('../src/models/Ingredient.js');
const { IngredientAllOf } = await import('../src/models/IngredientAllOf.js');
const { IngredientGroup } = await import('../src/models/IngredientGroup.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { Tool, TOOL_VALIDATION_CODES } = await import('../src/models/Tool.js');
const { RECIPE_MODE_ISSUE_CODES: CODES } =
  await import('../src/systems/resolutionModeIssueCodes.js');
const { acceptsAllOf } = await import('../src/systems/allOfModes.js');
const { validateAllOfAlternatives, validateRecipeForPersistence } =
  await import('../src/systems/recipeValidation.js');
const { evaluateSystemValidation } = await import('../src/systems/systemValidation.js');
const { iterativeEntryFault } = await import('../src/systems/normalize/iterativeLibrary.js');
const { systemValidationGroups } =
  await import('../src/ui/svelte/apps/manager/systemValidationGroups.js');

const component = (componentId, extra = {}) => ({
  quantity: 1,
  match: { type: 'component', componentId },
  ...extra,
});
const essence = () => ({ quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 2 } });
const allOf = (...parts) => ({ allOf: parts });

const recipeWith = (options, extra = {}) =>
  new Recipe({
    id: 'r1',
    name: 'Haft',
    craftingSystemId: 'sys-1',
    ingredientSets: [{ id: 's1', ingredientGroups: [{ id: 'g1', name: 'Grip', options }] }],
    resultGroups: [{ id: 'rg1', results: [{ id: 'res1', componentId: 'axe', quantity: 1 }] }],
    ...extra,
  });

const codesOf = (validation) => validation.issues.map((issue) => issue.code);

describe('IngredientGroup normalization', () => {
  it('holds an All-of Alternative as a model whose parts are Ingredients', () => {
    const group = new IngredientGroup({
      id: 'g1',
      options: [allOf(component('oak'), component('leather')), component('bone')],
    });
    const [bundle, bone] = group.options;
    assert.ok(bundle instanceof IngredientAllOf);
    assert.equal(bundle.parts.length, 2);
    assert.ok(bundle.parts.every((part) => part instanceof Ingredient));
    assert.ok(bundle.allOf === bundle.parts);
    assert.ok(bone instanceof Ingredient);
    assert.equal('id' in bundle, false);
  });

  it('stores a one-part All-of as its part', () => {
    const group = new IngredientGroup({ id: 'g1', options: [allOf(component('oak'))] });
    assert.ok(group.options[0] instanceof Ingredient);
    assert.deepEqual(group.toJSON().options, [new Ingredient(component('oak')).toJSON()]);
  });

  it('serializes an All-of as `{ allOf }` and round-trips byte-stable through a recipe', () => {
    const first = recipeWith([allOf(component('oak'), component('leather')), component('bone')]);
    const json = first.toJSON();
    assert.deepEqual(Object.keys(json.ingredientSets[0].ingredientGroups[0].options[0]), ['allOf']);
    const second = new Recipe(JSON.parse(JSON.stringify(json))).toJSON();
    assert.equal(JSON.stringify(second), JSON.stringify(json));
  });

  it('leaves a pre-feature group byte-identical', () => {
    const options = [component('oak', { alternatives: [component('ash')] }), component('bone')];
    const json = new IngredientGroup({ id: 'g1', name: 'Grip', options }).toJSON();
    // Frozen from the pre-feature serializer, so a changed key order or field fails here.
    const frozen =
      '{"id":"g1","name":"Grip","options":[{"match":{"type":"component","componentId":"oak"},"componentId":"oak","quantity":1,"alternatives":[{"match":{"type":"component","componentId":"ash"},"componentId":"ash","quantity":1}]},{"match":{"type":"component","componentId":"bone"},"componentId":"bone","quantity":1}]}';
    assert.equal(JSON.stringify(json), frozen);
  });

  it('refuses an All-of with fewer than two parts in model validation', () => {
    assert.equal(new IngredientAllOf({ allOf: [] }).validate().valid, false);
    const pair = new IngredientAllOf({ allOf: [component('oak'), component('leather')] });
    assert.equal(pair.validate().valid, true);
  });
});

describe('validateAllOfAlternatives', () => {
  const bundle = () => [allOf(component('oak'), component('leather')), component('bone')];

  it('accepts the modes that resolve a recipe by its own ingredient groups', () => {
    for (const mode of ['simple', 'routedByIngredients', 'routedByCheck', undefined]) {
      assert.deepEqual(codesOf(validateAllOfAlternatives(recipeWith(bundle()), mode)), [], mode);
    }
  });

  it('refuses the alchemy, progressive and iterative modes, per step too', () => {
    const stepped = recipeWith([component('bone')], {
      steps: [
        {
          id: 'st1',
          ingredientSets: [{ id: 's2', ingredientGroups: [{ id: 'g2', options: bundle() }] }],
          resultGroups: [],
        },
      ],
    });
    for (const mode of ['alchemy', 'progressive', 'iterative']) {
      assert.deepEqual(codesOf(validateAllOfAlternatives(recipeWith(bundle()), mode)), [
        CODES.ALL_OF_MODE,
      ]);
      assert.deepEqual(codesOf(validateAllOfAlternatives(stepped, mode)), [CODES.ALL_OF_MODE]);
    }
  });

  it('the editor offers and under exactly the modes it accepts', () => {
    const modes = [
      'simple',
      'routedByIngredients',
      'routedByCheck',
      'alchemy',
      'progressive',
      'iterative',
    ];
    for (const mode of modes) {
      const accepted = codesOf(validateAllOfAlternatives(recipeWith(bundle()), mode)).length === 0;
      assert.equal(acceptsAllOf(mode), accepted, mode);
    }
  });

  it('refuses an essence part and each nested part shape', () => {
    const essencePart = recipeWith([allOf(component('oak'), essence())]);
    assert.deepEqual(codesOf(validateAllOfAlternatives(essencePart)), [CODES.ALL_OF_ESSENCE_PART]);
    const nested = [
      allOf(component('oak'), allOf(component('ash'), component('elm'))),
      allOf(component('oak'), component('ash', { alternatives: [component('elm')] })),
      allOf(component('oak'), component('ash', { startingCounterRules: [] })),
    ];
    for (const option of nested) {
      const validation = validateAllOfAlternatives(recipeWith([option]));
      assert.deepEqual(codesOf(validation), [CODES.ALL_OF_NESTED_PART]);
      assert.deepEqual(validation.issues[0].params, { group: 'Grip' });
    }
  });

  it('blocks persistence of an alchemy recipe carrying an All-of', () => {
    const deps = {
      system: () => ({ id: 'sys-1', resolutionMode: 'alchemy' }),
      essencesOfSystem: () => [],
      resolutionMode: () => ({ valid: true, errors: [], issues: [] }),
      roll: null,
    };
    const validation = validateRecipeForPersistence(recipeWith(bundle()), deps);
    assert.equal(validation.valid, false);
    assert.ok(codesOf(validation).includes(CODES.ALL_OF_MODE));
  });

  it('raises an enable-blocking recipe issue on the system Validation page', () => {
    const system = { id: 'sys-1', name: 'Forge', resolutionMode: 'progressive' };
    const report = evaluateSystemValidation(system, {
      recipes: [recipeWith(bundle())],
      components: [],
    });
    const issue = report.issues.find((entry) => entry.code === CODES.ALL_OF_MODE);
    assert.ok(issue);
    assert.deepEqual(
      [issue.kind, issue.severity, issue.blocks, issue.entityId],
      ['recipe', 'critical', 'enable', 'r1']
    );
    const asked = [];
    systemValidationGroups(report, {
      system,
      text: (key, fallback) => {
        asked.push(key);
        return fallback;
      },
    });
    assert.ok(asked.some((key) => key.endsWith('.IssueAllOfMode')));
  });
});

describe('outside recipe ingredient sets', () => {
  it('refuses an All-of in a tool repair group', () => {
    const tool = new Tool({
      componentId: 'hammer',
      repairRequirements: [{ id: 'rr', options: [allOf(component('oak'), component('ash'))] }],
    });
    const validation = tool.validate();
    assert.equal(validation.valid, false);
    assert.deepEqual(
      validation.issues.map((issue) => [issue.code, issue.params.index]),
      [[TOOL_VALIDATION_CODES.REPAIR_GROUP_ALL_OF, 0]]
    );
  });

  it('refuses an All-of as an iterative material option', () => {
    const option = allOf(component('oak'), component('ash'));
    assert.equal(iterativeEntryFault('materialOption', option), 'id');
    assert.equal(iterativeEntryFault('materialOption', { id: 'm1', ...option }), 'match');
  });
});
