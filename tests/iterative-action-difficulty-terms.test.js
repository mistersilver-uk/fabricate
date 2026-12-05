/** Action Difficulty readiness on overrides, the terms snapshot, libraryOf, copy mode and fieldHint hold their contracts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { writable } from 'svelte/store';

import { byCodePoint } from './helpers/codePointOrder.js';
import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { snapshotRunTerms } = await import('../src/systems/runTerms.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { ITERATIVE_LIBRARY_VERSION, normalizeIterativeLibrary } =
  await import('../src/systems/normalize/iterativeLibrary.js');
const { createIterativeLibrarySection } =
  await import('../src/ui/svelte/stores/adminIterativeLibrarySection.js');
const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { FIXTURE_SYSTEM_ID } = await import('./helpers/fullAuthoringFixture.js');
const { buildIterativeAuthoringFixture, ITERATIVE_SINGLE_RECIPE_ID } =
  await import('./helpers/iterativeAuthoringFixture.js');
const { emptyCopyOptions } = await import('./helpers/worldEntityIndex.js');

const HEAT_AT_TEN = { source: 'counter', counterId: 'heat', op: '>=', value: 10 };
const LIBRARY = {
  counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
  actions: [
    {
      id: 'stoke',
      label: 'Stoke',
      check: 'roll',
      costs: [{ id: 'fuel', counterId: 'heat', amount: '1' }],
      effects: [],
    },
  ],
};
const recipeOf = (extra = {}) => ({
  id: 'r-blade',
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: {
    counters: [{ counterId: 'heat', start: 2, target: 12 }],
    step: {
      actions: { mode: 'only', actionIds: ['stoke'] },
      hiddenCounterIds: ['heat'],
      success: [HEAT_AT_TEN],
      failure: [{ source: 'previousAction', actionIds: ['stoke'] }],
    },
    ...extra,
  },
  ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
  resultGroups: [
    { id: 'g-blade', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] },
    {
      id: 'g-slag',
      name: 'Slag',
      role: 'failure',
      results: [],
      producedWhen: [{ end: 'failure' }],
    },
  ],
});
const ROUTED = {
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  tiers: [{ id: 'hard', name: 'Hard', dc: 5, adjustment: 2, successes: null }],
  relativeOutcomes: [{ id: 'hit', name: 'Hit', success: true, dc: 0 }],
};
const tag = (issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`;
const issuesOf = ({ routed, library = {}, recipe = {} }) =>
  evaluateIterativeReadiness(
    {
      id: 'sys-it',
      name: 'Forge',
      resolutionMode: 'iterative',
      features: { multiStepRecipes: true },
      craftingCheck: { routed },
      iterative: normalizeIterativeLibrary({ ...LIBRARY, ...library }),
    },
    [new Recipe(recipeOf(recipe))]
  );

describe('readiness on Action Difficulty', () => {
  it('grades a custom adjustment only when the check reads an adjustment', () => {
    const dormant = {
      ...ROUTED,
      evaluation: { product: 'sum', target: { source: 'fixed', adjustmentKind: 'multiply' } },
    };
    const library = { actions: [{ ...LIBRARY.actions[0], difficulty: { adjustment: 0 } }] };
    assert.deepEqual(issuesOf({ routed: dormant, library }).map(tag), []);
  });

  it('raises both codes for an override naming a deleted action and a deleted tier', () => {
    const recipe = { actionDifficulty: [{ actionId: 'quench', difficulty: { tierId: 'ghost' } }] };
    assert.deepEqual(issuesOf({ routed: ROUTED, recipe }).map(tag), [
      'iterativeUnknownAction@recipe:r-blade',
      'iterativeUnknownDifficultyTier@recipe:r-blade',
    ]);
  });

  it('raises one iterativeUnknownAction per absent action, each addressed to its own action', () => {
    const recipe = {
      actionDifficulty: [
        { actionId: 'quench', difficulty: { dc: 12 } },
        { actionId: 'quench', difficulty: { dc: 13 } },
        { actionId: 'temper', difficulty: { dc: 14 } },
      ],
    };
    const issues = issuesOf({ routed: ROUTED, recipe });
    assert.deepEqual(issues.map(tag), [
      'iterativeUnknownAction@recipe:r-blade',
      'iterativeUnknownAction@recipe:r-blade',
    ]);
    assert.deepEqual(
      issues.map((issue) => issue.actionId),
      ['quench', 'temper']
    );
  });

  it('survives a null override entry without throwing', () => {
    const recipe = { actionDifficulty: [null] };
    assert.doesNotThrow(() => issuesOf({ routed: ROUTED, recipe }));
  });

  it('still raises a deleted difficulty tier on an action while the check is off', () => {
    const library = {
      check: { enabled: false },
      actions: [{ ...LIBRARY.actions[0], difficulty: { tierId: 'ghost' } }],
    };
    assert.deepEqual(issuesOf({ routed: ROUTED, library }).map(tag), [
      'iterativeUnknownDifficultyTier@action:stoke',
    ]);
  });

  it('raises the landing issue, not iterativeCheckUnavailable, with the check off and no check', () => {
    const library = { check: { enabled: false } };
    assert.deepEqual(issuesOf({ routed: {}, library }).map(tag), [
      'iterativeCheckLandingUnknown@system:null',
    ]);
  });
});

describe('the terms snapshot', () => {
  it('carries an action difficulty and the recipe overrides, as copies', () => {
    const actionDifficulty = [{ actionId: 'stoke', difficulty: { tierId: 'hard' } }];
    const iterative = {
      counters: [{ counterId: 'heat', start: 0, visible: true }],
      step: { actions: { mode: 'only', actionIds: ['stoke'] } },
      actionDifficulty,
    };
    const recipe = { toJSON: () => ({ id: 'recipe', iterative }), iterative };
    const system = {
      resolutionMode: 'iterative',
      craftingCheck: null,
      iterative: {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
        actions: [{ id: 'stoke', label: 'Stoke', check: 'roll', difficulty: { dc: 14 } }],
      },
    };
    const terms = snapshotRunTerms(recipe, system);
    assert.deepEqual(terms.recipe.iterative.actionDifficulty, actionDifficulty);
    assert.deepEqual(terms.iterative.actions[0].difficulty, { dc: 14 });
    actionDifficulty[0].difficulty.tierId = 'edited';
    assert.equal(terms.recipe.iterative.actionDifficulty[0].difficulty.tierId, 'hard');
  });
});

describe('libraryOf', () => {
  function sectionOver(iterative) {
    const system = { id: 'sys', iterative: structuredClone(iterative) };
    const writes = [];
    const section = createIterativeLibrarySection({
      services: {
        notify: { error: () => {} },
        getCraftingSystemManager: () => ({
          getSystem: () => system,
          updateSystem: async (_id, patch) => {
            writes.push(patch.iterative);
            Object.assign(system, structuredClone(patch));
          },
        }),
      },
      selectedSystemId: writable('sys'),
      refresh: async () => {},
      confirmDiscardDirty: async () => 'discard',
    });
    return { section, writes };
  }

  it('rewrites an older library version on a write, and keeps its check', async () => {
    const older = { ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION - 1, check: { enabled: false } };
    const { section, writes } = sectionOver(older);
    await section.addCounter();
    assert.equal(writes[0].version, ITERATIVE_LIBRARY_VERSION);
    assert.deepEqual(writes[0].check, { enabled: false });
  });

  it('writes a check switch to a library that has none, inventing no other key', async () => {
    const { section, writes } = sectionOver({ ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION });
    await section.saveCheck({ enabled: false, landingOutcomeId: null });
    assert.deepEqual(Object.keys(writes[0]).sort(byCodePoint), [
      'actions',
      'check',
      'counters',
      'version',
    ]);
  });
});

describe('copy mode', () => {
  it('keeps a recipe override tier id and its empty forcing override', () => {
    const fixture = buildIterativeAuthoringFixture();
    const authored = fixture.recipes.find((recipe) => recipe.id === ITERATIVE_SINGLE_RECIPE_ID);
    authored.iterative.actionDifficulty = [
      { actionId: 'hammer', difficulty: { tierId: 'tier-hard' } },
      { actionId: 'inspect', difficulty: {} },
    ];
    const h = makeHarness(fixture);
    const copy = prepareForImport(exportCurrent(h, FIXTURE_SYSTEM_ID), 'copy', emptyCopyOptions());
    const blade = copy.recipes.find((recipe) => recipe.name === 'Tempered Blade');
    assert.deepEqual(blade.iterative.actionDifficulty, [
      { actionId: 'hammer', difficulty: { tierId: 'tier-hard' } },
      { actionId: 'inspect', difficulty: {} },
    ]);
  });
});

describe('fieldHint (issue 3210)', () => {
  it('reads each unit’s own key, and an adjustment’s by its adjustmentKind', async () => {
    const { fieldHint } =
      await import('../src/ui/svelte/apps/manager/iterative/iterativeDifficultyModel.js');
    const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
    const leaf = (key) => key.split('.').reduce((node, part) => node?.[part], lang);
    const attribute = (adjustmentKind) => ({
      target: { source: 'attribute', expression: '@abilities.str.value', adjustmentKind },
    });
    const cases = [
      [{}, 'FieldHintDc'],
      [{ direction: 'under' }, 'FieldHintTarget'],
      [{ product: 'count', pool: { die: 10, base: '4', required: 2 } }, 'FieldHintSuccesses'],
      [attribute('add'), 'FieldHintAdjustmentAdd'],
      [attribute('multiply'), 'FieldHintAdjustmentMultiply'],
    ];
    for (const [evaluation, suffix] of cases) {
      const keys = [];
      const hint = fieldHint({ ...ROUTED, evaluation }, (key, fallback) => {
        keys.push(key);
        return fallback;
      });
      assert.deepEqual(keys, [`FABRICATE.Admin.Manager.Iterative.Difficulty.${suffix}`]);
      assert.equal(hint, leaf(keys[0]), `${suffix}: the fallback is the lang string`);
    }
  });

  it('reads Add with no or an unknown adjustmentKind, and the DC hint with no check', async () => {
    const { fieldHint } =
      await import('../src/ui/svelte/apps/manager/iterative/iterativeDifficultyModel.js');
    const keyOf = (routed) => {
      let read = '';
      fieldHint(routed, (key) => (read = key));
      return read.split('.').at(-1);
    };
    const attribute = (target) => ({ ...ROUTED, evaluation: { target } });
    const source = { source: 'attribute', expression: '@abilities.str.value' };
    assert.equal(keyOf(attribute(source)), 'FieldHintAdjustmentAdd');
    assert.equal(
      keyOf(attribute({ ...source, adjustmentKind: 'divide' })),
      'FieldHintAdjustmentAdd'
    );
    assert.equal(keyOf(null), 'FieldHintDc');
    assert.equal(keyOf(undefined), 'FieldHintDc');
  });
});
