import { iterableToArray } from '../../utils/scalars.js';

/** The execution-effect kinds a Journal projection may name to an entitled viewer; any other kind
 *  projects as `other`. `awardRewards`, `awardChoice` and `settleAwardChoice` are award effects,
 *  and `recordIterativeAttempt`, `holdIterativeRest` and `finalizeIterativeStep` an Iterative
 *  Attempt's. */
export const SAFE_EXECUTION_EFFECT_KINDS = new Set([
  'executeCraftingStage',
  'consumeItems',
  'awardItems',
  'consumeIngredients',
  'consumeAlchemyExtras',
  'spendCurrency',
  'applyToolUsage',
  'awardResults',
  'awardRewards',
  'awardChoice',
  'settleAwardChoice',
  'finalizeCraftingStage',
  'recordRecipeUse',
  'learnAlchemyRecipe',
  'fireComplications',
  'postCraftChat',
  'recordAlchemyDeadEnd',
  'consumeAlchemyItems',
  'createGatheredResults',
  'refundStageConsumption',
  'recordIterativeAttempt',
  'holdIterativeRest',
  'finalizeIterativeStep',
]);

const items = (receipt) => receipt.items;
const results = (receipt) => receipt.results;
const rewards = ({ createdResults, currencyCredits, knowledgeGrants }) =>
  [createdResults, currencyCredits, knowledgeGrants].flatMap(iterableToArray);

/** Where a settled receipt of each kind keeps the rows its projection shows. */
const RECEIPT_ENTRIES = new Map([
  ['consumeIngredients', items],
  ['consumeAlchemyExtras', items],
  ['consumeItems', items],
  ['consumeAlchemyItems', items],
  ['awardResults', results],
  ['awardItems', results],
  ['createGatheredResults', (receipt) => receipt],
  ['awardRewards', rewards],
  ['awardChoice', rewards],
]);

/**
 * The rows one effect's receipt projects, `{ entries, spends }`, else `null` with no receipt. An
 * uncertain receipt shows its confirmed prefix, which for a currency spend is its settled spends.
 */
export function effectReceiptRows(effect) {
  const receipt = effect?.receipt;
  if (!receipt || typeof receipt !== 'object') return null;
  const uncertain = receipt.uncertain === true;
  if (effect.kind === 'spendCurrency') {
    const spends = iterableToArray(uncertain ? receipt.confirmed : receipt.settledSpends);
    return { entries: [], spends };
  }
  const entriesOf = uncertain ? (open) => open.confirmed : RECEIPT_ENTRIES.get(effect.kind);
  return { entries: entriesOf ? iterableToArray(entriesOf(receipt)) : [], spends: [] };
}
