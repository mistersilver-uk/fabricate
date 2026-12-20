/**
 * What the Validation tab reports about an All-of Alternative on either side: fewer than two parts
 * or a part with nothing chosen blocks enabling, and a part listed twice or an option of more than
 * four parts is advice. Each issue addresses the option's own box and names the option, numbered
 * from 1, beside its owner: an ingredient requirement by `name`, else `requirement`, its position,
 * and `setName` in a step of several sets; a result set by `name`, else `set`, and `group`, its
 * choice group's position, in a set of several. A repeated part is named as `part`, and a repeated
 * taught recipe carries `copy`, the label it is worded by, since it has no amount to combine.
 */

import { normalizeMatch } from '../../../../../models/match/matchTypes.js';
import {
  allOfIncomplete,
  partSignature,
  resultAllOfIncomplete,
  resultPartNamed,
} from '../../../../../utils/allOfParts.js';
import { isAllOfOption } from '../../../../../utils/ingredientOptionLeaves.js';
import { trimString as trimmed } from '../../../../../utils/scalars.js';

import { setDisplayName } from './setDrafts.js';

/** The most parts a player reads comfortably as one row of tiles. */
const MOST_PARTS = 4;

/** The issues this module raises, in the order a requirement reports them. */
export const ALL_OF_ISSUES = Object.freeze([
  'allOfTooFew',
  'allOfPartEmpty',
  'allOfPartRepeated',
  'allOfTooLong',
]);

const BLOCKS = { severity: 'critical', blocks: 'enable' };
const ADVISES = { severity: 'warning' };
const SEVERITY = Object.freeze({
  allOfTooFew: BLOCKS,
  allOfPartEmpty: BLOCKS,
  allOfPartRepeated: ADVISES,
  allOfTooLong: ADVISES,
  resultAllOfTooFew: BLOCKS,
  resultAllOfPartEmpty: BLOCKS,
  resultAllOfPartRepeated: ADVISES,
  resultAllOfTooLong: ADVISES,
});

const asArray = (value) => (Array.isArray(value) ? value : []);
/** What a part spends, so one currency unit at two amounts is still one subject listed twice. */
const subjectOf = (signature) =>
  signature.startsWith('currency:') ? signature.slice(0, signature.lastIndexOf(':')) : signature;

const namesOf = (entries) =>
  new Map(asArray(entries).map((entry) => [entry?.id, trimmed(entry?.name ?? entry?.label)]));

/** An ingredient part's subject and name: its tags joined, its component's name, else its id. */
function ingredientSubject(part, names) {
  const signature = partSignature(part);
  if (!signature) return null;
  const match = normalizeMatch(part ?? {});
  if (match.type === 'tags') return [subjectOf(signature), match.tags.join(', ')];
  if (match.type === 'currency') return [subjectOf(signature), trimmed(match.unit)];
  const id = trimmed(match.componentId ?? match.essenceId);
  return [subjectOf(signature), names.components.get(id) || id];
}

/** A result row's subject and name: a taught recipe's, a currency unit, else a component's. */
function resultSubject(part, names) {
  if (!resultPartNamed(part)) return null;
  if (part.kind === 'knowledge') {
    return [`knowledge:${part.recipeId}`, names.recipes.get(part.recipeId) || part.recipeId];
  }
  if (part.kind === 'currency') return [`currency:${part.unit}`, part.unit];
  return [
    `component:${part.componentId}`,
    names.components.get(part.componentId) || part.componentId,
  ];
}

const SIDES = Object.freeze({
  ingredient: { prefix: 'allOf', incomplete: allOfIncomplete, subject: ingredientSubject },
  result: { prefix: 'resultAllOf', incomplete: resultAllOfIncomplete, subject: resultSubject },
});

/**
 * The issues one All-of raises on `side`, blocking first: fewer than two parts, else a part naming
 * nothing; then the first part listed twice, and more than four parts. Each is `[id, params]`, plus
 * the issue's `copy` field for a repeated taught recipe.
 */
function allOfProblems(parts, side, names) {
  const { prefix, incomplete, subject } = SIDES[side];
  const found = [];
  if (incomplete(parts)) found.push([`${prefix}${parts.length < 2 ? 'TooFew' : 'PartEmpty'}`, {}]);
  const seen = new Set();
  for (const part of parts) {
    const [key, shown] = subject(part, names) ?? [];
    if (key && seen.has(key)) {
      const taught = key.startsWith('knowledge:') ? { copy: `${prefix}KnowledgeRepeated` } : {};
      found.push([`${prefix}PartRepeated`, { part: shown }, taught]);
      break;
    }
    if (key) seen.add(key);
  }
  if (parts.length > MOST_PARTS) found.push([`${prefix}TooLong`, {}]);
  return found;
}

/** A result choice group's All-of option box, numbered from 1, or '' for an id-less group. */
export function resultAllOfTarget(group, index) {
  const id = trimmed(group?.id);
  return id ? `result-choice-${id}-option-${index + 1}` : '';
}

/** The issues a result-side All-of raises, blocking first, as the ingredient side's are. */
export const RESULT_ALL_OF_ISSUES = Object.freeze([
  'resultAllOfTooFew',
  'resultAllOfPartEmpty',
  'resultAllOfPartRepeated',
  'resultAllOfTooLong',
]);

/**
 * The issues each All-of in one result set's choice `groups` raises, by `allOfProblems`. Each names
 * its result set by `name`, else as `set`, its position from 1, and, in a set of several groups,
 * its group as `group`, from 1; addresses the option's own box and carries `step`, the caller's
 * step fields. `names` holds the system's `{ id, name }` `components` and `recipes`.
 */
export function resultAllOfIssues(groups, set, setIndex, step = {}, names = {}) {
  const name = trimmed(set?.name);
  const owner = name ? { name } : { set: setIndex + 1 };
  const listed = asArray(groups);
  const named = { components: namesOf(names.components), recipes: namesOf(names.recipes) };
  return listed.flatMap((group, groupIndex) =>
    asArray(group?.alternatives).flatMap((alternative, index) => {
      if (!Array.isArray(alternative?.allOf)) return [];
      const focusTarget = resultAllOfTarget(group, index);
      const place = listed.length > 1 ? { group: groupIndex + 1 } : {};
      return allOfProblems(alternative.allOf, 'result', named).map(([id, extra, copy]) => ({
        id,
        ...copy,
        ...SEVERITY[id],
        target: 'results',
        params: { option: index + 1, ...owner, ...place, ...extra },
        ...(focusTarget && { focusTarget }),
        ...step,
      }));
    })
  );
}

/** Each All-of option of an ingredient set, with its group, its place and its requirement's owner. */
const allOfOptionsIn = (set) =>
  asArray(set?.ingredientGroups).flatMap((group, groupIndex) => {
    const name = trimmed(group?.name);
    const owner = name ? { name } : { requirement: groupIndex + 1 };
    return asArray(group?.options).flatMap((option, index) =>
      isAllOfOption(option) ? [{ group, index, owner, parts: option.allOf }] : []
    );
  });

/**
 * The All-of readiness of every step's ingredient sets. `tag(step, group, index)` is the caller's
 * address and step spread for the option at `index`, so each issue lands on its own box.
 *
 * @param {Array<{ ingredientSets: object[] }>} steps the recipe's execution steps
 * @param {(step: object, group: object, index: number) => object} tag the issue's address fields
 * @param {Array<{ id: string, name?: string }>} components the system's components, for names
 * @returns {{ issues: object[], checks: object[] }} the issues, and the check when any All-of exists
 */
export function collectAllOfReadiness(steps, tag, components = []) {
  const names = { components: namesOf(components) };
  const issues = [];
  let holdsAllOf = false;
  for (const step of steps) {
    const sets = asArray(step?.ingredientSets);
    for (const [setIndex, set] of sets.entries()) {
      const where = sets.length > 1 ? { setName: setDisplayName(set, setIndex) } : {};
      for (const { group, index, owner, parts } of allOfOptionsIn(set)) {
        holdsAllOf = true;
        for (const [id, extra] of allOfProblems(parts, 'ingredient', names)) {
          issues.push({
            id,
            ...SEVERITY[id],
            target: 'ingredients',
            params: { option: index + 1, ...owner, ...extra },
            ...where,
            ...tag(step, group, index),
          });
        }
      }
    }
  }
  const checks = holdsAllOf ? [{ id: 'allOfOptionsValid', satisfied: issues.length === 0 }] : [];
  return { issues, checks };
}

/** An option's place within its choice group, filled from the issue's `option` and `group`. */
export const OPTION_IN_CHOICE = Object.freeze([
  'FABRICATE.Admin.Manager.Recipe.Validation.OptionInChoice',
  '{option} in reward choice {group}',
]);

/**
 * Each issue's Validation-tab key and fallback, named by its owner's name, then by its place: an
 * ingredient requirement's position, or a result set's.
 */
export const ALL_OF_ISSUE_LABELS = Object.freeze({
  allOfTooFew: [
    'IssueAllOfTooFew',
    '{name}, option {option}, needs two or more requirements.',
    'IssueAllOfTooFewAt',
    'Requirement {requirement}, option {option}, needs two or more requirements.',
  ],
  allOfPartEmpty: [
    'IssueAllOfPartEmpty',
    '{name}, option {option}, needs something chosen for every row.',
    'IssueAllOfPartEmptyAt',
    'Requirement {requirement}, option {option}, needs something chosen for every row.',
  ],
  allOfPartRepeated: [
    'IssueAllOfPartRepeated',
    '{name}, option {option}, lists {part} twice, so combine them into one row with the total amount.',
    'IssueAllOfPartRepeatedAt',
    'Requirement {requirement}, option {option}, lists {part} twice, so combine them into one row with the total amount.',
  ],
  allOfTooLong: [
    'IssueAllOfTooLong',
    '{name}, option {option}, is long for players, who see one tile per requirement, so consider splitting it.',
    'IssueAllOfTooLongAt',
    'Requirement {requirement}, option {option}, is long for players, who see one tile per requirement, so consider splitting it.',
  ],
  resultAllOfTooFew: [
    'IssueResultAllOfTooFew',
    '{name}, option {option}, needs two or more results.',
    'IssueResultAllOfTooFewAt',
    'Result set {set}, option {option}, needs two or more results.',
  ],
  resultAllOfPartEmpty: [
    'IssueResultAllOfPartEmpty',
    '{name}, option {option}, needs something chosen for every row.',
    'IssueResultAllOfPartEmptyAt',
    'Result set {set}, option {option}, needs something chosen for every row.',
  ],
  resultAllOfPartRepeated: [
    'IssueResultAllOfPartRepeated',
    '{name}, option {option}, lists {part} twice, so combine them into one row with the total amount.',
    'IssueResultAllOfPartRepeatedAt',
    'Result set {set}, option {option}, lists {part} twice, so combine them into one row with the total amount.',
  ],
  resultAllOfKnowledgeRepeated: [
    'IssueResultAllOfKnowledgeRepeated',
    '{name}, option {option}, teaches {part} twice, so remove one row.',
    'IssueResultAllOfKnowledgeRepeatedAt',
    'Result set {set}, option {option}, teaches {part} twice, so remove one row.',
  ],
  resultAllOfTooLong: [
    'IssueResultAllOfTooLong',
    '{name}, option {option}, is long for players, who see one tile per reward, so consider splitting it.',
    'IssueResultAllOfTooLongAt',
    'Result set {set}, option {option}, is long for players, who see one tile per reward, so consider splitting it.',
  ],
});
