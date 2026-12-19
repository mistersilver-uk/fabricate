/**
 * The ingredient rows an ingredient-group option references, for walkers that must visit every
 * referenced row (reference remapping, world-scope copy, import reporting) without re-deriving
 * the option's shape.
 */

import { arrayOrEmpty } from './scalars.js';

/** The option itself, then each legacy nested `alternatives[]` entry's rows, depth first. */
export const optionLeaves = (option) => [
  option,
  ...arrayOrEmpty(option?.alternatives).flatMap(optionLeaves),
];

/** Every row a group's options reference, in option order. */
export const groupLeaves = (group) => arrayOrEmpty(group?.options).flatMap(optionLeaves);
