/**
 * A gathering run's execution journal across writes: which operation may change a run while its
 * journal is planned, and what a reload's reconstruction does to an applying journal.
 */
import { stringOrNull } from '../utils/scalars.js';

import { observeExecutionJournal, transitionExecutionJournal } from './runExecutionJournal.js';
import {
  assertRunLifecycleMutation,
  getRunLifecycleContract,
  incrementRunRevision,
  RunLifecycleError,
} from './runLifecycleState.js';

/** Refuses a change to `run` that its lifecycle or another operation's planned journal forbids. */
export function assertGatheringRunMutation(
  run,
  { allowExecutionJournal = false, executionOperationId = null, ...options } = {}
) {
  assertRunLifecycleMutation(run, options);
  if (!run?.executionJournal) return;
  const journal = observeExecutionJournal(run.executionJournal);
  if (journal.status !== 'planned') return;
  if (executionOperationId && journal.operationId === String(executionOperationId)) return;
  if (executionOperationId) {
    throw new RunLifecycleError(
      'The execution operation does not own this run',
      'EXECUTION_OPERATION_MISMATCH'
    );
  }
  throw new RunLifecycleError(
    allowExecutionJournal
      ? 'An execution operation id is required'
      : 'The run already has an execution in progress',
    allowExecutionJournal ? 'EXECUTION_OPERATION_REQUIRED' : 'EXECUTION_IN_PROGRESS'
  );
}

/**
 * Moves every applying journal of `operationId`, or of any operation when it is null, to
 * reconstruction, actor by actor, and writes only the actors it changed. Each actor's container
 * is read fresh. Returns how many runs it inspected and a line for each it reconstructed.
 */
export async function reconstructApplyingJournals(
  operationId,
  { actors, invalidate, readContainer, persist, now }
) {
  const runs = [];
  let inspected = 0;
  for (const actor of actors()) {
    invalidate(actor);
    const container = readContainer(actor);
    let dirty = false;
    const records = [...Object.values(container.active), ...container.history];
    for (const run of records) {
      if (!isApplyingVersionedJournal(run, operationId)) continue;
      inspected += 1;
      run.executionJournal = transitionExecutionJournal(run.executionJournal, {
        type: 'reconstructAfterReload',
      });
      incrementRunRevision(run);
      run.updatedAtWorldTime = now();
      dirty = true;
      runs.push({
        actorUuid: stringOrNull(run.actorUuid) || stringOrNull(actor.uuid),
        runId: run.id,
        status: run.status,
        runRevision: run.runRevision,
        journalStatus: run.executionJournal.status,
      });
    }
    if (dirty) await persist(actor, container);
  }
  return { inspected, runs };
}

function isApplyingVersionedJournal(run, operationId) {
  if (getRunLifecycleContract(run) !== 'current') return false;
  const journal = run?.executionJournal;
  if (!journal || journal.status !== 'planned') return false;
  if (operationId && journal.operationId !== operationId) return false;
  return journal.effects.some((effect) => effect.phase === 'applying');
}
