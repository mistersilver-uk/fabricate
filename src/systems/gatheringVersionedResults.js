/**
 * The answers and errors of a versioned gathering operation, shared by the engine and the start
 * and settlement collaborators it delegates to.
 */
import { cloneJson } from '../utils/scalars.js';

import { plainObjectOrNull } from './gatheringEngineInternals.js';

class GatheringLifecycleExecutionError extends Error {
  constructor(message, code, cause) {
    super(message, cause ? { cause } : {});
    this.code = code;
  }
}

export function gatheringLifecycleError(message, code, cause = null) {
  return new GatheringLifecycleExecutionError(message, code, cause);
}

export function versionedGatheringFailure(message, code = 'GATHERING_EXECUTION_REFUSED') {
  return {
    success: false,
    accepted: false,
    started: false,
    state: 'blocked',
    code,
    message,
    blockedReasons: [],
  };
}

export function gatheringAuthorityUnavailable() {
  return versionedGatheringFailure(
    'Versioned gathering authority is unavailable.',
    'AUTHORITY_UNAVAILABLE'
  );
}

export function asVersionedGatheringResult(result) {
  if (!result || typeof result !== 'object') return versionedGatheringFailure('Gathering failed.');
  if (Object.hasOwn(result, 'success')) return result;
  return { ...result, success: result.accepted === true };
}

/** The run with a commit's evidence merged over its own. */
export function mergeRunEconomyEvidence(run, richEvidence) {
  if (!richEvidence || typeof richEvidence !== 'object') return run;
  return {
    ...run,
    economyEvidence: {
      ...plainObjectOrNull(run?.economyEvidence),
      ...richEvidence,
    },
  };
}

/** The outcome a journal records: the response without its run. */
export function versionedJournalOutcome(response) {
  if (!response || typeof response !== 'object') return null;
  const outcome = { ...response };
  delete outcome.run;
  outcome.success ??= outcome.accepted === true;
  return cloneJson(outcome);
}
