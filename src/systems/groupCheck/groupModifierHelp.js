/**
 * Help by modifier (`resolution-modes/spec.md` § Group Check Rolls): a helper rolls nothing and
 * adds their library-modifier contribution to the subject's check, read on the active GM from the
 * helper's own actor and chosen by the check's own modifier rule.
 */
import {
  buildCheckModifierContext,
  makeRollDataExpressionResolver,
  resolveCheckModifierContribution,
} from '../checkModifierResolver.js';
import { resolveRunRecipe } from '../runTerms.js';

import { modifierHelpAdds } from './openCheckRulesHelp.js';

/**
 * What `actor`'s help by modifier adds to the host run's check, or null when the run's recipe or
 * system cannot be read. The check's own rule selects the modifiers, `playerPicks` taking its best
 * legal choice; only their scalar terms count, floored and at least 0, so a modifier that rolls
 * dice adds nothing.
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

/**
 * The Group Contribution help by modifier records: its `total` is the amount, and a public one
 * also stores it as `adds`, with `passed` true. `visible` says whether the helper may see the
 * subject; one who may not records a private contribution, which keeps only its total.
 */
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
