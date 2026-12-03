/**
 * Action Adjustments (`resolution-modes` § Action Adjustments), the GM's "Modifiers": system rules
 * that change the cost, increase or reduction a matching action makes to a counter while their
 * rules hold against the attempt's starting state. Pure; an amount no adjustment matches passes
 * through unchanged.
 */
import { arrayOrEmpty } from '../../utils/scalars.js';
import { actionAdjustmentFault, fromMatchesAction } from '../normalize/iterativeAdjustments.js';

import { combineHolds } from './attemptLibrary.js';
import { counterRuleFault, evaluateCounterRule } from './counterRule.js';
import { analyzeIterativeExpression, evaluateIterativeExpression } from './expression.js';

const OPS = Object.freeze({
  add: (value, amount) => value + amount,
  subtract: (value, amount) => value - amount,
  multiply: (value, amount) => value * amount,
});

/** The adjustment kind an effect's `op` makes: `add` an increase, `subtract` a reduction, `set` none. */
export const effectAdjustmentKind = (op) =>
  ({ add: 'increase', subtract: 'reduction' })[op] ?? null;

/**
 * Phase 1's fault for a library adjustment kept as authored or with a While rule that does not
 * parse, as `{ entryId, kind }`, else `null`.
 */
export function adjustmentFault(library) {
  const bad = arrayOrEmpty(library?.actionAdjustments).find(
    (entry) =>
      actionAdjustmentFault(entry) !== null ||
      arrayOrEmpty(entry?.when?.rules).some((rule) => counterRuleFault(rule) !== null)
  );
  return bad === undefined ? null : { entryId: bad?.id ?? null, kind: 'actionAdjustment' };
}

function matches(adjustment, { kind, counterId }, { action, before }) {
  const { when } = adjustment;
  return (
    adjustment.target === kind &&
    (adjustment.counterId == null || adjustment.counterId === counterId) &&
    fromMatchesAction(adjustment.from, action) &&
    combineHolds(
      when?.combine,
      arrayOrEmpty(when?.rules).map((rule) => evaluateCounterRule(rule, before))
    )
  );
}

/** Whether an increase or reduction amount reads `@check` on an attempt whose check has no value. */
const readsAbsentCheck = (adjustment, profile, check) =>
  profile !== 'cost' &&
  (check == null || check.landed === true) &&
  Boolean(analyzeIterativeExpression(adjustment.amount, profile).roots.check);

/**
 * `amount` after every matching adjustment: adds and subtracts in authored order, then multiplies,
 * floored at 0 once one applied. A cost reads the `cost` profile, an effect `actionAdjustment`.
 * `ctx` holds the attempt's `action`, `library`, `before` facts, `roots`, `rollData` and `check`.
 * @returns {{ ok: true, value: number, adjustmentIds: string[] }
 *   | { ok: false, entryId: string, reason: string }}
 */
export function adjustAmount(ctx, { kind, counterId }, amount) {
  const profile = kind === 'cost' ? 'cost' : 'actionAdjustment';
  const applying = arrayOrEmpty(ctx.library?.actionAdjustments).filter(
    (adjustment) =>
      matches(adjustment, { kind, counterId }, ctx) &&
      !readsAbsentCheck(adjustment, profile, ctx.check)
  );
  const ordered = [
    ...applying.filter((adjustment) => adjustment.op !== 'multiply'),
    ...applying.filter((adjustment) => adjustment.op === 'multiply'),
  ];
  let value = amount;
  for (const adjustment of ordered) {
    const outcome = evaluateIterativeExpression(adjustment.amount, {
      profile,
      roots: ctx.roots,
      rollData: ctx.rollData,
    });
    if (!outcome.ok) return { ok: false, entryId: adjustment.id, reason: outcome.reason };
    value = OPS[adjustment.op](value, outcome.value);
  }
  return {
    ok: true,
    value: ordered.length > 0 ? Math.max(0, value) : value,
    adjustmentIds: ordered.map((adjustment) => adjustment.id),
  };
}

/** `rows` with one `{ kind, entryId, adjustmentIds }` evidence row when any adjustment applied. */
export function recordAdjustments(rows, kind, entryId, adjustmentIds) {
  if (adjustmentIds.length > 0) rows.push({ kind, entryId, adjustmentIds });
  return rows;
}
