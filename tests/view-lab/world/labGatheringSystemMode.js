/**
 * The `gatheringSystemMode` lab flag: Herbalism's gathering slice stores a system mode, so
 * Gathering settings hosts the mode cards. Every seed gives the system a routed formula, Scrape
 * Ridge Moss a Success group, and switches Cut Icecap Fronds off with one, so a Routed change
 * names a ready task and a returning one beside those needing results.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';
import { CONSUMED_SEEDS, seedConsumed } from './labGatheringConsumed.js';
import { LADDER_SEEDS, seedLadderSteps } from './labGatheringProgressiveLadder.js';
import { seedProgressiveSteps } from './labGatheringProgressiveSteps.js';
import { seedRoutedPlayer } from './labGatheringRoutedPlayer.js';
import { SIMPLE_DETAIL_SEEDS, seedSimpleDetail } from './labGatheringSimpleDetail.js';
import { TOOL_ALTERNATIVE_SEEDS, seedToolAlternatives } from './labGatheringToolAlternatives.js';
import { seedNodeEconomy } from './labNodeEconomy.js';
import { seedNodePoolState } from './labNodePools.js';

const LONG_NAME =
  'Greenwarden Herbalism of the Seven Valleys, the Mistfen Marches and the Long Northern Reach';

// What a new system's failed attempt spends.
const NEW_COSTS = Object.freeze({ failureStamina: 'full', failureDepletesNode: false });
/** Each flag value as the stored mode, the check switch, and the system name it sets. */
const UNREADABLE_FORMULA = '1d20 + @skills.missing.level';
const SIMPLE_TRIGGERS = Object.freeze({
  mode: 'simple',
  check: true,
  rollSimple: true,
  limits: true,
  triggers: true,
});
const SEEDS = Object.freeze({
  d100: { mode: 'd100', check: true },
  simple: { mode: 'simple', check: false },
  'routed-check-off': { mode: 'routed', check: false },
  // Routed with no outcome tiers yet, and with the five the prototype draws.
  'routed-check-on': { mode: 'routed', check: true },
  'routed-tiers': { mode: 'routed', check: true, tiers: true },
  // The five tiers, and a failure result the Rules tab's Map failure tiers reads as on.
  'routed-failure-tiers': { mode: 'routed', check: true, tiers: true, policy: 'perRecord' },
  // One DC for every attempt, and a fixed-type check routing on its roll bands.
  'routed-dc-system': { mode: 'routed', check: true, tiers: true, dcScope: 'system' },
  // The six task difficulty tiers the prototype draws, and the same stored under one DC.
  'routed-difficulty-tiers': { mode: 'routed', check: true, tiers: true, difficultyTiers: true },
  'routed-dc-system-difficulty-tiers': {
    mode: 'routed',
    check: true,
    tiers: true,
    difficultyTiers: true,
    dcScope: 'system',
  },
  // A check formula reading a value the gatherer does not have, which refuses every attempt.
  'routed-unreadable': { mode: 'routed', check: true, tiers: true, formula: UNREADABLE_FORMULA },
  'routed-fixed': { mode: 'routed', check: true, fixedBands: true },
  // The five tiers and a trigger forcing an event the library no longer has.
  'routed-forced-event': { mode: 'routed', check: true, tiers: true, forcedEvent: 'hb-event-gone' },
  // Triggers in each mode, with stamina and nodes on unless the seed says off (`TRIGGER_SETS`).
  'simple-triggers': SIMPLE_TRIGGERS,
  'simple-triggers-limits-off': { mode: 'simple', check: true, rollSimple: true, triggers: true },
  'simple-triggers-no-events': { ...SIMPLE_TRIGGERS, noEvents: true },
  'routed-triggers': { mode: 'routed', check: true, tiers: true, limits: true, triggers: true },
  // The same, with Forage for Herbs holding a result set for each success tier, so it resolves.
  'routed-sandbox': {
    mode: 'routed',
    check: true,
    tiers: true,
    limits: true,
    triggers: true,
    tierSets: true,
  },
  // The task editor's try-out roll on Forage: every success tier assigned, the DC raised so the
  // roll fails, and the tier the roll lands in assigned to no set.
  'routed-try': { mode: 'routed', check: true, tiers: true, tierSets: true },
  'routed-try-failure': { mode: 'routed', check: true, tiers: true, tierSets: true, dc: 30 },
  'routed-try-unassigned': {
    mode: 'routed',
    check: true,
    tiers: true,
    tierSets: true,
    unsetTier: 'Rich',
  },
  'routed-fixed-triggers': { mode: 'routed', check: true, fixedBands: true, triggers: true },
  'progressive-triggers': { mode: 'progressive', check: true, limits: true, triggers: true },
  'd100-triggers': { mode: 'd100', check: true, limits: true, triggers: true },
  // Cut Icecap Fronds still requiring a tool the library no longer has.
  'd100-removed-tool': { mode: 'd100', check: true, removedTool: 'hb-task-icecap' },
  // Simple with its own check on: Tend the Slow Bloom rolls 1d20 against DC 15 (see `rollSimple`).
  'simple-check-on': { mode: 'simple', check: true, rollSimple: true },
  // The same, with results on failure off, with no formula, and with one that cannot evaluate.
  'simple-failure-off': { mode: 'simple', check: true, rollSimple: true, policy: 'never' },
  // The same Failure set with the check off, and with a result amount of 0 that blocks Save.
  'simple-check-off': { mode: 'simple', check: false, rollSimple: true },
  'simple-failure-broken': { mode: 'simple', check: true, rollSimple: true, brokenFailure: true },
  'simple-no-formula': { mode: 'simple', check: true, rollSimple: true, simpleFormula: '' },
  'simple-bad-formula': { mode: 'simple', check: true, rollSimple: true, simpleFormula: '1d20 +' },
  // An older task holding two success sets beside its Failure set.
  'simple-several-sets': { mode: 'simple', check: true, rollSimple: true, secondSuccess: true },
  // A Success set paying gold beside its bark and a Failure set paying copper, currency on.
  'simple-currency': { mode: 'simple', check: true, rollSimple: true, currency: true },
  // The same task after the system's currency was switched off.
  'simple-currency-off': {
    mode: 'simple',
    check: true,
    rollSimple: true,
    currency: true,
    currencyOff: true,
  },
  'simple-dc-system': { mode: 'simple', check: true, rollSimple: true, dcScope: 'system' },
  'simple-difficulty-tiers': {
    mode: 'simple',
    check: true,
    rollSimple: true,
    difficultyTiers: true,
  },
  progressive: { mode: 'progressive', check: true },
  // The award cards: the highest step only under Must beat, and a partial award.
  'progressive-highest': {
    mode: 'progressive',
    check: true,
    award: { awardMode: 'exceed', awardStages: 'highest' },
  },
  'progressive-partial': { mode: 'progressive', check: true, award: { awardMode: 'partial' } },
  // The Rules tab's Component complications switch off.
  'progressive-complications-off': { mode: 'progressive', check: true, complicationsOff: true },
  // Events keep the two rarest hits, so the event limit stepper shows: read-only with events off.
  'progressive-limited-rarest': {
    mode: 'progressive',
    check: true,
    rules: 'limitedRarestDrops',
    eventsOff: true,
  },
  'progressive-events-on': {
    mode: 'progressive',
    check: true,
    rules: 'limitedRarestDrops',
    eventsOn: true,
  },
  // Events off, as the 1.40.0 upgrade keeps them: the Rules switch and Readiness's finding.
  'progressive-events-off': { mode: 'progressive', check: true, eventsOff: true },
  'progressive-unreadable': { mode: 'progressive', check: true, formula: UNREADABLE_FORMULA },
  'd100-check-off': { mode: 'd100', check: false },
  // The d100 failure rule: a natural 1, and a face below 15.
  'd100-natural1': { mode: 'd100', check: true, d100: { failureRule: 'natural1' } },
  'd100-threshold': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'threshold', failureBelow: 15 },
  },
  'd100-long': { mode: 'd100', check: true, name: LONG_NAME },
  // Scrape Ridge Moss keeps a Failure set from Simple under a natural 1, awarded and then not.
  'd100-failure-set': { mode: 'd100', check: true, d100: { failureRule: 'natural1' }, kept: true },
  // Scrape Ridge Moss's one drop row rolls its amount.
  'd100-dice-drop': { mode: 'd100', check: true, diceDrop: '1d4 + 1' },
  // The same row rolling a long expression, which its Count column reads whole on one line.
  'd100-dice-long': { mode: 'd100', check: true, diceDrop: '2d6 + @abilities.str.mod' },
  // A 5% Frostcap ranked under the 100% Bitterbark, which always hits too: never granted.
  'd100-never-granted': { mode: 'd100', check: true, rarerBelow: true },
  // Results on failure off and no Failure set held: the Failure tab says why a failure awards nothing.
  'd100-failure-none': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'natural1' },
    policy: 'never',
  },
  // The same task with two events tied to failing: the wolves always come, the storm shifts.
  'd100-failure-events': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'natural1' },
    kept: true,
    failureEvents: [
      { id: 'lab-tie-wolves', eventId: 'hb-event-wolves', mode: 'forced' },
      { id: 'lab-tie-storm', eventId: 'hb-event-storm', mode: 'chance', value: 25 },
    ],
  },
  // The same ties on a system with no events, whose Add event says why it cannot add.
  'd100-failure-no-events': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'natural1' },
    noEvents: true,
  },
  // No failure rule and no trigger: the task's Failure set and ties are held on Drops.
  'd100-failure-held': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'none' },
    kept: true,
    failureEvents: [{ id: 'lab-tie-wolves', eventId: 'hb-event-wolves', mode: 'forced' }],
  },
  // Only an event fails an attempt, which reads no tie: the Failure tab offers only their removal.
  'd100-failure-events-only': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'none' },
    eventPolicy: 'failureWithEvent',
    failureEvents: [{ id: 'lab-tie-wolves', eventId: 'hb-event-wolves', mode: 'forced' }],
  },
  // The kept Failure set pays 5 copper beside its herbs, currency on.
  'd100-failure-currency': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'natural1' },
    kept: true,
    currency: true,
  },
  // The same copper while nothing fails and currency is off: the held set stops every attempt.
  'd100-failure-held-blocks': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'none' },
    kept: true,
    currency: true,
    currencyOff: true,
  },
  'd100-failure-set-off': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'natural1' },
    kept: true,
    policy: 'never',
  },
  // The d100 rail: an 80% Frostcap under the 100% Bitterbark, so a face hits both and one is kept;
  // its Failure set and two ties for the Failure rail; and a bar of 99 that fails nearly every face.
  'd100-try': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'natural1' },
    kept: true,
    rarerBelow: 80,
    failureEvents: [
      { id: 'lab-tie-wolves', eventId: 'hb-event-wolves', mode: 'forced' },
      { id: 'lab-tie-storm', eventId: 'hb-event-storm', mode: 'chance', value: 25 },
    ],
  },
  // The same rail, its Frostcap under a name long enough to wrap in a 640px dock.
  'd100-try-long': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'natural1' },
    rarerBelow: 80,
    longRuleName: true,
  },
  'd100-try-fail': {
    mode: 'd100',
    check: true,
    d100: { failureRule: 'threshold', failureBelow: 99 },
    kept: true,
    rarerBelow: 80,
  },
  // On failure in each mode, stamina and nodes on, with a new system's failure costs.
  'd100-on-failure': { mode: 'd100', check: true, limits: true, failureCosts: NEW_COSTS },
  'routed-on-failure': { mode: 'routed', check: true, limits: true, failureCosts: NEW_COSTS },
  'simple-on-failure': {
    mode: 'simple',
    check: true,
    rollSimple: true,
    policy: 'never',
    limits: true,
    failureCosts: NEW_COSTS,
  },
  'progressive-on-failure': {
    mode: 'progressive',
    check: true,
    limits: true,
    failureCosts: NEW_COSTS,
  },
  // Half the stamina spent and the node still depleted on a failed attempt.
  'routed-failure-half': {
    mode: 'routed',
    check: true,
    limits: true,
    failureCosts: { failureStamina: 'half', failureDepletesNode: true },
  },
  // The same values kept while stamina and resource nodes are off.
  'routed-failure-half-off': {
    mode: 'routed',
    check: true,
    failureCosts: { failureStamina: 'half', failureDepletesNode: true },
  },
  // Every Herbalism environment switched off, so nothing can be attempted and nothing is blocked.
  'd100-idle': { mode: 'd100', check: true, idle: true },
  // Stamina and resource nodes on, Forage's pool never regenerating, run dry in two places.
  'd100-economy': { mode: 'd100', check: true, economy: true },
  // Nodes on, and both of Shadow Thicket's undiscovered tasks run dry there, so the blind place is blocked.
  'd100-blind-blocked': { mode: 'd100', check: true, blindBlocked: true },
  // Rewards and Events both keep the two rarest hits, so both limit steppers show.
  'd100-limited-rarest': { mode: 'd100', check: true, rules: 'limitedRarestDrops' },
  // Herbalism takes part in realms and travel, so the snapshot shows the party realm.
  'd100-realms': { mode: 'd100', check: true, realms: true },
  // No gathering task authored yet, and every environment off, which an empty one would block.
  'd100-empty': { mode: 'd100', check: true, empty: true, idle: true },
  // Draw Spring Water keeps no drop rule, so its odds find nothing.
  'd100-bare-task': { mode: 'd100', check: true, bare: 'hb-task-spring' },
  // Every task authored twice, so the odds table holds two pages.
  'd100-many-tasks': { mode: 'd100', check: true, twice: true },
  // Cut Icecap Fronds also loses its drop rows, so it cannot be switched on under d100.
  'd100-waiting': { mode: 'd100', check: true, waiting: true },
  // The longest callout: a long task and system name, and the reason with the longest copy.
  'd100-waiting-long': {
    mode: 'd100',
    check: true,
    waiting: true,
    name: LONG_NAME,
    marker: { mode: 'straight', reason: 'limitedRewards' },
    taskName: 'Cut Icecap Fronds from the Frozen Shelf below the Glass-Cold Northern Falls',
  },
});

const tier = (id, name, dc, success) => ({ id: `hb-tier-${id}`, name, dc, success });
const FIXED_BANDS = Object.freeze([
  { id: 'hb-band-miss', name: 'Missed', start: 1, end: 9, success: false },
  { id: 'hb-band-found', name: 'Found', start: 10, end: 20, success: true },
]);
const ROUTED_TIERS = Object.freeze([
  tier('barren', 'Barren', -10, false),
  tier('meagre', 'Meagre', -5, true),
  tier('steady', 'Steady', 0, true),
  tier('rich', 'Rich', 5, true),
  tier('bountiful', 'Bountiful', 10, true),
]);

/** The task difficulty tiers a task picks from, as the prototype names them. */
const DIFFICULTY_TIERS = Object.freeze(
  [
    ['trivial', 'Trivial', 5],
    ['easy', 'Easy', 10],
    ['moderate', 'Moderate', 15],
    ['hard', 'Hard', 20],
    ['formidable', 'Formidable', 25],
    ['legendary', 'Legendary', 30],
  ].map(([id, name, dc]) => Object.freeze({ id: `hb-difficulty-${id}`, name, dc }))
);
const difficultyTiers = (seed) =>
  seed.difficultyTiers ? { tiers: DIFFICULTY_TIERS.map((entry) => ({ ...entry })) } : {};

const successGroup = (id, componentId) => [
  { id: `${id}-success`, name: 'Success', results: [{ componentId, quantity: 1 }] },
];

/** A result set named for each success tier, so a Routed attempt on the task always resolves. */
const tierSets = (id, componentId, unset = null) =>
  ROUTED_TIERS.filter((entry) => entry.success && entry.name !== unset).map((entry) => ({
    ...successGroup(`${id}-${entry.id}`, componentId)[0],
    name: entry.name,
  }));

/** Herbalism's tasks with the two authored for other modes, as new objects. */
function seededTasks(tasks, { waiting = false, marker = null, taskName = null, ...seed } = {}) {
  return tasks.map((task) => {
    if (seed.tierSets && task.id === 'hb-task-forage') {
      return { ...task, resultGroups: tierSets(task.id, 'hb-moonleaf', seed.unsetTier) };
    }
    if (task.id === 'hb-task-ridgemoss') {
      return { ...task, resultGroups: successGroup(task.id, 'hb-bitterbark') };
    }
    if (task.id !== 'hb-task-icecap') return task;
    const modeSwitchOff = marker ?? { mode: 'routed', reason: 'otherMode' };
    const marked = { ...task, modeSwitchOff, resultGroups: successGroup(task.id, 'hb-frostcap') };
    if (taskName) marked.name = taskName;
    return waiting ? { ...marked, dropRows: [] } : marked;
  });
}

/**
 * The `gatheringNotUpgraded` lab flag, applied after the boot's migrations: the world's migration
 * version falls back below `1.38.0` and no slice stores a mode, as in a world whose upgrade has not
 * finished. Every task has no mode, so the listing blocks each one on the not-upgraded reason.
 *
 * @param {{ get: Function, set: Function }} settings The shim's settings map.
 * @param {(key: string) => string} keyOf The namespaced key of a Fabricate setting.
 */
export function holdGatheringModeUpgrade(settings, keyOf) {
  settings.set(keyOf('migrationVersion'), '1.37.0');
  const config = structuredClone(settings.get(keyOf('gatheringConfig')));
  for (const slice of Object.values(config?.systems ?? {})) delete slice.resolutionMode;
  settings.set(keyOf('gatheringConfig'), config);
}

const FORAGE = 'hb-task-forage';

/** Stamina and nodes on, Forage a never-regenerating pool, emptied in the grove and the thicket,
 * which each still offer another task, so nothing is blocked. */
function exhaustForage(content, slice) {
  slice.economy = { ...slice.economy, stamina: { enabled: true }, nodes: { enabled: true } };
  const nodes = { enabled: true, max: 3, depletionTiming: 'onSuccess' };
  const respawn = { policy: 'nonRegenerating' };
  slice.tasks = slice.tasks.map((task) =>
    task.id === FORAGE ? { ...task, nodes: { ...nodes, respawn } } : task
  );
  for (const environment of content.environments) {
    if (!['hb-env-grove', 'hb-env-thicket'].includes(environment.id)) continue;
    environment.nodeRuntime = { ...environment.nodeRuntime, [FORAGE]: { current: 0 } };
  }
}

/** Nodes on, and every task Shadow Thicket draws from emptied there, so no blind attempt can run. */
function exhaustThicket(content, slice) {
  slice.economy = { ...slice.economy, nodes: { enabled: true } };
  const drawn = new Set(['hb-task-forage', 'hb-task-fungi']);
  const nodes = {
    enabled: true,
    max: 3,
    depletionTiming: 'onSuccess',
    respawn: { policy: 'manual' },
  };
  slice.tasks = slice.tasks.map((task) => (drawn.has(task.id) ? { ...task, nodes } : task));
  const thicket = content.environments.find((environment) => environment.id === 'hb-env-thicket');
  thicket.nodeRuntime = Object.fromEntries([...drawn].map((id) => [id, { current: 0 }]));
}

/**
 * The `d100-economy` seed's never-regenerating pool, set again after the boot's migrations: the
 * lab runs every migration on its seed, and the respawn-mode migration predates
 * `nonRegenerating`, so it reads the policy as `manual`.
 *
 * @param {{ get: Function, set: Function }} settings The shim's settings map.
 * @param {(key: string) => string} keyOf The namespaced key of a Fabricate setting.
 * @param {string|null} flag The `gatheringSystemMode` lab flag.
 */
export function restoreNonRegeneratingPoolAfterBoot(settings, keyOf, flag) {
  if (!SEEDS[flag]?.economy) return;
  const config = structuredClone(settings.get(keyOf('gatheringConfig')));
  const slice = config?.systems?.[LAB_SYSTEM_IDS.HERBALISM];
  if (!slice) return;
  slice.tasks = slice.tasks.map((task) =>
    task.id === FORAGE
      ? { ...task, nodes: { ...task.nodes, respawn: { policy: 'nonRegenerating' } } }
      : task
  );
  settings.set(keyOf('gatheringConfig'), config);
}

/** What `event-conditions` gives Old Karrun Mine's events: criteria to match and tiers above Safe. */
const EVENT_CONDITIONS = Object.freeze({
  'sm-event-collapse': {
    dangerTags: ['dangerous', 'hazardous'],
    weather: ['rain', 'storm'],
    timeOfDay: ['night'],
    biomes: ['underground', 'forest'],
  },
  'sm-event-firedamp': {
    dangerTags: ['deadly', 'hazardous'],
    weather: ['clear'],
    timeOfDay: ['day', 'night'],
  },
  'sm-event-floodwater': { dangerTags: ['unsafe', 'hazardous'], biomes: ['underground'] },
});
/**
 * The risk each environment reads at, so the cards and headers draw every tone. The store keeps
 * four levels, and an event is eligible only up to its environment's danger, so Old Karrun Mine is
 * Extreme to list events as dangerous as Deadly.
 */
const ENVIRONMENT_RISKS = Object.freeze({
  'hb-env-thicket': 'hazardous',
  'hb-env-ridge': 'unsafe',
  'sm-env-mine': 'extreme',
  'sm-env-deepvault': 'extreme',
});

/**
 * The `event-conditions` value of the same flag: Old Karrun Mine's events carry weather, time of
 * day and biome criteria and danger tags above Safe, and each environment a stored risk.
 * Replaces the arrays, as the lab's authored ones are shared between builds.
 */
function seedEventConditions(content) {
  const withConditions = (events) =>
    events.map((event) => ({ ...event, ...EVENT_CONDITIONS[event.id] }));
  content.gatheringConfig.events = withConditions(content.gatheringConfig.events);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.SMITHING];
  slice.events = withConditions(slice.events);
  content.environments = content.environments.map((environment) => ({
    ...environment,
    ...(ENVIRONMENT_RISKS[environment.id] && {
      risk: ENVIRONMENT_RISKS[environment.id],
      dangerTags: [ENVIRONMENT_RISKS[environment.id]],
    }),
  }));
}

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
function withTriggers(slotValue, seed) {
  if (!seed.triggers) return slotValue;
  return { ...slotValue, checkBreakage: { triggers: TRIGGER_SETS[seed.mode]() } };
}

const forcingTrigger = (forceEventId) => ({
  id: 'hb-trigger-forced',
  condition: { type: 'rollTotal', operator: '>=', value: 20 },
  outcome: 'none',
  breakTools: false,
  forceEventId,
});

/** The system's gathering check with the seed's mode, tiers and failure policy written in. */
function seededCheck(check, seed) {
  const triggered = (mode, slotValue) =>
    seed.mode === mode ? withTriggers(slotValue, seed) : slotValue;
  return {
    ...check,
    enabled: seed.check,
    routed: triggered('routed', {
      rollFormula: seed.formula ?? '1d20 + @skills.nat.total',
      ...(seed.tiers && {
        dc: seed.dc ?? 15,
        relativeOutcomes: ROUTED_TIERS.map((entry) => ({ ...entry })),
      }),
      ...(seed.fixedBands && {
        type: 'fixed',
        fixedOutcomes: FIXED_BANDS.map((band) => ({ ...band })),
      }),
      ...(seed.dcScope && { dcScope: seed.dcScope }),
      ...difficultyTiers(seed),
      ...(seed.forcedEvent && { checkBreakage: { triggers: [forcingTrigger(seed.forcedEvent)] } }),
    }),
    ...(seed.mode === 'progressive' && {
      progressive: triggered('progressive', {
        rollFormula: seed.formula ?? '1d20 + @skills.nat.total',
        ...seed.award,
      }),
    }),
    ...(seed.policy && { failureResultPolicy: seed.policy }),
    ...((seed.d100 || seed.triggers) && {
      d100: triggered('d100', seed.d100 ?? { ...check.d100 }),
    }),
    ...seed.failureCosts,
  };
}

const SLOWBLOOM = 'hb-task-slowbloom';

/** A currency result paying `quantity` of `unit`. */
const coins = (id, unit, quantity) => ({
  id: `lab-gathering-${id}`,
  kind: 'currency',
  unit,
  quantity,
});

/**
 * Simple's own check, 1d20 (or the seed's formula) against DC 15, and Tend the Slow Bloom stamped to roll it, with a
 * Failure set beside its success set. Its run is the Journal's check-prompt run, which looks its
 * task up as the routed one, so `labCaseMode` keeps that lookup: the run reads as Simple.
 */
function rollSimpleTask(content, system, seed) {
  const { simpleFormula: rollFormula = '1d20', secondSuccess, dcScope = 'task' } = seed;
  system.gatheringCraftingCheck.simple = {
    rollFormula,
    dc: 15,
    thresholdMode: 'meet',
    dcScope,
    ...difficultyTiers(seed),
  };
  const failure = {
    id: 'lab-gathering-failure',
    name: 'Failure',
    role: 'failure',
    results: [
      {
        id: 'lab-gathering-ash',
        componentId: 'hb-bitterbark',
        quantity: seed.brokenFailure ? 0 : 1,
      },
      ...(seed.currency ? [coins('coppers', 'cp', 5)] : []),
    ],
  };
  const bloom = (id, name, quantity) => ({
    id: `lab-gathering-${id}`,
    name,
    results: [{ id: `lab-gathering-${id}-bark`, componentId: 'hb-bitterbark', quantity }],
  });
  const several = [bloom('rich', 'Rich Bloom', 2), bloom('thin', 'Thin Bloom', 1)];
  const haul = { ...bloom('haul', '', 1) };
  haul.results = [...haul.results, coins('gold', 'gp', 25)];
  const extra = [...(secondSuccess ? several : []), ...(seed.currency ? [haul] : [])];
  if (seed.currency) {
    const enabled = seed.currencyOff !== true;
    system.requirements = { ...system.requirements, currency: { enabled } };
  }
  const sets = (task) => [...(task.resultGroups ?? []), ...extra, failure];
  const rolled = (task) =>
    task.id === SLOWBLOOM
      ? {
          ...task,
          resolutionMode: 'simple',
          checkEnabled: true,
          labCaseMode: 'routed',
          resultGroups: sets(task),
        }
      : task;
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map(rolled);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(rolled);
}

/** Scrape Ridge Moss's Failure set, as a Simple task keeps one: a fixed and a dice amount, and
 * 5 copper under `currency`. */
function keepFailureSet(slice, currency) {
  const failure = {
    id: 'lab-ridgemoss-failure',
    name: 'Failure',
    role: 'failure',
    results: [
      { id: 'lab-ridgemoss-frostcap', componentId: 'hb-frostcap', quantity: 1 },
      {
        id: 'lab-ridgemoss-bark',
        componentId: 'hb-bitterbark',
        quantity: 1,
        quantityFormula: '1d3',
      },
      ...(currency ? [coins('ridgemoss-coppers', 'cp', 5)] : []),
    ],
  };
  slice.tasks = slice.tasks.map((task) =>
    task.id === 'hb-task-ridgemoss'
      ? { ...task, resultGroups: [...(task.resultGroups ?? []), failure] }
      : task
  );
}

export function seedGatheringSystemMode(content, flag) {
  if (seedNodePoolState(content, flag) || seedNodeEconomy(content, flag)) return;
  if (seedProgressiveSteps(content, flag, seedGatheringSystemMode)) return;
  if (seedRoutedPlayer(content, flag, seedGatheringSystemMode)) return;
  const detail = SIMPLE_DETAIL_SEEDS[flag];
  if (detail) {
    seedGatheringSystemMode(content, detail.base);
    seedSimpleDetail(content, detail);
    return;
  }
  if (CONSUMED_SEEDS[flag]) {
    seedConsumed(content, CONSUMED_SEEDS[flag]);
    return;
  }
  if (TOOL_ALTERNATIVE_SEEDS[flag]) {
    seedToolAlternatives(content, TOOL_ALTERNATIVE_SEEDS[flag]);
    return;
  }
  if (flag === 'event-conditions') {
    seedEventConditions(content);
    return;
  }
  if (flag === 'long-component-tag') {
    // Antitoxin under a long name and a long tag, which a tag-only match shows after the name.
    const antitoxin = content.components.find((entry) => entry.id === 'hb-antitoxin');
    antitoxin.name = 'Antitoxin of the Greater Marsh Apothecaries';
    antitoxin.tags = ['potion-of-the-alchemical-reagent-guild'];
    return;
  }
  const seed = SEEDS[flag] ?? LADDER_SEEDS[flag];
  if (!seed) return;
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.resolutionMode = seed.mode;
  slice.tasks = seededTasks(slice.tasks, seed);
  if (seed.ladder) seedLadderSteps(content, slice, seed.ladder);
  system.gatheringCraftingCheck = seededCheck(system.gatheringCraftingCheck, seed);
  if (seed.name) system.name = seed.name;
  if (seed.rollSimple) rollSimpleTask(content, system, seed);
  if (seed.rollSimple && seed.triggers) {
    const check = system.gatheringCraftingCheck;
    check.simple = withTriggers(check.simple, seed);
  }
  if (seed.kept) keepFailureSet(slice, seed.currency && seed.mode === 'd100');
  if (seed.currency && seed.mode === 'd100') {
    const enabled = seed.currencyOff !== true;
    system.requirements = { ...system.requirements, currency: { enabled } };
  }
  if (seed.failureEvents) {
    const tied = (task) => ({ ...task, failureEvents: seed.failureEvents });
    slice.tasks = slice.tasks.map((task) => (task.id === 'hb-task-ridgemoss' ? tied(task) : task));
  }
  if (seed.diceDrop) {
    const rolled = (row) => ({ ...row, quantityFormula: seed.diceDrop });
    slice.tasks = slice.tasks.map((task) =>
      task.id === 'hb-task-ridgemoss' ? { ...task, dropRows: task.dropRows.map(rolled) } : task
    );
  }
  if (seed.rarerBelow) {
    const frostcap = {
      id: 'lab-ridgemoss-rare',
      componentId: 'hb-frostcap',
      quantity: 1,
      dropRate: seed.rarerBelow === true ? 5 : seed.rarerBelow,
    };
    slice.tasks = slice.tasks.map((task) =>
      task.id === 'hb-task-ridgemoss' ? { ...task, dropRows: [...task.dropRows, frostcap] } : task
    );
  }
  if (seed.longRuleName) {
    const frostcap = content.components.find((entry) => entry.id === 'hb-frostcap');
    frostcap.name = 'Moonlit Frostcap Mushroom of the Northern Ridge, Gathered at Dawn';
  }
  if (seed.economy) exhaustForage(content, slice);
  if (seed.limits) {
    slice.economy = { ...slice.economy, stamina: { enabled: true }, nodes: { enabled: true } };
  }
  if (seed.blindBlocked) exhaustThicket(content, slice);
  if (seed.noEvents) {
    slice.events = [];
    const own = (event) => event.craftingSystemId === LAB_SYSTEM_IDS.HERBALISM;
    content.gatheringConfig.events = (content.gatheringConfig.events ?? []).filter((e) => !own(e));
  }
  if (seed.realms) system.gatheringRealmSettings = { enabled: true };
  if (seed.eventPolicy) slice.rules = { ...slice.rules, eventPolicy: seed.eventPolicy };
  if (seed.rules) {
    const limits = { rewardLimit: 2, eventSelectionMode: seed.rules, eventLimit: 2 };
    slice.rules = { ...slice.rules, rewardSelectionMode: seed.rules, ...limits };
  }
  if (seed.complicationsOff) slice.rules = { ...slice.rules, progressiveComplications: false };
  if (seed.eventsOff) slice.rules = { ...slice.rules, progressiveEvents: false };
  // The boot's 1.40.0 pass keeps events off for a Progressive slice that stores no value, so an
  // events-on seed stores the stamped `true` an export writes, which normalization then drops.
  if (seed.eventsOn) slice.rules = { ...slice.rules, progressiveEvents: true };
  if (seed.empty) slice.tasks = [];
  if (seed.twice) {
    const again = (task) => ({ ...task, id: `${task.id}-again`, name: `${task.name} (again)` });
    slice.tasks = [...slice.tasks, ...slice.tasks.map(again)];
  }
  const change = (id, next) => {
    slice.tasks = slice.tasks.map((task) => (task.id === id ? next(task) : task));
  };
  if (seed.bare) change(seed.bare, (task) => ({ ...task, dropRows: [] }));
  if (seed.removedTool) {
    change(seed.removedTool, (task) => ({ ...task, toolIds: [...task.toolIds, 'hb-tool-gone'] }));
  }
  if (seed.idle) {
    for (const environment of content.environments) {
      if (environment.craftingSystemId === LAB_SYSTEM_IDS.HERBALISM) environment.enabled = false;
    }
  }
}
