/**
 * The result-side choice group's authoring edits, as pure functions over the editor's
 * draft: convert, add and remove an alternative, an All-of Alternative's convert, rows and ungroup,
 * and the four header settings, each writing only what the group's cell reads (`data-models`
 * § Result); and the problems the Validation tab reports, read through the predicates the save
 * refuses on (`choiceGroupShape.js`).
 */
import {
  GROUP_AWARD_STRATEGIES,
  GROUP_CHOOSERS,
  alternativeLeaves,
  countProblem,
  knownSetting,
  ladderProblems,
} from '../../../utils/choiceGroupShape.js';
import { diceEngine, quantityFormulaErrors } from '../../../utils/rollFormulaRollability.js';

import { emptyResult } from './pickerRowKinds.js';

/** The fixed N's floor: up to one is any one of. */
export const MIN_AWARD_COUNT = 2;

export const chooserOf = (group) => (group?.chooser === 'rolled' ? 'rolled' : 'playerChooses');
export const strategyOf = (group) => (group?.awardStrategy === 'upTo' ? 'upTo' : 'anyOne');

/** `entry` without the selecting range only a rolled group's member reads. */
function withoutRange(entry) {
  const { selectionRange: _range, ...rest } = entry;
  return rest;
}

const blank = (text) => typeof text !== 'string' || text.trim() === '';

/**
 * A flat result converted in place: it keeps its id as the group and its pick becomes the first
 * alternative, beside an empty row of `kind`; the group opens on any one of, the player choosing.
 */
export function convertToGroup(entry, kind, firstId, addedId) {
  return {
    id: entry.id,
    alternatives: [{ ...withoutRange(entry), id: firstId }, emptyResult(kind, addedId)],
  };
}

/** `group` with an empty alternative of `kind` appended. */
export function withAlternative(group, kind, id) {
  return { ...group, alternatives: [...group.alternatives, emptyResult(kind, id)] };
}

/** `group` without its `index`th alternative, an All-of counting as one; one left is that
 *  alternative again without the group's settings or its range, a lone All-of as its rows' list so
 *  none reaches the set's root, and none left is `null`. */
export function withoutAlternative(group, index) {
  const rest = group.alternatives.filter((_, i) => i !== index);
  if (rest.length === 0) return null;
  if (rest.length > 1) return { ...group, alternatives: rest };
  const rows = alternativeLeaves(rest[0]).map(withoutRange);
  return rows.length === 1 ? rows[0] : rows;
}

/** `group` with its `index`th alternative replaced by `next`, a list of one or more. */
const replacing = (group, index, next) => ({
  ...group,
  alternatives: group.alternatives.flatMap((alternative, i) =>
    i === index ? next : [alternative]
  ),
});

const withRows = (group, index, rows) =>
  replacing(group, index, [{ ...group.alternatives[index], allOf: rows }]);

/**
 * The `index`th alternative converted in place into an All-of Alternative `allOfId` of that row,
 * keeping its id, and an empty row of `kind` with `rowId`; a range the row held moves to the All-of.
 */
export function convertToAllOf(group, index, kind, allOfId, rowId) {
  const row = group.alternatives[index];
  const range = row.selectionRange ? { selectionRange: row.selectionRange } : {};
  const allOf = [withoutRange(row), emptyResult(kind, rowId)];
  return replacing(group, index, [{ id: allOfId, allOf, ...range }]);
}

/** `group` with an empty row of `kind` appended to the All-of at `index`. */
export const withAllOfRow = (group, index, kind, id) =>
  withRows(group, index, [...group.alternatives[index].allOf, emptyResult(kind, id)]);

/** `group` with the All-of at `index` holding `row` at `rowIndex`. */
export const withAllOfRowAt = (group, index, rowIndex, row) =>
  withRows(
    group,
    index,
    group.alternatives[index].allOf.map((held, i) => (i === rowIndex ? row : held))
  );

/** `group` without the All-of at `index`'s row at `rowIndex`; one left stands in its place, taking
 *  the All-of's range, and none left keeps the All-of, empty, as the ingredient side does. */
export function withoutAllOfRow(group, index, rowIndex) {
  const { allOf, selectionRange } = group.alternatives[index];
  const rows = allOf.filter((_, i) => i !== rowIndex);
  if (rows.length !== 1) return withRows(group, index, rows);
  return replacing(group, index, [selectionRange ? { ...rows[0], selectionRange } : rows[0]]);
}

/** The All-of at `index` split into its rows where it stood, its range given to none of them. */
export const ungroup = (group, index) =>
  replacing(group, index, group.alternatives[index].allOf.map(withoutRange));

/**
 * Rolled writes the chooser alone. Under the player the expression, the ranges and repeats stay in
 * the draft, hidden, so switching back restores them; `Result` saves none of them there.
 */
export function withChooser(group, chooser) {
  if (chooser === 'rolled') return { ...group, chooser: 'rolled' };
  const { chooser: _c, ...rest } = group;
  return rest;
}

/** Up to N opens on a fixed N of two; any one of drops N and repeats; the current one is `group`. */
export function withStrategy(group, strategy) {
  if ((group?.awardStrategy ?? 'anyOne') === strategy) return group;
  const {
    awardStrategy: _a,
    awardCount: _n,
    awardCountFormula: _f,
    withReplacement: _w,
    ...rest
  } = group;
  return strategy === 'upTo'
    ? { ...rest, awardStrategy: 'upTo', awardCount: MIN_AWARD_COUNT }
    : rest;
}

/**
 * `group` with the amount slot's patch written as its N: a typed expression replaces the fixed N,
 * and Fixed, or a cleared expression, restores it; a fixed N is held at two or more.
 */
export function withCount(group, patch) {
  const { awardCount, awardCountFormula: _f, ...rest } = group;
  // Fixed is `undefined`; a blank roll is kept while Rolled, so it blocks Save rather than turn
  // into a fixed count.
  if (Object.hasOwn(patch, 'quantityFormula')) {
    return typeof patch.quantityFormula === 'string'
      ? { ...rest, awardCountFormula: patch.quantityFormula }
      : { ...rest, awardCount: awardCount ?? MIN_AWARD_COUNT };
  }
  const typed = Math.round(Number(patch.quantity));
  return { ...rest, awardCount: Math.max(MIN_AWARD_COUNT, Number.isFinite(typed) ? typed : 0) };
}

/** Repeats are written only while allowed; unique is their absence. */
export function withRepeats(group, allowed) {
  const { withReplacement: _w, ...rest } = group;
  return allowed ? { ...rest, withReplacement: true } : rest;
}

/** The selection expression as typed, or no key when it is blank. */
export function withSelection(group, formula) {
  const { selectionFormula: _s, ...rest } = group;
  return blank(formula) ? rest : { ...rest, selectionFormula: formula };
}

/** `next`, a member's own row edit, keeping `member`'s range, which a retype rebuilds without. */
export function keepingRange(member, next) {
  if (!member?.selectionRange || next?.selectionRange) return next;
  return { ...next, selectionRange: member.selectionRange };
}

/** `member` with its range as typed; a range with neither end is no range. */
export function withRange(member, range) {
  const ends = { from: range?.from ?? null, to: range?.to ?? null };
  if (ends.from === null && ends.to === null) return withoutRange(member);
  return { ...member, selectionRange: ends };
}

/** Whether `formula` fails the save's rollability floor, the dice engine being Foundry's own. */
const unrollable = (formula) => quantityFormulaErrors(formula.trim(), diceEngine()).length > 0;

/**
 * What blocks a group from saving, as codes, by the predicates `Result.validate` reads: `tooFew`
 * alternatives, an unknown chooser or strategy as `settings`, a rolled group's `selection` missing
 * or unrollable and its `ranges` (`ladderProblems`), and an up-to group's `count`, a Rolled count
 * left without a roll included, which `countProblem` reads as `missing`.
 */
export function groupProblems(group) {
  const alternatives = Array.isArray(group?.alternatives) ? group.alternatives : [];
  const problems = alternatives.length < 2 ? ['tooFew'] : [];
  const known =
    knownSetting(group?.chooser, GROUP_CHOOSERS) &&
    knownSetting(group?.awardStrategy, GROUP_AWARD_STRATEGIES);
  if (!known) problems.push('settings');
  if (group?.chooser === 'rolled') {
    const selection = group.selectionFormula;
    if (blank(selection) || unrollable(selection)) problems.push('selection');
    if (ladderProblems(alternatives).length > 0) problems.push('ranges');
  }
  const count = group?.awardCountFormula;
  const uncounted = countProblem(group) || (!blank(count) && unrollable(count));
  if (group?.awardStrategy === 'upTo' && uncounted) problems.push('count');
  return problems;
}
