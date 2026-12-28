/**
 * A gathering result set's currency, credited to the gatherer through crafting's reward plan: its
 * amount is resolved when the terminal is planned, and the credit is a run journal effect of its
 * own after the Items, so a retry or a recovery never pays it twice. A world that cannot credit it
 * refuses the attempt at its start, again at a timed run's maturity, and again when the terminal
 * is planned, each before anything is written.
 */
import { permitsFailureResults } from '../utils/failureResultPolicy.js';
import { cloneJson, iterableToArray } from '../utils/scalars.js';

import { getCurrencyRequirementConfig } from './currencyAffordance.js';
import { normalizeCurrencyUnit } from './currencyProfile.js';
import { gatheringAwardableSets } from './gatheringAmountRefusal.js';
import { unversionedChoiceRefusals } from './gatheringChoiceGroupAward.js';
import { currencyResultsOf } from './gatheringCurrencyBlockers.js';
import { versionedEffect } from './gatheringEffectRunner.js';
import { GATHERING_REWARDS_EFFECT_ID } from './gatheringRunCredits.js';
import { applyRewardPlan, planReward, rewardRefusals } from './resultKindAward.js';

export { carryAwardPlan } from './gatheringChoiceGroupAward.js';
export { GATHERING_REWARDS_EFFECT_ID } from './gatheringRunCredits.js';

export {
  currencyResultsOf,
  heldCurrencyBlockers,
  isCurrencyResult,
} from './gatheringCurrencyBlockers.js';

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

/** A player card's readers for `system`: its components by id, the world's currency units, from
 *  `engine`'s result creator, whose seams the credit itself is written through, and biome tags. */
export const taskCardNames = (engine, system) => ({
  components: () => engine._componentsById(system),
  currencyUnits: () => engine.resultCreator?.currencyUnits?.(system) ?? [],
  biomeTags: (ids) => engine.richState?.resolveBiomeTags?.(ids, system?.id) ?? [],
});

/** The world's currency units `system`'s credits are named by, normalized as crafting's listing
 *  reads them (`RecipeManager._resolveNormalizedCurrencyUnits`). */
export function gatheringCurrencyUnits(system, currencySeams = {}) {
  const { recipe, seams } = gatheringCurrencyContext(system, currencySeams);
  const units = getCurrencyRequirementConfig(recipe, seams)?.units ?? [];
  return units.map((unit) => normalizeCurrencyUnit(unit)).filter(Boolean);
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
  const policy = system?.gatheringCraftingCheck?.failureResultPolicy;
  const resultGroups = gatheringAwardableSets(task, {
    failureAwards: permitsFailureResults(policy),
  });
  if (currencyResultsOf(resultGroups).length === 0) return [];
  const creator = engine?.resultCreator;
  if (!versionedContext || typeof creator?.currencyRefusals !== 'function') {
    return ['Gathering currency rewards need a run journal to be credited'];
  }
  return creator.currencyRefusals({ actor, system, resultGroups });
}

/** Every refusal a start or a timed run's maturity meets for what `task` can award: a currency it
 *  cannot credit, or a reward choice with no run journal to draw and settle it in. */
export function gatheringAwardStartRefusals(engine, start) {
  const policy = start.system?.gatheringCraftingCheck?.failureResultPolicy;
  return [
    ...gatheringCurrencyStartRefusals(engine, start),
    ...unversionedChoiceRefusals(start, permitsFailureResults(policy)),
  ];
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

/** `items` carrying `plan`, the currency entries `plan()` resolved, as a field no list copies. */
export function withCurrencyPlan(items, plan) {
  return Object.defineProperty(items, 'currencyPlan', { value: iterableToArray(plan) });
}

const currencyPlanOf = (items) => iterableToArray(items?.currencyPlan);

/**
 * Store an opaque blind run's currency entries in its GM-only record before the terminal journal
 * is written, as its node move is; a record that will not take them refuses the terminal.
 */
export async function parkBlindCurrency(engine, { activeRun, plan, opaqueBlind }) {
  const entries = currencyPlanOf(plan?.createdResults);
  if (!opaqueBlind || entries.length === 0) return;
  const stored = await engine.blindRunStore?.planCurrency?.(activeRun?.id, entries);
  if (!stored) throw new Error('Gathering plan could not be recorded for the GM');
}

/** The currency entries stored before any effect ran: the journal's, else the GM-only record's. */
function storedCurrencyPlan(engine, { state, opaqueBlind }) {
  if (opaqueBlind) return iterableToArray(engine.blindRunStore?.get?.(state.run?.id)?.currencyPlan);
  const effects = iterableToArray(state.run?.executionJournal?.effects);
  const stored = effects.find((effect) => effect?.effectId === GATHERING_REWARDS_EFFECT_ID);
  return iterableToArray(stored?.planned);
}

/**
 * The credit effect after the Items, only while the awarded sets hold a currency. Its entries,
 * each `{ resultId, unit, amount, rolled }`, are stored before any effect runs, in its `planned`
 * or, on an opaque blind run, in the GM-only record, and the credit pays that stored plan. On an
 * opaque blind run it stands wherever an award is made and names no amount, unit or count, so its
 * presence tells nothing the award's own effects do not.
 */
export function gatheringRewardEffects(engine, context) {
  const { actor, system, plan, opaqueBlind, state, awarding } = context;
  const entries = awarding ? currencyPlanOf(plan?.createdResults) : [];
  if (entries.length === 0 && !(opaqueBlind && awarding)) return [];
  const apply = async () => {
    const stored = storedCurrencyPlan(engine, context);
    // A plan gone from its record is left for the GM, never acknowledged as paid.
    if (stored.length !== entries.length) throw new Error('Gathering plan is missing');
    const credit = { actor, system, plan: stored, runId: state.run?.id ?? null };
    const awards = stored.length > 0 ? await engine.resultCreator.credit(credit) : null;
    state.currencyCredits = awards?.currencyCredits ?? [];
    return opaqueBlind ? { applied: true } : { currencyCredits: cloneJson(state.currencyCredits) };
  };
  const shown = opaqueBlind ? null : entries;
  return [versionedEffect(GATHERING_REWARDS_EFFECT_ID, 'awardRewards', shown, apply)];
}
