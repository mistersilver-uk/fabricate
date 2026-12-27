/**
 * The `gatheringSystemMode` seeds' check triggers: each mode's lab set, which a seed asking for
 * `triggers` writes into its mode's slot, and the Routed trigger that forces an event.
 */

const NO_STEP = Object.freeze({ mode: 'none', steps: 1, tierId: null });
const labTrigger = (id, condition, effects = {}) => ({
  id: `hb-trig-${id}`,
  condition,
  outcome: 'none',
  breakTools: false,
  tierStep: { ...NO_STEP },
  ...effects,
});
const die = (operator, value) => ({
  type: 'diceGroup',
  groupId: 0,
  aggregate: 'anyDie',
  operator,
  value,
});
/** Each mode's lab triggers: a natural fail, a bad roll with every world effect, and the mode's own
 * kind. Simple's first fires on any roll, so a held preview marks it. */
const TRIGGER_SETS = Object.freeze({
  simple: () => [
    labTrigger(
      'any',
      { type: 'rollTotal', operator: '>=', value: 1 },
      { stamina: { mode: 'refundAll' } }
    ),
    labTrigger('natural', die('==', 1), { outcome: 'failure' }),
    labTrigger('bad', die('<=', 2), {
      forceEventId: 'hb-event-wolves',
      stamina: { mode: 'change', amount: 2 },
      depletesNode: true,
    }),
  ],
  routed: () => [
    labTrigger(
      'margin',
      { type: 'margin', operator: '>=', value: 10 },
      {
        tierStep: { mode: 'up', steps: 1, tierId: null },
        stamina: { mode: 'refundAll' },
      }
    ),
    labTrigger('natural', die('==', 1), { outcome: 'failure', depletesNode: true }),
  ],
  progressive: () => [
    labTrigger(
      'modifier',
      { type: 'appliedModifier', operator: '>=', value: 3 },
      {
        stamina: { mode: 'change', amount: -1 },
      }
    ),
    labTrigger('bad', die('<=', 2), { forceEventId: 'hb-event-storm' }),
  ],
  d100: () => [
    labTrigger(
      'hundred',
      { type: 'd100Face', operator: '==', value: 100 },
      { dropChanceShift: 20 }
    ),
    labTrigger(
      'low',
      { type: 'd100Face', operator: '<=', value: 5 },
      {
        outcome: 'failure',
        depletesNode: true,
      }
    ),
  ],
});

/** The seed's mode slot with its lab triggers, when the seed asks for them. */
export function withTriggers(slotValue, seed) {
  if (!seed.triggers) return slotValue;
  return { ...slotValue, checkBreakage: { triggers: TRIGGER_SETS[seed.mode]() } };
}

export const forcingTrigger = (forceEventId) => ({
  id: 'hb-trigger-forced',
  condition: { type: 'rollTotal', operator: '>=', value: 20 },
  outcome: 'none',
  breakTools: false,
  forceEventId,
});
