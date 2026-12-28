/**
 * `chooseAward` at the journal-run edge: its payload, its authorization and the
 * dismissal it blocks. A replayed settle carries its own `requestId`, which the ledger answers.
 */
import { arrayOrEmpty as list } from '../utils/scalars.js';

import {
  awardChoiceRecords,
  holdsUnsettledAwardChoice,
  isUnsettledChoice,
} from './choiceGroupAward.js';
import { JOURNAL_RUN_REFUSALS } from './iterative/iterativeRefusals.js';
import { validText } from './journalRunReply.js';

const { unsupportedOperation } = JOURNAL_RUN_REFUSALS;

export const validAwardChoicePayload = (payload) =>
  validText(payload?.choiceId) && Array.isArray(payload.picks) && payload.picks.every(validText);

/** The run types whose runs can hold an award choice. */
const AWARD_CHOICE_RUN_TYPES = new Set(['crafting', 'gathering']);

/** After the owner-or-GM check: refuse a run type without choices or a settled choice, but never
 *  the settle's own request, so its replay answers the committed outcome. */
export function authorizeAwardChoice({ run, request }) {
  if (!AWARD_CHOICE_RUN_TYPES.has(request?.runType)) {
    return { success: false, reason: unsupportedOperation };
  }
  if (run?.awardChoiceJournal?.requestId === request.requestId) return true;
  const matches = awardChoiceRecords(run)
    .flatMap((step) => list(step?.pendingAwardChoices))
    .filter((choice) => choice?.choiceId === request.payload?.choiceId);
  if (matches.length > 0 && !matches.some(isUnsettledChoice)) {
    return { success: false, reason: 'award-choice-settled' };
  }
  return true;
}

/** A run still owing a pick is not dismissible, unless its settle awaits recovery. */
export function awardChoiceDismissalRefusal(run) {
  if (!holdsUnsettledAwardChoice(run)) return null;
  if (run?.awardChoiceJournal?.status === 'recoveryRequired') return null;
  return { success: false, reason: 'award-choice-pending' };
}
