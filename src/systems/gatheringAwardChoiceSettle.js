/**
 * Settling a finished gathering run's pending award choice through crafting's settle: the same
 * `chooseAward` command, pick rules, `awardChoiceJournal` lane and receipts, with gathering's own
 * award. Items go through the gathering result creator and its stack guard, and a currency through
 * the run's system's currency seams, always to the gatherer, whoever sent the pick.
 */
import { resolveGatheringResultSource } from '../gatheringResultCreation.js';
import { iterableToArray, stringOrNull } from '../utils/scalars.js';

import { AwardChoiceSettler } from './awardChoiceSettle.js';
import { JOURNAL_RUN_REFUSALS } from './iterative/iterativeRefusals.js';

/**
 * The run manager as crafting's executor reads it. The executor drops a cached run by the actor's
 * id, which gathering's cache is not keyed by, so each read here drops the actor's entry first.
 */
const executorRunPort = (runManager) => ({
  invalidateCache: () => {},
  getRun: (actor, runId) => {
    runManager.invalidateCache(actor);
    return runManager.getRun(actor, runId);
  },
  getActiveRun: (actor, runId) => {
    runManager.invalidateCache(actor);
    return runManager.getActiveRun(actor, runId);
  },
  updateExecutionJournal: (...args) => runManager.updateExecutionJournal(...args),
  settleAwardChoice: (...args) => runManager.settleAwardChoice(...args),
});

/** One receipt of the creator as the settle's collector records it. */
function recordReceipt(receiptCollector, receipt) {
  const item = {
    parent: { uuid: receipt.actorUuid },
    uuid: receipt.itemUuid,
    name: receipt.name,
    img: receipt.img,
  };
  const identity = {};
  for (const key of ['componentId', 'resultRowId', 'sourceItemUuid']) {
    if (stringOrNull(receipt[key])) identity[key] = receipt[key];
  }
  receiptCollector.record(item, receipt.quantity, identity);
}

/** The settle's Item award: the picked row created or stacked through the gathering creator, which
 *  reads the row's own `resolvedAmount`, its receipts recorded on the settle's collector. */
function awardThroughCreator(creator, system) {
  return async (actor, row, _recipe, { receiptCollector }) => {
    const receipts = await creator.create({ actor, system, resultGroups: [{ results: [row] }] });
    for (const receipt of iterableToArray(receipts)) recordReceipt(receiptCollector, receipt);
    return null;
  };
}

/** The settle for `run`'s system, under `engine`'s run manager, result creator and authority. */
export function gatheringAwardChoiceSettler(engine, run) {
  const system = engine?._allSystems?.().get(String(run?.craftingSystemId)) ?? null;
  const creator = engine?.resultCreator;
  const { recipe, seams } = creator.currencyContext(system ?? { id: run?.craftingSystemId });
  return new AwardChoiceSettler({
    runManager: executorRunPort(engine.runManager),
    consumeExecutionGrant: (...args) =>
      engine.versionedRunAuthority?.consumeExecutionGrant?.(...args),
    getRecipe: () => recipe,
    seams,
    resolveComponent: (_recipe, componentId) =>
      resolveGatheringResultSource({ componentId }, system, engine.systemManager),
    awardComponent: awardThroughCreator(creator, system),
    // A settle posts no card of its own yet: its awards are on the run, in the Journal.
    postChat: async () => {},
  });
}

/** Why each member of `run`'s choices could not be claimed by `actor` now, as its settle would
 *  refuse it; `null` where the engine cannot settle one, so the Journal reads every member as
 *  claimable and leaves the refusal to the command. */
export function gatheringAwardChoiceClaimability(engine, run, actor) {
  if (!engine?.runManager || !engine.resultCreator?.currencyContext) return null;
  return gatheringAwardChoiceSettler(engine, run).unclaimable(run, actor);
}

/** `operations` with gathering's `chooseAward`: settle the run's choice under its own grant. */
export function withGatheringAwardChoice(operations, getEngine) {
  return {
    ...operations,
    chooseAward: ({ actor, run, payload, executionGrant, requestId, expectedRevision }) => {
      const engine = getEngine();
      if (!engine?.runManager || !engine.resultCreator?.currencyContext) {
        return { success: false, reason: JOURNAL_RUN_REFUSALS.unsupportedOperation };
      }
      return gatheringAwardChoiceSettler(engine, run).settle({
        actor,
        runId: run.id,
        expectedRevision,
        executionGrant,
        requestId,
        choiceId: payload.choiceId,
        picks: payload.picks,
      });
    },
  };
}
