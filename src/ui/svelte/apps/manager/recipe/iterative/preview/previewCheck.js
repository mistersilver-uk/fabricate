/**
 * The crafting check a dry run's press decides: the Checks Studio's outcome-preview plan over the
 * terms' routed check, rolled through the shipped runner, which posts nothing, or a chosen tier
 * taken at its band's first value. A press is inspected before any runner call.
 */
import { iterativeCheckSummary } from '../../../../../../../systems/iterative/iterativeAttemptCheck.js';
import { routedOutcomeTierOptions } from '../../../../../../../utils/routedOutcomeKeywords.js';
import { buildCountBands, buildRoutedBands } from '../../../checks/checkBandModel.js';
import {
  buildPreviewCheckArgs,
  buildPreviewRecords,
  runCheckPreview,
} from '../../../checks/checkPreview.js';

import { dryRunRefusal, inspectDryRunAction } from './iterativeDryRun.js';

const NO_NAMES = Object.freeze({ success: '', failure: '', botch: '' });

const rollUnavailable = (detail = {}) => ({ refusal: dryRunRefusal('roll-unavailable', detail) });

/** The plan the terms' check rolls: the recipe's tier record, its picked modifiers, no Tool. */
export function previewCheckPlan({ terms, system, actor = null }) {
  const craftingCheck = terms?.craftingCheck ?? null;
  const routed = craftingCheck?.routed ?? null;
  const records = buildPreviewRecords({ check: routed });
  const record = records.find((entry) => entry.id === terms?.recipe?.checkTierId) ?? records[0];
  return buildPreviewCheckArgs({
    activity: 'crafting',
    mode: 'routed',
    draft: routed,
    system: { ...system, craftingCheck },
    subject: terms?.recipe ?? null,
    actor,
    record,
  });
}

/** Whether the plan has a tier to land on and a roll `runCheckPreview` would make. */
export function previewCheckUsable(plan) {
  if (!plan?.kind || routedOutcomeTierOptions(plan.args).length === 0) return false;
  return plan.evaluation?.product === 'count' || String(plan.formula ?? '').trim() !== '';
}

function tierBands({ evaluation, args, dc }) {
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
  return buildRoutedBands({ evaluation, comparison, anchor: args.dc, type: args.type, outcomes });
}

/** A chosen tier's summary at the first value of its band in value order, or `null` with no band. */
export function chosenCheckSummary(plan, outcomeId) {
  const band = tierBands(plan).find(
    (entry) => entry.id === outcomeId && Number.isFinite(entry.from)
  );
  return band ? { success: band.success === true, outcomeId, value: band.from } : null;
}

/** The tiers Choose mode offers: every routed tier that has a band. */
export function choosablePreviewOutcomes(plan) {
  if (!previewCheckUsable(plan)) return [];
  return routedOutcomeTierOptions(plan.args).filter((tier) => chosenCheckSummary(plan, tier.id));
}

/** Rolls the plan through the outcome-preview runner; the raw result is kept for its evidence. */
export async function rollPreviewCheck(plan) {
  const raw = await runCheckPreview(plan);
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
  if (!previewCheckUsable(plan)) return rollUnavailable();
  if (mode === 'choose') {
    const check = chosenCheckSummary(plan, outcomeId);
    return check ? { check, checkResult: { mode: 'chosen', outcomeId } } : rollUnavailable();
  }
  try {
    return await rollCheck(plan);
  } catch {
    return rollUnavailable();
  }
}
