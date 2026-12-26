/**
 * Gathering's `margin` and `appliedModifier` facts, read where the roll is graded: through the
 * engine's real descriptor and the production `evaluatePreparedRunCheck`. The margin is
 * benefit-signed from the DC anchor; the Applied Modifier is the library modifiers' benefit,
 * rolled terms included and Tools and the situational bonus left out. A count check has neither.
 * Every die rolls its middle face: a d20 rolls 11 and a d4 rolls 3.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';

import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import { triggerWorld } from './helpers/gatheringTriggerWorld.js';

const UNDER = Object.freeze({ product: 'sum', direction: 'under', target: { source: 'fixed' } });
const trigger = (id, type, operator, value, effect) => ({
  id,
  condition: { type, operator, value },
  outcome: 'none',
  breakTools: false,
  tierStep: { mode: 'none', steps: 1, tierId: null },
  ...effect,
});

let world;
afterEach(() => world?.restore());

/** The prepared check of a fresh world in `mode`, evaluated as the GM evaluates it. */
async function graded(mode, options = {}, decision = {}) {
  world = triggerWorld(mode, options);
  const { privateEvaluation } = world.describe();
  return evaluatePreparedRunCheck(privateEvaluation, world.actor, decision);
}

describe('gathering trigger facts', () => {
  it('(a) gives a Simple sum/over margin its benefit sign: above the DC is positive', async () => {
    const result = await graded('simple', { ids: ['steady'] });
    assert.equal(result.data.total, 13, '11 + 2');
    assert.equal(result.triggerFacts.dcMargin, -2);
    const high = await graded('simple', { ids: ['steady'], slot: { dc: 10 } });
    assert.equal(high.triggerFacts.dcMargin, 3);
  });

  it('(a) gives a roll-under margin its benefit sign too: below the target is positive', async () => {
    const result = await graded('simple', { ids: [], slot: { evaluation: UNDER } });
    assert.equal(result.triggerFacts.dcMargin, 4, 'DC 15 less 11');
  });

  it('(b) gives a Routed relative total below the DC a negative margin', async () => {
    const result = await graded('routed', { ids: [], slot: { dc: 14 } });
    assert.equal(result.triggerFacts.dcMargin, -3);
  });

  it('(c) gives Routed fixed bands no margin, so a margin trigger never matches', async () => {
    const fixedOutcomes = [{ id: 'band', name: 'Yield', success: true, start: 1, end: 30 }];
    const forcing = trigger('m', 'margin', '<=', 100, { outcome: 'failure' });
    const result = await graded('routed', {
      ids: [],
      slot: { type: 'fixed', fixedOutcomes, checkBreakage: { triggers: [forcing] } },
    });
    assert.equal(result.triggerFacts.dcMargin, null);
    assert.equal(result.success, true, 'no forced failure');
  });

  it('(d) reads a roll-under +2 library modifier as +2, though it moves the target', async () => {
    const result = await graded('simple', { ids: ['steady'], slot: { evaluation: UNDER } });
    assert.equal(result.triggerFacts.appliedModifier, 2);
    assert.equal(result.triggerFacts.dcMargin, 6, 'target 17 less 11');
  });

  it('(e) leaves Tools and the situational bonus out', async () => {
    const plain = await graded('simple', { ids: ['steady'] });
    const tooled = await graded('simple', {
      ids: ['steady'],
      slot: { rollFormula: '1d20 + 3[Tools]' },
    });
    const situational = await graded(
      'simple',
      { ids: ['steady'] },
      { confirmed: true, bonus: '4', allowsSituationalModifier: true }
    );
    assert.equal(tooled.data.total, plain.data.total + 3, 'the Tool term rolled');
    assert.equal(situational.data.total, plain.data.total + 4, 'the bonus rolled');
    for (const result of [plain, tooled, situational]) {
      assert.equal(result.triggerFacts.appliedModifier, 2);
    }
  });

  it('(f) counts the rolled library term with the flat one', async () => {
    const result = await graded('simple');
    assert.equal(result.data.resolvedFormula, '1d20 + 5[Modifiers] + (1d4)[Modifiers]');
    assert.equal(result.triggerFacts.appliedModifier, 8, '2 + 3 flat, 3 rolled');
    const under = await graded('simple', { slot: { evaluation: UNDER } });
    assert.equal(under.triggerFacts.appliedModifier, 8, 'the pre-rolled 1d4 counts under too');
  });

  it('(g) gives a count check neither fact', async () => {
    // A library entry would add pool dice; with none the pool rolls its two scripted dice.
    world = triggerWorld('simple', { ids: [], slot: { evaluation: countEvaluation() } });
    const { privateEvaluation } = world.describe();
    const dice = installCountDice({ faces: [9, 3] });
    try {
      const result = await evaluatePreparedRunCheck(privateEvaluation, world.actor, {});
      assert.equal(result.engineEvaluated, true, 'the count check rolled');
      assert.equal(result.triggerFacts?.dcMargin ?? null, null);
      assert.equal(result.triggerFacts?.appliedModifier ?? null, null);
    } finally {
      dice.restore();
    }
  });

  it('forces a Simple outcome and steps a Routed tier on the facts, inside the authority', async () => {
    const rescue = trigger('rescue', 'margin', '>=', -3, { outcome: 'success' });
    const forced = await graded('simple', {
      ids: ['steady'],
      slot: { checkBreakage: { triggers: [rescue] } },
    });
    assert.equal(forced.success, true, 'a margin of -2 is rescued');
    assert.equal(forced.data.forcedOutcome, 'success');

    const relativeOutcomes = [
      { id: 'tier-Yield', name: 'Yield', success: true, dc: 0 },
      { id: 'tier-Ruined', name: 'Ruined', success: false, dc: -10 },
    ];
    const sink = trigger('sink', 'appliedModifier', '>', 4, {
      tierStep: { mode: 'down', steps: 1, tierId: null },
    });
    const stepped = await graded('routed', {
      slot: { relativeOutcomes, checkBreakage: { triggers: [sink] } },
    });
    assert.equal(stepped.outcome, 'Ruined', 'an Applied Modifier of 8 steps Yield down');
    assert.equal(stepped.data.tierStepApplied?.triggerIds?.[0], 'sink');
  });

  it('forces a Simple and a Progressive failure on the Applied Modifier', async () => {
    const jam = trigger('jam', 'appliedModifier', '==', 2, { outcome: 'failure' });
    const slot = { dc: 5, checkBreakage: { triggers: [jam] } };
    const simple = await graded('simple', { ids: ['steady'], slot });
    assert.equal(simple.success, false);
    assert.equal(simple.data.forcedOutcome, 'failure');
    world.restore();
    const progressive = await graded('progressive', { ids: ['steady'], slot });
    assert.equal(progressive.value, 0, 'a forced failure awards nothing');
    assert.equal(progressive.triggerFacts.dcMargin, null, 'no target, so no margin');
  });

  it('forces a Routed failure and steps a Routed tier on the margin', async () => {
    const relativeOutcomes = [
      { id: 'tier-Yield', name: 'Yield', success: true, dc: 0 },
      { id: 'tier-Ruined', name: 'Ruined', success: false, dc: -10 },
    ];
    const routed = (fired) =>
      graded('routed', {
        ids: [],
        slot: { dc: 5, relativeOutcomes, checkBreakage: { triggers: fired } },
      });
    const plain = await routed([]);
    assert.equal(plain.outcome, 'Yield', 'a margin of 6 lands on Yield');
    world.restore();
    const forced = await routed([trigger('m', 'margin', '==', 6, { outcome: 'failure' })]);
    assert.equal(forced.success, false);
    world.restore();
    const down = { tierStep: { mode: 'down', steps: 1, tierId: null } };
    const stepped = await routed([trigger('m', 'margin', '==', 6, down)]);
    assert.equal(stepped.outcome, 'Ruined');
  });

  it('grades with the triggers it was described with, not a later edit', async () => {
    world = triggerWorld('simple', { ids: ['steady'] });
    const { privateEvaluation } = world.describe();
    const late = trigger('late', 'margin', '<=', 100, { outcome: 'failure' });
    world.system.gatheringCraftingCheck.simple.checkBreakage = { triggers: [late] };
    const result = await evaluatePreparedRunCheck(privateEvaluation, world.actor, {});
    assert.equal(result.data.forcedOutcome ?? null, null);
    const edited = await evaluatePreparedRunCheck(
      world.describe().privateEvaluation,
      world.actor,
      {}
    );
    assert.equal(edited.data.forcedOutcome, 'failure', 'described after the edit, it forces');
  });

  it('keeps the facts out of the result `data`, and crafting never asks for them', async () => {
    const result = await graded('simple');
    for (const key of ['triggerFacts', 'dcMargin', 'appliedModifier']) {
      assert.ok(!Object.hasOwn(result.data, key), key);
    }
    const { privateEvaluation } = world.describe();
    const {
      triggerFacts: _facts,
      captureAppliedModifier: _capture,
      ...crafting
    } = privateEvaluation.checkConfig;
    const plain = await evaluatePreparedRunCheck(
      { ...privateEvaluation, checkConfig: crafting },
      world.actor,
      {}
    );
    assert.ok(!Object.hasOwn(plain, 'triggerFacts'));
  });
});
