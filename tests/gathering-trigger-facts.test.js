/** The trigger facts' two pure readers, and the roll that captures one only when asked. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { evaluateCheckRoll } from '../src/systems/checkRoll.js';
import { conditionView, splitTriggerFacts } from '../src/systems/gatheringTriggerFacts.js';
import { evaluateCheckBreakageCondition } from '../src/toolBreakageRuntime.js';

import { triggerWorld } from './helpers/gatheringTriggerWorld.js';

describe('gathering trigger facts, apart from the roll', () => {
  it('splits the facts off the result', () => {
    const { resolvedCheckResult, triggerFacts } = splitTriggerFacts({
      success: true,
      triggerFacts: { dcMargin: 1 },
    });
    assert.deepEqual(resolvedCheckResult, { success: true });
    assert.deepEqual(triggerFacts, { dcMargin: 1 });
  });

  it('reads an absent fact as absent, never as zero', () => {
    const facts = { margin: { appliedModifier: 3 }, appliedModifier: { dcMargin: 3 } };
    for (const [type, present] of Object.entries(facts)) {
      const view = conditionView({ data: { total: 5 } }, present);
      for (const operator of ['==', '!=', '<=', '>=']) {
        assert.equal(evaluateCheckBreakageCondition({ type, operator, value: 0 }, view), false);
      }
    }
  });

  it('captures the Applied Modifier only when a caller asks for it', async () => {
    const world = triggerWorld('simple', { ids: ['steady'] });
    try {
      const { privateEvaluation } = world.describe();
      const { rollFormula } = privateEvaluation.checkConfig;
      const options = { craftingModifier: privateEvaluation.craftingModifier };
      const plain = await evaluateCheckRoll(rollFormula, world.actor, options);
      assert.ok(plain.total > 0, 'it rolled');
      assert.ok(!Object.hasOwn(plain, 'appliedModifier'));
      const asked = { ...options, captureAppliedModifier: true };
      const captured = await evaluateCheckRoll(rollFormula, world.actor, asked);
      assert.ok(Object.hasOwn(captured, 'appliedModifier'));
    } finally {
      world.restore();
    }
  });
});
