/**
 * Planning an All-of Alternative: every part against one shared ledger, as the bounded search's
 * joint-plan generator and as the greedy pass's all-or-nothing commit, plus the option order both
 * paths share.
 */
import { isAllOfOption, optionParts } from '../utils/ingredientOptionLeaves.js';

import {
  buildItemPlanForOption,
  commitItemPlan,
  componentTagOptionChoices,
  currencySpendFor,
  undoLedger,
} from './ingredientLedger.js';
import { chargeGreedySpend } from './ingredientPurse.js';

const isCurrency = (option) => option?.match?.type === 'currency';

/** An essence or nested part never plans, so its All-of Alternative is never satisfied. */
const isUnplannablePart = (part) => part?.match?.type === 'essence' || isAllOfOption(part);

/** Whether an option ranks with the currency options: currency, or an All-of with a currency part. */
export const ranksWithCurrency = (option) => optionParts(option).some(isCurrency);

/** A group's options in solving order: item options in author order, then the currency-ranked. */
export function rankedOptions(options) {
  return [...options.filter((o) => !ranksWithCurrency(o)), ...options.filter(ranksWithCurrency)];
}

/** The parts whose matching stacks join contention: an All-of's plannable item parts, else the
 * option itself. */
export function contentionParts(option) {
  if (!isAllOfOption(option)) return [option];
  return option.allOf.filter((part) => !isCurrency(part) && !isUnplannablePart(part));
}

/** A search choice's spends: an All-of's part spends, else a currency option's one spend. */
export function choiceSpends({ option, currency }) {
  if (Array.isArray(currency)) return currency;
  return currency ? [{ unit: currency.unit, amount: currency.amount, ingredient: option }] : [];
}

/** Each currency part's spend, or null when one is unaffordable alone. */
export function partSpends(option, affordCurrency) {
  const spends = [];
  for (const part of option.allOf) {
    if (!isCurrency(part)) continue;
    const spend = currencySpendFor(part, affordCurrency);
    if (!spend) return null;
    spends.push({ unit: spend.unit, amount: spend.amount, ingredient: part });
  }
  return spends;
}

/** Each joint plan of the item parts as one search choice carrying the part spends as `currency`.
 * The ledger is back at its entry mark at every yield, so the caller commits the plan itself. */
export function* allOfChoices(option, scan) {
  if (option.allOf.length === 0 || option.allOf.some(isUnplannablePart)) return;
  const currency = partSpends(option, scan.ctx.affordCurrency);
  if (!currency) return;
  const itemParts = option.allOf.filter((part) => !isCurrency(part));
  for (const plan of jointPlans(itemParts, 0, scan)) yield { option, plan, currency };
}

/** Each part's candidate plans in turn, journalled so the next part plans against what is left. */
function* jointPlans(parts, position, scan) {
  if (position === parts.length) {
    yield [];
    return;
  }
  const mark = scan.journal.length;
  for (const head of componentTagOptionChoices(parts[position], null, scan)) {
    commitItemPlan(head.plan, [], scan.remaining, scan.journal);
    for (const tail of jointPlans(parts, position + 1, scan)) {
      undoLedger(scan.remaining, scan.journal, mark);
      yield [...head.plan, ...tail];
      commitItemPlan(head.plan, [], scan.remaining, scan.journal);
    }
    undoLedger(scan.remaining, scan.journal, mark);
    if (scan.budget.capHit) return;
  }
}

/** A currency part charged against the purse: short with `claimedSpends` when it does not fit. */
function planCurrencyPartGreedy(part, pass, need) {
  const spend = currencySpendFor(part, pass.ctx.affordCurrency);
  if (!spend) return { ingredient: part, have: 0, need, ok: false };
  const claimedSpends = chargeGreedySpend(pass, { ...spend, ingredient: part });
  if (claimedSpends) return { ingredient: part, have: 0, need, ok: false, claimedSpends };
  return { ingredient: part, have: need, need, ok: true, spend };
}

/** One part planned greedily into `plan`, its ledger writes journalled. */
function planPartGreedy(part, pass, plan, journal) {
  const need = part?.quantity ?? 1;
  if (isCurrency(part)) return planCurrencyPartGreedy(part, pass, need);
  if (isUnplannablePart(part)) return { ingredient: part, have: 0, need, ok: false };
  const candidate = buildItemPlanForOption(part, null, pass);
  if (candidate.ok) commitItemPlan(candidate.plan, plan, pass.remaining, journal);
  return { ingredient: part, have: candidate.have, need, ok: candidate.ok };
}

/**
 * The greedy outcome for an All-of: `{ option }` with its plan and spends committed only once every
 * part plans, else `{ missing }` naming the All-of, each part's have and need, and the first short
 * part's have and need at the top level.
 */
export function resolveAllOfGreedy(group, option, pass) {
  const journal = [];
  const plan = [];
  const purseMark = pass.purse?.mark();
  const parts = option.allOf.map((part) => planPartGreedy(part, pass, plan, journal));
  undoLedger(pass.remaining, journal, 0);
  const short = parts.length === 0 ? { have: 0, need: 1 } : parts.find((part) => !part.ok);
  if (short) {
    pass.purse?.popTo(purseMark);
    const report = parts.map(({ ingredient, have, need }) => ({ ingredient, have, need }));
    const { have, need, claimedSpends } = short;
    return {
      missing: {
        group,
        ingredient: option,
        have,
        need,
        parts: report,
        ...(claimedSpends && { claimedSpends }),
      },
    };
  }
  commitItemPlan(plan, pass.plan, pass.remaining);
  for (const { spend, ingredient } of parts) {
    if (spend) pass.currencySpends.push({ unit: spend.unit, amount: spend.amount, ingredient });
  }
  return { option };
}
