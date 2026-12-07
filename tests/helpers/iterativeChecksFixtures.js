/** A relative routed check with two difficulty tiers, three outcome tiers and a trigger. */
export const ROUTED = Object.freeze({
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  type: 'relative',
  tiers: [
    { id: 'delicate', name: 'Delicate', dc: 16 },
    { id: 'rough', name: 'Rough', dc: 8 },
  ],
  relativeOutcomes: [
    { id: 'failure', name: 'Failure', dc: -99, success: false, breakTools: false },
    { id: 'success', name: 'Success', dc: 0, success: true, breakTools: false },
    { id: 'great', name: 'Great Success', dc: 10, success: true, breakTools: false },
  ],
  fixedOutcomes: [],
  checkBreakage: { triggers: [] },
});
const SIMPLE = Object.freeze({ rollFormula: '1d20', dc: 15, thresholdMode: 'meet' });
const PROGRESSIVE = Object.freeze({ rollFormula: '1d20', awardMode: 'equal' });

const OFF = (activity, mode) => ({ [activity]: { mode, optional: true, enabled: false } });

export const NON_ITERATIVE = Object.freeze({
  routed: {
    props: {
      resolutionMode: 'routedByCheck',
      craftingCheck: ROUTED,
      activation: { crafting: { mode: 'routedByCheck', optional: false, enabled: true } },
    },
    sections: ['roll', 'outcomes', 'triggers', 'modifiers'],
  },
  simple: {
    props: {
      resolutionMode: 'simple',
      craftingCheckSimple: SIMPLE,
      activation: { crafting: { mode: 'simple', optional: true, enabled: true } },
    },
    sections: ['roll', 'on-failure'],
  },
  progressive: {
    props: { resolutionMode: 'progressive', craftingCheckProgressive: PROGRESSIVE },
    sections: ['roll', 'outcomes'],
  },
  salvageOn: {
    props: {
      activity: 'salvage',
      salvageResolutionMode: 'simple',
      salvageCheckSimple: SIMPLE,
      activation: { salvage: { mode: 'simple', optional: true, enabled: true } },
    },
    sections: ['roll'],
  },
  gatheringOn: {
    props: {
      activity: 'gathering',
      gatheringResolutionMode: 'routed',
      gatheringCheckRouted: ROUTED,
      features: { gathering: true },
      activation: { gathering: { mode: 'routed', optional: false, enabled: true } },
    },
    sections: ['roll'],
  },
  simpleOff: {
    props: {
      resolutionMode: 'simple',
      craftingCheckSimple: SIMPLE,
      activation: OFF('crafting', 'simple'),
    },
    sections: ['roll'],
  },
  ingredientsOff: {
    props: {
      resolutionMode: 'routedByIngredients',
      craftingCheckSimple: SIMPLE,
      activation: OFF('crafting', 'routedByIngredients'),
    },
    sections: ['roll'],
  },
  alchemyOff: {
    props: { resolutionMode: 'alchemy', alchemyCheckMode: 'none' },
    sections: ['roll'],
  },
  salvageOff: {
    props: {
      activity: 'salvage',
      salvageResolutionMode: 'simple',
      salvageCheckSimple: SIMPLE,
      activation: OFF('salvage', 'simple'),
    },
    sections: ['roll'],
  },
  gatheringOff: {
    props: {
      activity: 'gathering',
      gatheringResolutionMode: 'routed',
      gatheringCheckRouted: ROUTED,
      features: { gathering: true },
      activation: { gathering: { mode: 'routed', optional: false, enabled: false } },
    },
    sections: ['roll'],
  },
});
