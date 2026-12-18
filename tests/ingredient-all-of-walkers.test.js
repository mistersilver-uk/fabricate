/**
 * Every walker that reads ingredient options reaches an All-of Alternative's parts: in each case
 * below a part is the only reference, so a walker reading top-level options alone misses it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  REFERENCE_KINDS,
  resolveImportReferences,
} from '../src/systems/importReferenceResolver.js';
import { stripEssenceFromSets } from '../src/systems/manager/deleteCascades.js';
import {
  collectEssenceReferences,
  validateTagPlaceholders,
} from '../src/systems/recipeValidation.js';
import {
  keyedRemapper,
  rewriteRecipeReferences,
} from '../src/systems/worldScopeReferenceRewrite.js';
import { planRecipeTagRemovals } from '../src/ui/model/vocabularyCascade.js';
import { countRecipeTagPlaceholderUsage } from '../src/ui/model/vocabularyUsage.js';
import { InventoryListingBuilder } from '../src/ui/presenters/InventoryListingBuilder.js';
import { evaluateRecipeReadiness } from '../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { extractComponentIds } from '../src/ui/svelte/util/recipeGraphBuilder.js';
import {
  groupLeaves,
  groupParts,
  optionLeaves,
  optionParts,
} from '../src/utils/ingredientOptionLeaves.js';
import {
  recipeReferencesComponent,
  stripComponentsFromRecipeJson,
} from '../src/utils/recipeComponentReferences.js';
import { recipeReferencesEssence } from '../src/utils/recipeEssenceReferences.js';

import { byCodePoint } from './helpers/codePointOrder.js';

const component = (componentId, extra = {}) => ({
  quantity: 1,
  match: { type: 'component', componentId },
  ...extra,
});
const tags = (...names) => ({ quantity: 1, match: { type: 'tags', tags: names, tagMatch: 'any' } });
const essence = (essenceId) => ({ quantity: 1, match: { type: 'essence', essenceId, amount: 1 } });
const allOf = (...parts) => ({ allOf: parts });

/** A recipe whose one set holds `groups`, each an options list. */
const recipeOf = (...groups) => ({
  id: 'r1',
  name: 'Haft',
  craftingSystemId: 'sys-1',
  ingredientSets: [
    {
      id: 's1',
      ingredientGroups: groups.map((options, index) => ({ id: `g${index + 1}`, options })),
    },
  ],
  resultGroups: [{ id: 'rg1', results: [{ id: 'res1', componentId: 'axe', quantity: 1 }] }],
});

describe('the leaf helpers', () => {
  it('optionParts is an All-of’s parts, else the option, without legacy alternatives', () => {
    const oak = component('oak', { alternatives: [component('ash')] });
    const leather = component('leather');
    const bundle = allOf(oak, leather);
    assert.deepEqual(optionParts(bundle), [oak, leather]);
    assert.deepEqual(optionParts(oak), [oak]);
    assert.deepEqual(groupParts({ options: [bundle, leather] }), [oak, leather, leather]);
  });

  it('optionLeaves descends into the parts and their legacy alternatives', () => {
    const ash = component('ash');
    const oak = component('oak', { alternatives: [ash] });
    const leather = component('leather');
    assert.deepEqual(optionLeaves(allOf(oak, leather)), [oak, ash, leather]);
    assert.deepEqual(groupLeaves({ options: [allOf(oak, leather)] }), [oak, ash, leather]);
  });
});

describe('component references', () => {
  const bundled = () =>
    recipeOf(
      [allOf(component('oak'), component('leather')), component('bone')],
      [allOf(component('oak'), component('leather'))]
    );

  it('detects a component named only by a part', () => {
    assert.equal(recipeReferencesComponent(bundled(), 'leather'), true);
  });

  it('deletes a whole All-of with a deleted part, and a group it leaves empty', () => {
    const { json, changed } = stripComponentsFromRecipeJson(bundled(), new Set(['leather']));
    assert.equal(changed, true);
    const groups = json.ingredientSets[0].ingredientGroups;
    assert.deepEqual(
      groups.map((group) => group.id),
      ['g1']
    );
    assert.deepEqual(groups[0].options, [component('bone')]);
  });

  it('reaches the parts in the readiness overlap, the graph and the inventory index', () => {
    const recipe = recipeOf(
      [allOf(component('oak'), component('leather'))],
      [component('leather')]
    );
    const systemComponents = ['oak', 'leather'].map((id) => ({ id, tags: [], essences: {} }));
    const { issues } = evaluateRecipeReadiness(recipe, { systemComponents });
    assert.ok(issues.some((issue) => issue.id === 'requirementOverlap'));

    assert.deepEqual([...extractComponentIds(recipe).inputIds].sort(byCodePoint), [
      'leather',
      'oak',
    ]);

    const ctx = {
      componentUsedBy: new Map(),
      recipeEntry: { recipeId: 'r1' },
      seen: new Set(),
      system: { id: 'sys-1', components: systemComponents },
    };
    const builder = Object.create(InventoryListingBuilder.prototype);
    builder._indexIngredientOptions(recipe.ingredientSets[0].ingredientGroups[0], ctx);
    assert.deepEqual([...ctx.componentUsedBy.keys()].sort(byCodePoint), ['leather', 'oak']);
  });
});

describe('essence references', () => {
  it('detects and strips an essence named only by a part', () => {
    const recipe = recipeOf([allOf(component('oak'), essence('fire')), component('bone')]);
    assert.equal(recipeReferencesEssence(recipe, 'fire'), true);
    assert.deepEqual(
      collectEssenceReferences(recipe).map((reference) => reference.essenceId),
      ['fire']
    );
    const [set] = stripEssenceFromSets(recipe.ingredientSets, 'fire');
    assert.deepEqual(set.ingredientGroups[0].options, [component('bone')]);
  });
});

describe('tag references', () => {
  const tagged = () =>
    recipeOf(
      [allOf(component('oak'), tags('wood')), component('bone')],
      [allOf(component('oak'), tags('wood', 'resin'))]
    );

  it('counts and validates a tag named only by a part', () => {
    assert.deepEqual(countRecipeTagPlaceholderUsage([tagged()]), { wood: 2, resin: 1 });
    const validation = validateTagPlaceholders(tagged(), {
      system: () => ({ id: 'sys-1', itemTags: ['resin'] }),
    });
    assert.deepEqual(
      validation.issues.map((issue) => [issue.code, issue.params.tag]),
      [
        ['ingredientGroupUnknownTag', 'wood'],
        ['ingredientGroupUnknownTag', 'wood'],
      ]
    );
  });

  it('drops an All-of a strip leaves with a tagless part and rewrites one it does not', () => {
    const [{ updates }] = planRecipeTagRemovals([tagged()], 'wood');
    const [first, second] = updates.ingredientSets[0].ingredientGroups;
    assert.deepEqual(first.options, [component('bone')]);
    assert.deepEqual(second.options, [allOf(component('oak'), tags('resin'))]);
  });

  it('removes a group the strip leaves empty', () => {
    const recipe = recipeOf([allOf(component('oak'), tags('wood'))], [component('bone')]);
    const [{ updates }] = planRecipeTagRemovals([recipe], 'wood');
    assert.deepEqual(
      updates.ingredientSets[0].ingredientGroups.map((group) => group.id),
      ['g2']
    );
  });
});

describe('import and copy', () => {
  it('remaps a part’s component in place', () => {
    const recipe = recipeOf([allOf(component('oak'), component('leather'))]);
    rewriteRecipeReferences(recipe, { remapComponent: keyedRemapper({ oak: 'oak-copy' }) });
    const [oak] = recipe.ingredientSets[0].ingredientGroups[0].options[0].allOf;
    assert.equal(oak.match.componentId, 'oak-copy');
  });

  it('reports one broken link per part leaf, nested legacy alternatives included', async () => {
    const deep = component('gone-2', { alternatives: [component('gone-3')] });
    const part = component('gone-1', { alternatives: [deep] });
    const payload = {
      system: { components: [{ id: 'kept' }, { id: 'axe' }], recipeItemDefinitions: [] },
      currencyConfig: { units: [] },
      recipes: [recipeOf([allOf(component('kept'), part)])],
    };
    const { unresolvedReferences } = await resolveImportReferences(payload);
    assert.deepEqual(
      unresolvedReferences
        .filter((reference) => reference.kind === REFERENCE_KINDS.COMPONENT_LINK)
        .map((reference) => reference.referenceValue),
      ['gone-1', 'gone-2', 'gone-3']
    );
  });
});
