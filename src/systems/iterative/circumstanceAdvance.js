/**
 * The Circumstance a Crafting Session is worked in (`resolution-modes` § Iterative Circumstances):
 * the one a step starts in, and the advance after an unended Crafting Session, drawn through the
 * injected die so the same state and script always pick the same circumstance.
 */
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';
import { circumstanceEntryFault, circumstancesFault } from '../normalize/iterativeCircumstances.js';

import { analyzeIterativeExpression, evaluateIterativeExpression } from './expression.js';
import { expressionRefusal } from './preflightAttempt.js';
import { rootsFor } from './stepTerms.js';

/** Rolls of the Circumstance Roll one advance may draw before it keeps the current circumstance. */
export const CIRCUMSTANCE_REROLL_LIMIT = 20;

/** The `expression-invalid` entry id a failing Circumstance Roll names. */
const ROLL_ENTRY_ID = 'circumstanceRoll';

/** Whether the block is readable and explicitly on; absent and off read the same. */
export function circumstancesOn(library) {
  const block = library?.circumstances;
  return isPlainObject(block) && circumstancesFault(block) === null && block.enabled === true;
}

const listOf = (library) => arrayOrEmpty(library?.circumstances?.list).filter(isPlainObject);

/**
 * The analyses of the Circumstance Roll and of each parsed rolled follower's roll while
 * circumstances are on, else none: the roots the advance can read.
 */
export function circumstanceRollAnalyses(library) {
  if (!circumstancesOn(library)) return [];
  const rolled = listOf(library).filter(
    (entry) => circumstanceEntryFault(entry) === null && entry.next?.always === false
  );
  return [library.circumstances.roll, ...rolled.map((entry) => entry.next.roll)].map((roll) =>
    analyzeIterativeExpression(roll, 'circumstanceRoll')
  );
}

/**
 * The ids the step allows, in list order: every listed one under `all`, else the ones it names,
 * plus the start circumstance on the first step.
 */
export function allowedCircumstanceIds(stepTerms) {
  const narrowing = stepTerms?.step?.circumstances;
  const named = new Set(arrayOrEmpty(narrowing?.circumstanceIds));
  const startId = stepTerms?.stepIndex === 0 ? stepTerms.circumstances?.startId : undefined;
  return listOf(stepTerms)
    .map((entry) => entry.id)
    .filter((id) => narrowing?.mode !== 'only' || named.has(id) || id === startId);
}

/**
 * The circumstance a step starts in, never drawing a die: `null` while off or when the step allows
 * none; the start circumstance on the first step; else `previousId` when the step allows it, else
 * the first allowed one.
 */
export function stepStartCircumstanceId(stepTerms, previousId = null) {
  if (!circumstancesOn(stepTerms)) return null;
  const allowed = allowedCircumstanceIds(stepTerms);
  if (stepTerms.stepIndex === 0) {
    return allowed.includes(stepTerms.circumstances.startId)
      ? stepTerms.circumstances.startId
      : null;
  }
  return allowed.includes(previousId) ? previousId : (allowed[0] ?? null);
}

/** A range holds a total inclusively at both ends, a `null` end open; no range holds none. */
const rangeHolds = (range, total) =>
  isPlainObject(range) &&
  (range.min == null || total >= range.min) &&
  (range.max == null || total <= range.max);

/** The circumstance in force, or `null` while off or when none is. */
export function currentCircumstance(stepTerms, circumstanceId) {
  if (!circumstancesOn(stepTerms) || circumstanceId == null) return null;
  return listOf(stepTerms).find((entry) => entry.id === circumstanceId) ?? null;
}

/** The current circumstance's follower when the step allows it: `{ nextId }` or a drawn miss. */
function follow(current, allowed, draw) {
  const next = current.next;
  if (!isPlainObject(next) || !allowed.includes(next.circumstanceId)) return null;
  if (next.always !== false) return { nextId: next.circumstanceId };
  const total = draw('follow', next.roll, current.id);
  return rangeHolds(next.range, total) ? { nextId: next.circumstanceId } : null;
}

/** The Circumstance Roll, drawn until it holds an allowed circumstance, a miss or the limit. */
function rollFor(stepTerms, current, allowed, draw) {
  for (let drawn = 0; drawn < CIRCUMSTANCE_REROLL_LIMIT; drawn += 1) {
    const total = draw('roll', stepTerms.circumstances.roll, ROLL_ENTRY_ID);
    const hit = listOf(stepTerms).find((entry) => rangeHolds(entry.range, total));
    if (!hit) return current.id;
    if (allowed.includes(hit.id)) return hit.id;
  }
  return current.id;
}

/** A refusal thrown out of the draw loop, so the whole attempt refuses with nothing spent. */
class DrawRefusal {
  constructor(refusal) {
    this.refusal = refusal;
  }
}

/**
 * Countdown step: after an unended Crafting Session taken with `advance` on, picks the next
 * circumstance against the post-clamp draft and the counted-down statuses, recording every total in
 * draw order on `ctx.circumstanceRolls` and the pick on `ctx.circumstanceNextId`. Returns a refusal
 * or `null`.
 */
export function advanceCircumstance(ctx) {
  const { stepTerms, draft, before } = ctx;
  const current = currentCircumstance(stepTerms, before.circumstanceId);
  if (!current || !ctx.advance || ctx.ended !== null || !ctx.action.usesSession) return null;
  const roots = rootsFor(stepTerms, {
    counters: draft.counters,
    sessionCount: draft.sessionCount,
    statuses: ctx.nextStatuses,
    circumstanceId: current.id,
  });
  const rolls = [];
  const draw = (kind, roll, entryId) => {
    const options = { profile: 'circumstanceRoll', roots, rollData: ctx.rollData };
    const outcome = evaluateIterativeExpression(roll, { ...options, rollDie: ctx.rollDie });
    if (!outcome.ok) throw new DrawRefusal(expressionRefusal(entryId, outcome.reason));
    rolls.push({ kind, total: outcome.value });
    return outcome.value;
  };
  const allowed = allowedCircumstanceIds(stepTerms);
  try {
    const followed = follow(current, allowed, draw);
    ctx.circumstanceNextId = followed?.nextId ?? rollFor(stepTerms, current, allowed, draw);
  } catch (error) {
    if (error instanceof DrawRefusal) return error.refusal;
    throw error;
  }
  ctx.circumstanceRolls = rolls;
  return null;
}

/**
 * The attempt's `{ circumstanceId, circumstance }`: the circumstance in force after it, and its
 * entry record, `null` while off or none is in force. `checkBonus` is the bonus the check applied.
 */
export function circumstanceRecord(ctx) {
  const current = currentCircumstance(ctx.stepTerms, ctx.before.circumstanceId);
  const nextId = ctx.circumstanceNextId;
  if (!current) return { circumstanceId: ctx.before.circumstanceId, circumstance: null };
  return {
    circumstanceId: nextId ?? current.id,
    circumstance: {
      id: current.id,
      checkBonus: ctx.check?.circumstanceBonus ?? 0,
      rolls: ctx.circumstanceRolls,
      nextId,
    },
  };
}
