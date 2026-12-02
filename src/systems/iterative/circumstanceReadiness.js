/**
 * The readiness of the system's Circumstances (`resolution-modes` § Iterative Validation): the
 * library rows `iterativeReadiness.js` raises on entity `circumstance`, raised only while they are
 * on except `iterativeCircumstancesInvalid`, and the codes a step allow-list or a circumstance rule
 * raises on a recipe or an action. Every rule and entry is judged by the normalizers' fault helpers.
 */
import { STEP_ACTION_MODES, stepIdListFault } from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty, isPlainObject, trimString } from '../../utils/scalars.js';
import { circumstanceEntryFault, circumstancesFault } from '../normalize/iterativeCircumstances.js';

import { counterRuleFault } from './counterRule.js';
import { analyzeIterativeExpression } from './expression.js';
import { idsRead, readsUnknownStatus, readsUnknownValue } from './expressionReadiness.js';

export const CIRCUMSTANCE_READINESS_MESSAGES = Object.freeze({
  iterativeCircumstancesInvalid: 'This system’s circumstance settings can’t be read.',
  iterativeCircumstancesEmpty: 'Circumstances are on, but none are set up.',
  iterativeCircumstanceStartMissing: 'No starting circumstance is chosen.',
  iterativeCircumstanceUnnamed: 'A circumstance has no name.',
  iterativeCircumstanceNameRepeated: 'Two circumstances have the same name.',
  iterativeCircumstanceRollInvalid: 'A circumstance roll doesn’t work.',
  iterativeCircumstanceRangeInverted: 'A circumstance’s range starts above where it ends.',
  iterativeCircumstanceRangesOverlap: 'Two circumstances overlap on the circumstance roll.',
  iterativeCircumstanceFollowerMissing:
    'A circumstance is followed by a circumstance that no longer exists.',
  iterativeCircumstanceRollGaps: 'Some circumstance rolls match nothing.',
  iterativeCircumstanceUnreachable: 'A circumstance can never be rolled.',
  iterativeCircumstanceNeverChanges:
    'No circumstance has a range, so the circumstance never changes.',
  iterativeUnknownCircumstance: 'A step or rule names a circumstance that does not exist.',
  iterativeStepNoCircumstance: 'A step allows no circumstance.',
  iterativeCircumstanceRuleWhileOff: 'A rule reads circumstances, which are off.',
});

export const CIRCUMSTANCE_WARNING_CODES = Object.freeze([
  'iterativeCircumstanceRollGaps',
  'iterativeCircumstanceUnreachable',
  'iterativeCircumstanceNeverChanges',
  'iterativeCircumstanceRuleWhileOff',
]);

const UNKNOWN = 'iterativeUnknownCircumstance';
const ROLL_INVALID = 'iterativeCircumstanceRollInvalid';

/** Every id the circumstance list holds, on or off. */
export const circumstanceIdsOf = (library) =>
  new Set(arrayOrEmpty(library?.circumstances?.list).map((entry) => entry?.id));

const row = (record, code) => ({ record, code });
const lo = (range) => range.min ?? -Infinity;
const hi = (range) => range.max ?? Infinity;
const inverted = (range) => isPlainObject(range) && lo(range) > hi(range);
const overlaps = (left, right) => lo(left) <= hi(right) && lo(right) <= hi(left);

/**
 * Whether a roll fails its profile, explodes forever, or reads a Recipe Value, library counter,
 * circumstance or status the `known` sets `{ values, counterIds, circumstanceIds, statusIds }` lack.
 */
function rollBroken(roll, known) {
  const analysis = analyzeIterativeExpression(roll, 'circumstanceRoll');
  return (
    !analysis.ok ||
    analysis.explodeUnbounded ||
    readsUnknownValue(analysis, known.values) ||
    readsUnknownStatus(analysis, known.statusIds) ||
    idsRead(analysis).some((id) => !known.counterIds.has(id)) ||
    analysis.roots.circumstance.some((id) => !known.circumstanceIds.has(id))
  );
}

const EXACT_ROLL = /^(\d*)d(\d+)(?:\s*([+-])\s*(\d+))?$/u;

/** The lowest and highest total of an exact `NdF ± k` roll, `{ low, high }`, else `null`. */
export function exactRollSpan(roll) {
  const match = EXACT_ROLL.exec(trimString(roll));
  if (!match) return null;
  const count = match[1] === '' ? 1 : Number(match[1]);
  const shift = (match[3] === '-' ? -1 : 1) * Number(match[4] ?? 0);
  return { low: count + shift, high: count * Number(match[2]) + shift };
}

/** Whether the integer intervals cover every total from `span.low` to `span.high`. */
function covers(intervals, span) {
  let next = span.low;
  for (const { low, high } of [...intervals].sort((left, right) => left.low - right.low)) {
    if (low > next) return false;
    next = Math.max(next, high + 1);
  }
  return next > span.high;
}

/** `RollGaps` and each `Unreachable` range, judged only for an exact roll that works. */
function coverageRows(roll, ranged, values) {
  const span = rollBroken(roll, values) ? null : exactRollSpan(roll);
  if (!span) return [];
  const reach = ranged.map((entry) => ({
    entry,
    low: Math.max(Math.ceil(lo(entry.range)), span.low),
    high: Math.min(Math.floor(hi(entry.range)), span.high),
  }));
  const reached = reach.filter(({ low, high }) => low <= high);
  return [
    ...(covers(reached, span) ? [] : [row(null, 'iterativeCircumstanceRollGaps')]),
    ...reach
      .filter(({ low, high }) => low > high)
      .map(({ entry }) => row(entry, 'iterativeCircumstanceUnreachable')),
  ];
}

/** An unnamed circumstance, and each later one whose name repeats an earlier one's. */
function nameRows(list) {
  const seen = new Set();
  return list.flatMap((entry) => {
    const name = trimString(entry?.label).toLowerCase();
    if (!name) return [row(entry, 'iterativeCircumstanceUnnamed')];
    const repeated = seen.has(name);
    seen.add(name);
    return repeated ? [row(entry, 'iterativeCircumstanceNameRepeated')] : [];
  });
}

const rolledFollower = (entry) => isPlainObject(entry.next) && entry.next.always === false;

function rangeRows(block, parsed, values) {
  const ranged = parsed.filter((entry) => isPlainObject(entry.range) && !inverted(entry.range));
  const invertedFollow = (entry) => rolledFollower(entry) && inverted(entry.next.range);
  return [
    ...parsed
      .filter((entry) => inverted(entry.range) || invertedFollow(entry))
      .map((entry) => row(entry, 'iterativeCircumstanceRangeInverted')),
    ...ranged
      .filter((entry, at) => ranged.slice(0, at).some((o) => overlaps(o.range, entry.range)))
      .map((entry) => row(entry, 'iterativeCircumstanceRangesOverlap')),
    ...coverageRows(block.roll, ranged, values),
  ];
}

function followerRows(parsed, ids, values) {
  const followed = parsed.filter((entry) => isPlainObject(entry.next));
  return [
    ...followed
      .filter((entry) => !ids.has(entry.next.circumstanceId))
      .map((entry) => row(entry, 'iterativeCircumstanceFollowerMissing')),
    ...followed
      .filter((entry) => rolledFollower(entry) && rollBroken(entry.next.roll, values))
      .map((entry) => row(entry, ROLL_INVALID)),
  ];
}

/** The rows of a readable block that is on and lists at least one circumstance. */
function listedRows(block, list, values) {
  const ids = new Set(list.map((entry) => entry?.id));
  const parsed = list.filter((entry) => circumstanceEntryFault(entry) === null);
  const changes = parsed.some((entry) => entry.range != null || entry.next != null);
  return [
    ...(ids.has(block.startId) ? [] : [row(null, 'iterativeCircumstanceStartMissing')]),
    ...nameRows(list),
    ...(rollBroken(block.roll, values) ? [row(null, ROLL_INVALID)] : []),
    ...rangeRows(block, parsed, values),
    ...followerRows(parsed, ids, values),
    ...(changes ? [] : [row(null, 'iterativeCircumstanceNeverChanges')]),
  ];
}

/**
 * The library rows, `{ record, code, severity? }`, `record` the circumstance or `null` for the
 * block. `iterativeCircumstancesInvalid` is a warning while the block is explicitly off.
 */
export function circumstanceLibraryRows(library) {
  const block = library?.circumstances;
  if (block == null) return [];
  const invalid = (record) => ({
    ...row(record, 'iterativeCircumstancesInvalid'),
    severity: block?.enabled === false ? 'warning' : 'critical',
  });
  if (circumstancesFault(block)) return [invalid(null)];
  const list = arrayOrEmpty(block.list);
  const faulted = list.filter((entry) => circumstanceEntryFault(entry) !== null).map(invalid);
  if (block.enabled !== true) return faulted;
  if (list.length === 0) return [row(null, 'iterativeCircumstancesEmpty')];
  const idsOf = (entries) => new Set(arrayOrEmpty(entries).map((entry) => entry?.id));
  const known = {
    values: idsOf(library.recipeValues),
    counterIds: idsOf(library.counters),
    circumstanceIds: circumstanceIdsOf(library),
    statusIds: idsOf(library.statuses),
  };
  return [...faulted, ...listedRows(block, list, known)];
}

/** The codes `rules` raise: a circumstance one naming none of the list, or read while off. */
export function circumstanceRuleCodes(rules, context) {
  const read = arrayOrEmpty(rules).filter(
    (rule) => rule?.source === 'circumstance' && counterRuleFault(rule) === null
  );
  if (read.length === 0) return [];
  const known = context.libraryCircumstanceIds;
  return [
    ...(read.some((rule) => rule.circumstanceIds.some((id) => !known.has(id))) ? [UNKNOWN] : []),
    ...(context.circumstancesOn ? [] : ['iterativeCircumstanceRuleWhileOff']),
  ];
}

/** A step allow-list's codes: unreadable, naming none of the list, or leaving a later step none. */
function stepListCodes({ stepIndex, iterative }, context) {
  const list = iterative?.circumstances;
  if (list == null) return [];
  const readable =
    isPlainObject(list) &&
    STEP_ACTION_MODES.includes(list.mode) &&
    !stepIdListFault(list.circumstanceIds);
  if (!readable) return ['iterativeInvalidEntry'];
  const ids = arrayOrEmpty(list.circumstanceIds);
  const known = context.libraryCircumstanceIds;
  const leavesNone = list.mode === 'only' && ids.every((id) => !known.has(id));
  return [
    ...(ids.some((id) => !known.has(id)) ? [UNKNOWN] : []),
    ...(context.circumstancesOn && stepIndex > 0 && leavesNone
      ? ['iterativeStepNoCircumstance']
      : []),
  ];
}

/** Every rule a step reads: its success and failure rules and its result groups' routing lines. */
const stepRules = ({ iterative, resultGroups }) => [
  ...arrayOrEmpty(iterative?.success),
  ...arrayOrEmpty(iterative?.failure),
  ...resultGroups.flatMap((group) =>
    arrayOrEmpty(group.producedWhen).flatMap((line) => arrayOrEmpty(line?.rules))
  ),
];

/** The recipe's `{ code, stepIndex }` entries, each step's at `addressOf(view)`. */
export function recipeCircumstanceEntries({ views, addressOf }, context) {
  return views.flatMap((view) =>
    [...stepListCodes(view, context), ...circumstanceRuleCodes(stepRules(view), context)].map(
      (code) => ({ code, stepIndex: addressOf(view) })
    )
  );
}

export { circumstanceRollAnalyses, circumstancesOn } from './circumstanceAdvance.js';
