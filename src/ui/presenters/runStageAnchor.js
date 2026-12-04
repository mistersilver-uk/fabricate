const EXECUTED_STATUSES = new Set(['succeeded', 'failed', 'done']);

/**
 * The step a terminal run anchors on once its engine step index is cleared on archive.
 * A numeric `stepIndex` wins; otherwise the last executed step, else the last step.
 * "Stage" in the name follows the Journal's stage-bar vocabulary (StageBars); the return value
 * is an index into the run's `steps`, not a progressive result stage.
 * @param {{stepIndex?: unknown, steps?: Array<{status?: string}>}} run
 * @returns {number}
 */
export function runStageAnchor(run) {
  const raw = run?.stepIndex;
  const current =
    typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : null;
  if (Number.isSafeInteger(current)) return Math.max(0, current);
  const steps = Array.isArray(run?.steps) ? run.steps : [];
  const executed = steps.findLastIndex((step) => EXECUTED_STATUSES.has(step?.status));
  return executed === -1 ? Math.max(0, steps.length - 1) : executed;
}
