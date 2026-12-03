/** Starting an iterative run or step: its readiness gate, its one consumption and its step state. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { ITERATIVE_CRAFT_REFUSAL } from '../src/systems/iterative/iterativeCraftGate.js';
import { ITERATIVE_LIBRARY_VERSION } from '../src/systems/normalize/iterativeLibrary.js';

import {
  forgeLibrary,
  forgeRecipe,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';

const ores = (world) => world.actor.items.filter((item) => item.componentId === 'ore').length;
const messageOf = (result) => String(result?.message ?? result?.error ?? '');

describe('an iterative run start', () => {
  it('consumes once, writes the step state and answers the started run', async () => {
    const world = iterativeCommandWorld();
    const reply = await world.start();
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(ores(world), 2);
    const run = world.run();
    assert.equal(run.status, 'inProgress');
    assert.equal(reply.canExecuteImmediately, false);
    assert.ok(run.steps[0].preparedConsumption, 'the step started');
    assert.deepEqual(world.stepState(0).counters, [
      { counterId: 'heat', value: 0 },
      { counterId: 'fuel', value: 6 },
    ]);
    assert.deepEqual(world.stepState(0).startedWith, [
      { counterId: 'heat', value: 0, formulaValue: null, rolls: [], clamped: false },
      { counterId: 'fuel', value: 6, formulaValue: null, rolls: [], clamped: false },
    ]);
    assert.equal(run.termsSnapshot.iterative.version, ITERATIVE_LIBRARY_VERSION);
    assert.deepEqual(run.steps[0].resolutionSnapshot, { kind: 'none', mode: 'iterative' });
  });

  it('resolves a start formula once against the actor, before anything is spent', async () => {
    const recipe = forgeRecipe();
    recipe.iterative.counters[0] = {
      counterId: 'heat',
      start: 0,
      startFormula: '1d4',
      visible: true,
    };
    const world = iterativeCommandWorld({ recipe, rolls: [3] });
    assert.equal((await world.start()).success, true);
    assert.deepEqual(world.stepState(0).startedWith[0], {
      counterId: 'heat',
      value: 3,
      formulaValue: 3,
      rolls: [3],
      clamped: false,
    });
    assert.deepEqual(world.die.requested, [4]);
  });

  it('refuses a start formula that cannot roll with nothing spent and no run', async () => {
    const recipe = forgeRecipe();
    recipe.iterative.counters[0] = {
      counterId: 'heat',
      start: 0,
      startFormula: '1d4',
      visible: true,
    };
    const world = iterativeCommandWorld({ recipe });
    world.engine.rollDie = () => {
      throw new Error('no dice');
    };
    const reply = await world.start();
    assert.equal(reply.success, false);
    assert.equal(reply.reason, 'roll-unavailable');
    assert.equal(ores(world), 3);
    assert.deepEqual(world.manager.getActiveRuns(world.actor), []);
  });

  it('arms a one-hour gate in the start commit and leaves the run and step waiting', async () => {
    const world = iterativeCommandWorld({ timeRequirement: { hours: 1 } });
    await world.start();
    const run = world.run();
    assert.equal(ores(world), 2);
    assert.equal(run.status, 'waitingTime');
    assert.equal(run.steps[0].status, 'waitingTime');
    assert.equal(run.steps[0].timeGate.requiredSeconds, 3600);
    assert.ok(world.stepState(0), 'the state is written with the gate');
    run.completionMode = 'worldTime';
    await world.manager.updateRun(world.actor, run, { expectedRevision: run.runRevision });
    assert.deepEqual(world.manager.listDueVersionedRuns(1000 + 7200), []);
  });

  it('answers the public craft with the started run and sends no execute', async () => {
    const { executePublicCraft } = await import('../src/systems/journalRunCommands.js');
    const world = iterativeCommandWorld();
    const sent = [];
    const started = await executePublicCraft({
      engine: world.engine,
      runManager: world.manager,
      actor: world.actor,
      sourceActors: [world.actor],
      recipe: world.recipe,
      ingredientSetId: world.recipe.getExecutionSteps()[0].ingredientSets[0].id,
      executeCommand: async (command) => {
        sent.push(command);
      },
    });
    assert.equal(started.success, true, JSON.stringify(started));
    assert.equal(started.canExecuteImmediately, false);
    assert.deepEqual(sent, []);
    assert.equal(world.manager.getActiveRuns(world.actor).length, 1);
  });

  it('gives an untimed single-step recipe an explicit start', async () => {
    const world = iterativeCommandWorld({ steps: 1 });
    const step = world.recipe.getExecutionSteps()[0];
    assert.equal(world.engine._versionedStageNeedsStart(world.recipe, step), true);
    assert.equal((await world.start()).success, true);
    assert.ok(world.stepState(0));
  });
});

describe('the start readiness gate', () => {
  const cases = {
    'a critical recipe-scoped issue': (world) => {
      world.recipe.steps[0].iterative.success = [];
      return 'iterativeNoSuccessRule';
    },
    'a critical library issue on an allowed action': (world) => {
      world.system.iterative.actions[0].check = 'sometimes';
      return 'iterativeInvalidEntry';
    },
    'an inverted global counter an instance uses': (world) => {
      Object.assign(world.system.iterative.counters[1], { min: 9, max: 1 });
      return 'iterativeBoundsInverted';
    },
    'an inverted global counter only a reachable action names': (world) => {
      world.system.iterative.counters.push({
        id: 'spark',
        label: 'Spark',
        limit: 'global',
        min: 9,
        max: 1,
      });
      world.system.iterative.actions[0].effects.push({
        id: 'kindle',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'spark' },
        op: 'add',
        amount: '1',
      });
      return 'iterativeBoundsInverted';
    },
    'an unsupported library version': (world) => {
      world.system.iterative = { ...forgeLibrary(), version: 99 };
      return 'iterativeVersionUnsupported';
    },
    'an unreadable session supply policy': (world) => {
      world.system.iterative.sessionSupply = { mode: 'time', every: 0 };
      return 'iterativeSessionSupplyInvalid';
    },
    'a material naming a deleted component': (world) => {
      const match = { type: 'component', componentId: 'deleted' };
      world.system.iterative.actions[0].materials = [
        { id: 'fuel', options: [{ id: 'coal', quantity: 1, match }] },
      ];
      return 'iterativeUnknownMaterial';
    },
  };
  for (const [name, arrange] of Object.entries(cases)) {
    it(`refuses ${name} with nothing spent and no run`, async () => {
      const world = iterativeCommandWorld();
      const code = arrange(world);
      const reply = await world.start();
      assert.equal(reply.success, false);
      assert.equal(reply.reason, 'iterative-not-ready');
      assert.equal(reply.message ?? null, null, 'no top-level sentence hides the localized one');
      assert.equal(reply.detail?.code, code);
      assert.equal(ores(world), 3);
      assert.deepEqual(world.manager.getActiveRuns(world.actor), []);
    });
  }
});

describe('a library issue outside the terms subset', () => {
  it('does not block a start on a counter nothing the recipe reaches names', async () => {
    const world = iterativeCommandWorld();
    world.system.iterative.counters.push({
      id: 'spare',
      label: 'Spare',
      limit: 'global',
      min: 9,
      max: 1,
    });
    const reply = await world.start();
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(
      world.run().termsSnapshot.iterative.counters.some((entry) => entry.id === 'spare'),
      false
    );
  });
});

describe('the narrowed craft gate', () => {
  async function started(options = {}) {
    const world = iterativeCommandWorld(options);
    await world.start();
    return world;
  }

  it('refuses a manual execute, a stage check and an immediate-execute probe', async () => {
    const world = await started({ steps: 1 });
    const run = world.run();
    const recipe = world.recipe;
    const [step] = recipe.getExecutionSteps();
    const selectedSet = step.ingredientSets[0];
    const args = { actor: world.actor, componentSourceActors: [world.actor], runId: run.id };
    world.engine.installVersionedRunAuthority({
      consumeExecutionGrant: async () => ({ operationId: 'op' }),
    });
    const executed = await world.engine.executeVersionedStage({
      ...args,
      expectedRevision: run.runRevision,
      executionGrant: 'grant',
      requestId: 'execute',
    });
    assert.ok(messageOf(executed).includes(ITERATIVE_CRAFT_REFUSAL), messageOf(executed));
    await assert.rejects(
      world.engine.describeVersionedStageCheck({ ...args, preparationGrant: 'g', requestId: 'd' }),
      (error) => String(error.message).includes(ITERATIVE_CRAFT_REFUSAL)
    );
    const immediate = await world.engine._canExecuteVersionedStageImmediately({
      run,
      actor: world.actor,
      componentSourceActors: [world.actor],
      recipe,
      step,
      selectedSet,
    });
    assert.equal(immediate, false);
    assert.equal(ores(world), 2, 'only the start spent');
  });

  it('begins a later step carrying the earlier step counters and statuses, the counts at zero', async () => {
    const world = await started();
    assert.deepEqual(world.stepState(0).statuses, [], 'a first step starts with no status');
    const run = world.run();
    const statuses = [
      { statusId: 'molten', remaining: 2, stacks: 1 },
      { statusId: 'brittle', remaining: null, stacks: 2 },
    ];
    run.steps[0].iterative = { ...world.stepState(0), attemptCount: 4, sessionCount: 4 };
    run.steps[0].iterative.counters = [
      { counterId: 'heat', value: 5 },
      { counterId: 'fuel', value: 2 },
    ];
    run.steps[0].iterative.statuses = structuredClone(statuses);
    const saved = await world.manager.updateRun(world.actor, run, {
      expectedRevision: run.runRevision,
    });
    await world.manager.completeStepSuccess(world.actor, saved, 0, {}, {});
    const begun = await world.begin();
    assert.equal(begun.success, true, JSON.stringify(begun));
    assert.equal(ores(world), 1);
    const next = world.stepState(1);
    assert.deepEqual(next.counters, [
      { counterId: 'heat', value: 5 },
      { counterId: 'fuel', value: 2 },
    ]);
    assert.deepEqual(next.statuses, statuses);
    assert.equal(next.attemptCount, 0);
    assert.equal(next.sessionCount, 0);
    assert.deepEqual(next.startedWith[0], {
      counterId: 'heat',
      value: 5,
      formulaValue: null,
      rolls: [],
      clamped: false,
    });
  });
});

/** The two-step forge recipe, its first ore option `oreQuantity`, `override` on every ore option. */
function glowRecipe({ oreQuantity = 1, override } = {}) {
  const json = forgeRecipe().toJSON();
  json.steps[0].ingredientSets[0].ingredientGroups[0].options[0].quantity = oreQuantity;
  if (override) {
    for (const step of json.steps) {
      step.ingredientSets[0].ingredientGroups[0].options[0].startingCounterRules = override;
    }
  }
  return new Recipe(json);
}

/** The forge whose ore adds `amount` heat per unit at every step start. */
function glowingWorld({ amount = '2', oreQuantity, override, ...options } = {}) {
  const library = forgeLibrary();
  library.componentRules = [
    {
      componentId: 'ore',
      rules: [{ id: 'glow', counterId: 'heat', op: 'add', amount, per: 'unit' }],
    },
  ];
  const recipe = glowRecipe({ oreQuantity, override });
  return iterativeCommandWorld({ library, recipe, ...options });
}

/** Ends step 0 in success, `edit` applied to its final state, so the run awaits step 1's begin. */
async function endFirstStep(world, edit = () => {}) {
  const run = world.run();
  run.steps[0].iterative = structuredClone(world.stepState(0));
  edit(run.steps[0].iterative);
  const saved = await world.manager.updateRun(world.actor, run, {
    expectedRevision: run.runRevision,
  });
  await world.manager.completeStepSuccess(world.actor, saved, 0, {}, {});
}

/** The begin command for the run's current step under a fixed request id. */
const beginRequest = (world) => ({
  requestId: 'begin-once',
  sessionId: 'session',
  actorUuid: world.actor.uuid,
  runType: 'crafting',
  runId: world.runId,
  expectedRevision: world.revision(),
  action: 'beginStep',
  payload: { sourceActorUuids: [world.actor.uuid] },
});

/** The start command as the elected GM's authority receives it under a fixed request id. */
const startRequest = (world) => ({
  requestId: 'start-once',
  sessionId: 'session',
  actorUuid: world.actor.uuid,
  runType: 'crafting',
  runId: '',
  expectedRevision: 0,
  action: 'start',
  payload: {
    recipeId: world.recipe.id,
    selectionPlan: {
      selectedIngredientSetId: world.recipe.getExecutionSteps()[0].ingredientSets[0].id,
    },
    sourceActorUuids: [world.actor.uuid],
  },
});

describe('starting-counter contributions at a step start', () => {
  it('adds what the prepared consumption used, its units summed across stacks', async () => {
    const world = glowingWorld({ oreQuantity: 2 });
    assert.equal((await world.start()).success, true);
    assert.equal(ores(world), 1);
    assert.deepEqual(world.stepState(0).startedWith[0], {
      counterId: 'heat',
      value: 4,
      formulaValue: null,
      rolls: [],
      clamped: false,
      contributions: [
        { componentId: 'ore', ruleId: 'glow', source: 'component', units: 2, delta: 4, rolls: [] },
      ],
    });
    assert.equal(Object.hasOwn(world.stepState(0).startedWith[1], 'contributions'), false);
  });

  it('adds to the carried value when a later step begins', async () => {
    const world = glowingWorld();
    await world.start();
    await endFirstStep(world, (state) => {
      state.counters[0].value = 5;
    });
    assert.equal((await world.begin()).success, true);
    assert.equal(world.stepState(1).counters[0].value, 7);
    assert.equal(world.stepState(1).startedWith[0].contributions[0].delta, 2);
  });

  it('refuses a start whose contribution evaluates negative, with nothing spent and no run', async () => {
    const world = glowingWorld({ amount: '1 - 3' });
    const reply = await world.start();
    assert.equal(reply.reason, 'expression-invalid', JSON.stringify(reply));
    assert.equal(reply.detail.expressionReason, 'negative-amount');
    assert.equal(ores(world), 3);
    assert.deepEqual(world.manager.getActiveRuns(world.actor), []);
  });

  it('rolls nothing again for a replayed start, committed or interrupted', async () => {
    const world = glowingWorld({ amount: '1d6', rolls: [4] });
    const first = await world.service.handleRequest(startRequest(world), 'gm');
    assert.equal(first.success, true, JSON.stringify(first));
    world.runId = first.runId;
    const replay = await world.service.handleRequest(startRequest(world), 'gm');
    assert.equal(replay.runId, first.runId);
    assert.deepEqual(world.die.requested, [6]);
    world.die.assertDrained();
    assert.equal(world.stepState(0).startedWith[0].contributions[0].rolls[0], 4);

    const interrupted = glowingWorld({ amount: '1d6', rolls: [4] });
    const markStepStarted = interrupted.manager.markStepStarted.bind(interrupted.manager);
    interrupted.manager.markStepStarted = (...args) => {
      interrupted.manager.markStepStarted = markStepStarted;
      interrupted.beforePersist(() => {
        throw new Error('the write was lost');
      });
      return markStepStarted(...args);
    };
    const lost = await interrupted.service.handleRequest(startRequest(interrupted), 'gm');
    assert.equal(lost.success, false, JSON.stringify(lost));
    const retry = await interrupted.service.handleRequest(startRequest(interrupted), 'gm');
    assert.equal(retry.reason, 'claim-held', JSON.stringify(retry));
    assert.deepEqual(interrupted.die.requested, [6], 'the retry drew no second die');
    interrupted.die.assertDrained();
    const runs = interrupted.manager.getActiveRuns(interrupted.actor);
    assert.ok(
      runs.every((run) => !run.steps?.[0]?.iterative),
      'no started step state was written'
    );
  });

  it('rolls nothing again for a replayed begin of a later step', async () => {
    const world = glowingWorld({ amount: '1d6', rolls: [4, 5] });
    await world.start();
    await endFirstStep(world);
    const request = beginRequest(world);
    const begun = await world.service.handleRequest(request, 'gm');
    assert.equal(begun.success, true, JSON.stringify(begun));
    await world.service.handleRequest(request, 'gm');
    assert.deepEqual(world.die.requested, [6, 6], 'one die per step start');
    world.die.assertDrained();
    assert.equal(world.stepState(1).startedWith[0].contributions[0].rolls[0], 5);
  });

  it('applies a recipe override in place of the component’s rules, on every step', async () => {
    const override = [{ id: 'feed', counterId: 'fuel', op: 'add', amount: '1', per: 'unit' }];
    const world = glowingWorld({ override });
    assert.equal((await world.start()).success, true);
    const recorded = (index) => world.stepState(index).startedWith;
    const fed = [
      { componentId: 'ore', ruleId: 'feed', source: 'recipe', units: 1, delta: 1, rolls: [] },
    ];
    assert.equal(Object.hasOwn(recorded(0)[0], 'contributions'), false, 'glow does not apply');
    assert.deepEqual(recorded(0)[1].contributions, fed);
    world.recipe = glowRecipe();
    await endFirstStep(world);
    assert.equal((await world.begin()).success, true);
    assert.equal(Object.hasOwn(recorded(1)[0], 'contributions'), false, 'the snapshot holds');
    assert.deepEqual(recorded(1)[1].contributions, fed);
  });

  it('refuses a short preparation before any start die is drawn', async () => {
    const recipe = forgeRecipe();
    recipe.iterative.counters[0] = {
      counterId: 'heat',
      start: 0,
      startFormula: '1d4',
      visible: true,
    };
    const world = iterativeCommandWorld({ recipe, ore: 0 });
    const reply = await world.start();
    assert.equal(reply.success, false, JSON.stringify(reply));
    assert.deepEqual(world.die.requested, []);
    assert.deepEqual(world.manager.getActiveRuns(world.actor), []);
  });
});

describe('the recipe requirement', () => {
  const RANKED = Object.freeze({
    id: 'ranked',
    name: 'Ranked',
    path: 'skill',
    op: 'gte',
    value: 3,
  });

  function gatedWorld(options = {}) {
    const json = forgeRecipe().toJSON();
    json.iterative.prerequisiteIds = ['ranked'];
    const world = iterativeCommandWorld({ recipe: new Recipe(json), ...options });
    world.system.characterPrerequisites = [structuredClone(RANKED)];
    return world;
  }

  it('starts a character who meets it', async () => {
    const world = gatedWorld();
    const reply = await world.start();
    assert.equal(reply.success, true, JSON.stringify(reply));
  });

  it('refuses one who does not, creating no run and spending nothing', async () => {
    const world = gatedWorld();
    world.actor.getRollData = () => ({ skill: 2 });
    const reply = await world.start();
    assert.equal(reply.success, false);
    assert.equal(reply.reason, 'recipe-prerequisite-unmet');
    assert.deepEqual(reply.detail, { prerequisiteIds: ['ranked'] });
    assert.equal(ores(world), 3);
    assert.deepEqual(world.manager.getActiveRuns(world.actor), []);
  });

  it('does not check it again when a later step begins', async () => {
    const world = gatedWorld();
    await world.start();
    const run = world.run();
    run.steps[0].iterative = structuredClone(world.stepState(0));
    const saved = await world.manager.updateRun(world.actor, run, {
      expectedRevision: run.runRevision,
    });
    await world.manager.completeStepSuccess(world.actor, saved, 0, {}, {});
    world.actor.getRollData = () => ({ skill: 0 });
    const begun = await world.begin();
    assert.equal(begun.success, true, JSON.stringify(begun));
  });
});
