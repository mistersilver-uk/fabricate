/**
 * The ingredient rows an ingredient-group option references, for walkers that must visit every
 * referenced row (reference remapping, world-scope copy, import reporting) without re-deriving
 * the option's shape. Each helper reads a model and its persisted JSON alike.
 */

import { arrayOrEmpty } from './scalars.js';

/** Whether an option is an All-of Alternative: `allOf` present, whatever its length. */
export const isAllOfOption = (option) => Array.isArray(option?.allOf);

/** The rows an option spends together: an All-of Alternative's parts, else the option itself. */
export const optionParts = (option) => (isAllOfOption(option) ? option.allOf : [option]);

/**
 * Every row an option references, depth first: an All-of Alternative's parts' rows, else the
 * option itself and then each legacy nested `alternatives[]` entry's rows.
 */
export const optionLeaves = (option) =>
  isAllOfOption(option)
    ? option.allOf.flatMap(optionLeaves)
    : [option, ...arrayOrEmpty(option?.alternatives).flatMap(optionLeaves)];

/** Every row a group's options reference, in option order. */
export const groupLeaves = (group) => arrayOrEmpty(group?.options).flatMap(optionLeaves);

/** Every row a group's options spend, in option order, without legacy `alternatives`. */
export const groupParts = (group) => arrayOrEmpty(group?.options).flatMap(optionParts);

/** Whether a missing-group entry's option, or any part of it, spends currency. */
export const entrySpendsCurrency = (entry) =>
  optionParts(entry?.ingredient).some((part) => part?.match?.type === 'currency');
