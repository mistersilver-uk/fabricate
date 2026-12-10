/**
 * Workpiece Statuses in an Iterative Attempt (`resolution-modes` § Workpiece Statuses and
 * Every-session Effects): the `effects` phase's apply and remove, the `countdown` phase's countdown, the Workpiece Status
 * faults the `preflight` phase refuses on, and the ids an action or every-session effect names. Pure; each phase
 * function writes only the resolver's context it is handed.
 */
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';
import { everySessionEntryFaults } from '../normalize/everySessionEffects.js';
import { iterativeEntryFault, presentNonArray } from '../normalize/iterativeLibrary.js';
import { isIterativeId } from '../normalize/iterativeRecord.js';
import { actionCounterRules } from '../normalize/iterativeRuleLists.js';
import { workpieceStatusFault } from '../normalize/workpieceStatuses.js';

import { analyzeIterativeExpression, evaluateIterativeExpression, sum } from './expression.js';

/** The Workpiece Status ids `rules` test. */
export const statusIdsOf = (rules) =>
  arrayOrEmpty(rules).flatMap((rule) =>
    rule?.source === 'status' ? arrayOrEmpty(rule.statusIds) : []
  );

/** The Workpiece Status ids an expression reads through `@status`, judged under `profile`. */
export const statusReads = (text, profile) =>
  arrayOrEmpty(analyzeIterativeExpression(text, profile).roots.status);

/**
 * Every Workpiece Status an action names: the targets of its status effects, its availability and
 * effect rules, and the `@status` reads of its costs, effect amounts and Status Durations.
 */
export function actionStatusIds(action) {
  const effects = arrayOrEmpty(action?.effects).filter(
    (entry) => iterativeEntryFault('effect', entry) === null
  );
  const isStatus = (entry) => entry.target.kind === 'status';
  return [
    ...effects.filter(isStatus).map((entry) => entry.target.statusId),
    ...statusIdsOf(actionCounterRules(action)),
    ...arrayOrEmpty(action?.costs).flatMap((entry) => statusReads(entry?.amount, 'cost')),
    ...effects.flatMap((entry) =>
      statusReads(entry.amount, isStatus(entry) ? 'duration' : 'effect')
    ),
  ];
}

/** Every Workpiece Status the every-session effects test in rules or read in amounts; takes a step view or `CraftingSystem.iterative`. */
export const everySessionStatusIds = (library) =>
  everySessionEntryFaults(Array.isArray(library?.everySession) ? library.everySession : []).flatMap(
    ({ entry }) => [
      ...statusIdsOf(entry?.when?.rules),
      ...statusReads(entry?.amount, 'everySession'),
    ]
  );

const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;

const rowFault = (row) =>
  !isIterativeId(row?.statusId) ||
  !(row.remaining === null || isPositiveInteger(row.remaining)) ||
  !isPositiveInteger(row.stacks);

/**
 * The `preflight` Workpiece Status fault, as `{ entryId, kind }`: state rows that are not a list or do
 * not parse (`kind: 'state'`), or a Workpiece Status the attempt names that the terms lack or keep
 * as authored (`kind: 'status'`).
 * A library `statuses` that is not a list holds no Workpiece Status.
 * `rules` are every rule list the attempt reads; a Crafting Session adds the every-session ones.
 */
export function statusFault({ state, action, stepTerms }, rules) {
  if (presentNonArray(state?.statuses)) return { entryId: null, kind: 'state' };
  const badRow = arrayOrEmpty(state?.statuses).find(rowFault);
  if (badRow !== undefined) {
    return { entryId: isPlainObject(badRow) ? (badRow.statusId ?? null) : null, kind: 'state' };
  }
  const known = new Set(
    arrayOrEmpty(stepTerms?.statuses)
      .filter((entry) => workpieceStatusFault(entry) === null)
      .map((entry) => entry.id)
  );
  const named = [
    ...actionStatusIds(action),
    ...statusIdsOf(rules),
    ...arrayOrEmpty(state?.statuses).map((row) => row.statusId),
    ...(action?.usesSession ? everySessionStatusIds(stepTerms) : []),
  ];
  const unknown = named.find((id) => !known.has(id));
  return unknown === undefined ? null : { entryId: unknown, kind: 'status' };
}

const maxStacksOf = (stepTerms, statusId) =>
  arrayOrEmpty(stepTerms?.statuses).find((entry) => entry?.id === statusId)?.maxStacks ?? 1;

/** The longer of two Status Durations, `null` (until removed) the longest. */
const longer = (held, added) => (held === null || added === null ? null : Math.max(held, added));

/** A Status Duration: `null` for a blank amount, else the rounded value with its dice. */
function durationOf(entry, { roots, rollData, rollDie }) {
  if (entry.amount === '') return { ok: true, remaining: null, dice: [] };
  const outcome = evaluateIterativeExpression(entry.amount, {
    profile: 'duration',
    roots,
    rollData,
    rollDie,
  });
  return outcome.ok
    ? { ok: true, remaining: Math.round(outcome.value), dice: outcome.dice }
    : outcome;
}

function applyStatus(ctx, statusId, remaining) {
  if (remaining !== null && remaining < 1) return;
  const held = ctx.draft.statuses.get(statusId);
  const next = held
    ? {
        remaining: longer(held.remaining, remaining),
        stacks: Math.min(held.stacks + 1, maxStacksOf(ctx.stepTerms, statusId)),
      }
    : { remaining, stacks: 1 };
  ctx.draft.statuses.set(statusId, next);
  ctx.freshStatusIds.add(statusId);
  ctx.statusChanges.push({ statusId, change: 'applied', ...next });
}

function removeStatus(ctx, statusId) {
  const held = ctx.draft.statuses.get(statusId);
  if (!held) return;
  ctx.draft.statuses.delete(statusId);
  ctx.statusChanges.push({ statusId, change: 'removed', ...held });
}

/**
 * The `effects` phase's status effect: applies (a Status Duration below 1 applies nothing) or removes its
 * Workpiece Status on the draft, recording the duration's dice in `rolls`. Returns the evaluator
 * failure as `{ entryId, reason }`, else `null`.
 */
export function applyStatusEffect(ctx, entry) {
  const { statusId } = entry.target;
  if (entry.op === 'remove') {
    removeStatus(ctx, statusId);
    return null;
  }
  const duration = durationOf(entry, ctx);
  if (!duration.ok) return { entryId: entry.id, reason: duration.reason };
  if (duration.dice.length > 0) {
    ctx.rolls.push({ effectId: entry.id, total: sum(duration.dice.map((term) => term.value)) });
  }
  applyStatus(ctx, statusId, duration.remaining);
  return null;
}

/**
 * The `countdown` phase: on a Crafting Session every timed Workpiece Status not applied in this
 * attempt loses one, ending at 0.
 * Writes `ctx.nextStatuses` and leaves the draft statuses as judged.
 */
export function countDownStatuses(ctx) {
  const next = new Map();
  for (const [statusId, held] of ctx.draft.statuses) {
    const counts =
      ctx.action.usesSession && held.remaining !== null && !ctx.freshStatusIds.has(statusId);
    if (!counts) next.set(statusId, held);
    else if (held.remaining > 1) next.set(statusId, { ...held, remaining: held.remaining - 1 });
    else ctx.statusChanges.push({ statusId, change: 'ended', ...held });
  }
  ctx.nextStatuses = next;
}

/** A Workpiece Status fact map as persisted `IterativeStepState.statuses` rows, in its order. */
export const statusRows = (statuses) =>
  [...statuses].map(([statusId, { remaining, stacks }]) => ({ statusId, remaining, stacks }));
