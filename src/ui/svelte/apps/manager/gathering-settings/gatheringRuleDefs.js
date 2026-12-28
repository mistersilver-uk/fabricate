/**
 * The Rules tab's rule cards, in the prototype's order: `SHARED_RULES` apply in every mode, the
 * prototype's seven and then Tool breakage and Modifier mode, and `REWARDS_RULE` is d100's own.
 * Each entry names its rules field, its trigger id (written whole, so the View Lab's selector guard
 * finds it in `src/`), its glyph, its title and help, its options, the effective line each option
 * reads, and the limit its limited modes reveal. Every string is `[key, fallback]`, localized by
 * `localizeRule`. `rollsEvents` marks the rule that has nothing to decide while a Progressive
 * system's events are off, because its attempts then roll none; `forcedOnly` is what one says that
 * then decides only the events a trigger forces.
 */
export const REWARDS_RULE = Object.freeze({
  field: 'rewardSelectionMode',
  id: 'manager-gathering-rule-rewards',
  icon: 'fas fa-gift',
  title: ['FABRICATE.Admin.Manager.Environment.Rules.Rewards', 'Rewards'],
  help: [
    'FABRICATE.Admin.Manager.Environment.Rules.RewardsDescription',
    'How rewards are granted when several drop rules succeed at once.',
  ],
  limit: 'rewardLimit',
  options: [
    ['allDrops', 'FABRICATE.Admin.Manager.Environment.Rules.AllDrops', 'All successful drops'],
    [
      'highestRankedDrop',
      'FABRICATE.Admin.Manager.Environment.Rules.HighestRankedDrop',
      'Highest ranked successful drop',
    ],
    [
      'rarestDrop',
      'FABRICATE.Admin.Manager.Environment.Rules.RarestDrop',
      'Rarest successful drop',
    ],
    [
      'limitedDrops',
      'FABRICATE.Admin.Manager.Environment.Rules.LimitedDrops',
      'Limit to first N by rank',
    ],
    [
      'limitedRarestDrops',
      'FABRICATE.Admin.Manager.Environment.Rules.LimitedRarestDrops',
      'Limit to N rarest',
    ],
  ],
  effective: {
    allDrops: [
      'FABRICATE.Admin.Manager.Environment.Rules.Effective.RewardAllDrops',
      'Every drop rule that hits is granted.',
    ],
    highestRankedDrop: [
      'FABRICATE.Admin.Manager.Environment.Rules.Effective.RewardHighestRankedDrop',
      'Only the first rule in your rank order that hits is granted.',
    ],
    rarestDrop: [
      'FABRICATE.Admin.Manager.Environment.Rules.Effective.RewardRarestDrop',
      'Only the rarest rule that hits is granted, whatever its rank: the lowest chance after modifiers.',
    ],
    limitedDrops: [
      'FABRICATE.Admin.Manager.Environment.Rules.Effective.RewardLimitedDrops',
      'Grants up to the reward limit, taking drops in your rank order, from the top.',
    ],
    limitedRarestDrops: [
      'FABRICATE.Admin.Manager.Environment.Rules.Effective.RewardLimitedRarestDrops',
      'Grants up to the reward limit, rarest first: the lowest chance after modifiers.',
    ],
  },
});

export const SHARED_RULES = Object.freeze([
  {
    field: 'eventSelectionMode',
    id: 'manager-gathering-rule-events',
    icon: 'fas fa-bolt',
    rollsEvents: true,
    title: ['FABRICATE.Admin.Manager.Environment.Rules.Events', 'Events'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.EventsDescription',
      'How matching events are applied after a gathering roll.',
    ],
    limit: 'eventLimit',
    options: [
      [
        'allDrops',
        'FABRICATE.Admin.Manager.Environment.Rules.EventAllDrops',
        'All triggered events',
      ],
      [
        'highestRankedDrop',
        'FABRICATE.Admin.Manager.Environment.Rules.EventHighestRankedDrop',
        'Highest ranked triggered event',
      ],
      [
        'rarestDrop',
        'FABRICATE.Admin.Manager.Environment.Rules.EventRarestDrop',
        'Rarest triggered event',
      ],
      [
        'limitedDrops',
        'FABRICATE.Admin.Manager.Environment.Rules.EventLimitedDrops',
        'Limit to first N by rank',
      ],
      [
        'limitedRarestDrops',
        'FABRICATE.Admin.Manager.Environment.Rules.EventLimitedRarestDrops',
        'Limit to N rarest',
      ],
    ],
    effective: {
      allDrops: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventAllDrops',
        'Every event that rolls under its chance fires.',
      ],
      highestRankedDrop: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventHighestRankedDrop',
        'Only the first event in your rank order that triggers fires.',
      ],
      rarestDrop: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventRarestDrop',
        'Only the rarest event that triggers fires, whatever its rank: the lowest chance after modifiers.',
      ],
      limitedDrops: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventLimitedDrops',
        'Fires up to the event limit, taking events in your rank order, from the top.',
      ],
      limitedRarestDrops: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventLimitedRarestDrops',
        'Fires up to the event limit, rarest first: the lowest chance after modifiers.',
      ],
    },
  },
  {
    field: 'eventPolicy',
    id: 'manager-gathering-rule-outcome',
    icon: 'fas fa-scale-balanced',
    forcedOnly: [
      'FABRICATE.Admin.Manager.Environment.Rules.ProgressiveForcedOutcome',
      'While Progressive events are off, this applies to events a check trigger forces.',
    ],
    title: ['FABRICATE.Admin.Manager.Environment.Rules.EventOutcome', 'Event outcome'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.EventOutcomeDescription',
      'Whether triggering an event still allows the attempt to succeed.',
    ],
    options: [
      [
        'successWithEvent',
        'FABRICATE.Admin.Manager.Environment.Rules.GatheringSucceeds',
        'Gathering succeeds',
      ],
      [
        'failureWithEvent',
        'FABRICATE.Admin.Manager.Environment.Rules.GatheringFails',
        'Gathering fails',
      ],
    ],
    effective: {
      successWithEvent: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.GatheringSucceeds',
        'You get what you gathered, and the event too.',
      ],
      failureWithEvent: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.GatheringFails',
        'An event converts the attempt into a failure.',
      ],
    },
  },
  {
    field: 'eventVisibility',
    id: 'manager-gathering-rule-event-visibility',
    icon: 'fas fa-eye',
    forcedOnly: [
      'FABRICATE.Admin.Manager.Environment.Rules.ProgressiveForcedVisibility',
      'While Progressive events are off, this decides only whether players see which event a check trigger forced.',
    ],
    title: ['FABRICATE.Admin.Manager.Environment.Rules.EventVisibility', 'Event visibility'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.EventVisibilityDescription',
      'How much event information players see before committing.',
    ],
    options: [
      [
        'dangerLevelOnly',
        'FABRICATE.Admin.Manager.Environment.Rules.EventVisibilityDangerOnly',
        'Danger level only',
      ],
      [
        'encounterChance',
        'FABRICATE.Admin.Manager.Environment.Rules.EventVisibilityEncounter',
        'Encounter chance',
      ],
      ['full', 'FABRICATE.Admin.Manager.Environment.Rules.EventVisibilityFull', 'Full details'],
    ],
    effective: {
      dangerLevelOnly: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventVisibilityDangerOnly',
        'Players see the danger level, not the odds.',
      ],
      encounterChance: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventVisibilityEncounter',
        'Players see the chance of an encounter up front.',
      ],
      full: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.EventVisibilityFull',
        'Players see which events can fire and how often.',
      ],
    },
  },
  {
    field: 'biomeModifierAggregation',
    id: 'manager-gathering-rule-biome-aggregation',
    icon: 'fas fa-mountain-sun',
    title: ['FABRICATE.Admin.Manager.Environment.Rules.BiomeModifiers', 'Biome modifiers'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.BiomeModifiersDescription',
      'How biome modifiers stack when an environment carries several biomes: drop chances under d100, and a task’s biome check rolls and DC shifts in the other modes. Each check roll is made once, then the totals combine.',
    ],
    options: [
      [
        'strongestOfEach',
        'FABRICATE.Admin.Manager.Environment.Rules.BiomeAggregationStrongestOfEach',
        'Strongest of each',
      ],
      [
        'cumulative',
        'FABRICATE.Admin.Manager.Environment.Rules.BiomeAggregationCumulative',
        'Cumulative',
      ],
      [
        'dominant',
        'FABRICATE.Admin.Manager.Environment.Rules.BiomeAggregationDominant',
        'Dominant biome',
      ],
    ],
    effective: {
      strongestOfEach: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.BiomeStrongestOfEach',
        'The largest bonus and the largest penalty both count, so +7, +3 and −10 resolve to −3.',
      ],
      cumulative: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.BiomeCumulative',
        'Every biome’s value is added together, so +7, +3 and −10 resolve to 0.',
      ],
      dominant: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.BiomeDominant',
        'The single largest value wins, bonus or penalty, so +7, +3 and −10 resolve to −10.',
      ],
    },
  },
  {
    field: 'blindCandidateGate',
    id: 'manager-gathering-rule-blind-gate',
    icon: 'fas fa-dice',
    title: ['FABRICATE.Admin.Manager.Environment.Rules.BlindCandidateGate', 'Blind candidate gate'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.BlindCandidateGateDescription',
      'Which tasks enter the pool when a blind roll picks an outcome.',
    ],
    options: [
      [
        'attemptableOnly',
        'FABRICATE.Admin.Manager.Environment.Rules.BlindGateAttemptableOnly',
        'Only attemptable tasks',
      ],
      [
        'allMatching',
        'FABRICATE.Admin.Manager.Environment.Rules.BlindGateAllMatching',
        'Any matching task',
      ],
    ],
    effective: {
      attemptableOnly: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.BlindGateAttemptableOnly',
        'Tools, stamina and nodes are checked before the roll.',
      ],
      allMatching: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.BlindGateAllMatching',
        'Any task for the place can be drawn, then fail.',
      ],
    },
  },
  {
    field: 'revealPolicy',
    id: 'manager-gathering-rule-reveal-policy',
    icon: 'fas fa-eye-low-vision',
    title: ['FABRICATE.Admin.Manager.Environment.Rules.RevealPolicy', 'Blind reveal'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.RevealPolicyDescription',
      'When a blind gathering result is revealed to players.',
    ],
    options: [
      ['never', 'FABRICATE.Admin.Manager.Environment.Rules.RevealNever', 'Never reveal'],
      [
        'onSuccess',
        'FABRICATE.Admin.Manager.Environment.Rules.RevealOnSuccess',
        'Reveal on success',
      ],
      [
        'onAttempt',
        'FABRICATE.Admin.Manager.Environment.Rules.RevealOnAttempt',
        'Reveal on any attempt',
      ],
    ],
    effective: {
      never: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.RevealNever',
        'Only the GM ever sees what was rolled.',
      ],
      onSuccess: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.RevealOnSuccess',
        'Successful pulls are named; failures stay hidden.',
      ],
      onAttempt: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.RevealOnAttempt',
        'Every attempt is announced, hit or miss.',
      ],
    },
  },
  {
    field: 'revealScope',
    id: 'manager-gathering-rule-reveal-scope',
    icon: 'fas fa-users',
    title: ['FABRICATE.Admin.Manager.Environment.Rules.RevealScope', 'Reveal scope'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.RevealScopeDescription',
      'Who receives a reveal when one is issued.',
    ],
    options: [
      ['actor', 'FABRICATE.Admin.Manager.Environment.Rules.RevealScopeActor', 'Actor'],
      ['user', 'FABRICATE.Admin.Manager.Environment.Rules.RevealScopeUser', 'User'],
      ['party', 'FABRICATE.Admin.Manager.Environment.Rules.RevealScopeParty', 'Party'],
      ['global', 'FABRICATE.Admin.Manager.Environment.Rules.RevealScopeGlobal', 'Everyone'],
    ],
    effective: {
      actor: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.RevealScopeActor',
        'Only the gathering character sees it.',
      ],
      user: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.RevealScopeUser',
        'The controlling player sees it.',
      ],
      party: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.RevealScopeParty',
        'Everyone in the party sees it.',
      ],
      global: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.RevealScopeGlobal',
        'Broadcast to the whole table.',
      ],
    },
  },
  {
    field: 'toolBreakagePolicy',
    id: 'manager-gathering-rule-tool-breakage',
    icon: 'fas fa-screwdriver-wrench',
    title: ['FABRICATE.Admin.Manager.Environment.Rules.ToolBreakageOutcome', 'Tool breakage'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.ToolBreakageDescription',
      'Whether a tool that breaks fails the attempt.',
    ],
    options: [
      [
        'failureOnBreak',
        'FABRICATE.Admin.Manager.Environment.Rules.ToolFailureOnBreak',
        'Attempt fails on break',
      ],
      [
        'successDespiteBreak',
        'FABRICATE.Admin.Manager.Environment.Rules.ToolSuccessDespiteBreak',
        'Attempt succeeds despite break',
      ],
    ],
    effective: {
      failureOnBreak: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.ToolFailureOnBreak',
        'A broken tool fails the attempt.',
      ],
      successDespiteBreak: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.ToolSuccessDespiteBreak',
        'The attempt succeeds and reports the broken tool.',
      ],
    },
  },
  {
    field: 'dropModifierMode',
    id: 'manager-gathering-rule-drop-modifier-mode',
    icon: 'fas fa-percent',
    title: ['FABRICATE.Admin.Manager.Environment.Rules.DropModifierMode', 'Modifier mode'],
    help: [
      'FABRICATE.Admin.Manager.Environment.Rules.DropModifierModeDescription',
      'How every drop and event modifier adjusts a chance.',
    ],
    options: [
      [
        'additive',
        'FABRICATE.Admin.Manager.Environment.Rules.DropModifierModeAdditive',
        'Additive (percentage points)',
      ],
      [
        'multiplicative',
        'FABRICATE.Admin.Manager.Environment.Rules.DropModifierModeMultiplicative',
        'Multiplicative (scale by percentage)',
      ],
    ],
    effective: {
      additive: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.ModifierAdditive',
        'A +10 modifier lifts a 40% chance to 50%.',
      ],
      multiplicative: [
        'FABRICATE.Admin.Manager.Environment.Rules.Effective.ModifierMultiplicative',
        'A +10 modifier lifts a 40% chance to 44%.',
      ],
    },
  },
]);

/**
 * `rule` with its copy localized by `text(key, fallback)` and its options as `{ value, label }`.
 * Its `effective` becomes the line for each value.
 */
export function localizeRule(rule, text) {
  return {
    ...rule,
    title: text(...rule.title),
    help: text(...rule.help),
    forcedOnly: rule.forcedOnly ? text(...rule.forcedOnly) : '',
    options: rule.options.map(([value, key, fallback]) => ({ value, label: text(key, fallback) })),
    effective: Object.fromEntries(
      Object.entries(rule.effective).map(([value, copy]) => [value, text(...copy)])
    ),
  };
}
