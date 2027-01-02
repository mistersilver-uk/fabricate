/**
 * What a result row's caller decides for every result set: the catalogue the row names from, the
 * amount error the save path's own floor (`quantityFormulaErrors`) would raise, and the results a
 * set holds once one is added. Recipe results, gathering task results and salvage share them; only
 * a recipe's result set offers kinds beyond `component` (`recipeResultKinds`).
 */
import { rollMissing, rollMissingText } from '../../../utils/blankRoll.js';
import {
  diceEngine,
  maximisedTotal,
  normalizeQuantityFormula,
  quantityFormulaErrors,
} from '../../../utils/rollFormulaRollability.js';
import { currencyUnitIcon, currencyUnitLabel } from '../../presenters/recipeCurrency.js';

import { KIND_META, shownAmount } from './pickerRowKinds.js';

/**
 * `PickerRow`'s `catalogue` for a result: components alone, an art-less one drawn as a glyph. With
 * `tagged`, records of `{ id, tags }`, each component carries its tags, which its search also reads.
 */
export const componentCatalogue = (componentOptions, tagged = null) => {
  const tagsOf = new Map((tagged || []).map((record) => [record?.id, record?.tags]));
  return {
    component: (componentOptions || []).map((option) => ({
      id: option.id,
      label: option.name,
      img: option.img,
      icon: 'fas fa-cube',
      ...(Array.isArray(tagsOf.get(option.id)) && { tags: tagsOf.get(option.id) }),
    })),
  };
};

/**
 * What a recipe's result rows offer and name: `component` always, `currency` while
 * the system takes part in currency and the world has units, and `knowledge` while learned
 * knowledge is observable. `readonlyKinds` draws an authored row of either kind inert while its
 * kind is not offered for that reason: currency off, or learning not observable.
 */
export function recipeResultKinds({
  componentOptions = [],
  currencyUnits = [],
  currencyEnabled = false,
  recipeOptions = [],
  knowledgeObservable = false,
} = {}) {
  const units = Array.isArray(currencyUnits) ? currencyUnits : [];
  return {
    kinds: [
      'component',
      ...(currencyEnabled && units.length > 0 ? ['currency'] : []),
      ...(knowledgeObservable ? ['knowledge'] : []),
    ],
    readonlyKinds: [
      ...(currencyEnabled ? [] : ['currency']),
      ...(knowledgeObservable ? [] : ['knowledge']),
    ],
    catalogue: {
      ...componentCatalogue(componentOptions),
      currency: units.map((unit) => ({
        id: unit.id,
        label: currencyUnitLabel(units, unit.id),
        icon: currencyUnitIcon(units, unit.id),
        unit: unit.abbreviation || '',
      })),
      knowledge: (recipeOptions || []).map((recipe) => ({
        id: recipe.id,
        label: recipe.name,
        img: recipe.img,
        icon: KIND_META.knowledge.icon,
      })),
    },
  };
}

/** Which floor a roll expression fails, `unrollable` or `neverPositive`, or `null` for none. */
export function formulaFloorProblem(quantityFormula) {
  const formula = normalizeQuantityFormula(quantityFormula);
  if (quantityFormulaErrors(formula, diceEngine()).length === 0) return null;
  return maximisedTotal(formula) === null ? 'unrollable' : 'neverPositive';
}

/**
 * `PickerRow`'s `invalid` for an All-of part: `resultAmountInvalid`'s, its name field's when
 * `empty`, and `ariaDescribedBy`, the id of the caption that says why.
 */
export const resultPartInvalid = (result, text, empty, ariaDescribedBy = '') => ({
  ...resultAmountInvalid(result, text),
  name: empty,
  ariaDescribedBy,
});

/**
 * `PickerRow`'s `invalid` for `result`: a Rolled amount left without a roll, its amount's floor
 * error in `text`'s words, a fixed currency amount that is not whole, which every craft would
 * refuse, else none.
 */
export function resultAmountInvalid(result, text) {
  if (rollMissing(result?.quantityFormula)) return { amount: rollMissingText(text) };
  const formula = normalizeQuantityFormula(result?.quantityFormula);
  if (result?.kind === 'currency' && !formula && !Number.isInteger(shownAmount(result.quantity))) {
    return {
      amount: text(
        'FABRICATE.Admin.Manager.Recipe.AmountNotWhole',
        'A currency amount must be a whole number.'
      ),
    };
  }
  const problem = formulaFloorProblem(formula);
  if (!problem) return {};
  return {
    amount:
      problem === 'unrollable'
        ? text(
            'FABRICATE.Admin.Manager.Recipe.AmountUnrollable',
            'This expression cannot be rolled.'
          )
        : text(
            'FABRICATE.Admin.Manager.Recipe.AmountNeverPositive',
            'This expression can never award a positive amount.'
          ),
  };
}

/**
 * A keyed `{#each}` key per record: its id on that id's first occurrence, `id#n` for a later
 * duplicate with `n` counting up from its index past every id and key in the set, and the index for
 * a missing id, so a repeated id cannot throw `each_key_duplicate`.
 */
export function uniqueRowKeys(records) {
  const list = Array.isArray(records) ? records : [];
  const ids = new Set(list.map((record) => (record?.id ? String(record.id) : '')));
  const used = new Set();
  const taken = (key) => used.has(key) || ids.has(key);
  return list.map((record, index) => {
    if (!record?.id) return index;
    const id = String(record.id);
    let key = id;
    for (let n = index; used.has(key); n += 1) {
      if (!taken(`${id}#${n}`)) key = `${id}#${n}`;
    }
    used.add(key);
    return key;
  });
}

/**
 * `results` with `componentId` added: the fixed row already producing it gains one, and otherwise,
 * a rolled row included because a bump would not change its roll, a row of one is appended.
 * Gathering task results and salvage add this way; a recipe's result set adds an empty row.
 */
export function withAddedResult(results, componentId, id) {
  const index = results.findIndex(
    (result) =>
      result?.componentId === componentId && !normalizeQuantityFormula(result?.quantityFormula)
  );
  if (index === -1) return [...results, { id, componentId, quantity: 1 }];
  return results.map((result, i) =>
    i === index ? { ...result, quantity: Math.min(9999, shownAmount(result.quantity) + 1) } : result
  );
}

const RANGE_PROBLEMS = {
  fraction: [
    'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.RangeFraction',
    'Its range must run between whole numbers.',
  ],
  inverted: [
    'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.RangeInverted',
    'Its lowest roll is above its highest.',
  ],
};

/** The sentence for one rolled-range problem, `nameAt(index)` naming the member an overlap meets; `''` for none. */
export function rangeProblemText(problem, text, nameAt) {
  const [key, fallback] = RANGE_PROBLEMS[problem?.code] ?? [];
  if (key) return text(key, fallback);
  if (problem?.code !== 'overlap') return '';
  return text(
    'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.RangeOverlap',
    'Its range overlaps the range of {name}.',
    { name: nameAt(problem.with) }
  );
}
