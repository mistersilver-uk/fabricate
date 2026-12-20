/**
 * Action Materials under the authority's claim (`recipes-and-steps` § Action Materials on
 * Iterative Attempts): the one selection an attempt's materials resolve to, refused with nothing
 * spent when the sources or the purse cannot cover it, and the journal effects that use it up.
 */
import { optionParts } from '../../utils/ingredientOptionLeaves.js';
import { arrayOrEmpty, cloneJson } from '../../utils/scalars.js';
import { affordsCurrencySpends, checkCurrencySpends } from '../currencyAffordance.js';
import {
  definiteEffectRefusal,
  mapConsumedIngredientRef,
  unconfirmedHistoryError,
} from '../runHistoryEvidence.js';

import {
  chooseMaterialOptions,
  materialIngredientSet,
  materialShort,
  materialUse,
} from './attemptMaterials.js';
import { refusalReply } from './iterativeRefusals.js';
import { materialAvailable } from './materialBasis.js';
import { worldMaterialBasisOf } from './worldMaterialBasis.js';

const isCurrency = (option) => option.match.type === 'currency';
const spendsCurrency = (entry) =>
  optionParts(entry?.ingredient).some((part) => part?.match?.type === 'currency');

/** The selection of `picks` alone, every one held by its override, the step's Tools excluded. */
function selectionOf(port, context, picks) {
  const { action, componentSourceActors, actor, prepared, excludedItems } = context;
  const set = materialIngredientSet(
    { ...action, materials: picks.map(({ material }) => material) },
    { excludedItems }
  );
  const overrides = Object.fromEntries(
    picks.map(({ material, index }) => [material.id, { optionIndex: index }])
  );
  return port.materials.select(
    componentSourceActors,
    set,
    prepared.executionRecipe,
    actor,
    prepared.resolveComponent,
    overrides
  );
}

/** Whether the sources and the purse cover `option` once the earlier `picks` have taken theirs. */
function coverOf(port, context) {
  const { actor, prepared } = context;
  return (material, option, picks) => {
    const index = material.options.indexOf(option);
    const selection = selectionOf(port, context, [...picks, { material, option, index }]);
    const entries = arrayOrEmpty(selection.missingGroups);
    const missing = entries.find((entry) => entry?.group?.id === material.id);
    if (missing) return { covers: false, held: Number(missing.have) || 0 };
    // A joint currency shortfall may be reported on an earlier material, and still leaves this
    // one's currency unpaid.
    if (entries.some(spendsCurrency)) return { covers: false, held: 0 };
    const seams = port.materials.currencySeams();
    const spends = selection.currencySpends;
    if (!affordsCurrencySpends(actor, prepared.executionRecipe, spends, seams)) {
      return { covers: false, held: 0 };
    }
    return { covers: true, held: isCurrency(option) ? option.match.amount : option.quantity };
  };
}

/** A currency option is available only while currency is on and its unit is configured. */
function availableOf(port, recipe) {
  const units = port.materials.currencySeams().getCurrencyConfig?.()?.units;
  const basis = worldMaterialBasisOf(port.recipes.system(recipe), { currencyUnits: units });
  return materialAvailable(basis);
}

/** `material-short` for the first currency material the spender refuses beside earlier ones. */
async function currencyShort(port, context, { picks, spends, cover }) {
  if (spends.length === 0) return null;
  const { actor, prepared } = context;
  const seams = port.materials.currencySeams();
  const affords = async (list) =>
    (await checkCurrencySpends(actor, prepared.executionRecipe, list, seams)).valid === true;
  if (await affords(spends)) return null;
  const paying = picks.filter(({ option }) => isCurrency(option));
  let count = 1;
  while (count < spends.length && (await affords(spends.slice(0, count)))) count += 1;
  const short = paying[count - 1];
  const earlier = picks.slice(0, picks.indexOf(short));
  return materialShort(short.material, (option) => cover(short.material, option, earlier).held);
}

/**
 * The attempt's materials as `{ selection: { plan, currencySpends }, used }`, or the `{ refusal }`
 * that spends nothing. One selection decides each material in authored order, so materials naming
 * one component share its pool, and the currency is checked together before anything is written.
 */
export async function resolveAttemptMaterials(
  port,
  { action, materialChoices, componentSourceActors, actor, recipe, prepared, tools }
) {
  const excludedItems = arrayOrEmpty(tools)
    .map((pair) => pair?.item)
    .filter(Boolean);
  const context = { action, componentSourceActors, actor, prepared, excludedItems };
  const cover = coverOf(port, context);
  const chosen = chooseMaterialOptions(action, materialChoices, {
    available: availableOf(port, recipe),
    cover,
  });
  if (!chosen.ok) {
    return { refusal: refusalReply(chosen.reason, { detail: chosen.detail }) };
  }
  const { plan, currencySpends } = selectionOf(port, context, chosen.picks);
  const short = await currencyShort(port, context, {
    picks: chosen.picks,
    spends: currencySpends,
    cover,
  });
  if (short) return { refusal: refusalReply(short.reason, { detail: short.detail }) };
  return { selection: { plan, currencySpends }, used: materialUse(chosen.picks) };
}

/** Uses up the planned Items, confirmed from each Item's persisted state, as JSON refs. */
function consumeMaterialsEffect(port, plan) {
  return {
    effectId: 'consume-materials',
    kind: 'consumeIngredients',
    planned: plan.map(({ item, quantity, ingredient }) => ({
      actorUuid: item.parent?.uuid ?? null,
      itemUuid: item.uuid,
      quantity,
      ingredient: cloneJson(ingredient) ?? null,
    })),
    apply: async () => {
      const consumed = await port.materials.consume(plan);
      return { items: consumed.map(mapConsumedIngredientRef) };
    },
  };
}

/** Whether a spend that settled nothing provably wrote nothing, group by group. */
const wroteNothing = (settlement) =>
  settlement.settledSpends.length === 0 &&
  settlement.groups.every((group) => group?.attempted !== true || group?.wroteNothing === true);

/** Spends the planned currency; only a valid settlement covering the whole plan confirms it. */
function spendMaterialsEffect(port, { actor, prepared, currencySpends }) {
  return {
    effectId: 'spend-materials',
    kind: 'spendCurrency',
    planned: cloneJson(currencySpends),
    apply: async () => {
      const settlement = await port.materials.spendCurrency(
        actor,
        prepared.executionRecipe,
        currencySpends
      );
      const settled = currencySpends.every((spend) => settlement.settledSpends.includes(spend));
      if (settlement.valid === true && settled) return cloneJson(settlement);
      const message = settlement.message ?? 'The materials’ currency was not spent in full.';
      throw wroteNothing(settlement)
        ? definiteEffectRefusal(message)
        : unconfirmedHistoryError(message, settlement.settledSpends);
    },
  };
}

/**
 * The effects that use up `selection`, Items before currency, each only when it has something to
 * do. Their ids are not the stage's, so the step's start inputs never absorb them.
 */
export function materialEffects(port, { actor, prepared, selection }) {
  const { plan, currencySpends } = selection;
  return [
    ...(plan.length > 0 ? [consumeMaterialsEffect(port, plan)] : []),
    ...(currencySpends.length > 0
      ? [spendMaterialsEffect(port, { actor, prepared, currencySpends })]
      : []),
  ];
}
