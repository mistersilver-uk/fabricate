/** The stable `code` of each craft refusal, so a caller tells refusals apart without their wording. */
export const CRAFT_REFUSAL_CODES = Object.freeze({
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
});

/** The stable `code` of each salvage refusal that carries no other discriminator. */
export const SALVAGE_REFUSAL_CODES = Object.freeze({
  ACTOR_NOT_FOUND: 'SALVAGE_ACTOR_NOT_FOUND',
  SYSTEM_NOT_FOUND: 'SALVAGE_SYSTEM_NOT_FOUND',
  COMPONENT_NOT_FOUND: 'SALVAGE_COMPONENT_NOT_FOUND',
  FEATURE_DISABLED: 'SALVAGE_FEATURE_DISABLED',
  COMPONENT_DISABLED: 'SALVAGE_COMPONENT_DISABLED',
  RUN_NOT_FOUND: 'SALVAGE_RUN_NOT_FOUND',
  INSUFFICIENT_QUANTITY: 'SALVAGE_INSUFFICIENT_QUANTITY',
  TOOLS_UNAVAILABLE: 'SALVAGE_TOOLS_UNAVAILABLE',
});

/** A craft refusal: nothing was produced, and `code` names why. */
export const craftRefusal = (code, message) => ({ success: false, results: null, message, code });

/** The refusal of a craft missing its crafting actor or every component source actor, else null. */
export function craftInputRefusal(craftingActor, componentSourceActors) {
  if (!craftingActor) {
    return craftRefusal(CRAFT_REFUSAL_CODES.NO_CRAFTING_ACTOR, 'No crafting actor selected');
  }
  if (!componentSourceActors || componentSourceActors.length === 0) {
    return craftRefusal(
      CRAFT_REFUSAL_CODES.NO_COMPONENT_SOURCE_ACTORS,
      'No component source actors selected'
    );
  }
  return null;
}

const ACCESS_REFUSALS = Object.freeze({
  'missing-system': [CRAFT_REFUSAL_CODES.ACCESS_MISSING_SYSTEM, 'Crafting system not found'],
  'system-invalid': [CRAFT_REFUSAL_CODES.ACCESS_SYSTEM_INVALID, 'Crafting system is invalid'],
  visibility: [CRAFT_REFUSAL_CODES.ACCESS_NOT_VISIBLE, 'Recipe is not visible to this user'],
  knowledge: [CRAFT_REFUSAL_CODES.ACCESS_NO_KNOWLEDGE, 'Missing recipe knowledge'],
  locked: [CRAFT_REFUSAL_CODES.ACCESS_LOCKED, 'Recipe is locked'],
});

const ACCESS_BLOCKED = [
  CRAFT_REFUSAL_CODES.ACCESS_BLOCKED,
  'Crafting is blocked by recipe access rules',
];

/** The refusal of a craft the recipe-access guard blocked for `reason`; an unmapped reason is
 *  `ACCESS_BLOCKED`. */
export function recipeAccessRefusal(reason) {
  const [code, message] = Object.hasOwn(ACCESS_REFUSALS, reason)
    ? ACCESS_REFUSALS[reason]
    : ACCESS_BLOCKED;
  return craftRefusal(code, message);
}
