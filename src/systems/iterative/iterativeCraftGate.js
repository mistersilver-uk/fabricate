/**
 * The craft paths an `iterative` recipe may not take (`resolution-modes` § Iterative Mode
 * Availability): only the versioned run start and the step start run for it, and every other
 * path refuses before it creates a run, consumes, spends, rolls or awards.
 */
import { buildRecipeActivationIssue } from '../../utils/recipeActivationMessages.js';
import { resolveCharacterPrerequisiteLibrary } from '../characterLibraries.js';
import { actorRollData } from '../checkTarget.js';

import { unmetRecipePrerequisites } from './attemptPrerequisites.js';
import { evaluateIterativeReadiness } from './iterativeReadiness.js';
import { ITERATIVE_CRAFT_GATE_REFUSALS, refusalReply } from './iterativeRefusals.js';
import { iterativeStartBlockers } from './iterativeStartBlockers.js';

export const ITERATIVE_CRAFT_REFUSAL =
  'Iterative recipes are worked one action at a time from the Journal.';

/** The refusal for a recipe resolving under `mode`, or `null`; a `start` path is not refused. */
export function iterativeCraftRefusal(mode, { start = false } = {}) {
  return mode === 'iterative' && !start ? ITERATIVE_CRAFT_REFUSAL : null;
}

/** The first critical issue refusing a new start of `recipe`, else `null`; `references` as `evaluateIterativeReadiness` reads them. */
export function iterativeStartBlocker(system, recipe, references = {}) {
  const issues = evaluateIterativeReadiness(system, [recipe], references);
  return iterativeStartBlockers(issues, recipe, system)[0] ?? null;
}

/**
 * A new iterative run's refusal while its first start blocker stands, then while `actor` fails a
 * recipe Character Prerequisite, judged against live roll data and `prerequisites`, else the live
 * union; `null` when it may start. Only a new run's first step is judged. `prerequisites` and
 * `references.characterPrerequisites` carry the same union deliberately, so a missing union differs
 * from an empty one.
 */
export function iterativeStartRefusal(
  system,
  recipe,
  actor,
  { prerequisites, references = {} } = {}
) {
  if (system?.resolutionMode !== 'iterative') return null;
  const blocker = iterativeStartBlocker(system, recipe, references);
  if (blocker) {
    const { code, message } = blocker;
    return refusalReply(ITERATIVE_CRAFT_GATE_REFUSALS.notReady, { detail: { code, message } });
  }
  const definitions = prerequisites ?? resolveCharacterPrerequisiteLibrary(system);
  const rollData = actorRollData(actor);
  const prerequisiteIds = unmetRecipePrerequisites({ recipe, definitions, rollData });
  if (prerequisiteIds.length === 0) return null;
  return refusalReply(ITERATIVE_CRAFT_GATE_REFUSALS.recipePrerequisiteUnmet, {
    detail: { prerequisiteIds },
  });
}

/**
 * `[iterativeNotReady]` counting the recipe's own critical readiness issues, each of which carries
 * `blocks: 'enable'`, or `[]` at none and outside `iterative`; a library issue never counts.
 */
export function iterativeActivationIssues(system, recipe) {
  const count = evaluateIterativeReadiness(system, [recipe]).filter(
    (issue) => issue.kind === 'recipe' && issue.severity === 'critical'
  ).length;
  return count > 0 ? [buildRecipeActivationIssue('iterativeNotReady', { count })] : [];
}
