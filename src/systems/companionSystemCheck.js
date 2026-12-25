/**
 * The System Check members: a companion names a crafting system's check slot by
 * `{ systemId, checkKind }` rather than carrying a formula, and the roll applies that system's
 * modifier library, advantage rule and triggers through the shared runners. The facade owns the
 * owner gate and readiness; the system, actor, prompt and runners enter through named seams.
 */

import { isPlainObject } from '../utils/scalars.js';

import { authoredOfferOptions } from './checkAdvantage.js';
import {
  buildCheckModifierContext,
  knownModifierIds,
  makeRollDataExpressionResolver,
  resolveActiveCraftingCheckFormula,
  resolveActiveGatheringCheckFormula,
  resolveActiveSalvageCheckFormula,
  resolveEligibleModifierIds,
  resolveHighestModifierCount,
  resolveMaxModifierPicks,
  resolveModifierBounds,
  resolveModifierPolicy,
  resolveSelectedCheckModifiers,
} from './checkModifierResolver.js';
import { routedOutcomeOrder } from './checkRouting.js';
import { activeCheckEvaluation, actorRollData, selectTargetAdjustment } from './checkTarget.js';
import {
  CHECK_ROLL_DEFAULT_LABEL,
  COMPANION_CALL_SITES,
  COMPANION_OUTCOMES,
  gateCompanionCallSite,
} from './companionContract.js';
import {
  SYSTEM_CHECK_KINDS,
  systemCheckDescription,
  systemCheckRollResult,
} from './companionSystemCheckContract.js';
import { countRequired, resolveActivityCheck } from './countCheck.js';
import { craftingCheckAnchorDc } from './craftingCheckRefusal.js';
import { difficultyField } from './iterative/actionDifficulty.js';
import { normalizeNullableSuccesses } from './normalize/checkEvaluation.js';
import { normalizeIterativeCheck } from './normalize/iterativeCheck.js';

/**
 * Each kind's slot reader. Gathering's mode and check switch are the system's gathering
 * resolution, read by seam; a switched-off gathering check carries `checkEnabled: false`.
 */
const SLOT_READERS = Object.freeze({
  crafting: (system) => resolveActiveCraftingCheckFormula(system),
  salvage: (system) => resolveActiveSalvageCheckFormula(system),
  gathering: (system, seams) => {
    const { mode, checkEnabled } = seams.readGatheringResolution(system);
    return { ...resolveActiveGatheringCheckFormula(system, mode), checkEnabled };
  },
});

/** The slots this member rolls: a pass/fail grade or a routed tier; progressive is refused. */
const ROLLABLE_SLOTS = Object.freeze(['simple', 'routed']);

/** The comparisons a `compare` override may name: `meet` is inclusive, `exceed` strict. */
const COMPARISONS = Object.freeze(['meet', 'exceed']);

/**
 * Whether an active override value holds, for the fields the target resolver would read without
 * refusing; it refuses an invalid `adjustment` itself, as `adjustment-invalid`.
 */
const OVERRIDE_HOLDS = Object.freeze({
  dc: (value) => Number.isSafeInteger(value),
  successes: (value) => normalizeNullableSuccesses(value) === value,
});

/** The roll modes a forwarded `rollDecision` may name, as the roll prompt offers them. */
const ROLL_MODES = Object.freeze(['publicroll', 'gmroll', 'blindroll', 'selfroll']);

/**
 * The referenced slot, or a refusal: an unknown `checkKind` before an unknown system. `enabled`
 * is a rollable slot with a usable check, an iterative system's check switched on, and a
 * gathering check not switched off.
 */
function resolveReference(request, seams) {
  const checkKind = request?.checkKind;
  if (!SYSTEM_CHECK_KINDS.includes(checkKind)) {
    return { refusal: COMPANION_OUTCOMES.invalidCheckKind };
  }
  const system = seams.resolveSystem(request?.systemId);
  if (!system) return { refusal: COMPANION_OUTCOMES.systemNotFound };
  const slot = SLOT_READERS[checkKind](system, seams);
  const switchedOn =
    slot.mode !== 'iterative' || normalizeIterativeCheck(system.iterative?.check).enabled;
  return {
    slot,
    enabled:
      ROLLABLE_SLOTS.includes(slot.slot) &&
      slot.checkUsable &&
      switchedOn &&
      slot.checkEnabled !== false,
    context: buildCheckModifierContext(system, checkKind, null, seams.librariesStore),
  };
}

/**
 * The ids a context applies for `actor`, ranked against its roll data as the roll ranks them. A
 * blocked entry adds nothing, so it is not counted as applied.
 */
function selectedModifierIds(context, actor) {
  return resolveSelectedCheckModifiers(context, makeRollDataExpressionResolver(actor))
    .filter((modifier) => modifier.blocked !== true)
    .map((modifier) => modifier.id);
}

/** One offered modifier; `expression` rides in a GM's answer alone. */
function modifierRow(id, entry, isGm) {
  const { min, max } = resolveModifierBounds(entry);
  return {
    id,
    label: typeof entry?.label === 'string' ? entry.label : '',
    bounds: { min, max },
    ...(isGm === true && { expression: entry?.expression ?? null }),
  };
}

/** The slot's target as the roll resolves it, with the active overrides and `actor`'s roll data. */
function resolveSlotTarget(config, actor, active = {}) {
  return resolveActivityCheck(config, {
    anchor: craftingCheckAnchorDc(config, null),
    override: active.adjustment ?? null,
    required: active.successes ?? null,
    readRollData: () => actorRollData(actor),
  });
}

/**
 * The slot's own target, `source` named by the override that replaces it, or `null` where there is
 * no single one: a progressive slot, or a fixed routed slot graded by its ranges. A
 * character value answers its default adjustment, and `actorValue` only for a readable actor.
 */
function slotTarget(slot, actor, isGm) {
  const { config } = slot;
  if (!config || !ROLLABLE_SLOTS.includes(slot.slot)) return null;
  if (slot.slot === 'routed' && config.type === 'fixed') return null;
  const source = difficultyField(config);
  const evaluation = activeCheckEvaluation(config);
  const values = {
    dc: () => resolveSlotTarget(config, null).target ?? null,
    adjustment: () => selectTargetAdjustment(evaluation, null),
    successes: () => countRequired(evaluation, null),
  };
  const resolved = source === 'adjustment' && actor ? resolveSlotTarget(config, actor) : null;
  const compare = config.thresholdMode === 'exceed' ? 'exceed' : 'meet';
  return {
    source,
    value: values[source](),
    direction: evaluation.product === 'count' ? null : evaluation.direction,
    compare: evaluation.product === 'count' ? null : compare,
    adjustmentKind: source === 'adjustment' ? evaluation.target.adjustmentKind : null,
    expression: source === 'adjustment' ? shownTargetExpression(evaluation, isGm) : null,
    actorValue: resolved?.ok ? resolved.target : null,
  };
}

/**
 * A character value's expression where Fabricate already shows it: to a GM, and to a player only
 * under a roll-under check, whose roll prompt names it beside the target.
 */
function shownTargetExpression(evaluation, isGm) {
  return isGm === true || evaluation.direction === 'under' ? evaluation.target.expression : null;
}

/** A face rule as stored, or `null` when it is off. */
const faceRule = (rule, extra = {}) =>
  rule.enabled ? { kind: rule.faces.kind, value: rule.faces.value, ...extra } : null;

/** A pool term as stored, for a GM; a player gets a plain number, and `null` for an expression. */
function shownPoolTerm(term, isGm) {
  const plain = String(term ?? '').trim() !== '' && Number.isFinite(Number(term));
  return isGm === true || plain ? term : null;
}

/**
 * A count slot's dice pool as the roll reads it, or `null` for a summed slot and one that rolls
 * none. A player is not told a character path, as the roll prompt shows only what it resolves to.
 */
function slotPool(slot, isGm) {
  const { config } = slot;
  if (!config || !ROLLABLE_SLOTS.includes(slot.slot)) return null;
  const evaluation = activeCheckEvaluation(config);
  if (evaluation.product !== 'count') return null;
  const { pool } = evaluation;
  const { additionalDice } = pool;
  return {
    die: pool.die,
    base: shownPoolTerm(pool.base, isGm),
    threshold: shownPoolTerm(pool.threshold, isGm),
    required: countRequired(evaluation, null),
    direction: evaluation.direction,
    compare: config.thresholdMode === 'exceed' ? 'exceed' : 'meet',
    modifierDestination: pool.modifierDestination,
    zeroPoolFails: pool.zeroPoolFails,
    explode: faceRule(pool.explode, { once: pool.explode.once }),
    cancel: faceRule(pool.cancel),
    additionalDice: additionalDice.enabled
      ? {
          source: additionalDice.source,
          path: isGm === true ? additionalDice.path : null,
          max: additionalDice.max,
          label: additionalDice.label,
        }
      : null,
  };
}

/** The library ids this slot does not offer now, for a GM; a player answer is `null`. */
function withheldModifierIds(context, isGm) {
  if (isGm !== true) return null;
  const offered = new Set(resolveEligibleModifierIds(context));
  return [...knownModifierIds(context.catalogue)].filter((id) => !offered.has(id));
}

/** A routed slot's tiers as `{ id, name }`, worst first by the roll's own ranking; else `null`. */
function slotOutcomeTiers(slot) {
  const { config } = slot;
  if (slot.slot !== 'routed' || !config) return null;
  const type = config.type === 'fixed' ? 'fixed' : 'relative';
  const tiers = (type === 'fixed' ? config.fixedOutcomes : config.relativeOutcomes) ?? [];
  const byId = new Map(tiers.filter(Boolean).map((tier) => [tier.id, tier]));
  return routedOutcomeOrder({ ...config, type, evaluation: activeCheckEvaluation(config) }).map(
    (id) => ({ id, name: typeof byId.get(id)?.name === 'string' ? byId.get(id).name : '' })
  );
}

/** Describe the referenced slot; ungated, it writes nothing, and `seams.actor` only ranks. */
export function describeSystemCheck(request, seams) {
  try {
    const reference = resolveReference(request, seams);
    if (reference.refusal) return systemCheckDescription(reference.refusal);
    const { slot, context } = reference;
    const byId = new Map((context.catalogue ?? []).map((entry) => [entry?.id, entry]));
    const maxPicks = resolveMaxModifierPicks(context);
    return systemCheckDescription(COMPANION_OUTCOMES.read, {
      enabled: reference.enabled,
      name: typeof slot.config?.name === 'string' ? slot.config.name : null,
      product: slot.config ? activeCheckEvaluation(slot.config).product : null,
      resolutionMode: slot.slot,
      formula: slot.rollFormula || null,
      target: slotTarget(slot, seams.actor ?? null, seams.isGm),
      pool: slotPool(slot, seams.isGm),
      modifierPolicy: resolveModifierPolicy(context),
      maxModifierPicks: Number.isFinite(maxPicks) ? maxPicks : null,
      highestModifierCount: resolveHighestModifierCount(context),
      defaultModifierIds: selectedModifierIds(context, seams.actor ?? null),
      modifiers: resolveEligibleModifierIds(context).map((id) =>
        modifierRow(id, byId.get(id), seams.isGm)
      ),
      withheldModifierIds: withheldModifierIds(context, seams.isGm),
      outcomeTiers: slotOutcomeTiers(slot),
    });
  } catch (error) {
    console.error('Fabricate | Could not describe the system check', error);
    return systemCheckDescription(COMPANION_OUTCOMES.systemNotFound);
  }
}

/**
 * The overrides active under the slot's target source, or `null` for a malformed one. `dc`
 * applies under a fixed target, `adjustment` under a character value, `successes` under a
 * count, and `compare` under a sum; any other is a Dormant Override, ignored unvalidated. A
 * fixed routed slot grades by its value ranges alone, so it reads neither `dc` nor `compare`.
 */
function activeOverrides(slot, overrides) {
  if (overrides === undefined || overrides === null) return {};
  if (!isPlainObject(overrides)) return null;
  const { config } = slot;
  if (slot.slot === 'routed' && config.type === 'fixed') return {};
  const evaluation = activeCheckEvaluation(config);
  const field = difficultyField(config);
  const active = {};
  const value = overrides[field];
  if (value !== undefined && value !== null) {
    if (OVERRIDE_HOLDS[field] && !OVERRIDE_HOLDS[field](value)) return null;
    active[field] = value;
  }
  const { compare } = overrides;
  if (evaluation.product !== 'count' && compare !== undefined && compare !== null) {
    if (!COMPARISONS.includes(compare)) return null;
    active.compare = compare;
  }
  return active;
}

/**
 * The modifier context the roll applies: the policy's own, or the explicit ids it may apply as
 * the source set, from which the system's combination rule still selects.
 */
function appliedModifierContext(context, modifierIds) {
  if (modifierIds === undefined || modifierIds === null) return context;
  if (!Array.isArray(modifierIds)) return null;
  const wanted = new Set(modifierIds);
  const applied = resolveEligibleModifierIds(context).filter((id) => wanted.has(id));
  return { ...context, defaultModifierIds: applied, subjectModifierIds: null };
}

/** Whether a forwarded decision is malformed: one on a non-interactive roll, or an unknown mode. */
function rollDecisionInvalid(rollDecision, interactive) {
  if (!rollDecision) return false;
  if (!interactive) return true;
  const { rollMode } = rollDecision;
  return rollMode !== undefined && rollMode !== null && !ROLL_MODES.includes(rollMode);
}

/** A target refusal's outcome, as the Standalone Check Roll names a count or target refusal. */
function targetRefusalOutcome(reason, refusedInput) {
  if (refusedInput === 'base' || refusedInput === 'threshold') {
    return COMPANION_OUTCOMES.poolUnresolved;
  }
  if (refusedInput || reason === 'adjustment-invalid') return COMPANION_OUTCOMES.evaluationInvalid;
  return COMPANION_OUTCOMES.targetUnresolved;
}

/** A runner result's outcome: dismissal, refusal, failure, then the grade or a routed roll. */
function rolledOutcome(result, graded) {
  if (result?.cancelled === true) return COMPANION_OUTCOMES.cancelled;
  if (result?.misconfigured === true) {
    return targetRefusalOutcome(result.data?.targetRefusal, result.data?.refusedInput);
  }
  if (result?.value === null) return COMPANION_OUTCOMES.rollFailed;
  if (!graded) return COMPANION_OUTCOMES.rolled;
  return result?.outcome === 'pass'
    ? COMPANION_OUTCOMES.checkPassed
    : COMPANION_OUTCOMES.checkFailed;
}

/**
 * Gate `callSite`: a non-GM declaring a GM call site answers `gmOnly`, and the shared rule decides
 * the rest with `ownerAction` admitted.
 */
function systemCheckCallSiteRefusal(request, seams) {
  const { gmAction, broadcast } = COMPANION_CALL_SITES;
  const gmSite = request?.callSite === gmAction || request?.callSite === broadcast;
  if (gmSite && seams.isGm !== true) return COMPANION_OUTCOMES.gmOnly;
  return gateCompanionCallSite(request, seams, { ownerAction: true });
}

/** The request's display label, else the check's name, else the localized activity noun. */
function systemCheckLabel(request, config, seams) {
  for (const candidate of [request?.label, config?.name]) {
    const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
    if (trimmed !== '') return trimmed;
  }
  return seams.localize(CHECK_ROLL_DEFAULT_LABEL.key, CHECK_ROLL_DEFAULT_LABEL.fallback);
}

/** The roll options: the shared builder's, the slot's authored offer, and a forwarded decision. */
function systemCheckRollOptions({ request, config, evaluation, label, dc, interactive }, seams) {
  const rollDecision = request?.rollDecision;
  return {
    ...seams.buildRollOptions(
      { interactive, actor: request.actor, activity: label, dc, evaluation },
      seams.prompt
    ),
    ...authoredOfferOptions(config),
    ...(rollDecision && {
      rollDecision: {
        bonus: rollDecision.bonus,
        rollMode: rollDecision.rollMode,
        advantage: rollDecision.advantage,
      },
    }),
  };
}

/** Roll the slot through its runner, `runFormulaPassFail` or `runFormulaRouted`. */
function runSystemCheck({ slot, config, evaluation, target, craftingModifier, request }, seams) {
  const interactive = request?.interactive === true;
  const label = systemCheckLabel(request, config, seams);
  const graded = slot.slot === 'simple';
  const promptDc = graded || config.type !== 'fixed' ? target : undefined;
  const input = {
    formula: slot.rollFormula,
    dc: target,
    thresholdMode: config.thresholdMode,
    triggers: config.checkBreakage?.triggers ?? [],
    actor: request.actor,
    label,
    craftingModifier,
    evaluation,
    rollOptions: systemCheckRollOptions(
      { request, config, evaluation, label, dc: promptDc, interactive },
      seams
    ),
  };
  if (graded) return seams.runPassFail(input);
  return seams.runRouted({
    ...input,
    type: config.type,
    relativeOutcomes: config.relativeOutcomes,
    fixedOutcomes: config.fixedOutcomes,
    clampToNearest: true,
    minOutcomeId: null,
  });
}

async function settleSystemCheck(request, seams) {
  const interactive = request?.interactive === true;
  if (rollDecisionInvalid(request?.rollDecision, interactive)) {
    return systemCheckRollResult(COMPANION_OUTCOMES.invalidRollDecision);
  }
  if (request?.rollDecision?.confirmed === false) {
    return systemCheckRollResult(COMPANION_OUTCOMES.cancelled);
  }
  const reference = resolveReference(request, seams);
  if (reference.refusal) return systemCheckRollResult(reference.refusal);
  if (!reference.enabled) return systemCheckRollResult(COMPANION_OUTCOMES.checkModeUnsupported);
  const active = activeOverrides(reference.slot, request?.overrides);
  const modifierContext = appliedModifierContext(reference.context, request?.modifierIds);
  if (!active || !modifierContext) {
    return systemCheckRollResult(COMPANION_OUTCOMES.evaluationInvalid);
  }
  if (seams.hasDiceEngine() !== true) {
    return systemCheckRollResult(COMPANION_OUTCOMES.engineUnavailable);
  }
  const config = {
    ...reference.slot.config,
    ...(active.dc !== undefined && { dc: active.dc }),
    ...(active.compare && { thresholdMode: active.compare }),
  };
  const resolved = resolveSlotTarget(config, request.actor, active);
  if (!resolved.ok) {
    return systemCheckRollResult(targetRefusalOutcome(resolved.reason, resolved.refusedInput));
  }
  const graded = reference.slot.slot === 'simple';
  const result = await runSystemCheck(
    {
      slot: reference.slot,
      config,
      evaluation: activeCheckEvaluation(config),
      target: resolved.target,
      craftingModifier: modifierContext,
      request,
    },
    seams
  );
  const outcome = rolledOutcome(result, graded);
  const data = result?.data ?? {};
  const detail = typeof result?.message === 'string' ? result.message : '';
  return systemCheckRollResult(
    outcome,
    {
      total: data.total ?? null,
      outcomeId: graded ? null : (data.outcomeId ?? null),
      margin: data.margin ?? null,
      formula: data.resolvedFormula ?? null,
      target: data.target ?? null,
      appliedModifierIds: selectedModifierIds(modifierContext, request.actor),
    },
    outcome === COMPANION_OUTCOMES.rollFailed ? { detail } : null
  );
}

/**
 * Roll the referenced slot for `request.actor`, already resolved by the facade's owner gate.
 * `modifierIds` null applies the policy's default set, and an explicit list the policy's pick from
 * the ids it shares with the eligible set. Never throws: a thrown roll answers `rollFailed`.
 */
export async function rollSystemCheck(request, seams) {
  try {
    const refusal = systemCheckCallSiteRefusal(request, seams);
    if (refusal) return systemCheckRollResult(refusal);
    return await settleSystemCheck(request, seams);
  } catch (error) {
    return systemCheckRollResult(COMPANION_OUTCOMES.rollFailed, null, {
      detail: typeof error?.message === 'string' ? error.message : '',
    });
  }
}
