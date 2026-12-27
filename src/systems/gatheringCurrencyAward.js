/**
 * A gathering result set's currency, credited to the gatherer through crafting's reward plan: its
 * amount is resolved when the terminal is planned, and the credit is a run journal effect of its
 * own after the Items, so a retry or a recovery never pays it twice. A world that cannot credit it
 * refuses the attempt at its start, again at a timed run's maturity, and again when the terminal
 * is planned, each before anything is written.
 */
import { cloneJson, iterableToArray } from '../utils/scalars.js';

import { gatheringAwardableSets } from './gatheringAmountRefusal.js';
import { versionedEffect } from './gatheringEffectRunner.js';
import { applyRewardPlan, planReward, rewardRefusals } from './resultKindAward.js';

export const GATHERING_REWARDS_EFFECT_ID = 'rewards';

export const isCurrencyResult = (result) => result?.kind === 'currency';

/** Every currency result `groups` hold, in award order. */
export const currencyResultsOf = (groups) =>
  iterableToArray(groups)
    .flatMap((group) => iterableToArray(group?.results))
    .filter(isCurrencyResult);

/**
 * The reward helpers' recipe and seams for `system`: its currency toggle is read from the system
 * the attempt resolved, and the world's ladder and writers from `currencySeams`, else the world.
 */
export function gatheringCurrencyContext(system, currencySeams = {}) {
  const getSystem = (id) => (id && id === system?.id ? system : null);
  return {
    recipe: { craftingSystemId: system?.id ?? null, name: system?.name ?? '' },
    seams: { ...currencySeams, getCraftingSystemManager: () => ({ getSystem }) },
  };
}

/** Why the world cannot credit each currency result in `resultGroups` to `actor`, worded as
 *  configuration errors; empty when it can. */
export function gatheringCurrencyRefusals({ actor, system, resultGroups, currencySeams }) {
  const currency = currencyResultsOf(resultGroups);
  if (currency.length === 0) return [];
  const { recipe, seams } = gatheringCurrencyContext(system, currencySeams);
  return rewardRefusals(seams)([{ results: currency }], { actor, recipe });
}

/**
 * The refusals a gathering start or a timed run's maturity meets for the currency `task` can
 * award: a world that cannot credit it, or an attempt with no run journal to credit it in.
 */
export function gatheringCurrencyStartRefusals(engine, { actor, system, task, versionedContext }) {
  const resultGroups = gatheringAwardableSets(task);
  if (currencyResultsOf(resultGroups).length === 0) return [];
  const creator = engine?.resultCreator;
  if (!versionedContext || typeof creator?.currencyRefusals !== 'function') {
    return ['Gathering currency rewards need a run journal to be credited'];
  }
  return creator.currencyRefusals({ actor, system, resultGroups });
}

/** The plan entry of each currency result in `resultGroups`, its amount resolved here, once. */
export async function planGatheringCurrency(resultGroups, { actor, system, Roll, currencySeams }) {
  const { recipe, seams } = gatheringCurrencyContext(system, currencySeams);
  const entries = [];
  for (const result of currencyResultsOf(resultGroups)) {
    entries.push((await planReward(result, actor, recipe, { Roll, seams })).entry);
  }
  return entries;
}

/** Credit a planned list to `actor` under the run's own credit marker. */
export function creditGatheringCurrency(plan, { actor, system, runId, currencySeams }) {
  const { recipe, seams } = gatheringCurrencyContext(system, currencySeams);
  const effectId = GATHERING_REWARDS_EFFECT_ID;
  return applyRewardPlan(plan, { actor, recipe, runId, seams, effectId });
}

/**
 * The credit effect after the Items, only while the awarded sets hold a currency; on an opaque
 * blind run it stands wherever an award is made and names no amount, unit or count, so its
 * presence tells nothing the award's own effects do not.
 */
export function gatheringRewardEffects(creator, context) {
  const { actor, system, outcome, opaqueBlind, state, awarding } = context;
  const groups = awarding ? outcome.resultGroups : [];
  const planned = currencyResultsOf(groups).map((result) => result.id ?? null);
  if (planned.length === 0 && !(opaqueBlind && awarding)) return [];
  const apply = async () => {
    const credit = { actor, system, resultGroups: groups, runId: state.run?.id ?? null };
    const awards = planned.length > 0 ? await creator.credit(credit) : { currencyCredits: [] };
    state.currencyCredits = awards.currencyCredits;
    return opaqueBlind ? { applied: true } : { currencyCredits: cloneJson(awards.currencyCredits) };
  };
  const shown = opaqueBlind ? null : planned;
  return [versionedEffect(GATHERING_REWARDS_EFFECT_ID, 'awardRewards', shown, apply)];
}
