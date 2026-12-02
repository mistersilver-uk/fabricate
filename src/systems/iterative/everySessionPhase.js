/**
 * Phase 7 of an Iterative Attempt (`resolution-modes` § Workpiece Statuses and Every-session
 * Effects): the system's Every-session Effects, applied in authored order after a Crafting Session
 * that did not end the step, every one reading the same post-effect snapshot; and the
 * every-session fault phase 1 refuses on. Pure; it writes only the resolver's context it is handed.
 */
import { arrayOrEmpty } from '../../utils/scalars.js';
import { everySessionEntryFaults } from '../normalize/everySessionEffects.js';
import { presentNonArray } from '../normalize/iterativeLibrary.js';

import { combineHolds, expressionRoots } from './attemptLibrary.js';
import { counterRuleFault, evaluateCounterRule } from './counterRule.js';
import { evaluateIterativeExpression, sum } from './expression.js';

const entryFault = ({ entry, fault }) =>
  fault ?? arrayOrEmpty(entry.when?.rules).map(counterRuleFault).find(Boolean) ?? null;

/**
 * Phase 1's every-session fault, as `{ entryId, kind: 'everySession', fault? }`: a list that is not
 * a list, or an entry or `when` rule that does not parse. A free action runs none, so it has none.
 */
export function everySessionFault(action, library) {
  if (!action?.usesSession) return null;
  if (presentNonArray(library?.everySession)) return { entryId: null, kind: 'everySession' };
  for (const row of everySessionEntryFaults(library?.everySession)) {
    const fault = entryFault(row);
    if (fault) return { entryId: row.entry?.id ?? null, kind: 'everySession', fault };
  }
  return null;
}

/** A copy of `facts` and the roots read from it, taken once as the phase begins. */
function snapshotOf(library, facts) {
  const snapshot = {
    ...facts,
    counters: new Map(facts.counters),
    statuses: new Map(facts.statuses),
  };
  const roots = expressionRoots(library, {
    counters: snapshot.counters,
    sessionCount: snapshot.sessionCount,
    checkValue: null,
    statuses: snapshot.statuses,
    circumstanceId: snapshot.circumstanceId,
  });
  return { facts: snapshot, roots };
}

function applyRow(draft, { id, target, op }, { value, dice }) {
  const { counterId } = target;
  const held = draft.counters.get(counterId);
  const delta = { add: value, subtract: -value, set: value - held }[op];
  draft.counters.set(counterId, op === 'set' ? value : held + delta);
  const rolled = dice.length > 0 ? sum(dice.map((term) => term.value)) : null;
  return { everySessionId: id, counterId, delta, rolled };
}

/**
 * Applies every every-session effect to `ctx.draft` when the attempt is a Crafting Session that did
 * not end the step, judged against `facts` (the post-clamp draft facts). An entry on a locked or
 * untracked counter is skipped and draws nothing. Each entry that runs appends a row to
 * `ctx.everySession`. Returns the evaluator failure as `{ entryId, reason }`, else `null`.
 */
export function everySessionPhase(ctx, facts) {
  if (ctx.ended !== null || !ctx.action.usesSession) return null;
  const snapshot = snapshotOf(ctx.library, facts);
  const locked = new Set(arrayOrEmpty(ctx.step.lockedCounterIds));
  const tracked = new Set(arrayOrEmpty(ctx.library.instances).map((entry) => entry?.counterId));
  for (const entry of arrayOrEmpty(ctx.library.everySession)) {
    const { counterId } = entry.target;
    if (locked.has(counterId) || !tracked.has(counterId)) continue;
    const rules = arrayOrEmpty(entry.when?.rules);
    const holds = rules.map((rule) => evaluateCounterRule(rule, snapshot.facts));
    if (!combineHolds(entry.when?.combine, holds)) continue;
    const outcome = evaluateIterativeExpression(entry.amount, {
      profile: 'everySession',
      roots: snapshot.roots,
      rollData: ctx.rollData,
      rollDie: ctx.rollDie,
    });
    if (!outcome.ok) return { entryId: entry.id, reason: outcome.reason };
    ctx.everySession.push(applyRow(ctx.draft, entry, outcome));
  }
  return null;
}
