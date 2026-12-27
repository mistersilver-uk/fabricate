/** The engine's call into the gathering result creator, and the receipts it accepts back. */
import { iterableToArray } from '../utils/scalars.js';

import { itemReceipt, receiptQuantity, unconfirmedHistoryError } from './runHistoryEvidence.js';

/** Whether any of `resultGroups` holds a result to award. */
export function hasAwardedResults(resultGroups) {
  return iterableToArray(resultGroups).some((group) => iterableToArray(group?.results).length > 0);
}

/** Create an outcome's Items through `creator`, each receipt checked; a currency is not one. */
export async function createGatheredResults(creator, context) {
  const { viewer, actor, system, environment, task, outcome } = context;
  if (!hasAwardedResults(outcome.resultGroups)) return [];
  if (typeof creator?.create !== 'function') {
    throw unconfirmedHistoryError('Gathering result creation is unavailable');
  }
  const created = await creator.create({
    actor,
    viewer,
    system,
    environment,
    task,
    resultGroups: outcome.resultGroups,
    checkResult: outcome.checkResult ?? null,
    outcome,
  });
  if (
    !Array.isArray(created) ||
    created.some((entry) => receiptQuantity(entry?.quantity) === null || !entry?.itemUuid)
  ) {
    throw unconfirmedHistoryError(
      'Invalid gathering creation receipts',
      iterableToArray(created).filter((entry) => receiptQuantity(entry?.quantity) !== null)
    );
  }
  return created.map(itemReceipt);
}
