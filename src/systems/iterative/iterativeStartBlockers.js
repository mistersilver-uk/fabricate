/**
 * The start-blocker policy (`resolution-modes` § Iterative Validation): which critical readiness
 * issues refuse a new start of a recipe.
 */
import { recipeAllowsAction } from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty } from '../../utils/scalars.js';

import { ADJUSTMENT_START_BLOCKERS, carriedAdjustmentIds } from './adjustmentReadiness.js';
import { iterativeTermsSubset } from './iterativeTerms.js';
import { STATUS_ENTITY_KINDS, statusStartBlocks } from './workpieceStatusReadiness.js';

/** The system-wide codes that refuse every new start, whatever the recipe. */
const SYSTEM_START_BLOCKERS = new Set([
  'iterativeVersionUnsupported',
  'iterativeSessionSupplyInvalid',
  'iterativeCheckLandingUnknown',
  ...ADJUSTMENT_START_BLOCKERS,
]);

/**
 * The critical issues that refuse a new start of `recipe`: its own recipe-scoped ones, those on an
 * action one of its steps allows, on a counter its Counter Instances use or the terms subset
 * of `system` carries, or on an Action Adjustment whose `from` matches such an action, the status and
 * every-session ones `statusStartBlocks` names, every circumstance one, and the system-wide
 * {@link SYSTEM_START_BLOCKERS}.
 */
export function iterativeStartBlockers(issues, recipe, system = null) {
  const allows = recipeAllowsAction(recipe);
  const subset = iterativeTermsSubset(recipe, system?.iterative);
  const carried = new Set([
    ...arrayOrEmpty(recipe?.iterative?.counters).map((entry) => entry?.counterId),
    ...subset.counters.map((counter) => counter.id),
  ]);
  const adjusted = carriedAdjustmentIds(system?.iterative, subset.actions);
  return arrayOrEmpty(issues).filter((issue) => {
    if (issue?.severity !== 'critical') return false;
    if (SYSTEM_START_BLOCKERS.has(issue.code)) return true;
    if (issue.entityKind === 'actionAdjustment') return adjusted.has(issue.entityId);
    if (STATUS_ENTITY_KINDS.has(issue.entityKind)) {
      return statusStartBlocks(issue, recipe, system);
    }
    if (issue.entityKind === 'circumstance') return true;
    if (issue.entityKind === 'recipe') return issue.entityId === recipe?.id;
    if (issue.entityKind === 'counter') return carried.has(issue.entityId);
    return issue.entityKind === 'action' && allows(issue.entityId);
  });
}
