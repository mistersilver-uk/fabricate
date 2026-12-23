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

  const parts = () => ({
    recipe: { id: 'r', toJSON: () => ({ id: 'from-json' }) },
    system: { id: 'sys' },
    craftingActor: { id: 'actor' },
    consumedItems: [],
    toolItems: [],
    checkResult: { success: true },
    result: { id: 'res', toJSON: () => ({ id: 'res-json' }) },
    step: { id: 'step-1' },
  });
  const essences = { resolvedEssences: { fire: 2 }, essenceSources: { fire: ['ore'] } };

  it('maps every member from its own part', () => {
    const given = parts();
    const context = buildPropertyMacroContext(given, essences);
    assert.deepEqual(context.recipe, { id: 'from-json' });
    assert.deepEqual(context.result, { id: 'res-json' });
    assert.equal(context.craftingSystem, given.system);
    assert.equal(context.craftingActor, given.craftingActor);
    assert.equal(context.resolvedEssences, essences.resolvedEssences);
    assert.equal(context.essenceSources, essences.essenceSources);
    assert.equal(context.checkResult, given.checkResult);
    assert.equal(context.step, given.step);
  });

  it('falls back to the bare recipe and result when neither serialises', () => {
    const given = { ...parts(), recipe: { id: 'r' }, result: { id: 'res' } };
    const context = buildPropertyMacroContext(given, essences);
    assert.equal(context.recipe, given.recipe);
    assert.equal(context.result, given.result);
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

  it('answers null with one warning naming the macro when the facts cannot be copied', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    assert.equal(iterativeMember({ counters: {}, terminal: () => {} }, 'Macro.m'), null);
    assert.equal(warn.mock.callCount(), 1);
    assert.ok(String(warn.mock.calls[0].arguments[0]).includes('Macro.m'), 'naming the macro');
  });
});
