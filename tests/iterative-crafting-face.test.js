/**
 * Issue 3167 — the iterative crafting face takes its definitions and components from the caller,
 * and the row flags resolve them once per system a pass. Imported as a namespace so a missing
 * export fails an assertion, not the link.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createIterativeStepState } from '../src/systems/iterative/iterativeStepState.js';
import { ResolutionModeService } from '../src/systems/ResolutionModeService.js';
import { CraftingListingBuilder } from '../src/ui/presenters/CraftingListingBuilder.js';
import * as face from '../src/ui/presenters/iterative/iterativeCraftingFace.js';

import { shippedLocalize } from './helpers/checkEvidenceFixtures.js';
import { pf2eCharacter, TRAINED } from './helpers/pf2eRollData.js';

const localize = (key, data = {}) =>
  shippedLocalize(key).replaceAll(/\{(\w+)\}/gu, (_match, name) => String(data[name] ?? ''));

const PLAYER = { id: 'user-1', isGM: false };
const LIBRARY = Object.freeze({
  version: 2,
  counters: [{ id: 'shape', label: 'Shape', limit: 'none' }],
  actions: [],
});
const COMPONENTS = [{ id: 'c1', name: 'Longsword' }];
const STEP = {
  id: 'edge',
  name: 'Draw out the edge',
  ingredientSets: [{ id: 'set-1', name: 'Bar' }],
  resultGroups: [{ id: 'good', name: 'Fine', results: [{ componentId: 'c1', quantity: 2 }] }],
  iterative: {
    actions: { mode: 'all', actionIds: [] },
    hiddenCounterIds: [],
    lockedCounterIds: [],
    success: [{ source: 'counter', counterId: 'shape', op: '>=', value: 100 }],
    failure: [],
  },
};

const recipeOf = (id = 'recipe-1') => ({
  id,
  name: 'Forge a Longsword',
  craftingSystemId: 'sys-1',
  description: '',
  iterative: {
    counters: [{ counterId: 'shape', start: 0, visible: true }],
    prerequisiteIds: ['trained'],
  },
  timeRequirement: {},
  ingredientSets: STEP.ingredientSets,
  resultGroups: [],
  steps: [STEP],
  getExecutionSteps: () => [STEP],
});

const systemOf = (mode = 'iterative') => ({
  id: 'sys-1',
  name: 'Ironworks',
  resolutionMode: mode,
  iterative: LIBRARY,
  characterPrerequisites: [structuredClone(TRAINED)],
  craftingCheck: { simple: {}, routed: {}, progressive: {} },
  recipeVisibility: { knowledge: { learn: { consumeOnLearn: true } } },
  components: COMPONENTS,
});

const runOf = (recipe) => ({
  id: 'run-1',
  recipeId: recipe.id,
  status: 'inProgress',
  currentStepIndex: 0,
  steps: [
    {
      stepName: STEP.name,
      status: 'inProgress',
      iterative: {
        ...createIterativeStepState({
          counters: [{ counterId: 'shape', value: 20 }],
          startedWith: [],
        }),
        sessionCount: 1,
        attemptCount: 1,
      },
    },
  ],
  termsSnapshot: { recipe: clone(recipe), iterative: clone(LIBRARY) },
});

const clone = (value) => JSON.parse(JSON.stringify(value));
const untrained = { ...pf2eCharacter(0), name: 'Akra' };
const trained = { ...pf2eCharacter(2), name: 'Bryn' };

describe('iterativeCraftingFace — injected definitions and components (issue 3167)', () => {
  it('names the unmet requirement from injected definitions, not the system', () => {
    const system = { ...systemOf(), characterPrerequisites: [] };
    const result = face.iterativeCraftingFace({
      recipe: recipeOf(),
      system,
      run: null,
      actor: untrained,
      definitions: [TRAINED],
      components: COMPONENTS,
      localize,
    });
    assert.deepEqual(result.requirements, {
      unmet: [{ id: 'trained', name: 'Trained crafter' }],
      actor: 'Akra',
      names: 'Trained crafter',
    });
  });
});

describe('rowFlagsReader — one resolve and one run read a pass (issue 3167)', () => {
  const readerFor = ({ craftingActor, runs = [] }) => {
    const counts = { resolves: [], reads: 0 };
    const reader = face.rowFlagsReader({
      craftingActor,
      runManager: {
        getActiveRuns: () => {
          counts.reads += 1;
          return runs;
        },
      },
      resolveDefinitions: (system) => {
        counts.resolves.push(system.id);
        return [TRAINED];
      },
    });
    return { reader, counts };
  };

  it('resolves once per system and reads the runs once over three iterative rows', () => {
    const { reader, counts } = readerFor({ craftingActor: untrained });
    const flags = ['r1', 'r2', 'r3'].map((id) => reader(recipeOf(id), systemOf()));
    assert.deepEqual(
      flags,
      [1, 2, 3].map(() => ({ inProgress: false, prerequisitesUnmet: true }))
    );
    assert.deepEqual(counts, { resolves: ['sys-1'], reads: 1 });
  });

  it('resolves and reads nothing for another mode or no actor', () => {
    const other = readerFor({ craftingActor: untrained });
    assert.deepEqual(other.reader(recipeOf(), systemOf('simple')), { inProgress: false });
    assert.deepEqual(other.counts, { resolves: [], reads: 0 });
    const none = readerFor({ craftingActor: null });
    assert.deepEqual(none.reader(recipeOf(), systemOf()), { inProgress: false });
    assert.deepEqual(none.counts, { resolves: [], reads: 0 });
  });

  it('marks a held workpiece in progress without resolving', () => {
    const recipe = recipeOf();
    const { reader, counts } = readerFor({ craftingActor: untrained, runs: [runOf(recipe)] });
    assert.deepEqual(reader(recipe, systemOf()), { inProgress: true });
    assert.deepEqual(counts.resolves, []);
  });
});

describe('the builder detail equals the face given the same values (issue 3167)', () => {
  const detailOf = ({ recipe, system, runs = [], craftingActor }) => {
    const craftingSystemManager = { getSystem: () => system, getRecipeItemDefinition: () => null };
    const builder = new CraftingListingBuilder({
      recipeManager: {
        evaluateCraftability: () => ({ canCraft: true, satisfiableSet: { id: 'set-1' } }),
        getRecipe: () => recipe,
      },
      recipeVisibility: { evaluateRecipeAccess: () => ({ visible: true, reason: 'ok' }) },
      resolutionModeService: new ResolutionModeService(craftingSystemManager),
      craftingSystemManager,
      craftingRunManager: {
        getActiveRuns: () => runs,
        findActiveRunForRecipe: (_actor, id) => runs.find((run) => run.recipeId === id) ?? null,
      },
      localize,
    });
    return builder.buildRecipeDetail({ recipeId: recipe.id, craftingActor, viewer: PLAYER })
      .iterative;
  };
  const faceOf = ({ recipe, system, run = null, actor = null, definitions }) =>
    face.iterativeCraftingFace({
      recipe,
      system,
      run,
      actor,
      definitions,
      components: COMPONENTS,
      localize,
    });

  it('goal face, no requirement unmet', () => {
    const [recipe, system] = [recipeOf(), systemOf()];
    const expected = faceOf({ recipe, system, actor: trained, definitions: [TRAINED] });
    assert.equal(expected.goal.produces, 'Longsword ×2');
    assert.deepEqual(expected.requirements.unmet, []);
    assert.deepEqual(detailOf({ recipe, system, craftingActor: trained }), expected);
  });

  it('requirements face', () => {
    const [recipe, system] = [recipeOf(), systemOf()];
    const expected = faceOf({ recipe, system, actor: untrained, definitions: [TRAINED] });
    assert.equal(expected.requirements.unmet[0].name, 'Trained crafter');
    assert.deepEqual(detailOf({ recipe, system, craftingActor: untrained }), expected);
  });

  // Output parity only: a definitions read by the builder is not counted here (see the Gap below).
  it('the workpiece run face equals the face given no definitions', () => {
    const [recipe, system] = [recipeOf(), systemOf()];
    const run = runOf(recipe);
    const expected = faceOf({ recipe, system, run, actor: untrained, definitions: [] });
    assert.notEqual(expected.workpiece, null);
    assert.deepEqual(detailOf({ recipe, system, runs: [run], craftingActor: untrained }), expected);
  });

  it('the no-actor face equals the face given no definitions', () => {
    const [recipe, system] = [recipeOf(), systemOf()];
    const expected = faceOf({ recipe, system, definitions: [] });
    assert.deepEqual(expected.requirements, { unmet: [], actor: '', names: '' });
    assert.deepEqual(detailOf({ recipe, system, craftingActor: null }), expected);
  });

  // Gap: the builder calls resolveCharacterPrerequisiteLibrary(system) with no seam, so a world-store-only
  // definition cannot be injected without writing `game`; that wiring is pinned by
  // tests/character-libraries-resolver.test.js and the legacy-list builder cases. The builder's
  // read-only-when-judged property (B4) is therefore not read-count pinned here: these cases compare
  // output only, so a definitions read on the workpiece or no-actor path would pass them.
});
