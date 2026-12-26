/**
 * Gathering's trigger list per check slot: the shared kinds plus `margin` and `appliedModifier`,
 * each `{ type, operator, value }`, and only the kinds the slot can evaluate; d100's list reads
 * only `d100Face`. A gathering trigger
 * may also carry the world effects `stamina`, `depletesNode` and `forceEventId` (an event id,
 * trimmed), each kept only when set.
 */

/** Progressive has no target, so no margin. */
export const GATHERING_TRIGGER_KINDS = Object.freeze({
  simple: Object.freeze(['diceGroup', 'rollTotal', 'margin', 'appliedModifier']),
  routed: Object.freeze(['diceGroup', 'rollTotal', 'margin', 'appliedModifier', 'outcomeTier']),
  progressive: Object.freeze(['diceGroup', 'rollTotal', 'progressiveValue', 'appliedModifier']),
  // d100 reads the die as rolled, a whole face from 1 to 100.
  d100: Object.freeze(['d100Face']),
});

const GATHERING_ONLY_KINDS = new Set(['margin', 'appliedModifier', 'd100Face']);

/** `{ mode: 'refundAll' }`, `{ mode: 'change', amount }` with a non-zero whole amount, or null. */
export function normalizeTriggerStamina(stamina) {
  if (stamina?.mode === 'refundAll') return { mode: 'refundAll' };
  const amount = stamina?.amount;
  if (stamina?.mode !== 'change' || !Number.isInteger(amount) || amount === 0) return null;
  return { mode: 'change', amount };
}

function worldEffects(trigger) {
  const stamina = normalizeTriggerStamina(trigger?.stamina);
  const forceEventId = typeof trigger?.forceEventId === 'string' ? trigger.forceEventId.trim() : '';
  return {
    ...(stamina && { stamina }),
    ...(trigger?.depletesNode === true && { depletesNode: true }),
    ...(forceEventId && { forceEventId }),
  };
}

/**
 * One trigger, or null; a gathering-only kind borrows the shared `rollTotal` validation. A
 * trigger with a world effect and neither `outcome` nor `breakTools` is not an old break-only
 * entry, so it breaks no tool; an entry with no effect keeps that old reading.
 */
export function normalizeGatheringTrigger(trigger, slot, normalizeTrigger) {
  const type = trigger?.condition?.type;
  if (!GATHERING_TRIGGER_KINDS[slot]?.includes(type)) return null;
  const effects = worldEffects(trigger);
  const unmarked = trigger.outcome === undefined && trigger.breakTools === undefined;
  const source =
    unmarked && Object.keys(effects).length > 0 ? { ...trigger, breakTools: false } : trigger;
  const borrowed = GATHERING_ONLY_KINDS.has(type)
    ? normalizeTrigger({ ...source, condition: { ...source.condition, type: 'rollTotal' } })
    : normalizeTrigger(source);
  if (!borrowed) return null;
  return { ...borrowed, condition: { ...borrowed.condition, type }, ...effects };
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

/** A whole shift from -100 to 100 other than 0, or null. */
function dropChanceShift(value) {
  return Number.isInteger(value) && value !== 0 && Math.abs(value) <= 100 ? value : null;
}

/**
 * One d100 trigger, or null: a `d100Face` condition on a whole face from 1 to 100, `outcome`
 * `none` or `failure`, and a `dropChanceShift` kept only beside `none`.
 */
function normalizeD100Trigger(trigger, normalizeTrigger) {
  const outcome = trigger?.outcome === 'success' ? 'none' : trigger?.outcome;
  // A shift is an effect, so an entry carrying one is not an old break-only entry.
  const unmarked = outcome === undefined && trigger?.breakTools === undefined;
  const shifts = unmarked && dropChanceShift(trigger?.dropChanceShift) !== null;
  const source = { ...trigger, outcome, ...(shifts && { breakTools: false }) };
  const normalized = normalizeGatheringTrigger(source, 'd100', normalizeTrigger);
  const face = normalized?.condition.value;
  if (!normalized || !Number.isInteger(face) || face < 1 || face > 100) return null;
  const shift = normalized.outcome === 'none' ? dropChanceShift(trigger.dropChanceShift) : null;
  return { ...normalized, ...(shift && { dropChanceShift: shift }) };
}

/** The d100 rule with its authored triggers, `checkBreakage` written only when one is kept. */
export function withD100Triggers(rule, source, normalizeTrigger) {
  const authored = Array.isArray(source?.checkBreakage?.triggers)
    ? source.checkBreakage.triggers
    : [];
  const triggers = authored
    .map((trigger) => normalizeD100Trigger(trigger, normalizeTrigger))
    .filter(Boolean);
  return triggers.length > 0 ? { ...rule, checkBreakage: { triggers } } : rule;
}
