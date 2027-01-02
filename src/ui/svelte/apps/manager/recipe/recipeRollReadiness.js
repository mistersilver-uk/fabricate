/**
 * The recipe readiness finding for a Rolled amount or count left without a roll (#3886): one
 * blocking Results issue on each result set holding one, addressed to that set, which the recipe
 * Validation tab words with the amount row's own sentence. Only a draft holds one: stored data loads
 * a blank as the fixed amount beside it, so the system-wide validation, which passes `stored`, reads
 * none. The set's address is the literal `recipeReadiness.js` writes, for the reason it gives.
 */
import { holdsBlankRoll } from '../../../../../utils/blankRoll.js';

/** The issues, in step and set order; `options.stored` answers none. */
export function rollMissingIssues(executionSteps, isMultiStep, options = {}) {
  if (options.stored === true) return [];
  return executionSteps.flatMap((step) =>
    step.resultGroups.filter(holdsBlankRoll).map((set) => {
      const id = String(set?.id ?? '').trim();
      return {
        id: 'rollMissing',
        severity: 'critical',
        blocks: 'enable',
        target: 'results',
        setName: String(set?.name ?? '').trim(),
        ...(id && { focusTarget: `result-group-${id}` }),
        ...(isMultiStep && { stepId: step.id, stepName: step.name }),
      };
    })
  );
}
