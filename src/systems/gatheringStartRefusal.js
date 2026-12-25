/**
 * The configuration refusal a gathering start meets before anything is spent or a run is made.
 * An undiscovered blind place is told only what a misconfigured task tells it.
 */
import { checkUnavailableReasons } from '../ui/presenters/gatheringTaskCheckCard.js';

import { resolveCheckFormulaDisplay } from './checkRoll.js';
import { actorRollData, refusalMessage } from './checkTarget.js';
import { progressiveCheckRefusal } from './countCheck.js';
import { COUNT_REFUSALS } from './countEvaluation.js';
import { blindIgnoringReveals } from './gatheringBlindView.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';

/** Whether `read` names a check the card cannot work out; a reader that throws refuses nothing. */
function unworkable(read) {
  try {
    return checkUnavailableReasons(read)[0] ?? null;
  } catch {
    return null;
  }
}

/** What a Progressive check is refused for whoever rolls it: summed roll-under, or a pool's rules. */
const STATIC_REFUSALS = new Set(['progressive-under', ...COUNT_REFUSALS]);

/** A Progressive check's static refusal, read as its roll reads it, as task errors; else null. */
function progressiveErrors({ actor, system, task }) {
  if (runtimeResolutionBranch(task) !== 'progressive') return null;
  const config = system?.gatheringCraftingCheck?.progressive;
  const refusal = progressiveCheckRefusal(config, () => actorRollData(actor));
  return STATIC_REFUSALS.has(refusal?.reason) ? [refusalMessage(refusal, 'Gathering')] : null;
}

/** The refused start, or null: a misconfigured task, a Progressive check refused for anyone, or a
 *  check the card cannot work out for this character. */
export function startConfigurationRefusal(engine, { viewer, actor, system, environment, task }) {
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
  const errors = progressiveErrors({ actor, system, task });
  if (errors) return misconfigured(errors);
  const { localize } = engine;
  const unavailable = unworkable({
    task,
    system,
    actor,
    localize,
    resolve: resolveCheckFormulaDisplay,
  });
  if (!unavailable) return null;
  return blind ? misconfigured(null) : refuse(unavailable);
}
