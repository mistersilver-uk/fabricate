/**
 * What the Validation tab reports about an ingredient-side All-of Alternative: a part with nothing
 * chosen, or fewer than two parts, blocks enabling, and a part listed twice or an option of more
 * than four parts is advice. Each issue addresses the option's own box and names the option,
 * numbered from 1, beside its requirement: `name` when the requirement has one, else
 * `requirement`, its position in its set. A repeated part is named as `part`. The check is
 * emitted only for a recipe that holds an All-of, so a recipe without one draws no row for it.
 * A result-side All-of raises `resultAllOfPartEmpty` by the rule its box's caption reads, under
 * its result set's own check.
 */

import { normalizeMatch } from '../../../../../models/match/matchTypes.js';
import {
  allOfIncomplete,
  partSignature,
  resultAllOfIncomplete,
} from '../../../../../utils/allOfParts.js';
import { isAllOfOption } from '../../../../../utils/ingredientOptionLeaves.js';
import { trimString as trimmed } from '../../../../../utils/scalars.js';

/** The most parts a player reads comfortably as one row of tiles. */
const MOST_PARTS = 4;

/** The issues this module raises, in the order a requirement reports them. */
export const ALL_OF_ISSUES = Object.freeze(['allOfPartEmpty', 'allOfPartRepeated', 'allOfTooLong']);

const SEVERITY = Object.freeze({
  allOfPartEmpty: { severity: 'critical', blocks: 'enable' },
  allOfPartRepeated: { severity: 'warning' },
  allOfTooLong: { severity: 'warning' },
});

const asArray = (value) => (Array.isArray(value) ? value : []);
/** What a part spends, so one currency unit at two amounts is still one subject listed twice. */
const subjectOf = (signature) =>
  signature.startsWith('currency:') ? signature.slice(0, signature.lastIndexOf(':')) : signature;

/** A part's name: its tags joined, its component's name, else its subject id. */
function partName(part, componentNames) {
  const match = normalizeMatch(part ?? {});
  if (match.type === 'tags') return match.tags.join(', ');
  if (match.type === 'currency') return trimmed(match.unit);
  const id = trimmed(match.componentId ?? match.essenceId);
  return componentNames.get(id) || id;
}

/** The issues one All-of raises, in `ALL_OF_ISSUES` order, each with its own params. */
function allOfProblems(parts, componentNames) {
  const found = new Map();
  if (allOfIncomplete(parts)) found.set('allOfPartEmpty', {});
  const seen = new Set();
  for (const part of parts) {
    const signature = partSignature(part);
    if (!signature) continue;
    const subject = subjectOf(signature);
    if (seen.has(subject) && !found.has('allOfPartRepeated')) {
      found.set('allOfPartRepeated', { part: partName(part, componentNames) });
    }
    seen.add(subject);
  }
  if (parts.length > MOST_PARTS) found.set('allOfTooLong', {});
  return ALL_OF_ISSUES.filter((id) => found.has(id)).map((id) => [id, found.get(id)]);
}

/** A result choice group's All-of option box, numbered from 1, or '' for an id-less group. */
export function resultAllOfTarget(group, index) {
  const id = trimmed(group?.id);
  return id ? `result-choice-${id}-option-${index + 1}` : '';
}

/** The issues a result-side All-of raises: fewer than two rows, else a row naming nothing. */
export const RESULT_ALL_OF_ISSUES = Object.freeze(['resultAllOfPartEmpty', 'resultAllOfTooFew']);

/** The one blocking issue an incomplete result All-of raises, or `null` for a complete one. */
function resultAllOfProblem(parts) {
  if (!resultAllOfIncomplete(parts)) return null;
  return parts.length < 2 ? 'resultAllOfTooFew' : 'resultAllOfPartEmpty';
}

/**
 * The blocking issue each incomplete All-of in one result set's choice `groups` raises: fewer than
 * two rows, else a row naming nothing. Each names its result set by `name`, else as `set`, its
 * position from 1, addresses the option's own box and carries `step`, the caller's step fields.
 *
 * @param {object[]} groups the set's result choice groups
 * @param {{ name?: string }} set the result set holding them
 * @param {number} setIndex the set's place in its step, from 0
 * @param {object} step the step fields every issue carries
 * @returns {object[]} one issue per incomplete All-of, in group and option order
 */
export function resultAllOfIssues(groups, set, setIndex, step = {}) {
  const name = trimmed(set?.name);
  const owner = name ? { name } : { set: setIndex + 1 };
  return asArray(groups).flatMap((group) =>
    asArray(group?.alternatives).flatMap((alternative, index) => {
      const id = Array.isArray(alternative?.allOf) ? resultAllOfProblem(alternative.allOf) : null;
      if (!id) return [];
      const focusTarget = resultAllOfTarget(group, index);
      return [
        {
          id,
          ...SEVERITY.allOfPartEmpty,
          target: 'results',
          params: { option: index + 1, ...owner },
          ...(focusTarget && { focusTarget }),
          ...step,
        },
      ];
    })
  );
}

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
  const componentNames = new Map(
    asArray(components).map((entry) => [entry?.id, trimmed(entry?.name)])
  );
  const issues = [];
  let holdsAllOf = false;
  for (const step of steps) {
    for (const set of asArray(step?.ingredientSets)) {
      for (const [groupIndex, group] of asArray(set?.ingredientGroups).entries()) {
        const name = trimmed(group?.name);
        const owner = name ? { name } : { requirement: groupIndex + 1 };
        for (const [index, option] of asArray(group?.options).entries()) {
          if (!isAllOfOption(option)) continue;
          holdsAllOf = true;
          for (const [id, extra] of allOfProblems(option.allOf, componentNames)) {
            issues.push({
              id,
              ...SEVERITY[id],
              target: 'ingredients',
              params: { option: index + 1, ...owner, ...extra },
              ...tag(step, group, index),
            });
          }
        }
      }
    }
  }
  const checks = holdsAllOf ? [{ id: 'allOfOptionsValid', satisfied: issues.length === 0 }] : [];
  return { issues, checks };
}
