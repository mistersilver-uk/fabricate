/**
 * The expression-validity readiness checks (`resolution-modes` § Iterative Validation), and the
 * `{ code, counterId?, actionId? }` entry builders the iterative readiness producers share. The
 * library check returns codes and the recipe check returns entries; `iterativeReadiness.js` turns
 * both into issues. Every amount and
 * start formula is judged by the analysis the resolver's evaluator shares, so readiness and
 * resolution never disagree on what parses.
 */
import { arrayOrEmpty } from '../../utils/scalars.js';
import { everySessionEntryFaults } from '../normalize/everySessionEffects.js';
import { iterativeEntryFault } from '../normalize/iterativeLibrary.js';

import { effectiveBounds, namesCheckFact } from './attemptLibrary.js';
import { counterRuleFault } from './counterRule.js';
import { analyzeIterativeExpression } from './expression.js';

/** `{ code }` for each of `codes`, the entry of a fault that names no counter or action. */
export const bareEntries = (codes) => codes.map((code) => ({ code }));

/**
 * `{ code, [key]: id }` for a readable id, else `{ code }`; `key` is `'counterId'` or `'actionId'`.
 * The id names the first offender of its code; an entry whose offender has no readable id carries none.
 */
export function addressedEntry(code, key, id) {
  return typeof id === 'string' && id !== '' ? { code, [key]: id } : { code };
}

/** One entry of `code`, addressed to the first of `ids` absent from `known`, or none when all are known. */
export function unknownEntries(code, key, ids, known) {
  const absent = ids.filter((id) => !known.has(id));
  return absent.length === 0 ? [] : [addressedEntry(code, key, absent[0])];
}

/** The entries `rules` raise against the ids they may name, each addressed to the id it names. */
export function ruleEntries(rules, { counterIds, actionIds, statusIds }) {
  return arrayOrEmpty(rules).flatMap((rule) => {
    if (counterRuleFault(rule)) return bareEntries(['iterativeInvalidRule']);
    if (rule.source === 'status') {
      return rule.statusIds.some((id) => !statusIds.has(id))
        ? bareEntries(['iterativeUnknownStatus'])
        : [];
    }
    if (rule.source === 'counter' && !counterIds.has(rule.counterId)) {
      return [addressedEntry('iterativeUnknownCounter', 'counterId', rule.counterId)];
    }
    return rule.source === 'previousAction'
      ? unknownEntries(
          'iterativeUnknownAction',
          'actionId',
          arrayOrEmpty(rule.actionIds),
          actionIds
        )
      : [];
  });
}

/** The reserved-root counter ids an analysis read, whichever root named them. */
export const idsRead = ({ roots }) => [
  ...roots.counter,
  ...roots.min,
  ...roots.max,
  ...roots.target,
];

/** Whether an analysis reads a Recipe Value absent from `recipeValueIds`. */
export const readsUnknownValue = (analysis, recipeValueIds = new Set()) =>
  analysis.roots.recipe.some((id) => !recipeValueIds.has(id));

/** Whether an analysis reads, through `@status`, a status absent from `statusIds`. */
export const readsUnknownStatus = (analysis, statusIds = new Set()) =>
  analysis.roots.status.some((id) => !statusIds.has(id));
/**
 * The codes `analyses` raise by their `@circumstance` reads: `iterativeUnknownCircumstance` for an
 * id the list lacks, and `iterativeCircumstanceRuleWhileOff` for any read while circumstances are off.
 */
export function circumstanceRootCodes(analyses, { libraryCircumstanceIds, circumstancesOn }) {
  const read = analyses.flatMap((analysis) => arrayOrEmpty(analysis.roots.circumstance));
  if (read.length === 0) return [];
  const known = libraryCircumstanceIds ?? new Set();
  return [
    ...(read.some((id) => !known.has(id)) ? ['iterativeUnknownCircumstance'] : []),
    ...(circumstancesOn ? [] : ['iterativeCircumstanceRuleWhileOff']),
  ];
}

/** A status effect's amount is a Status Duration, and a blank one lasts until removed. */
const isStatusEffect = (entry) => entry.target.kind === 'status';
export const analyzedEffect = (entry) => !isStatusEffect(entry) || entry.amount !== '';
export const effectAnalysis = (entry) =>
  analyzeIterativeExpression(entry.amount, isStatusEffect(entry) ? 'duration' : 'effect');

/** An action's cost and effect amounts that parse as entries, each with the profile it is judged under. */
function amountsOf(action) {
  const parsed = (kind, entries) =>
    arrayOrEmpty(entries).filter((entry) => iterativeEntryFault(kind, entry) === null);
  return [
    ...parsed('cost', action?.costs).map((entry) =>
      analyzeIterativeExpression(entry.amount, 'cost')
    ),
    ...parsed('effect', action?.effects).filter(analyzedEffect).map(effectAnalysis),
  ];
}

function readsCheckWithoutOne(action) {
  if (action?.check !== 'none') return false;
  return arrayOrEmpty(action.effects)
    .filter((entry) => iterativeEntryFault('effect', entry) === null)
    .some(
      (entry) =>
        namesCheckFact(entry.when) || (analyzedEffect(entry) && effectAnalysis(entry).roots.check)
    );
}

/** The amount analyses of the every-session entries that parse and whose target `known` holds. */
const everySessionAnalyses = (library, known) =>
  everySessionEntryFaults(Array.isArray(library?.everySession) ? library.everySession : [])
    .filter(({ entry, fault }) => fault === null && known.has(entry.target.counterId))
    .map(({ entry }) => analyzeIterativeExpression(entry.amount, 'everySession'));

/**
 * The library codes one parsed every-session entry's amount raises: a fault under the
 * `everySession` profile, an explosion that cannot stop, a root naming no library counter, Recipe
 * Value or status, and its circumstance reads.
 */
export function everySessionExpressionCodes(entry, context) {
  const { libraryCounterIds, recipeValueIds, libraryStatusIds } = context;
  const analysis = analyzeIterativeExpression(entry.amount, 'everySession');
  return [
    ...(analysis.ok ? [] : ['iterativeInvalidExpression']),
    ...(analysis.explodeUnbounded ? ['iterativeExplodeUnbounded'] : []),
    ...(idsRead(analysis).some((id) => !libraryCounterIds.has(id))
      ? ['iterativeUnknownCounter']
      : []),
    ...(readsUnknownValue(analysis, recipeValueIds) ? ['iterativeUnknownRecipeValue'] : []),
    ...(readsUnknownStatus(analysis, libraryStatusIds) ? ['iterativeUnknownStatus'] : []),
    ...circumstanceRootCodes([analysis], context),
  ];
}

/**
 * The library codes one action's expressions raise: an amount that fails its profile, an
 * explosion that cannot stop, a reserved root naming no library counter, Recipe Value or status,
 * a check fact read where the action rolls no check, and its circumstance reads.
 */
export function libraryExpressionCodes(action, context) {
  const { libraryCounterIds, recipeValueIds, libraryStatusIds } = context;
  const analyses = amountsOf(action);
  return [
    ...(analyses.some((analysis) => !analysis.ok) ? ['iterativeInvalidExpression'] : []),
    ...(analyses.some((analysis) => analysis.explodeUnbounded)
      ? ['iterativeExplodeUnbounded']
      : []),
    ...(analyses.some((analysis) => idsRead(analysis).some((id) => !libraryCounterIds.has(id)))
      ? ['iterativeUnknownCounter']
      : []),
    ...(analyses.some((analysis) => readsUnknownValue(analysis, recipeValueIds))
      ? ['iterativeUnknownRecipeValue']
      : []),
    ...(analyses.some((analysis) => readsUnknownStatus(analysis, libraryStatusIds))
      ? ['iterativeUnknownStatus']
      : []),
    ...(readsCheckWithoutOne(action) ? ['iterativeCheckFactWithoutCheck'] : []),
    ...circumstanceRootCodes(analyses, context),
  ];
}

/** The first root id `analysis` reads whose bound or target the Counter Instances leave unset. */
function firstUnsetRoot(analysis, { instances, library }) {
  const known = new Map(instances.map((instance) => [instance?.counterId, instance]));
  const bounds = { counters: library.counters, instances };
  const unsetBound = (side) => (id) => known.has(id) && effectiveBounds(id, bounds)[side] === null;
  const unsetTarget = (id) => known.has(id) && !Number.isFinite(known.get(id).target);
  return [
    ...analysis.roots.min.filter(unsetBound('min')),
    ...analysis.roots.max.filter(unsetBound('max')),
    ...analysis.roots.target.filter(unsetTarget),
  ][0];
}

const startFormulasOf = (instances) =>
  instances.filter((instance) => instance?.startFormula).map((instance) => instance.startFormula);

/**
 * The recipe entries its expressions raise: a start formula that fails its profile, cannot stop
 * exploding or reads no Recipe Value of `recipeValueIds`, a reserved root naming no Counter
 * Instance, and a bound or target left unset. The last two carry the first offending root as
 * `counterId`. `actions` are the library actions the recipe's steps allow; `formulas` are the
 * start-profile texts judged, the instances' start formulas unless given. Every-session amounts are
 * read too when the recipe tracks their target, and `rollAnalyses` are judged for their roots.
 */
export function recipeExpressionCodes({
  library,
  instances,
  actions,
  formulas = startFormulasOf(instances),
  recipeValueIds,
  rollAnalyses = [],
}) {
  const starts = formulas.map((formula) => analyzeIterativeExpression(formula, 'start'));
  const known = new Set(instances.map((instance) => instance?.counterId));
  const analyses = [
    ...starts,
    ...arrayOrEmpty(actions).flatMap(amountsOf),
    ...everySessionAnalyses(library, known),
    ...rollAnalyses,
  ];
  const unset = analyses.map((analysis) => firstUnsetRoot(analysis, { instances, library }));
  const unsetId = unset.find((id) => id !== undefined);
  return [
    ...bareEntries([
      ...(starts.some((analysis) => !analysis.ok) ? ['iterativeInvalidExpression'] : []),
      ...(starts.some((analysis) => analysis.explodeUnbounded)
        ? ['iterativeExplodeUnbounded']
        : []),
      ...(starts.some((analysis) => readsUnknownValue(analysis, recipeValueIds))
        ? ['iterativeUnknownRecipeValue']
        : []),
    ]),
    ...unknownEntries('iterativeUnknownCounter', 'counterId', analyses.flatMap(idsRead), known),
    ...(unsetId === undefined
      ? []
      : [addressedEntry('iterativeExpressionBoundUnset', 'counterId', unsetId)]),
  ];
}
