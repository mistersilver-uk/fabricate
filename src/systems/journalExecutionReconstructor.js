/** The Journal run authority's reconstruction boundary over the run managers. */
import { validText } from './journalRunReply.js';

const failure = (reason) => ({ success: false, reason });

/**
 * Compose both run managers into the authority's reconstruction boundary, for exactly one scope, a
 * nonempty `operationId` or `orphaned: true`, which carries on the authority's `claimStillHeld`.
 */
export function createJournalExecutionReconstructor({
  getCraftingRunManager,
  getGatheringRunManager,
} = {}) {
  return async ({ operationId = null, orphaned = false, claimStillHeld } = {}) => {
    const operationScoped = validText(operationId);
    const orphanScoped = orphaned === true;
    if (operationScoped === orphanScoped) return failure('invalid-reconstruction-scope');
    const managers = [getCraftingRunManager?.(), getGatheringRunManager?.()];
    if (managers.some((manager) => typeof manager?.reconstructVersionedExecutions !== 'function')) {
      return failure('reconstruction-unavailable');
    }
    const scope = { operationId: operationScoped ? operationId : null, orphaned: orphanScoped };
    if (claimStillHeld) scope.claimStillHeld = claimStillHeld;
    const results = [];
    for (const manager of managers) {
      const result = await manager.reconstructVersionedExecutions(scope);
      if (result?.success !== true) return failure('reconstruction-failed');
      results.push(result);
    }
    return { success: true, results };
  };
}
