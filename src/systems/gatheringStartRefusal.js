/**
 * The configuration refusal a gathering start meets before anything is spent or a run is made.
 * An undiscovered blind place is told only what a misconfigured task tells it.
 */
import { checkUnavailableReasons } from '../ui/presenters/gatheringTaskCheckCard.js';
import { permitsFailureResults } from '../utils/failureResultPolicy.js';
import { isSpendableCost } from '../utils/progressiveAward.js';

import { resolveCheckFormulaDisplay } from './checkRoll.js';
import { actorRollData, refusalMessage } from './checkTarget.js';
import { progressiveCheckRefusal } from './countCheck.js';
import { COUNT_REFUSALS } from './countEvaluation.js';
import { gatheringAmountRefusals } from './gatheringAmountRefusal.js';
import { blindIgnoringReveals } from './gatheringBlindView.js';
import { gatheringCurrencyStartRefusals } from './gatheringCurrencyAward.js';
import { iterableToArray, successSets } from './gatheringEngineInternals.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';
import { difficultyForResult } from './gatheringStageDifficulty.js';
import { resolvedComponentsFor } from './scopedEntityReads.js';

/** What `read` answers, or null when it throws, so a check that cannot be read refuses nothing. */
function orNull(read) {
  try {
    return read();
  } catch {
    return null;
  }
}

/** What a Progressive check is refused for whoever rolls it: summed roll-under, or a pool's rules. */
const STATIC_REFUSALS = new Set(['progressive-under', ...COUNT_REFUSALS]);

/** A Progressive check's static refusal, read as its roll reads it, or an award step it cannot
 * spend, as task errors; else null. */
function progressiveErrors({ actor, system, task }) {
  if (runtimeResolutionBranch(task) !== 'progressive') return null;
  const config = system?.gatheringCraftingCheck?.progressive;
  const refusal = progressiveCheckRefusal(config, () => actorRollData(actor));
  if (STATIC_REFUSALS.has(refusal?.reason)) return [refusalMessage(refusal, 'Gathering')];
  const unspendable = unspendableSteps(system, task);
  return unspendable.length > 0 ? unspendable : null;
}

/** One error for each award step whose component has no finite difficulty of at least 1, which
 * the award would refuse after the roll; a difficulty changed after start is still refused there. */
function unspendableSteps(system, task) {
  return iterableToArray(successSets(task)[0]?.results)
    .filter((result) => !isSpendableCost(difficultyForResult(system, result)))
    .map((result) => {
      const id = result?.componentId ?? result?.systemItemId;
      const name = resolvedComponentsFor(system).find((entry) => entry?.id === id)?.name ?? id;
      return `Award step "${name ?? result?.id}" has no difficulty of at least 1 to spend.`;
    });
}

/** The refused start, or null: a misconfigured task, an amount this character cannot roll, a
 *  currency the world cannot credit them, a Progressive check refused for anyone, or a check the
 *  card cannot work out for this character. */
export function startConfigurationRefusal(engine, start) {
  const { viewer, actor, system, environment, task } = start;
  const blind = blindIgnoringReveals({ environment, viewer });
  const refuse = (reason) => engine._blockedStart({ viewer, actor, environment, task, reason });
  const misconfigured = (errors) =>
    refuse(
      engine._blockedReason('TASK_MISCONFIGURED', {
        data: blind ? null : { taskId: task.id, errors },
      })
    );
  const configuration = engine._validateStartTask(task, system);
  if (configuration.valid !== true) return misconfigured(configuration.errors);
  const failureAwards = permitsFailureResults(system?.gatheringCraftingCheck?.failureResultPolicy);
  const amounts = gatheringAmountRefusals(task, actor, undefined, { failureAwards });
  if (amounts.length > 0) return misconfigured(amounts);
  const credits = gatheringCurrencyStartRefusals(engine, start);
  if (credits.length > 0) return misconfigured(credits);
  const errors = orNull(() => progressiveErrors({ actor, system, task }));
  if (errors) return misconfigured(errors);
  const { localize } = engine;
  const read = { task, system, actor, localize, resolve: resolveCheckFormulaDisplay };
  const unavailable = orNull(() => checkUnavailableReasons(read)[0] ?? null);
  if (!unavailable) return null;
  return blind ? misconfigured(null) : refuse(unavailable);
}
