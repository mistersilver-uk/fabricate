/** Help by modifier (`resolution-modes/spec.md` § Group Roll Description): nothing is rolled. */
import {
  buildCheckModifierContext,
  makeRollDataExpressionResolver,
  resolveCheckModifierContribution,
} from '../checkModifierResolver.js';
import { resolveRunRecipe } from '../runTerms.js';

import { modifierHelpAdds } from './openCheckRulesHelp.js';

/**
 * What `actor`'s help by modifier adds to the host run's check, chosen by the check's own rule
 * from `actor`'s roll data, or null when the run's recipe or system cannot be read.
 */
export function modifierHelpAmount(engine, { run, actor }) {
  const recipe = resolveRunRecipe(run, engine?.recipeManager);
  const system = recipe ? engine._getRecipeSystem(recipe) : null;
  if (!system) return null;
  const context = buildCheckModifierContext(system, 'crafting', recipe, null);
  const { scalar } = resolveCheckModifierContribution(
    context,
    makeRollDataExpressionResolver(actor)
  );
  return modifierHelpAdds(scalar);
}

/** The contribution `amount` records; private, keeping only its total, unless `visible`. */
export function modifierHelpContribution({ parsed, actor, userId, amount, visible, recordedAt }) {
  const entry = {
    key: parsed.key,
    role: 'help',
    stageId: null,
    actorUuid: actor.uuid,
    userId,
    total: amount,
    private: visible !== true,
    disadvantage: false,
    recordedAt,
  };
  return entry.private ? entry : { ...entry, passed: true, adds: amount };
}
