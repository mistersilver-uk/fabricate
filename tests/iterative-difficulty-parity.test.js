/**
 * The Preview rolls an action against the difficulty the run prepares for it (issue 3087, D-8):
 * for each custom field and each source of a difficulty, `previewCheckPlan({ action })`'s graded
 * target or required count equals the prepared `decisionPolicy.target` or `count.required`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';

import { countEvaluation } from './helpers/countFixtures.js';
import {
  forgeLibrary,
  forgeRecipe,
  iterativeCommandWorld,
  RELATIVE_ROUTED_CHECK,
} from './helpers/iterativeCommandWorld.js';

const attribute = {
  product: 'sum',
  direction: 'over',
  target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add' },
};

/** Each field's routed check, and a custom value no tier holds. */
const FIELDS = Object.freeze({
  dc: {
    routed: RELATIVE_ROUTED_CHECK,
    custom: 14,
  },
  adjustment: {
    routed: {
      ...RELATIVE_ROUTED_CHECK,
      evaluation: attribute,
      tiers: [
        { id: 'tier-a', name: 'A', adjustment: 1 },
        { id: 'tier-b', name: 'B', adjustment: 4 },
      ],
    },
    custom: 2,
  },
  successes: {
    routed: {
      ...RELATIVE_ROUTED_CHECK,
      rollFormula: '',
      evaluation: countEvaluation(),
      tiers: [
        { id: 'tier-a', name: 'A', successes: 2 },
        { id: 'tier-b', name: 'B', successes: 5 },
      ],
    },
    custom: 3,
  },
});

const tierIds = (routed) => routed.tiers.map((tier) => tier.id ?? '');

/** The sources: where the action's difficulty comes from, as `{ pick, recipe }` edits. */
const SOURCES = (field, { routed, custom }) => {
  const [easy, hard] = tierIds(routed);
  const override = (difficulty) => ({
    iterative: { actionDifficulty: [{ actionId: 'hammer', difficulty }] },
  });
  return [
    ['a recipe custom override', { pick: { tierId: easy }, recipe: override({ [field]: custom }) }],
    ['a recipe tier override', { pick: { [field]: custom }, recipe: override({ tierId: hard }) }],
    ['an action tier pick', { pick: { tierId: hard }, recipe: { checkTierId: easy } }],
    ['an action custom pick', { pick: { [field]: custom }, recipe: { checkTierId: easy } }],
    ['the recipe Check tier', { recipe: { checkTierId: hard } }],
    ['the default', {}],
  ];
};

async function startedWorld({ routed, pick, recipe = {} }) {
  const library = forgeLibrary();
  const hammer = library.actions.find((action) => action.id === 'hammer');
  if (pick) hammer.difficulty = pick;
  const base = forgeRecipe().toJSON();
  const authored = new Recipe({
    ...base,
    ...recipe,
    iterative: { ...base.iterative, ...recipe.iterative },
  });
  const world = iterativeCommandWorld({ library, routed, recipe: authored });
  const started = await world.start();
  assert.equal(started.success, true, JSON.stringify(started));
  return world;
}

/** The target or count the world's authority prepares for `hammer`. */
async function preparedGrade(world) {
  const described = await world.service.handleRequest(
    {
      requestId: 'parity',
      sessionId: 'parity-session',
      actorUuid: world.actor.uuid,
      runType: 'crafting',
      runId: world.runId,
      expectedRevision: world.revision(),
      action: 'takeAction',
      payload: { actionId: 'hammer', attemptId: 'parity' },
    },
    'gm'
  );
  assert.equal(described.checkRequired, true, JSON.stringify(described));
  const policy = world.described.at(-1).privateEvaluation.decisionPolicy;
  return policy.count?.required ?? policy.target;
}

/** The target or count the Preview rolls the same action against. */
function previewGrade(world) {
  const terms = world.run().termsSnapshot;
  const action = terms.iterative.actions.find((entry) => entry.id === 'hammer');
  const plan = previewCheckPlan({ terms, system: world.system, actor: world.actor, action });
  return plan.evaluation.product === 'count' ? plan.dc : plan.args.dc;
}

describe('the Preview and the run grade an action against one difficulty', () => {
  for (const [field, config] of Object.entries(FIELDS)) {
    for (const [source, options] of SOURCES(field, config)) {
      it(`agree on ${field} for ${source}`, async () => {
        const world = await startedWorld({ routed: structuredClone(config.routed), ...options });
        const prepared = await preparedGrade(world);
        assert.ok(Number.isFinite(prepared), 'the run prepared a graded value');
        assert.equal(previewGrade(world), prepared);
      });
    }
  }

  it('reads different values for different sources, so the agreement is not vacuous', async () => {
    const seen = new Set();
    for (const [field, config] of Object.entries(FIELDS)) {
      for (const [, options] of SOURCES(field, config)) {
        const world = await startedWorld({ routed: structuredClone(config.routed), ...options });
        seen.add(`${field}:${previewGrade(world)}`);
      }
    }
    assert.ok(seen.size >= 9, `distinct graded values across the matrix: ${[...seen].join(' ')}`);
  });
});
