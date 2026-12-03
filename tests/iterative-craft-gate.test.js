/** Every existing craft path refuses an iterative recipe before it spends anything (`resolution-modes`). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { craftProbe, probeResolutionService, salvageProbe } from './helpers/craftPipelineProbe.js';

const { ITERATIVE_CRAFT_REFUSAL } = await import('../src/systems/iterative/iterativeCraftGate.js');

const TIMED_STEP = {
  ingredients: [{ componentId: 'wood', quantity: 2 }],
  results: [{ componentId: 'plank', quantity: 1 }],
  timeRequirement: { hours: 1 },
};

/** A craft world whose system and resolution service both answer `mode`. */
const world = (mode, spec = {}) =>
  craftProbe({
    resolutionMode: mode,
    resolutionService: probeResolutionService({ mode }),
    ...spec,
  });

const SPENDING = /^(run\.createRun|item\.|actor\.|currency\.|chat\.create)/u;
const messageOf = (result) => String(result?.message ?? result?.error ?? '');

/** Stock and currency unchanged, no active run, and no spending journal entry. */
function assertNothingSpent(probe) {
  assert.deepEqual(
    probe.stockItems.map((item) => [item.id, item.system.quantity, item.deleted]),
    [['wood', 5, false]]
  );
  assert.deepEqual(probe.runManager.getActiveRuns(probe.craftingActor), []);
  const spent = probe.journal.entries.map(([name]) => name).filter((name) => SPENDING.test(name));
  assert.deepEqual(spent, []);
}

/** The versioned engine with a grant that always attests, and the probe recipe served by id. */
function versionedEngine(probe) {
  probe.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async () => ({ operationId: 'op' }),
  });
  probe.engine.recipeManager.getRecipe = () => probe.recipe;
  return probe.engine;
}

/** A stage preparation's answer; a simple stage's later failure on the bare run is not a refusal. */
async function stagePreparation(probe, started) {
  try {
    return await probe.engine._versionedStagePreparation({
      run: { id: 'run-probe', steps: [] },
      actor: probe.craftingActor,
      componentSourceActors: [probe.sourceActor],
      recipe: probe.recipe,
      step: probe.executionSteps[0],
      stepIndex: 0,
      started,
    });
  } catch (error) {
    return { message: String(error?.message) };
  }
}

/** Each craft path, as a call answering its result for a world of the given mode. */
const PATHS = {
  'legacy craft, untimed': async (mode) => {
    const probe = world(mode);
    return { probe, result: await probe.craft() };
  },
  'legacy craft, timed': async (mode) => {
    const probe = world(mode, { steps: [TIMED_STEP] });
    return { probe, result: await probe.craft() };
  },
  'fresh versioned stage preparation': async (mode) => {
    const probe = world(mode);
    return { probe, result: await stagePreparation(probe, false) };
  },
  'started versioned stage preparation': async (mode) => {
    const probe = world(mode);
    return { probe, result: await stagePreparation(probe, true) };
  },
};

describe('every craft path refuses an iterative recipe, and only an iterative one', () => {
  it('words the refusal as where an iterative recipe is worked', () => {
    assert.equal(
      ITERATIVE_CRAFT_REFUSAL,
      'Iterative recipes are worked one action at a time from the Journal.'
    );
  });

  for (const [path, run] of Object.entries(PATHS)) {
    it(`${path} refuses with nothing spent`, async () => {
      const { probe, result } = await run('iterative');
      assert.ok(messageOf(result).includes(ITERATIVE_CRAFT_REFUSAL), messageOf(result));
      assertNothingSpent(probe);
      if (path.startsWith('legacy craft')) {
        assert.deepEqual(
          probe.journal.entries.map(([name]) => name),
          ['returned']
        );
      }
    });

    it(`${path} does not refuse a simple recipe`, async () => {
      const { result } = await run('simple');
      assert.ok(!messageOf(result).includes(ITERATIVE_CRAFT_REFUSAL), messageOf(result));
    });
  }
});

/** The versioned starts, which run for an iterative recipe once its iterative setup is ready. */
const START_PATHS = {
  'versioned start refusal': async (mode) => {
    const probe = world(mode);
    const result = probe.engine._versionedRunStartRefusal({
      viewer: { id: 'user-probe' },
      actor: probe.craftingActor,
      sourceActors: [probe.sourceActor],
      recipe: probe.recipe,
      trusted: null,
      runManager: probe.engine._craftingRunManager(),
    });
    return { probe, result };
  },
  'versioned start': async (mode) => {
    const probe = world(mode);
    const result = await versionedEngine(probe).startVersionedRun({
      viewer: { id: 'user-probe' },
      actor: probe.craftingActor,
      sourceActors: [probe.sourceActor],
      recipeId: probe.recipe.id,
      executionGrant: 'grant',
      requestId: 'request-start',
    });
    return { probe, result };
  },
};

describe('a versioned start passes the craft gate and meets the readiness gate instead', () => {
  for (const [path, run] of Object.entries(START_PATHS)) {
    it(`${path} refuses an unready iterative recipe with nothing spent`, async () => {
      const { probe, result } = await run('iterative');
      assert.ok(!messageOf(result).includes(ITERATIVE_CRAFT_REFUSAL), messageOf(result));
      assert.equal(result.reason, 'iterative-not-ready');
      assert.equal(result.detail.code, 'iterativeNoCounters');
      assertNothingSpent(probe);
    });

    it(`${path} does not refuse a simple recipe`, async () => {
      const { result } = await run('simple');
      assert.ok(!messageOf(result).includes(ITERATIVE_CRAFT_REFUSAL), messageOf(result));
      assert.notEqual(result?.reason, 'iterative-not-ready');
    });
  }
});

describe('the paths that already refuse a non-alchemy or salvage system are unchanged', () => {
  it('craftAlchemy refuses an iterative system as non-alchemy', async () => {
    const probe = world('iterative');
    const result = await probe.engine.craftAlchemy(
      probe.craftingActor,
      [probe.sourceActor],
      [{ item: probe.stockItems[0], componentId: 'wood' }],
      { craftingSystemId: probe.system.id }
    );
    assert.equal(result.message, 'No alchemy-mode crafting system found');
    assertNothingSpent(probe);
  });

  it('prepareVersionedAlchemyStart refuses an iterative system as non-alchemy', async () => {
    const probe = world('iterative');
    probe.stockItems[0].parent = probe.sourceActor;
    const result = await versionedEngine(probe).prepareVersionedAlchemyStart({
      actor: probe.craftingActor,
      sourceActors: [probe.sourceActor],
      craftingSystemId: probe.system.id,
      submittedItems: [{ item: probe.stockItems[0], componentId: 'wood' }],
      executionGrant: 'grant',
      requestId: 'request-alchemy',
    });
    assert.equal(messageOf(result), 'No alchemy-mode crafting system found.');
    assertNothingSpent(probe);
  });

  it('salvage keeps its own mode inside an iterative system', async () => {
    const probe = salvageProbe({
      resultGroups: [
        { id: 'sg', name: 'Shards', results: [{ id: 'r', componentId: 'shard', quantity: 1 }] },
      ],
    });
    game.fabricate.getCraftingSystemManager().getSystem('sys-salvage').resolutionMode = 'iterative';
    const result = await probe.salvage();
    assert.equal(result.success, true, messageOf(result));
    assert.ok(!messageOf(result).includes(ITERATIVE_CRAFT_REFUSAL));
  });
});

describe('the recipe requirement at a new workpiece’s start', () => {
  const RANKED = Object.freeze({ id: 'ranked', name: 'Ranked', path: 'rank', op: 'gte', value: 2 });
  const actorOf = (rank) => ({ id: 'smith', getRollData: () => ({ rank }) });

  async function gateWorld(ids = ['ranked']) {
    const { iterativeCommandWorld } = await import('./helpers/iterativeCommandWorld.js');
    const { iterativeStartRefusal } =
      await import('../src/systems/iterative/iterativeCraftGate.js');
    const { Recipe } = await import('../src/models/Recipe.js');
    const gated = iterativeCommandWorld();
    const json = gated.recipe.toJSON();
    json.iterative.prerequisiteIds = ids;
    const recipe = new Recipe(json);
    gated.system.characterPrerequisites = [RANKED];
    return { system: gated.system, recipe, iterativeStartRefusal };
  }

  it('refuses recipe-prerequisite-unmet for a character who fails it, naming the id', async () => {
    const { system, recipe, iterativeStartRefusal } = await gateWorld();
    assert.equal(iterativeStartRefusal(system, recipe, actorOf(2)), null, 'positive control');
    assert.deepEqual(iterativeStartRefusal(system, recipe, actorOf(1)), {
      success: false,
      reason: 'recipe-prerequisite-unmet',
      detail: { prerequisiteIds: ['ranked'] },
    });
  });

  it('judges the definitions it is given over the live union, failing closed on a missing id', async () => {
    const { system, recipe, iterativeStartRefusal } = await gateWorld();
    const stricter = [{ ...RANKED, value: 3 }];
    const refused = iterativeStartRefusal(system, recipe, actorOf(2), { prerequisites: stricter });
    assert.equal(refused.reason, 'recipe-prerequisite-unmet');
    const unresolved = iterativeStartRefusal(system, recipe, actorOf(9), { prerequisites: [] });
    assert.deepEqual(unresolved.detail, { prerequisiteIds: ['ranked'] });
  });

  it('reads references.characterPrerequisites for the readiness of an id, and the full blocker', async () => {
    const { system, recipe, iterativeStartRefusal } = await gateWorld();
    const { iterativeStartBlocker } =
      await import('../src/systems/iterative/iterativeCraftGate.js');
    const references = { characterPrerequisites: [] };
    assert.equal(iterativeStartBlocker(system, recipe), null, 'omitted references: unchanged');
    const blocker = iterativeStartBlocker(system, recipe, references);
    assert.equal(blocker.code, 'iterativeUnknownPrerequisite');
    assert.equal(blocker.severity, 'critical');
    assert.equal(blocker.entityKind, 'recipe');
    const refused = iterativeStartRefusal(system, recipe, actorOf(2), { references });
    assert.deepEqual(refused, {
      success: false,
      reason: 'iterative-not-ready',
      detail: { code: blocker.code, message: blocker.message },
    });
    const omitted = iterativeStartRefusal(system, recipe, actorOf(2), {});
    assert.equal(omitted, null, 'without references the system union holds the id');
  });

  it('judges a pf2e actor.-rooted path against the actor’s live roll data', async () => {
    const { system, recipe, iterativeStartRefusal } = await gateWorld(['trained']);
    const { pf2eCharacter, TRAINED } = await import('./helpers/pf2eRollData.js');
    const actor = pf2eCharacter(1);
    assert.equal(iterativeStartRefusal(system, recipe, actor, { prerequisites: [TRAINED] }), null);
    const stricter = [{ ...TRAINED, value: 2 }];
    const refused = iterativeStartRefusal(system, recipe, actor, { prerequisites: stricter });
    assert.deepEqual(refused.detail, { prerequisiteIds: ['trained'] });
  });

  it('agrees with the Requirements tab roster for the same actor, on live roll data', async () => {
    const { system, recipe, iterativeStartRefusal } = await gateWorld(['trained']);
    const { pf2eRollData, TRAINED } = await import('./helpers/pf2eRollData.js');
    const { createManagerServices } = await import('../src/ui/managerServices.js');
    system.characterPrerequisites = [TRAINED];
    const character = (id, rank) => {
      const live = pf2eRollData(rank);
      return {
        id,
        name: id,
        type: 'character',
        system: {},
        ownership: {},
        testUserPermission: () => false,
        getRollData: () => live,
      };
    };
    const actors = [character('met', 1), character('unmet', 0)];
    const { game } = globalThis;
    const held = { actors: game.actors, users: game.users, fabricate: game.fabricate };
    Object.assign(game, {
      actors: { contents: actors },
      users: { players: [] },
      fabricate: { getCraftingSystemManager: () => ({ getSystem: () => system }) },
    });
    try {
      const roster = createManagerServices({}).getRecipeAttemptRoster(system.id, recipe);
      assert.deepEqual(
        roster.map((row) => [row.id, row.unmet.map((entry) => entry.id)]),
        [
          ['met', []],
          ['unmet', ['trained']],
        ]
      );
      for (const actor of actors) {
        const chip = roster.find((row) => row.id === actor.id).unmet.length === 0;
        const starts = iterativeStartRefusal(system, recipe, actor) === null;
        assert.equal(chip, starts, `${actor.id}: the roster chip is the start outcome`);
      }
    } finally {
      Object.assign(game, held);
    }
  });

  it('shares unmetRecipePrerequisites, judged against live roll data', async () => {
    const { unmetRecipePrerequisites } =
      await import('../src/systems/iterative/attemptPrerequisites.js');
    const { pf2eCharacter, TRAINED } = await import('./helpers/pf2eRollData.js');
    const recipe = { iterative: { prerequisiteIds: ['trained', 'gone'] } };
    const rollData = pf2eCharacter(1).getRollData();
    const unmet = unmetRecipePrerequisites({ recipe, definitions: [TRAINED], rollData });
    assert.deepEqual(unmet, ['gone']);
    assert.deepEqual(
      unmetRecipePrerequisites({
        recipe,
        definitions: [TRAINED],
        rollData: structuredClone(rollData),
      }),
      ['trained', 'gone'],
      'a clone loses the pf2e path'
    );
  });
});
