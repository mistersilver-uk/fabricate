/**
 * The Preview Setup card's reads: the "Check" sentence, what the dry run's crafting check rolls for
 * the chosen character, its pool and threshold for a count check, or that none is set up (with No
 * actor every character value reads as 0, which the sentence says); and the Requirements row.
 */
import {
  evaluateNumericExpression,
  makeRollDataExpressionResolver,
} from '../../../../../../../systems/checkModifierResolver.js';
import { resolveCheckFormulaDisplay } from '../../../../../../../systems/checkRoll.js';
import { displayFormula } from '../../../../../../../utils/craftingCheckExpression.js';

import { dryRunRequirements } from './iterativeDryRun.js';
import { previewCheckUsable } from './previewCheck.js';

const K = Object.freeze({
  off: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckOff',
  rolls: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckRolls',
  poolOver: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckPoolOver',
  poolUnder: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckPoolUnder',
  noActor: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckNoActor',
  none: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.CheckNone',
  requirements: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Requirements',
  requirementsNone: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RequirementsNone',
  treatAsMet: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TreatAsMet',
  treatedAsMet: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TreatedAsMet',
  treatName: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.TreatAsMetName',
});

/** A pool base no actor resolves, read over empty roll data so each character value is 0. */
function noActorDice(base, Roll) {
  const resolved = makeRollDataExpressionResolver(null, Roll)(String(base ?? ''));
  const dice = resolved === null ? null : evaluateNumericExpression(resolved);
  return Number.isFinite(dice) ? Math.max(0, Math.floor(dice)) : base;
}

/** A count check's pool as `{dice}d{die}` and its threshold, resolved for the plan's actor. */
function poolReading(plan, Roll) {
  const policy = plan.target?.ok ? plan.target.policy : null;
  const pool = plan.evaluation?.pool ?? {};
  const dice = policy?.dice ?? noActorDice(pool.base, Roll);
  return {
    pool: `${dice}d${policy?.die ?? pool.die}`,
    threshold: policy?.threshold ?? pool.threshold,
    under: (policy?.direction ?? plan.evaluation?.direction) === 'under',
  };
}

/** The sentence, for `actor` (`null` for No actor) named `name`; `off` reads the check-off one. */
export function previewCheckSentence({
  plan,
  actor,
  name,
  localize,
  off = false,
  Roll = globalThis.Roll,
}) {
  if (off) return localize(K.off);
  if (!previewCheckUsable(plan)) return localize(K.none);
  if (plan.evaluation?.product === 'count') {
    const { pool, threshold, under } = poolReading(plan, Roll);
    if (!actor) return localize(K.noActor, { formula: pool });
    return localize(under ? K.poolUnder : K.poolOver, { name, pool, threshold });
  }
  if (!actor) return localize(K.noActor, { formula: plan.formula });
  const modifier = plan.args?.craftingModifier ?? null;
  const shown = resolveCheckFormulaDisplay(plan.formula, actor, modifier, Roll, plan.evaluation);
  return localize(K.rolls, { name, formula: displayFormula(shown?.display ?? plan.formula) });
}

/**
 * The Requirements row: `none` with no recipe requirement, else one row per requirement with its
 * glyph and, only while unmet, the "Treat as met" toggle. Judged as `dryRunRequirements` judges;
 * `null` with no union given, so the card draws no row.
 */
export function previewRequirements({ dryRun, prerequisites, localize }) {
  if (prerequisites == null) return null;
  const rows = dryRunRequirements(dryRun, prerequisites).map((row) => ({
    ...row,
    icon: row.met ? 'fas fa-circle-check' : 'fas fa-circle-xmark',
    toggle: row.met
      ? null
      : {
          on: row.treated,
          label: localize(row.treated ? K.treatedAsMet : K.treatAsMet),
          name: localize(K.treatName, { name: row.name }),
        },
  }));
  return {
    label: localize(K.requirements),
    none: rows.length === 0 ? localize(K.requirementsNone) : '',
    rows,
  };
}
