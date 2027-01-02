/**
 * The host run's check described on the GM for the character making a group roll: their own
 * Tools and roll data, the starter's anchor, the stage's modifier subset and forced disadvantage
 * from the record, and a preparation that carries the check, its key and its grading facts.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { describeGroupRoll } from '../../src/systems/groupCheck/groupDescribe.js';
import { RUN_LIFECYCLE_VERSION } from '../../src/systems/runLifecycleState.js';

import { LIBRARY, OVER } from './groupRollFixtures.js';
import { contribution, openCheck, stage, STARTER, stagedSettings } from './openCheckFixtures.js';

const ROLLER = { uuid: 'Actor.ana', id: 'ana', name: 'Ana', items: [], getRollData: () => ({}) };
const STARTER_ACTOR = { uuid: STARTER, id: 'starter', name: 'Starter', getRollData: () => ({}) };
const RUN = {
  id: 'run',
  lifecycleVersion: RUN_LIFECYCLE_VERSION,
  recipeId: 'recipe',
  currentStepIndex: 0,
};
const TARGETS = { [STARTER]: 18, [ROLLER.uuid]: 5 };

/** A real engine over one recipe, whose Tool and target lookups answer per actor and log. */
function engineWith(log) {
  const recipe = { id: 'recipe', name: 'Tonic', craftingSystemId: 'sys' };
  const engine = new CraftingEngine({
    getRecipe: () => recipe,
    getToolsForSet: () => [{ id: 'hammer' }],
  });
  const system = {
    resolutionMode: 'simple',
    features: { craftingChecks: true },
    modifiers: LIBRARY,
    craftingCheck: {
      defaultModifierPolicy: 'addAll',
      defaultModifierIds: ['flat', 'big'],
      simple: { rollFormula: '1d20', dc: 10 },
    },
  };
  return Object.assign(engine, {
    _getRecipeSystem: () => system,
    _executionSteps: () => [{ id: 'step' }],
    _lockedStageSelection: () => ({ selectedIngredientSetId: 'set' }),
    _selectedIngredientSet: () => ({ id: 'set' }),
    _buildStepRecipeView: (view) => view,
    _versionedCheckTarget: (_check, _recipe, actor) => ({
      evaluation: OVER,
      target: TARGETS[actor.uuid],
      source: 'fixed',
      policy: null,
      terms: null,
    }),
    _resolveSimpleCheckDc: async (_s, _c, _r, _set, actor, target) => {
      log.dcActors.push(actor.uuid);
      return target;
    },
    _validateTools: async (actors) => {
      log.toolOwners.push(actors.map((actor) => actor.uuid));
      return { valid: true, tools: [{ owner: actors[0].uuid }] };
    },
    _prepareToolCheckBonuses: async (formula, tools) => {
      log.tools.push(tools);
      return { formula, contributions: [] };
    },
  });
}

async function describeFor(check, parsed, actor = ROLLER) {
  const log = { dcActors: [], toolOwners: [], tools: [] };
  const descriptor = await describeGroupRoll(engineWith(log), {
    run: RUN,
    starter: STARTER_ACTOR,
    actor,
    check,
    parsed,
  });
  return { descriptor, log };
}

const HELP = { key: 'help:Actor.ana', role: 'help', stageId: null };
const stageKey = (id) => ({ key: `stage:${id}`, role: 'stage', stageId: id });

describe('a group roll’s description', () => {
  it('uses the roller’s own held Tools, and never asks after the starter’s', async () => {
    const { descriptor, log } = await describeFor(openCheck(), HELP);
    assert.deepEqual(log.toolOwners, [[ROLLER.uuid]]);
    assert.deepEqual(log.tools, [[{ owner: ROLLER.uuid }]]);
    assert.equal(descriptor.privateEvaluation.actorUuid, ROLLER.uuid);
    assert.deepEqual(descriptor.privateEvaluation.componentSourceActorUuids, [ROLLER.uuid]);
  });

  it('grades against the starter’s anchor, a DC macro read for the starter', async () => {
    const { descriptor, log } = await describeFor(openCheck(), HELP);
    assert.equal(descriptor.privateEvaluation.decisionPolicy.target, TARGETS[STARTER]);
    assert.deepEqual(log.dcActors, [STARTER]);
  });

  it('carries the check, its key and the facts of the check as prepared', async () => {
    const { descriptor } = await describeFor(openCheck(), HELP);
    const { groupRoll, slot } = descriptor.privateEvaluation;
    assert.equal(groupRoll.checkId, 'gc-1');
    assert.equal(groupRoll.key, HELP.key);
    assert.equal(groupRoll.facts.anchor, TARGETS[STARTER]);
    assert.equal(slot, 'simple');
  });

  it('narrows a per-stage check to that stage’s modifiers', async () => {
    const settings = stagedSettings(['a'], {
      stageModifiers: 'perStage',
      stages: [{ ...stage('a'), modifierIds: ['flat'] }],
    });
    const { descriptor } = await describeFor(openCheck({ settings, asked: [] }), stageKey('a'));
    const context = descriptor.privateEvaluation.checkConfig.craftingModifier;
    assert.deepEqual(context.defaultModifierIds, ['flat']);
    const shared = await describeFor(openCheck(), HELP);
    const sharedIds = shared.descriptor.privateEvaluation.checkConfig.craftingModifier;
    assert.deepEqual(sharedIds.defaultModifierIds, ['flat', 'big']);
  });

  it('forces disadvantage on a character’s second stage, from the record alone', async () => {
    const settings = stagedSettings(['a', 'b'], { sameCharacter: 'disadvantage' });
    const rolled = contribution('stage', ROLLER.uuid, { stageId: 'a' });
    const check = openCheck({ settings, asked: [], contributions: [rolled] });
    const second = await describeFor(check, stageKey('b'));
    assert.deepEqual(second.descriptor.privateEvaluation.decisionPolicy.group, {
      forceDisadvantage: true,
    });
    const fresh = await describeFor(openCheck({ settings, asked: [] }), stageKey('b'));
    assert.ok(!('group' in fresh.descriptor.privateEvaluation.decisionPolicy));
  });
});
