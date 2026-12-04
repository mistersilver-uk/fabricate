/**
 * The iterative engine port's contract (`iterative-engine-port`): each facet method calls exactly
 * its engine member, on the engine it was composed over, with that member's arguments in order.
 * This is the only suite that fakes engine privates; every other test reaches the runtime through
 * the port or the command service.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  checkDisplayForCard,
  rollTotalForCard,
  tierStepForCard,
} from '../src/systems/craftCardFields.js';
import { withIterativeOperations } from '../src/systems/iterative/iterativeJournalOperation.js';
import { terminalAwardEffects } from '../src/systems/iterative/iterativeTerminalOperation.js';
import {
  describeIterativeAttemptCheck,
  iterativeEnginePort,
} from '../src/systems/iterativeEnginePort.js';
import { engineWithStationPresence } from '../src/systems/stationPresence.js';

import {
  COOLING,
  COOLING_READY_AT,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';

/** An engine whose every named member records its receiver and arguments and answers a sentinel. */
function fakeEngine(members) {
  const calls = [];
  const engine = { calls, rollDie: () => 4, recipeManager: { name: 'recipes' } };
  for (const member of members) {
    engine[member] = function recorded(...args) {
      calls.push({ member, receiver: this, args });
      return `${member}:result`;
    };
  }
  return engine;
}

const sentinels = (count) => Array.from({ length: count }, (_, index) => ({ position: index }));

/** One engine member per facet method: its port path, member, and argument count. */
const MIRRORED = [
  ['executionGrants.consume', '_consumeVersionedGrant', 2],
  ['runs.fresh', '_freshVersionedRun', 2],
  ['runs.gateReady', '_versionedGateReady', 1],
  ['runs.reconstructStage', '_reconstructStartedVersionedStage', 1],
  ['recipes.system', '_getRecipeSystem', 1],
  ['recipes.steps', '_executionSteps', 1],
  ['recipes.stepView', '_buildStepRecipeView', 2],
  ['recipes.selectedSet', '_selectedIngredientSet', 2],
  ['materials.select', '_resolveCraftSelection', 6],
  ['materials.currencySeams', '_currencySeams', 0],
  ['materials.consume', '_consumeIngredients', 1],
  ['materials.spendCurrency', '_spendCraftCurrencyVersioned', 3],
  ['breakage.decision', '_resolveCraftingBreakageDecision', 3],
  ['breakage.apply', '_applyToolBreakage', 3],
  ['awards.effectSeams', '_rewardSeams', 0],
  ['chat.postCraftCard', '_postCraftChatMessage', 1],
  ['journal.captureEffects', '_captureVersionedEffectPrefixes', 3],
  ['journal.hydrate', '_hydrateVersionedStageState', 2],
];

/** One run-manager member per facet method: its port path, member, and argument count. */
const MANAGER_MIRRORED = [
  ['clock.now', 'nowWorldTime', 0],
  ['clock.toSeconds', 'durationToSeconds', 1],
  ['runs.invalidate', 'invalidateCache', 1],
  ['runs.active', 'getActiveRun', 2],
  ['runs.update', 'updateRun', 3],
  ['runs.completeStepSuccess', 'completeStepSuccess', 5],
  ['runs.completeStepFailure', 'completeStepFailure', 6],
];

/** Every facet method with its own contract case below. */
const COVERED = new Set([
  ...MIRRORED.map(([path]) => path),
  ...MANAGER_MIRRORED.map(([path]) => path),
  'runs.execute',
  'recipes.forRun',
  'awards.createResultItems',
  'check.dieRoller',
  'check.describe',
]);

const at = (port, path) => path.split('.').reduce((node, key) => node[key], port);

const methodPaths = (port) =>
  Object.entries(port).flatMap(([facet, methods]) =>
    Object.keys(methods).map((method) => `${facet}.${method}`)
  );

describe('the port shape', () => {
  const port = iterativeEnginePort({});

  it('has a contract case for every facet method and no other', () => {
    assert.deepStrictEqual(
      methodPaths(port).sort((a, b) => a.localeCompare(b)),
      [...COVERED].sort((a, b) => a.localeCompare(b))
    );
  });

  it('names no key with a leading underscore, so a leftover private call throws', () => {
    for (const path of methodPaths(port)) {
      assert.ok(
        path.split('.').every((key) => !key.startsWith('_')),
        path
      );
    }
    assert.ok(Object.keys(port).every((key) => !key.startsWith('_')));
  });

  it('freezes the port and every facet', () => {
    assert.ok(Object.isFrozen(port));
    for (const facet of Object.values(port)) assert.ok(Object.isFrozen(facet));
  });

  it('reads no engine member while it is composed', () => {
    const reads = [];
    const engine = new Proxy(
      {},
      {
        get: (_target, key) => {
          reads.push(String(key));
        },
      }
    );
    iterativeEnginePort(engine);
    assert.deepStrictEqual(reads, []);
  });

  it('throws at the first use of a missing engine, as the raw engine did', () => {
    const missing = iterativeEnginePort(undefined);
    assert.throws(() => missing.runs.update('actor', 'run', {}), TypeError);
    assert.throws(() => missing.recipes.forRun({ recipeId: 'recipe' }), TypeError);
  });
});

describe('a mirrored facet method', () => {
  for (const [path, member, count] of MIRRORED) {
    it(`${path} calls ${member} on its engine with its arguments in order`, () => {
      const engine = fakeEngine([member]);
      const args = sentinels(count);
      const answer = at(iterativeEnginePort(engine), path)(...args);
      assert.equal(answer, `${member}:result`);
      assert.equal(engine.calls.length, 1);
      assert.equal(engine.calls[0].member, member);
      assert.strictEqual(engine.calls[0].receiver, engine);
      assert.deepStrictEqual(engine.calls[0].args, args);
      for (const [index, arg] of args.entries())
        assert.strictEqual(engine.calls[0].args[index], arg);
    });
  }

  it('hands breakage.apply its options untouched', () => {
    const engine = fakeEngine(['_applyToolBreakage']);
    const options = { forceBreak: true, authority: 'checkDriven' };
    iterativeEnginePort(engine).breakage.apply('recipe', ['pair'], options);
    assert.strictEqual(engine.calls[0].args[2], options);
    assert.deepStrictEqual(options, { forceBreak: true, authority: 'checkDriven' });
  });

  it('calls on the station view it was composed over, never the engine beneath it', () => {
    const recipeManager = { resolveToolStates: () => [], name: 'plain' };
    const engine = fakeEngine(['_getRecipeSystem', '_freshVersionedRun']);
    engine.recipeManager = recipeManager;
    const station = { systemId: 'forge', toolIds: ['tool-tongs'] };
    const view = engineWithStationPresence(engine, station);
    assert.notStrictEqual(view, engine);
    const port = iterativeEnginePort(view);
    port.recipes.system('recipe');
    port.runs.fresh('actor', 'run-1');
    assert.equal(engine.calls.length, 2);
    assert.ok(engine.calls.every((call) => call.receiver === view));
  });
});

describe('recipes.forRun', () => {
  const termless = { recipeId: 'recipe-1' };
  const recipesNamed = (name) => ({
    name,
    resolveToolStates: () => [],
    getRecipe(id) {
      return { id, from: this.name };
    },
  });

  it('resolves on engine.recipeManager as it is when called, not when the port is composed', () => {
    const engine = fakeEngine([]);
    const port = iterativeEnginePort(engine);
    engine.recipeManager = recipesNamed('later');
    assert.deepStrictEqual(port.recipes.forRun(termless), { id: 'recipe-1', from: 'later' });
  });

  it('resolves on the station view’s recipeManager, and answers null without one', () => {
    const engine = fakeEngine([]);
    engine.recipeManager = recipesNamed('plain');
    const view = engineWithStationPresence(engine, { systemId: 'forge', toolIds: ['tool-tongs'] });
    assert.notStrictEqual(view.recipeManager, engine.recipeManager);
    view.recipeManager.name = 'station';
    assert.deepStrictEqual(iterativeEnginePort(view).recipes.forRun(termless), {
      id: 'recipe-1',
      from: 'station',
    });
    engine.recipeManager = null;
    assert.strictEqual(iterativeEnginePort(engine).recipes.forRun(termless), null);
  });
});

describe('a run-manager facet method', () => {
  /** A run manager whose every mirrored member records its receiver and arguments. */
  function fakeManager(name) {
    const manager = { name, calls: [] };
    for (const [, member] of MANAGER_MIRRORED) {
      manager[member] = function recorded(...args) {
        manager.calls.push({ member, receiver: this, args });
        return `${member}:${name}`;
      };
    }
    return manager;
  }

  /** An engine resolving `managers` in turn, the last one again, recording each receiver. */
  function engineWith(...managers) {
    const engine = fakeEngine([]);
    engine._craftingRunManager = function resolve() {
      engine.calls.push({ member: '_craftingRunManager', receiver: this, args: [] });
      return managers[Math.min(engine.calls.length, managers.length) - 1];
    };
    return engine;
  }

  for (const [path, member, count] of MANAGER_MIRRORED) {
    it(`${path} calls ${member} on the manager its engine resolves, resolved again per call`, () => {
      const [first, second] = [fakeManager('first'), fakeManager('second')];
      const engine = engineWith(first, second);
      const args = sentinels(count);
      const method = at(iterativeEnginePort(engine), path);
      assert.equal(method(...args), `${member}:first`);
      assert.deepStrictEqual(
        engine.calls.map((call) => call.receiver),
        [engine]
      );
      assert.equal(first.calls.length, 1);
      const [call] = first.calls;
      assert.equal(call.member, member);
      assert.strictEqual(call.receiver, first);
      assert.equal(call.args.length, count);
      for (const [index, arg] of args.entries()) assert.strictEqual(call.args[index], arg);
      assert.equal(method(...args), `${member}:second`);
      assert.equal(engine.calls.length, 2);
      assert.deepStrictEqual([first.calls.length, second.calls.length], [1, 1]);
    });

    it(`${path} resolves the manager on the station view it was composed over`, () => {
      const manager = fakeManager('only');
      const engine = engineWith(manager);
      engine.recipeManager = { resolveToolStates: () => [] };
      const view = engineWithStationPresence(engine, { systemId: 'forge', toolIds: ['t'] });
      assert.notStrictEqual(view, engine);
      at(iterativeEnginePort(view), path)(...sentinels(count));
      assert.strictEqual(engine.calls[0].receiver, view);
      assert.strictEqual(manager.calls[0].receiver, manager);
    });
  }

  it('runs.execute runs a lifecycle executor over the resolved manager, after one grant', async () => {
    const manager = {
      getRun(...args) {
        manager.seen = { receiver: this, args };
        return null;
      },
    };
    const engine = engineWith(manager);
    let grants = 0;
    const consume = async () => {
      grants += 1;
      return { operationId: 'op' };
    };
    const request = { actor: { id: 'a' }, runId: 'run-1', requestId: 'r', executionGrant: null };
    await assert.rejects(iterativeEnginePort(engine).runs.execute(consume, request), {
      code: 'RUN_NOT_FOUND',
    });
    assert.equal(grants, 1);
    assert.strictEqual(manager.seen.receiver, manager);
    assert.deepStrictEqual(manager.seen.args, [request.actor, 'run-1']);
  });

  it('answers a null manager as the raw reads did', async () => {
    const port = iterativeEnginePort(engineWith(null));
    assert.strictEqual(port.runs.invalidate('a'), undefined);
    assert.strictEqual(port.runs.active('actor', 'run-1'), undefined);
    assert.throws(() => port.runs.update('actor', 'run', {}), TypeError);
    assert.throws(() => port.runs.completeStepSuccess('actor', 'run', 0, {}, {}), TypeError);
    assert.throws(() => port.runs.completeStepFailure('actor', 'run', 0, 'r', {}, {}), TypeError);
    assert.throws(() => port.clock.now(), TypeError);
    assert.throws(() => port.clock.toSeconds({ minutes: 1 }), TypeError);
    let grants = 0;
    const consume = async () => {
      grants += 1;
      return { operationId: 'op' };
    };
    await assert.rejects(port.runs.execute(consume, { runId: 'run-1' }), {
      code: 'RUN_NOT_FOUND',
    });
    assert.equal(grants, 1);
  });

  it('answers undefined from invalidate and active on a manager lacking their member', () => {
    const port = iterativeEnginePort(engineWith({ name: 'bare' }));
    assert.strictEqual(port.runs.invalidate('a'), undefined);
    assert.strictEqual(port.runs.active('actor', 'run-1'), undefined);
  });
});

describe('awards.createResultItems', () => {
  const named = () => ({
    actor: 'actor',
    recipe: 'recipe',
    step: 'step',
    ingredientSet: 'set',
    consumedItems: 'consumed',
    toolItems: 'tools',
    checkResult: 'check',
    resultGroupId: 'group',
    precomputedEssences: 'essences',
    essenceEnabled: 'enabled',
    resolveComponent: 'resolve',
    deferRewards: true,
    macro: 'macro',
  });

  it('makes the positional call with the five-key options bag, in the engine’s order', () => {
    const engine = fakeEngine(['_createResultItems']);
    const answer = iterativeEnginePort(engine).awards.createResultItems(named());
    assert.equal(answer, '_createResultItems:result');
    const [{ receiver, args }] = engine.calls;
    assert.strictEqual(receiver, engine);
    assert.deepStrictEqual(args, [
      'actor',
      'recipe',
      'step',
      'set',
      'consumed',
      'tools',
      'check',
      'group',
      {
        precomputedEssences: 'essences',
        essenceEnabled: 'enabled',
        resolveComponent: 'resolve',
        deferRewards: true,
        macro: 'macro',
      },
    ]);
    assert.deepStrictEqual(Object.keys(args[8]), [
      'precomputedEssences',
      'essenceEnabled',
      'resolveComponent',
      'deferRewards',
      'macro',
    ]);
  });

  it('keeps an undefined resolveComponent in the bag, where the engine’s default takes over', () => {
    const engine = fakeEngine(['_createResultItems']);
    iterativeEnginePort(engine).awards.createResultItems({
      ...named(),
      resolveComponent: undefined,
    });
    const bag = engine.calls[0].args[8];
    assert.ok(Object.hasOwn(bag, 'resolveComponent'));
    assert.strictEqual(bag.resolveComponent, undefined);
  });

  it('never lets a runId into the bag', () => {
    const engine = fakeEngine(['_createResultItems']);
    iterativeEnginePort(engine).awards.createResultItems({ ...named(), runId: 'run-1' });
    assert.ok(!Object.hasOwn(engine.calls[0].args[8], 'runId'));
    assert.strictEqual(engine.calls[0].args.length, 9);
  });
});

describe('check', () => {
  it('returns the engine’s die roller itself, unbound, and never rolls it', () => {
    let rolled = 0;
    const rollDie = () => {
      rolled += 1;
      return 3;
    };
    const engine = { rollDie };
    const { check } = iterativeEnginePort(engine);
    assert.strictEqual(check.dieRoller(), rollDie);
    assert.equal(rolled, 0);
  });

  it('returns a null die roller as null, and reads it when it is called', () => {
    const engine = { rollDie: () => 1 };
    const { check } = iterativeEnginePort(engine);
    engine.rollDie = null;
    assert.strictEqual(check.dieRoller(), null);
  });

  it('describes through the engine it was composed over', async () => {
    const stop = new Error('stop after the system read');
    const engine = {
      _getRecipeSystem(...args) {
        engine.seen = { receiver: this, args };
        throw stop;
      },
    };
    const recipe = { id: 'recipe' };
    await assert.rejects(iterativeEnginePort(engine).check.describe({ recipe }), stop);
    assert.strictEqual(engine.seen.receiver, engine);
    assert.deepStrictEqual(engine.seen.args, [recipe]);
  });

  it('consumes the iterative describe’s grant on the engine given, a station view included', async () => {
    const stop = new Error('stop after the grant');
    const engine = {
      recipeManager: { resolveToolStates: () => [] },
      _consumeVersionedGrant(...args) {
        engine.seen = { receiver: this, args };
        throw stop;
      },
    };
    const view = engineWithStationPresence(engine, { systemId: 'forge', toolIds: ['t'] });
    const request = {
      actor: { id: 'actor' },
      runId: 'run-1',
      requestId: 'request-1',
      preparationGrant: 'grant',
    };
    await assert.rejects(describeIterativeAttemptCheck(view, request), stop);
    assert.strictEqual(engine.seen.receiver, view);
    assert.deepStrictEqual(engine.seen.args, [
      'grant',
      {
        operation: 'describeCheck',
        actor: request.actor,
        runId: 'run-1',
        expectedRevision: null,
        requestId: 'request-1',
      },
    ]);
  });
});

describe('the lazy award effect', () => {
  it('reads the settlement state when the effect applies, not when the effects are built', async () => {
    const seen = [];
    const items = Object.assign([], { rewardPlan: [], groupRecords: {} });
    const port = {
      awards: {
        effectSeams: () => ({}),
        createResultItems: (named) => {
          seen.push(named);
          return { items, resolutionMeta: null };
        },
      },
    };
    const state = { consumedItems: ['early'], toolPairs: ['early'], resolvedEssences: null };
    const facts = {
      actor: { id: 'actor' },
      runId: 'run-1',
      stepIndex: 0,
      recipe: { id: 'recipe' },
      prepared: { executionRecipe: { id: 'view' }, resolveComponent: 'resolver' },
      step: { resultGroups: [{ id: 'group', results: [] }] },
      selectedSet: { id: 'set' },
      terminal: { kind: 'success', resultGroupId: 'group' },
      success: true,
      checkResult: null,
      macroIterative: { members: [] },
      recipeVisibility: null,
    };
    const [award] = terminalAwardEffects(port, state, facts);
    assert.equal(award.effectId, 'award-results');
    assert.deepStrictEqual(seen, [], 'nothing is created while building');
    Object.assign(state, {
      consumedItems: ['late'],
      toolPairs: ['late'],
      resolvedEssences: { fire: 2 },
    });
    await award.apply({});
    assert.equal(seen.length, 1);
    assert.deepStrictEqual(seen[0].consumedItems, ['late']);
    assert.deepStrictEqual(seen[0].toolItems, ['late']);
    assert.deepStrictEqual(seen[0].precomputedEssences, { fire: 2 });
    assert.equal(seen[0].deferRewards, true);
    assert.deepStrictEqual(seen[0].macro, { iterative: { members: [] } });
  });
});

describe('the checked card', () => {
  const run = async (checkResult) => {
    const posted = [];
    const port = {
      awards: { effectSeams: () => ({}), createResultItems: () => ({}) },
      chat: {
        postCraftCard: async (args) => {
          posted.push(args);
        },
      },
    };
    const facts = {
      actor: { id: 'actor' },
      runId: 'run-1',
      stepIndex: 0,
      recipe: { id: 'recipe' },
      prepared: { executionRecipe: { id: 'view' } },
      step: { resultGroups: [] },
      selectedSet: { id: 'set' },
      terminal: { kind: 'success', resultGroupId: null },
      success: true,
      checkResult,
      macroIterative: null,
      recipeVisibility: null,
    };
    const effects = terminalAwardEffects(port, { consumedItems: [], toolPairs: [] }, facts);
    await effects.at(-1).apply({});
    return posted;
  };

  it('states the roll, the tier step and the check display of a checked end', async () => {
    const checkResult = {
      success: true,
      value: 15,
      data: { outcomeId: 'hit', tierStepApplied: 2 },
    };
    const [card] = await run(checkResult);
    assert.equal(card.rollValue, 15);
    assert.equal(card.tierStep, 2);
    assert.ok(card.check, 'the display is stated');
    assert.deepStrictEqual(card.check, checkDisplayForCard(checkResult));
    assert.equal(card.rollValue, rollTotalForCard(checkResult));
    assert.equal(card.tierStep, tierStepForCard(checkResult));
  });

  it('states none of them for an end with no check', async () => {
    const [card] = await run(null);
    assert.deepStrictEqual([card.rollValue, card.tierStep, card.check], [null, null, null]);
  });
});

describe('the default port factory', () => {
  const command = (world, extra) => ({
    actor: world.actor,
    run: world.run(),
    expectedRevision: world.revision(),
    executionGrant: 'grant',
    requestId: 'request-1',
    payload: {},
    ...extra,
  });
  const operations = (world, options) =>
    withIterativeOperations(
      {},
      { fabricate: world.fabricate, resolveSourceActors: async () => [world.actor], ...options }
    );

  for (const [name, options] of [
    ['no enginePort', {}],
    ['a null enginePort', { enginePort: null }],
  ]) {
    it(`takes and settles through the real port with ${name}`, async () => {
      const world = iterativeCommandWorld({ steps: 1, rest: COOLING });
      assert.equal((await world.start()).success, true);
      world.engine.versionedRunAuthority = {
        consumeExecutionGrant: async () => ({ operationId: 'operation-1' }),
      };
      const ops = operations(world, options);
      const take = (actionId, attemptId) =>
        ops.takeAction(command(world, { payload: { actionId, attemptId } }));
      assert.equal((await take('blast', 'fallback-1')).success, true);
      const goal = await take('stoke', 'fallback-2');
      assert.equal(goal.iterative.stepEnd.kind, 'success', JSON.stringify(goal));
      world.setWorldTime(COOLING_READY_AT);
      const settled = await ops.settleRest(command(world, { requestId: 'request-2' }));
      assert.equal(settled.success, true, JSON.stringify(settled));
      assert.equal(world.recipeUses, 1);
    });
  }
});
