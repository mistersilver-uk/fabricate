/** The Property Macro Contract's context and its per-call `iterative` member. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildPropertyMacroContext, iterativeMember } from '../src/systems/propertyMacroContext.js';

const SHIPPED_KEYS = [
  'recipe',
  'craftingSystem',
  'craftingActor',
  'ingredientPool',
  'resolvedIngredients',
  'resolvedTools',
  'resolvedEssences',
  'essenceSources',
  'checkResult',
  'result',
  'step',
];

describe('buildPropertyMacroContext', () => {
  it('emits the shipped eleven keys, in order, and no iterative key', () => {
    const consumed = [{ item: { id: 'ore' }, quantity: 2, ingredient: { id: 'i' }, extra: 1 }];
    const context = buildPropertyMacroContext(
      {
        recipe: { toJSON: () => ({ id: 'r' }) },
        system: { id: 's' },
        craftingActor: { id: 'a' },
        consumedItems: consumed,
        toolItems: [{ item: { id: 't' }, tool: { id: 'tool' }, extra: 1 }],
        result: { id: 'out' },
      },
      { resolvedEssences: { fire: 1 }, essenceSources: {} }
    );
    assert.deepEqual(Object.keys(context), SHIPPED_KEYS);
    assert.deepEqual(context.recipe, { id: 'r' });
    const pooled = [{ item: { id: 'ore' }, quantity: 2, ingredient: { id: 'i' } }];
    assert.deepEqual(context.ingredientPool, pooled);
    assert.deepEqual(context.resolvedIngredients, pooled);
    assert.notEqual(context.ingredientPool, context.resolvedIngredients);
    assert.deepEqual(context.resolvedTools, [{ item: { id: 't' }, tool: { id: 'tool' } }]);
    assert.equal(context.checkResult, null);
    assert.equal(context.step, null);
  });
});

describe('iterativeMember', () => {
  it('is empty without facts and a fresh deep copy with them', () => {
    assert.deepEqual(iterativeMember(null), {});
    assert.deepEqual(iterativeMember(undefined), {});
    const facts = { counters: { heat: 4 }, terminal: { kind: 'success' }, check: null };
    const member = iterativeMember(facts);
    assert.deepEqual(member, { iterative: facts });
    member.iterative.counters.heat = 999;
    assert.equal(facts.counters.heat, 4, 'the copy never reaches the facts');
    assert.notEqual(iterativeMember(facts).iterative, iterativeMember(facts).iterative);
  });
});
