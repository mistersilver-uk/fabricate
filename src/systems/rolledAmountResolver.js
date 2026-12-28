import {
  isChoiceGroup,
  normalizeQuantityFormula,
  quantityFormulaErrors,
} from '../models/Result.js';
import { resultLeaves } from '../utils/choiceGroupShape.js';
import { localizeWith } from '../utils/localizeWithFallback.js';
import { diceEngine } from '../utils/rollFormulaRollability.js';

import { CRAFT_REFUSAL_CODES, craftRefusal } from './craftRefusalCodes.js';
import { iterativeCraftRefusal } from './iterative/iterativeCraftGate.js';
import { modeValidationFlags } from './recipeValidation.js';
import { resolveSalvageCheck } from './salvageCheckUsability.js';

/**
 * The one seam turning a result's authored amount into the integer awarded.
 * No `quantityFormula` (or whitespace) awards `quantity` and rolls nothing; otherwise the formula
 * is rolled once per result per award against the crafting character, floored and clamped at
 * zero, and a zero is an empty award: no item is created and the award still states it. `rolled`
 * is `{ formula, total }` only because run records persist it: `formula` with its `@` references
 * resolved, and `total` the roll's own total, not the clamped amount; the live `roll` is for the
 * chat message and never persisted.
 * An absent `Roll`, or a total that is not finite (a path resolving to a string, a division by a
 * zero-valued path), throws: the award is refused rather than given a wrong number. A row carrying
 * the `resolvedAmount` this answered earlier is not rolled again.
 */
export async function resolveRolledAmount(
  { quantity, quantityFormula, resolvedAmount } = {},
  actor,
  { Roll } = {}
) {
  if (resolvedAmount) return resolvedAmount;
  const formula = typeof quantityFormula === 'string' ? quantityFormula.trim() : '';
  if (formula === '') return { amount: quantity, rolled: null, roll: null };
  if (typeof Roll !== 'function') {
    throw new TypeError('Fabricate | A rolled result amount needs a Roll implementation');
  }
  const rollData = actor?.getRollData?.() ?? {};
  const roll = await new Roll(formula, rollData).evaluate({ allowInteractive: false });
  const total = Number(roll?.total);
  if (!Number.isFinite(total)) {
    throw new RangeError(`Fabricate | The rolled amount "${formula}" totalled ${roll?.total}`);
  }
  const rolled = { formula: recordedFormula(formula, rollData, Roll), total };
  return { amount: Math.max(0, Math.floor(total)), rolled, roll };
}

/**
 * The formula a rolled amount records: its `@` references read for the character at roll time and
 * its dice as written (`1d4 + @abilities.str.mod` records `1d4 + 3`), so the record reads as it was
 * rolled after the character changes; as written where that does not read as a valid formula, as
 * `resolveCheckFormulaDisplay` judges a check's.
 */
function recordedFormula(formula, rollData, Roll) {
  if (typeof Roll.replaceFormulaData !== 'function') return formula;
  const resolved = Roll.replaceFormulaData(formula, rollData, { missing: 'NaN', warn: false });
  const valid =
    typeof resolved === 'string' &&
    !/NaN|@/.test(resolved) &&
    (typeof Roll.validate !== 'function' || Roll.validate(resolved) === true);
  return valid ? resolved : formula;
}

/** The stable `code` of a salvage amount refusal: a formula that cannot be rolled under the system's
 *  dice, or one the crafting character's roll data breaks. */
export const SALVAGE_AMOUNT_CODES = Object.freeze({
  UNROLLABLE_FOR_SYSTEM: 'SALVAGE_AMOUNT_UNROLLABLE_FOR_SYSTEM',
  UNROLLABLE_FOR_CHARACTER: 'SALVAGE_AMOUNT_UNROLLABLE_FOR_CHARACTER',
});

const actorData = (actor) => actor?.getRollData?.() ?? {};

/** Whether `formula` totals finitely against `rollData` with every die at its maximum and at its
 *  minimum; a throw (a path resolving to text) is not finite. */
function totalsFinitely(formula, Roll, rollData) {
  try {
    return [{ maximize: true }, { minimize: true }].every((extreme) =>
      Number.isFinite(Number(new Roll(formula, rollData).evaluateSync(extreme)?.total))
    );
  } catch {
    return false;
  }
}

/** Every formula a result rolls: its amount, or a choice group's count, selection and member amounts. */
function resultFormulas(result) {
  if (!isChoiceGroup(result)) return [result?.quantityFormula];
  return [
    result.awardCountFormula,
    result.selectionFormula,
    ...resultLeaves(result).map((member) => member?.quantityFormula),
  ];
}

/**
 * One refusal per formula in `resultGroups` that, read against the crafting character's `rollData`,
 * cannot total finitely, so a craft refuses before it consumes anything rather than after.
 * A divisor that crosses zero only inside its range still passes. No `Roll` reports
 * nothing, as `Result.validate` does.
 */
export function rolledAmountRefusals(resultGroups, Roll, rollData) {
  if (typeof Roll !== 'function') return [];
  return (resultGroups ?? [])
    .flatMap((group) => group?.results ?? [])
    .flatMap(resultFormulas)
    .map(normalizeQuantityFormula)
    .filter((formula) => formula && !totalsFinitely(formula, Roll, rollData))
    .map((formula) => `Result amount "${formula}" cannot be rolled for this character`);
}

/** The unversioned path's refusal of a group whose chooser is the player. */
const playerChooserRefusal = () =>
  localizeWith(
    (key) => globalThis.game?.i18n?.localize?.(key),
    'FABRICATE.App.Crafting.Refusal.PlayerChoiceUnversioned',
    undefined,
    'This recipe awards a reward the player chooses, which only a versioned crafting run can settle. Nothing was consumed.'
  );

/** A group whose chooser is the player is settled by the Journal's `chooseAward`, which only a
 *  versioned run has. */
const playerChooserGroups = (groups) =>
  groups
    .flatMap((group) => group?.results ?? [])
    .filter((result) => isChoiceGroup(result) && result.chooser !== 'rolled');

const playerChooserRefusals = (groups) => playerChooserGroups(groups).map(playerChooserRefusal);

/**
 * Every refusal `groups` raise for `actor` before anything is consumed or awarded: a formula that
 * cannot total (none under progressive), the injected `refuseRewards`, and, where
 * `refusePlayerChoices` marks an unversioned path, a group whose chooser is the player.
 */
export function resultGroupRefusals(groups, options = {}) {
  const { actor, recipe, progressive = false, refuseRewards = null } = options;
  const sets = groups ?? [];
  return [
    ...(progressive ? [] : rolledAmountRefusals(sets, diceEngine(), actorData(actor))),
    ...(refuseRewards?.(sets, { actor, recipe, progressive }) ?? []),
    ...(options.refusePlayerChoices === true ? playerChooserRefusals(sets) : []),
  ];
}

/**
 * A stage's own `resultGroupRefusals` against the world as it is now, as its preparation's refusal,
 * or `null`: a GM change since run start refuses before the stage consumes or awards.
 * An iterative recipe refuses first, unless `refusals.iterativeStart` marks a step start.
 */
export function stageResultRefusal({ actor, recipe, step }, modeService, refusals = {}) {
  const mode = modeService?.getMode?.(recipe);
  const iterative = iterativeCraftRefusal(mode, { start: refusals.iterativeStart === true });
  if (iterative) return { valid: false, message: `Invalid recipe: ${iterative}` };
  const progressive = mode === 'progressive';
  const context = { actor, recipe, progressive, ...refusals };
  const errors = resultGroupRefusals(step?.resultGroups, context);
  return errors.length > 0
    ? { valid: false, message: `Invalid recipe: ${errors.join(', ')}` }
    : null;
}

/**
 * The iterative refusal, then `recipe.validate({ Roll })`, then `resultGroupRefusals` over every result group the recipe and
 * its steps author, against `actor`; `refusals` carries its `refuseRewards`,
 * `refusePlayerChoices` and `iterativeStart`. A progressive award drops every formula (`ResolutionModeService`), so the
 * amount refusals skip it there; `refuseRewards` still refuses any currency, knowledge or group.
 */
export function validateCraft(recipe, actor, modeService, refusals = {}) {
  const modes = modeService ?? globalThis.game?.fabricate?.getResolutionModeService?.();
  const mode = modes?.getMode?.(recipe);
  const iterative = iterativeCraftRefusal(mode, { start: refusals.iterativeStart === true });
  if (iterative) return { valid: false, errors: [iterative] };
  const Roll = diceEngine();
  const flags = modeValidationFlags(mode);
  const { progressive } = flags;
  const validation = recipe.validate?.({ Roll, ...flags }) ?? { valid: true, errors: [] };
  if (!validation.valid) return validation;
  const groups = [
    ...new Set([
      ...(recipe.resultGroups ?? []),
      ...(recipe.steps ?? []).flatMap((step) => step?.resultGroups ?? []),
    ]),
  ];
  const errors = resultGroupRefusals(groups, { actor, recipe, progressive, ...refusals });
  if (progressive && errors.length === 0) return validation;
  const playerChoice =
    refusals.refusePlayerChoices === true && playerChooserGroups(groups).length > 0;
  const code = CRAFT_REFUSAL_CODES.PLAYER_CHOICE_UNVERSIONED;
  return { valid: errors.length === 0, errors, ...(playerChoice && { code }) };
}

/** An unversioned craft's refusal of a failed `validateCraft`, keeping any narrower `code`. */
export const invalidCraftRefusal = (validation) =>
  craftRefusal(
    validation.code || CRAFT_REFUSAL_CODES.INVALID_RECIPE,
    `Invalid recipe: ${validation.errors.join(', ')}`
  );

/** The `quantityFormulaErrors` floor over every result `salvage` authors; no `Roll` reports none. */
export function salvageResultAmountErrors(salvage, Roll) {
  return (salvage?.resultGroups ?? [])
    .flatMap((group) => group?.results ?? [])
    .flatMap((result) =>
      quantityFormulaErrors(normalizeQuantityFormula(result?.quantityFormula), Roll)
    )
    .map((error) => `Salvage result ${error}`);
}

/** The floor's `Roll` for `system`'s salvage: none under progressive, whose award drops formulas. */
const salvageAmountRoll = (system) =>
  resolveSalvageCheck(system).mode === 'progressive' ? null : diceEngine();

/** Throws when an enabled `salvage`, authored under `system`, fails the amount floor; the save is
 *  refused. A disabled one is never salvaged, so it is not floored. */
export function assertSalvageAmounts(salvage, system) {
  if (salvage?.enabled !== true) return;
  const errors = salvageResultAmountErrors(salvage, salvageAmountRoll(system));
  if (errors.length > 0) {
    const code = SALVAGE_AMOUNT_CODES.UNROLLABLE_FOR_SYSTEM;
    throw Object.assign(new Error(`Invalid salvage: ${errors.join(', ')}`), { code });
  }
}

/**
 * `modeService.validateSalvage`, then the amount floor and `rolledAmountRefusals` against `actor`
 * over a non-progressive salvage's results, so a salvage refuses before it consumes anything.
 */
export function validateSalvage({ component, system, actor }, modeService) {
  const modes = modeService ?? globalThis.game?.fabricate?.getResolutionModeService?.();
  const validation = modes?.validateSalvage?.(component, system) ?? { valid: true, errors: [] };
  const Roll = salvageAmountRoll(system);
  if (!validation.valid || !Roll) return validation;
  const floor = salvageResultAmountErrors(component?.salvage, Roll);
  if (floor.length > 0) {
    return { valid: false, errors: floor, code: SALVAGE_AMOUNT_CODES.UNROLLABLE_FOR_SYSTEM };
  }
  const groups = component?.salvage?.resultGroups;
  const errors = rolledAmountRefusals(groups, Roll, actorData(actor));
  const code = SALVAGE_AMOUNT_CODES.UNROLLABLE_FOR_CHARACTER;
  return { valid: errors.length === 0, errors, ...(errors.length > 0 && { code }) };
}

/** A rolled result's award report plus the integer awarded (`0` if empty); never persisted. */
export const rolledAwardRecord = (result, rolled, quantity) => ({
  resultId: result?.id ?? null,
  componentId: result?.componentId ?? result?.systemItemId ?? null,
  formula: rolled.formula,
  total: rolled.total,
  quantity,
});
