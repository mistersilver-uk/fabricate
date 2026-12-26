/**
 * Detached copies of a system's check config, one per staged Checks Studio draft. Each clone
 * fills the defaults the editors render, so a draft and its baseline built from the same source
 * compare equal.
 */
import { normalizeD100Rule } from '../../../../../systems/gatheringD100Rule.js';
import { normalizeCheckAdvantage } from '../../../../../systems/normalize/checkAdvantage.js';
import { normalizeCheckEvaluation } from '../../../../../systems/normalize/checkEvaluation.js';
import { withCheckName } from '../../../../../systems/normalize/checkName.js';
import { normalizePreviewSandbox } from '../../../../../systems/progressiveCheckSandbox.js';

// The unified trigger block, carried on every check draft so authoring it persists.
export function cloneCheckBreakage(checkBreakage) {
  const source = checkBreakage && typeof checkBreakage === 'object' ? checkBreakage : {};
  return {
    triggers: Array.isArray(source.triggers)
      ? source.triggers.map((trigger) => ({
          id: trigger?.id,
          condition:
            trigger?.condition && typeof trigger.condition === 'object'
              ? { ...trigger.condition }
              : null,
          outcome: ['success', 'failure', 'none'].includes(trigger?.outcome)
            ? trigger.outcome
            : 'none',
          breakTools: trigger?.breakTools === true,
          // Copied, not normalized: the draft holds what the GM authored and
          // `_normalizeTierStep` clamps it on save.
          tierStep:
            trigger?.tierStep && typeof trigger.tierStep === 'object'
              ? { ...trigger.tierStep }
              : { mode: 'none', steps: 1, tierId: null },
          ...gatheringEffects(trigger),
        }))
      : [],
  };
}

// Gathering's world effects, copied as authored when present; the save normalizer keeps or drops.
function gatheringEffects(trigger) {
  return {
    ...(trigger?.stamina &&
      typeof trigger.stamina === 'object' && { stamina: { ...trigger.stamina } }),
    ...(trigger?.depletesNode !== undefined && { depletesNode: trigger.depletesNode }),
    ...(trigger?.forceEventId !== undefined && { forceEventId: trigger.forceEventId }),
    ...(trigger?.dropChanceShift !== undefined && { dropChanceShift: trigger.dropChanceShift }),
  };
}

/** d100's rule block: its failure rule, and its triggers when it has any. */
export function cloneD100Rule(d100) {
  const triggers = d100?.checkBreakage?.triggers;
  const kept = Array.isArray(triggers) && triggers.length > 0;
  return {
    ...normalizeD100Rule(d100),
    ...(kept && { checkBreakage: cloneCheckBreakage(d100.checkBreakage) }),
  };
}

/**
 * A gathering slot `value` holding the trigger list's `checkBreakage`, staged in the clone's own key
 * order, so a saved draft equals the baseline cloned from it and d100 drops an emptied list.
 */
export function withCheckBreakage(slot, value, checkBreakage) {
  return slot === 'd100'
    ? cloneD100Rule({ ...value, checkBreakage })
    : { ...value, checkBreakage: cloneCheckBreakage(checkBreakage) };
}

// `rollExpression` is a read alias folded into `rollFormula` and never emitted.
function routedRollFormula(source) {
  if (typeof source.rollFormula === 'string') return source.rollFormula;
  return typeof source.rollExpression === 'string' ? source.rollExpression : '';
}

// `keepName` copies a non-blank Check Name as authored; only the crafting draft passes it.
export function cloneRoutedCheck(routed, { keepName = false } = {}) {
  const source = routed && typeof routed === 'object' ? routed : {};
  const dc = Number(source.dc);
  const draft = {
    type: source.type === 'fixed' ? 'fixed' : 'relative',
    rollFormula: routedRollFormula(source),
    dc: Number.isFinite(dc) ? Math.trunc(dc) : 15,
    thresholdMode: source.thresholdMode === 'exceed' ? 'exceed' : 'meet',
    tiers: Array.isArray(source.tiers) ? source.tiers.map((tier) => ({ ...tier })) : [],
    relativeOutcomes: Array.isArray(source.relativeOutcomes)
      ? source.relativeOutcomes.map((outcome) => ({ ...outcome }))
      : [],
    fixedOutcomes: Array.isArray(source.fixedOutcomes)
      ? source.fixedOutcomes.map((outcome) => ({ ...outcome }))
      : [],
    checkBreakage: cloneCheckBreakage(source.checkBreakage),
    evaluation: normalizeCheckEvaluation(source.evaluation),
    offerSituationalBonus: source.offerSituationalBonus !== false,
    advantage: normalizeCheckAdvantage(source.advantage),
  };
  return keepName ? withCheckName(draft, source.name) : draft;
}

// The crafting draft's routed clone: `cloneRoutedCheck` with the Check Name kept; salvage and
// gathering use `cloneRoutedCheck` alone and carry none.
export const cloneCraftingRoutedCheck = (routed) => cloneRoutedCheck(routed, { keepName: true });

export function cloneSimpleCheck(simple) {
  const source = simple && typeof simple === 'object' ? simple : {};
  const dc = Number(source.dc);
  return {
    rollFormula: typeof source.rollFormula === 'string' ? source.rollFormula : '',
    dc: Number.isFinite(dc) ? Math.trunc(dc) : 15,
    thresholdMode: source.thresholdMode === 'exceed' ? 'exceed' : 'meet',
    dcMode: source.dcMode === 'dynamic' ? 'dynamic' : 'static',
    tiers: Array.isArray(source.tiers) ? source.tiers.map((tier) => ({ ...tier })) : [],
    macroUuid: source.macroUuid || null,
    checkBreakage: cloneCheckBreakage(source.checkBreakage),
    evaluation: normalizeCheckEvaluation(source.evaluation),
    offerSituationalBonus: source.offerSituationalBonus !== false,
    advantage: normalizeCheckAdvantage(source.advantage),
  };
}

// An activity check's `enabled` flag, which the rail's Active switch stages.
export function readCheckActive(config) {
  return config?.enabled === true;
}

export function cloneProgressiveCheck(progressive) {
  const source = progressive && typeof progressive === 'object' ? progressive : {};
  const preview = normalizePreviewSandbox(source.preview);
  const draft = {
    awardMode: ['partial', 'equal', 'exceed'].includes(source.awardMode)
      ? source.awardMode
      : 'equal',
    thresholdMode: source.thresholdMode === 'exceed' ? 'exceed' : 'meet',
    rollFormula: typeof source.rollFormula === 'string' ? source.rollFormula : '',
    checkBreakage: cloneCheckBreakage(source.checkBreakage),
    evaluation: normalizeCheckEvaluation(source.evaluation),
    offerSituationalBonus: source.offerSituationalBonus !== false,
    advantage: normalizeCheckAdvantage(source.advantage),
  };
  // Attached rather than spread, so an absent preview sandbox stays absent in both
  // the draft and its baseline.
  if (preview) draft.preview = preview;
  return draft;
}
