/**
 * The ingredient side's All-of Alternative edits, as pure functions over a choice group: convert a
 * member, append, replace and remove a part, ungroup, and remove an option. An All-of holds two or
 * more parts, so removing down to one leaves that part as a plain option, and a group left holding
 * only an All-of is handed back as its parts' list, each a requirement of the set.
 */
import { isAllOfOption } from '../../../utils/ingredientOptionLeaves.js';

import { emptyIngredientOption } from './pickerRowKinds.js';

/** A part carries no legacy `alternatives` and no Starting Counter Rules of its own. */
const asPart = ({ startingCounterRules: _rules, alternatives: _legacy, ...part }) => part;

const optionsOf = (group) => (Array.isArray(group?.options) ? group.options : []);

/** `group` with its `index`th option replaced by `next`, a list of zero or more options. */
const replacing = (group, index, next) => ({
  ...group,
  options: optionsOf(group).flatMap((option, i) => (i === index ? next : [option])),
});

const withParts = (group, index, parts) =>
  replacing(group, index, [{ ...optionsOf(group)[index], allOf: parts }]);

/** `group` with its `index`th option converted in place into an All-of of it and an empty part. */
export function convertToAllOf(group, index, kind) {
  const option = optionsOf(group)[index];
  return replacing(group, index, [{ allOf: [asPart(option), emptyIngredientOption(kind)] }]);
}

/** `group` with an empty part of `kind` appended to the All-of at `index`. */
export const withPart = (group, index, kind) =>
  withParts(group, index, [...optionsOf(group)[index].allOf, emptyIngredientOption(kind)]);

/** `group` with the All-of at `index` holding `part` at `partIndex`. */
export const withPartAt = (group, index, partIndex, part) =>
  withParts(
    group,
    index,
    optionsOf(group)[index].allOf.map((held, i) => (i === partIndex ? part : held))
  );

/** `group` without the part at `partIndex` of the All-of at `index`; one left stands alone. */
export function withoutPart(group, index, partIndex) {
  const parts = optionsOf(group)[index].allOf.filter((_, i) => i !== partIndex);
  return parts.length === 1 ? replacing(group, index, parts) : withParts(group, index, parts);
}

/** The All-of at `index` split into its parts where it stood; a lone one is its parts' list. */
export function ungrouped(group, index) {
  const options = optionsOf(group);
  return options.length === 1 ? options[0].allOf : replacing(group, index, options[index].allOf);
}

/** `group` without its `index`th option: none left is `null`, and a lone All-of its parts' list. */
export function withoutOption(group, index) {
  const rest = optionsOf(group).filter((_, i) => i !== index);
  if (rest.length === 0) return null;
  if (rest.length === 1 && isAllOfOption(rest[0])) return rest[0].allOf;
  return { ...group, options: rest };
}
