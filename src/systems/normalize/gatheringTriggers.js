/**
 * Gathering's trigger list per check slot: the shared kinds plus `margin` and `appliedModifier`,
 * each `{ type, operator, value }`, and only the kinds the slot can evaluate.
 */

/** Progressive has no target, so no margin. */
export const GATHERING_TRIGGER_KINDS = Object.freeze({
  simple: Object.freeze(['diceGroup', 'rollTotal', 'margin', 'appliedModifier']),
  routed: Object.freeze(['diceGroup', 'rollTotal', 'margin', 'appliedModifier', 'outcomeTier']),
  progressive: Object.freeze(['diceGroup', 'rollTotal', 'progressiveValue', 'appliedModifier']),
});

const GATHERING_ONLY_KINDS = new Set(['margin', 'appliedModifier']);

/** One trigger, or null; a gathering-only kind borrows the shared `rollTotal` validation. */
export function normalizeGatheringTrigger(trigger, slot, normalizeTrigger) {
  const type = trigger?.condition?.type;
  if (!GATHERING_TRIGGER_KINDS[slot]?.includes(type)) return null;
  if (!GATHERING_ONLY_KINDS.has(type)) return normalizeTrigger(trigger);
  const borrowed = normalizeTrigger({
    ...trigger,
    condition: { ...trigger.condition, type: 'rollTotal' },
  });
  return borrowed && { ...borrowed, condition: { ...borrowed.condition, type } };
}

/**
 * The slot's triggers rebuilt from the stored source, whose entries carry their own ids, after
 * the converted legacy crits and tier-stepping pair (`legacyTriggers`).
 */
export function withGatheringTriggers(
  normalized,
  source,
  slot,
  { normalizeTrigger, legacyTriggers }
) {
  const stored = source && typeof source === 'object' ? source : {};
  const authored = Array.isArray(stored.checkBreakage?.triggers)
    ? stored.checkBreakage.triggers
    : [];
  const triggers = [
    ...legacyTriggers(stored, normalized, slot),
    ...authored.map((trigger) => normalizeGatheringTrigger(trigger, slot, normalizeTrigger)),
  ].filter(Boolean);
  return { ...normalized, checkBreakage: { ...normalized.checkBreakage, triggers } };
}
