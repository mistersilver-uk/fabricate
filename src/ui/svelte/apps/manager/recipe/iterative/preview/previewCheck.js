/**
 * The crafting check a dry run's press decides: the Checks Studio's outcome-preview plan over the
 * terms' routed check, rolled through the shipped runner, which posts nothing, or a chosen tier
 * taken at its band's value. A press is inspected before any runner call.
 */
import { deriveCheckRoll } from '../../../../../../../systems/checkRoll.js';
import { routedOutcomeOrder } from '../../../../../../../systems/checkRouting.js';
import { resolveActionDifficulty } from '../../../../../../../systems/iterative/actionDifficulty.js';
import {
  iterativeCheckOff,
  landedCheckSummary,
} from '../../../../../../../systems/iterative/checkLanding.js';
import { circumstanceCheckContributions } from '../../../../../../../systems/iterative/circumstanceCheckBonus.js';
import { iterativeCheckSummary } from '../../../../../../../systems/iterative/iterativeAttemptCheck.js';
import {
  ACTION_DIFFICULTY_TIER_ID,
  tiersWithCustomPick,
} from '../../../../../../../systems/runTerms.js';
import { routedOutcomeTierOptions } from '../../../../../../../utils/routedOutcomeKeywords.js';
import { buildCountBands, buildRoutedBands } from '../../../checks/checkBandModel.js';
import {
  buildPreviewCheckArgs,
  buildPreviewRecords,
  previewRolls,
  runCheckPreview,
} from '../../../checks/checkPreview.js';

import { dryRunRefusal, inspectDryRunAction } from './iterativeDryRun.js';

const NO_NAMES = Object.freeze({ success: '', failure: '', botch: '' });

const rollUnavailable = (detail = {}) => ({ refusal: dryRunRefusal('roll-unavailable', detail) });

/** The record `action` rolls against, resolved as the run resolves it; a custom pick joins the tiers. */
function difficultyRecord(routed, { recipe, action }) {
  const resolved = resolveActionDifficulty({ routed, recipe, action });
  const { custom } = resolved;
  const tiers = custom ? tiersWithCustomPick(routed?.tiers, custom, action?.label ?? '') : null;
  const check = tiers ? { ...routed, tiers } : routed;
  const records = buildPreviewRecords({ check });
  const id = tiers ? ACTION_DIFFICULTY_TIER_ID : resolved.tierId;
  return records.find((entry) => entry.id === id) ?? records[0];
}

/**
 * The plan the terms' check rolls for the pressed `action` (none: the recipe's Check tier): its
 * resolved difficulty record, its picked modifiers, no Tool, and the bonus of the circumstance
 * `circumstanceId`, which it also carries as `circumstanceContribution`.
 */
export function previewCheckPlan({
  terms,
  system,
  actor = null,
  action = null,
  circumstanceId = null,
}) {
  const craftingCheck = terms?.craftingCheck ?? null;
  const routed = craftingCheck?.routed ?? null;
  const record = difficultyRecord(routed, { recipe: terms?.recipe ?? null, action });
  const [circumstanceTerm = null] = circumstanceCheckContributions(
    { circumstances: terms?.iterative?.circumstances ?? null },
    { circumstanceId }
  );
  const plan = buildPreviewCheckArgs({
    activity: 'crafting',
    mode: 'routed',
    draft: routed,
    system: { ...system, craftingCheck },
    subject: terms?.recipe ?? null,
    actor,
    record,
    circumstanceTerm,
  });
  return circumstanceTerm ? { ...plan, circumstanceContribution: circumstanceTerm } : plan;
}

/** The circumstance bonus the plan's roll applies, 0 with none. */
const planCircumstanceBonus = (plan) => plan?.circumstanceContribution?.value ?? 0;

/** Whether the plan has a tier to land on and a roll `runCheckPreview` would make. */
export function previewCheckUsable(plan) {
  return previewRolls(plan) && routedOutcomeTierOptions(plan.args).length > 0;
}

/** The target shift the roll settles its picked modifiers to, so a band holds what a roll routes. */
const settledTargetDelta = ({ formula, actor, args, evaluation }) =>
  deriveCheckRoll(formula, actor, args.craftingModifier ?? null, undefined, evaluation).placement
    .targetDelta;

function tierBands(plan) {
  const { evaluation, args, dc } = plan;
  const outcomes = args.type === 'fixed' ? args.fixedOutcomes : args.relativeOutcomes;
  if (evaluation.product === 'count') {
    return buildCountBands({
      evaluation,
      required: dc,
      type: args.type,
      outcomes,
      names: NO_NAMES,
    });
  }
  const comparison = args.thresholdMode;
  return buildRoutedBands({
    evaluation,
    comparison,
    anchor: args.dc,
    targetDelta: settledTargetDelta(plan),
    type: args.type,
    outcomes,
  });
}

/** A band's first value, or its last when it is open-ended below, so a tier reads a total a roll can make. */
const bandValue = (band) => (band.low === null ? band.to : band.from);

/**
 * A chosen tier's summary at its band's value (`bandValue`), or `null` with no band. A chosen
 * tier stands at that value, so it applies no circumstance bonus.
 */
export function chosenCheckSummary(plan, outcomeId) {
  const band = tierBands(plan).find(
    (entry) => entry.id === outcomeId && Number.isFinite(bandValue(entry))
  );
  if (!band) return null;
  return {
    success: band.success === true,
    outcomeId,
    value: bandValue(band),
    circumstanceBonus: 0,
  };
}

/**
 * The tiers Choose mode offers: every routed tier that has a band, and a band under each of the
 * `others` (the plans of the actions that press it), so any press of a tier offered can take it.
 */
export function choosablePreviewOutcomes(plan, others = []) {
  if (!previewCheckUsable(plan)) return [];
  return routedOutcomeTierOptions(plan.args).filter(
    (tier) =>
      chosenCheckSummary(plan, tier.id) &&
      others.every((other) => chosenCheckSummary(other, tier.id))
  );
}

/** The best tier Choose mode offers: last in the check's worst-first ranking; `null` with none. */
export function bestPreviewOutcome(plan, others = []) {
  const choosable = new Set(choosablePreviewOutcomes(plan, others).map((tier) => tier.id));
  const ranked =
    plan.evaluation?.product === 'count'
      ? tierBands(plan).map((band) => band.id)
      : routedOutcomeOrder({ ...plan.args, evaluation: plan.evaluation });
  return ranked.findLast((id) => choosable.has(id)) ?? null;
}

/**
 * What the plan's roll is measured against, as `{ kind, ... }` facts the result card words: a
 * count's `required`, else the final `target`, with a character value's `attr`, base `value` and
 * `adjustment` (`add` or `multiply`) and the comparison.
 */
export function previewAgainst(plan) {
  const { evaluation, target, dc } = plan;
  if (evaluation?.product === 'count') return { kind: 'count', required: dc };
  const resolved = target?.ok ? target.target : dc;
  const against = {
    kind: evaluation?.direction === 'under' ? 'under' : 'over',
    target: resolved,
    comparison: plan.args?.thresholdMode === 'exceed' ? 'exceed' : 'meet',
  };
  const [base, shift] = target?.ok ? (target.terms ?? []) : [];
  if (evaluation?.target?.source !== 'attribute' || !base) return against;
  const attr = evaluation.target.expression;
  const kind = evaluation.target.adjustmentKind === 'multiply' ? 'multiply' : 'add';
  return {
    ...against,
    attr,
    value: base.value,
    adjustment: shift ? { kind, value: shift.value } : null,
  };
}

/** Rolls the plan through the outcome-preview runner; the raw result is kept for its evidence. */
export async function rollPreviewCheck(plan, { run = runCheckPreview } = {}) {
  const raw = await run(plan);
  if (!raw || raw.misconfigured === true || raw.cancelled === true) {
    return rollUnavailable({ message: raw?.message ?? null });
  }
  const check = iterativeCheckSummary(raw);
  if (!Number.isFinite(check.value)) return rollUnavailable();
  return { check, checkResult: { mode: 'rolled', raw } };
}

/**
 * Decides the check of a press of `actionId`: `{ check, checkResult }` for `takeDryRunAction`, or
 * `{ refusal }`. A refused inspection, and an action with no check, never reach `rollCheck`.
 */
export async function decideDryRunCheck(
  dryRun,
  actionId,
  { mode = 'roll', outcomeId = null, plan, rollCheck = rollPreviewCheck }
) {
  const inspected = inspectDryRunAction(dryRun, actionId);
  if (inspected.refusal) return inspected;
  if (inspected.action.check !== 'roll') return { check: null, checkResult: null };
  if (iterativeCheckOff(inspected.library.check)) {
    const check = landedCheckSummary(inspected.library.check, dryRun.terms.craftingCheck?.routed);
    return check ? { check, checkResult: { mode: 'landed' } } : rollUnavailable();
  }
  if (!previewCheckUsable(plan)) return rollUnavailable();
  if (mode === 'choose') {
    const check = chosenCheckSummary(plan, outcomeId);
    return check ? { check, checkResult: { mode: 'chosen', outcomeId } } : rollUnavailable();
  }
  try {
    const rolled = await rollCheck(plan);
    const { checkResult } = rolled;
    if (!checkResult) return rolled;
    return {
      ...rolled,
      check: { ...rolled.check, circumstanceBonus: planCircumstanceBonus(plan) },
      checkResult: { ...checkResult, against: previewAgainst(plan) },
    };
  } catch {
    return rollUnavailable();
  }
}
