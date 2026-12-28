/**
 * The Journal detail's pure display helpers: item and tier naming, quantity and roll wording,
 * the recovery effect phases, the personalised gathering-chance overlay and the guidance key.
 *
 * Extracted from `RunDetail.svelte` so the component keeps its reactive state and markup and
 * nothing else; `localize` is injected so this module stays UI-free.
 */
import { formatNet, formatSignedStep } from '../../../../utils/checkAdjustmentFormat.js';

// The selection-rule hint a roll-under or character-value ladder states.
const LADDER_RULE_KEYS = Object.freeze({
  under: 'FABRICATE.App.Journal.Yields.RoutedRuleUnder',
  underStrict: 'FABRICATE.App.Journal.Yields.RoutedRuleUnderStrict',
  adjustment: 'FABRICATE.App.Journal.Yields.RoutedRuleAdjustment',
});

/** The lang key of a gathering ladder's selection-rule hint. */
export function ladderRuleKey(rule) {
  return LADDER_RULE_KEYS[rule] ?? 'FABRICATE.App.Journal.Yields.RoutedRule';
}

/** `NaN` for an absent value, so `Number.isFinite` alone decides whether it was recorded. */
export function numberOrNaN(raw) {
  return raw == null ? NaN : Number(raw);
}

export function quantityText(quantity, localize) {
  return quantity != null && Number.isFinite(Number(quantity))
    ? localize('FABRICATE.App.Journal.Quantity', { n: quantity })
    : localize('FABRICATE.App.Journal.History.NotRecorded');
}

/**
 * A stage's previewed outputs as its card lists them, each named, with its amount: a choice group
 * of two or more as its caption over one row per member, as the card lists an any-one-of input,
 * a group of one as that member, and a group never with an amount.
 */
export function producedPreviewRows(entries, localize) {
  return (Array.isArray(entries) ? entries : []).map((item) => {
    if (item.kind === 'group' && (item.members?.length ?? 0) > 1) {
      return { id: item.id, groupCaption: item.name, alternatives: item.members };
    }
    if (item.kind === 'group') {
      const shown = { ...item, ...item.members?.[0] };
      return { ...shown, name: previewName(shown, localize), quantityText: null };
    }
    return {
      ...item,
      name: previewName(item, localize),
      quantityText: quantityText(item.qty, localize),
    };
  });
}

export function previewName(item, localize) {
  return typeof item?.name === 'string' && item.name.trim()
    ? item.name
    : localize('FABRICATE.App.Journal.History.UnknownMaterial');
}

export function previewTiers(tiers, localize) {
  return (Array.isArray(tiers) ? tiers : []).map((tier) => ({
    ...tier,
    yields: (tier.yields ?? []).map((item) => ({
      ...item,
      name: previewName(item, localize),
      // A choice group names its members in its detail and has no amount of its own.
      quantity:
        item.kind === 'group'
          ? null
          : (item.quantity ?? localize('FABRICATE.App.Journal.History.NotRecorded')),
    })),
  }));
}

/** A drop's own final chance as a percentage, or `null` when the breakdown recorded none. */
function personalizedChance(drop) {
  const raw = Number(drop?.finalDropRate ?? drop?.finalChance);
  if (!Number.isFinite(raw)) return null;
  return Math.min(100, Math.max(0, raw <= 1 ? raw * 100 : raw));
}

/** Each entry the breakdown prices, with that drop's own chance and the engine's roll threshold. */
export function applyPersonalizedDrops(entries, breakdown) {
  const byId = new Map(
    (Array.isArray(breakdown?.drops) ? breakdown.drops : []).map((drop) => [
      String(drop?.id ?? ''),
      drop,
    ])
  );
  return entries.map((entry) => {
    const drop = byId.get(String(entry?.id ?? ''));
    const chance = personalizedChance(drop);
    if (chance == null) return entry;
    return { ...entry, chance, threshold: Number.isFinite(drop.threshold) ? drop.threshold : null };
  });
}

/** A roll graded against an executed target: `… · target {target} · margin {margin}`, or `''`. */
export function formatGradedRoll({ formula, total, value, target, margin }, localize) {
  if (!Number.isFinite(target) || !Number.isFinite(margin)) return '';
  const graded = { target, margin: formatSignedStep(margin) };
  if (formula !== '' && Number.isFinite(total)) {
    return localize('FABRICATE.App.Journal.StepDetails.RollResultWithTarget', {
      formula,
      total,
      ...graded,
    });
  }
  return Number.isFinite(value)
    ? localize('FABRICATE.App.Journal.StepDetails.RollResultValueWithTarget', { value, ...graded })
    : '';
}

/**
 * A count roll's line: `{net} successes, {required} needed`, its net alone where no
 * required count was recorded, a botch's net with no required count, or the
 * zero-pool sentence for a pool that rolled nothing.
 */
export function formatCountRoll({ net, required, zeroPool }, localize) {
  if (zeroPool) return localize('FABRICATE.Check.CountEvidence.ZeroPoolResult');
  if (!Number.isFinite(net)) return '';
  const text = formatNet(net);
  if (net < 0) {
    return localize('FABRICATE.App.Journal.StepDetails.Count.RollResultBotch', { net: text });
  }
  if (Number.isFinite(required) && required > 0) {
    return net === 1
      ? localize('FABRICATE.App.Journal.StepDetails.Count.RollResultOne', { required })
      : localize('FABRICATE.App.Journal.StepDetails.Count.RollResult', { net: text, required });
  }
  return net === 1
    ? localize('FABRICATE.App.Journal.StepDetails.Count.RollResultNetOne')
    : localize('FABRICATE.App.Journal.StepDetails.Count.RollResultNet', { net: text });
}

/**
 * The recorded roll, preferring the resolved formula and total over a bare value. Outside
 * sum/over/fixed it names the executed target and margin, never a DC, and a count
 * its net successes.
 */
export function formatRoll(check, localize) {
  if (check?.count) return formatCountRoll(check.count, localize);
  const formula = String(check?.formula ?? '');
  const total = numberOrNaN(check?.total);
  const value = numberOrNaN(check?.value);
  const dc = numberOrNaN(check?.dc);
  const target = numberOrNaN(check?.target);
  const margin = numberOrNaN(check?.margin);
  const graded = formatGradedRoll({ formula, total, value, target, margin }, localize);
  if (graded) return graded;
  if (formula !== '' && Number.isFinite(total)) {
    return Number.isFinite(dc)
      ? localize('FABRICATE.App.Journal.StepDetails.RollResultWithDc', { formula, total, dc })
      : localize('FABRICATE.App.Journal.StepDetails.RollResult', { formula, total });
  }
  if (Number.isFinite(value)) {
    return Number.isFinite(dc)
      ? localize('FABRICATE.App.Journal.StepDetails.RollResultValueWithDc', { value, dc })
      : localize('FABRICATE.App.Journal.StepDetails.RollResultValue', { value });
  }
  return '';
}

export function effectPhaseText(phase, localize) {
  return localize(
    {
      applied: 'FABRICATE.App.Journal.Notice.EffectPhase.applied',
      applying: 'FABRICATE.App.Journal.Notice.EffectPhase.applying',
      planned: 'FABRICATE.App.Journal.Notice.EffectPhase.planned',
      unknown: 'FABRICATE.App.Journal.Notice.EffectPhase.unknown',
      notApplicable: 'FABRICATE.App.Journal.History.NotApplicable',
    }[phase]
  );
}

/** The lang key of the run detail's "what to expect" guidance, from the run and the viewed stage. */
export function runGuidanceKey(
  run,
  {
    terminal,
    workpiece,
    viewedIsCurrent,
    viewedIndex,
    currentIndex,
    currentHasCheck,
    confirmedNoCheck,
  }
) {
  if (run?.recoveryEvidence?.required) return 'FABRICATE.App.Journal.WhatToExpect.Recovery';
  if (terminal) return 'FABRICATE.App.Journal.WhatToExpect.Terminal';
  if (workpiece) return 'FABRICATE.App.Journal.WhatToExpect.Iterative';
  if (!viewedIsCurrent)
    return viewedIndex < currentIndex
      ? 'FABRICATE.App.Journal.WhatToExpect.Past'
      : 'FABRICATE.App.Journal.WhatToExpect.Future';
  if (run?.pauseState) return 'FABRICATE.App.Journal.WhatToExpect.Paused';
  if (run?.activityKind === 'gathering' || run?.runType === 'gathering')
    return run?.lifecycleContract === 'current'
      ? 'FABRICATE.App.Journal.WhatToExpect.GatheringManual'
      : 'FABRICATE.App.Journal.WhatToExpect.Gathering';
  if (run?.runType === 'salvage') return 'FABRICATE.App.Journal.WhatToExpect.Salvage';
  if (run?.redacted) return 'FABRICATE.App.Journal.WhatToExpect.Protected';
  if (run?.lifecycleContract === 'current' && !currentHasCheck && confirmedNoCheck)
    return run?.multiStep
      ? 'FABRICATE.App.Journal.WhatToExpect.CraftingNoCheck'
      : 'FABRICATE.App.Journal.WhatToExpect.CraftingSingleStepNoCheck';
  return run?.multiStep
    ? 'FABRICATE.App.Journal.WhatToExpect.Crafting'
    : 'FABRICATE.App.Journal.WhatToExpect.CraftingSingleStep';
}
