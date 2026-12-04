/**
 * The recipe editor Preview's view model (`ui-entity-editors` § Iterative Recipe Preview): the
 * goal, start and results models over one dry run, merged into the flat model the step card, the
 * tab and the Produced card read. It judges the start gate the dry run holds and draws no die.
 */
import { previewGoalModel } from './previewGoalModel.js';
import { previewReads } from './previewReads.js';
import { previewResultsModel } from './previewResultsModel.js';
import { previewStartModel } from './previewStartModel.js';

/**
 * The Preview's model of `dryRun` over the saved `system`. `plan` is the dry run's
 * `previewCheckPlan`, `planFor(action)` the one for an action's own difficulty (default: `plan`)
 * and `actorName` the character's; `localize(key, data)`, `currencyUnits()` and
 * `taughtName(recipeId)` read words, currency units and a taught recipe's name.
 */
export function iterativePreviewModel({
  dryRun,
  system,
  plan,
  planFor,
  actorName,
  localize,
  currencyUnits,
  taughtName,
}) {
  const reads = previewReads({ dryRun, system, currencyUnits, taughtName, localize });
  const {
    stepTerms,
    step,
    stepCount,
    multi,
    finalStep,
    state,
    facts,
    labels,
    counterLabels,
    reader,
    names,
  } = reads;
  const goal = previewGoalModel({
    dryRun,
    stepTerms,
    step,
    stepCount,
    multi,
    finalStep,
    state,
    facts,
    labels,
    reader,
    names,
    localize,
  });
  const start = previewStartModel({
    dryRun,
    stepTerms,
    multi,
    labels,
    counterLabels,
    names,
    plan,
    planFor,
    actorName,
    localize,
  });
  const results = previewResultsModel({
    dryRun,
    system,
    stepTerms,
    step,
    multi,
    finalStep,
    state,
    labels,
    counterLabels,
    reader,
    names,
    localize,
  });
  return { ...goal, ...start, ...results };
}
