/** The craft and salvage refusal codes are a public contract: their values are pinned literally. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRAFT_REFUSAL_CODES,
  SALVAGE_REFUSAL_CODES,
  craftInputRefusal,
  recipeAccessRefusal,
} from '../src/systems/craftRefusalCodes.js';

test('the craft refusal codes keep their stable values', () => {
  assert.ok(Object.isFrozen(CRAFT_REFUSAL_CODES));
  assert.deepEqual(
    { ...CRAFT_REFUSAL_CODES },
    {
      PLAYER_CHOICE_UNVERSIONED: 'CRAFT_PLAYER_CHOICE_UNVERSIONED',
      NO_CRAFTING_ACTOR: 'CRAFT_NO_CRAFTING_ACTOR',
      NO_COMPONENT_SOURCE_ACTORS: 'CRAFT_NO_COMPONENT_SOURCE_ACTORS',
      INVALID_RECIPE: 'CRAFT_INVALID_RECIPE',
      ACCESS_MISSING_SYSTEM: 'CRAFT_ACCESS_MISSING_SYSTEM',
      ACCESS_SYSTEM_INVALID: 'CRAFT_ACCESS_SYSTEM_INVALID',
      ACCESS_NOT_VISIBLE: 'CRAFT_ACCESS_NOT_VISIBLE',
      ACCESS_NO_KNOWLEDGE: 'CRAFT_ACCESS_NO_KNOWLEDGE',
      ACCESS_LOCKED: 'CRAFT_ACCESS_LOCKED',
      ACCESS_BLOCKED: 'CRAFT_ACCESS_BLOCKED',
      NO_ACTIVE_STEP: 'CRAFT_NO_ACTIVE_STEP',
      MODE_VALIDATION_FAILED: 'CRAFT_MODE_VALIDATION_FAILED',
      MISSING_ITEMS: 'CRAFT_MISSING_ITEMS',
      INVALID_INGREDIENT_SET: 'CRAFT_INVALID_INGREDIENT_SET',
      ESSENCE_ALLOCATION_SHORT: 'CRAFT_ESSENCE_ALLOCATION_SHORT',
      TOOLS_UNAVAILABLE: 'CRAFT_TOOLS_UNAVAILABLE',
      CURRENCY_UNAFFORDABLE: 'CRAFT_CURRENCY_UNAFFORDABLE',
      CHECK_RESULT_REJECTED: 'CRAFT_CHECK_RESULT_REJECTED',
    }
  );
});

test('the salvage refusal codes keep their stable values', () => {
  assert.ok(Object.isFrozen(SALVAGE_REFUSAL_CODES));
  assert.deepEqual(
    { ...SALVAGE_REFUSAL_CODES },
    {
      ACTOR_NOT_FOUND: 'SALVAGE_ACTOR_NOT_FOUND',
      SYSTEM_NOT_FOUND: 'SALVAGE_SYSTEM_NOT_FOUND',
      COMPONENT_NOT_FOUND: 'SALVAGE_COMPONENT_NOT_FOUND',
      FEATURE_DISABLED: 'SALVAGE_FEATURE_DISABLED',
      COMPONENT_DISABLED: 'SALVAGE_COMPONENT_DISABLED',
      RUN_NOT_FOUND: 'SALVAGE_RUN_NOT_FOUND',
      INSUFFICIENT_QUANTITY: 'SALVAGE_INSUFFICIENT_QUANTITY',
      TOOLS_UNAVAILABLE: 'SALVAGE_TOOLS_UNAVAILABLE',
    }
  );
});

test('an unmapped or inherited access reason is the generic access block', () => {
  for (const reason of ['teaser', 'toString', undefined]) {
    assert.equal(recipeAccessRefusal(reason).code, CRAFT_REFUSAL_CODES.ACCESS_BLOCKED, reason);
    assert.equal(typeof recipeAccessRefusal(reason).message, 'string', reason);
  }
});

test('a craft with both actors has no input refusal', () => {
  assert.equal(craftInputRefusal({ id: 'crafter' }, [{ id: 'source' }]), null);
});

test('every refusal builder words each code apart, and a gate names the ids it was given', async () => {
  const { salvageGateRefusal } = await import('../src/systems/salvagePipeline.js');
  const access = [
    'missing-system',
    'system-invalid',
    'visibility',
    'knowledge',
    'locked',
    'teaser',
  ];
  const refusals = [
    craftInputRefusal(null, []),
    craftInputRefusal({}, []),
    ...access.map((reason) => recipeAccessRefusal(reason)),
  ];
  const ctx = {
    craftingSystemId: 'system-sample',
    componentId: 'component-sample',
    component: { name: 'name-sample' },
  };
  const gates = [
    SALVAGE_REFUSAL_CODES.ACTOR_NOT_FOUND,
    SALVAGE_REFUSAL_CODES.SYSTEM_NOT_FOUND,
    SALVAGE_REFUSAL_CODES.COMPONENT_NOT_FOUND,
    SALVAGE_REFUSAL_CODES.FEATURE_DISABLED,
    SALVAGE_REFUSAL_CODES.COMPONENT_DISABLED,
  ].map((code) => salvageGateRefusal(code, ctx));
  const all = [...refusals, ...gates];
  for (const refusal of all) assert.ok(refusal.message.trim(), refusal.code);
  assert.equal(new Set(all.map((refusal) => refusal.code)).size, all.length);
  assert.equal(new Set(all.map((refusal) => refusal.message)).size, all.length);
  assert.ok(gates[1].message.includes('system-sample'));
  assert.ok(gates[2].message.includes('component-sample'));
  assert.ok(gates[4].message.includes('name-sample'));
});
