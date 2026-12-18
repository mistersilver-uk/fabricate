/**
 * What the Validation tab reports about an ingredient-side All-of Alternative: a part with nothing
 * chosen blocks enabling, and a part listed twice or an option of more than four parts is advice.
 * Each issue addresses its requirement's card and names the option, numbered from 1, and the
 * requirement, by its name or its position in its set. The check is emitted only for a recipe
 * that holds an All-of, so a recipe without one draws no row for it.
 */

import { getMatchHandler, normalizeMatch } from '../../../../../models/match/matchTypes.js';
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
/** A part's signature, read through the model's own match normalisation, so a bare `componentId` counts. */
const signatureOf = (part) => {
  const match = normalizeMatch(part ?? {});
  return getMatchHandler(match).signature(match);
};
/** What a part spends, so one currency unit at two amounts is still one subject listed twice. */
const subjectOf = (signature) =>
  signature.startsWith('currency:') ? signature.slice(0, signature.lastIndexOf(':')) : signature;

/** The issue ids one All-of raises, in `ALL_OF_ISSUES` order. */
function allOfProblems(parts) {
  const signatures = parts.map(signatureOf);
  const named = signatures.filter(Boolean).map(subjectOf);
  const found = new Set();
  if (signatures.some((signature) => !signature)) found.add('allOfPartEmpty');
  if (new Set(named).size !== named.length) found.add('allOfPartRepeated');
  if (parts.length > MOST_PARTS) found.add('allOfTooLong');
  return ALL_OF_ISSUES.filter((id) => found.has(id));
}

/**
 * The All-of readiness of every step's ingredient sets. `tag(step, group)` is the caller's
 * address and step spread, so each issue lands where the recipe's other ingredient issues do.
 *
 * @param {Array<{ ingredientSets: object[] }>} steps the recipe's execution steps
 * @param {(step: object, group: object) => object} tag the issue's address and step fields
 * @returns {{ issues: object[], checks: object[] }} the issues, and the check when any All-of exists
 */
export function collectAllOfReadiness(steps, tag) {
  const issues = [];
  let holdsAllOf = false;
  for (const step of steps) {
    for (const set of asArray(step?.ingredientSets)) {
      for (const [groupIndex, group] of asArray(set?.ingredientGroups).entries()) {
        const name = trimmed(group?.name) || String(groupIndex + 1);
        for (const [index, option] of asArray(group?.options).entries()) {
          if (!isAllOfOption(option)) continue;
          holdsAllOf = true;
          for (const id of allOfProblems(option.allOf)) {
            issues.push({
              id,
              ...SEVERITY[id],
              target: 'ingredients',
              params: { option: index + 1, name },
              ...tag(step, group),
            });
          }
        }
      }
    }
  }
  const checks = holdsAllOf ? [{ id: 'allOfOptionsValid', satisfied: issues.length === 0 }] : [];
  return { issues, checks };
}
