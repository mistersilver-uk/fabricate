/**
 * A gathering world of one crafting system per case, each with its own task library, that the
 * mode-world characterization drives through real composition and the real engine.
 */

const COMPONENTS = [
  { id: 'scrap', name: 'Scrap', difficulty: 1 },
  { id: 'ore', name: 'Ore', difficulty: 1 },
  { id: 'gem', name: 'Gem', difficulty: 1 },
];

const NODES = { enabled: true, max: 3, depletionTiming: 'onAttempt' };

function group(id, componentId, quantity = 1) {
  return { id, name: id, results: [{ id: `${id}-r`, componentId, quantity }] };
}

function row(id, componentId, dropRate) {
  return { id, componentId, quantity: 1, dropRate, enabled: true };
}

function task(id, resolutionMode, fields = {}) {
  return {
    id,
    name: id,
    enabled: true,
    resolutionMode,
    staminaCost: 1,
    nodes: NODES,
    resultGroups: [],
    dropRows: [],
    ...fields,
  };
}

const d100Task = (id) =>
  task(id, 'd100', { dropRows: [row(`${id}-a`, 'scrap', 60), row(`${id}-b`, 'ore', 50)] });
const straightTask = (id) => task(id, 'straight', { resultGroups: [group(`${id}-g`, 'scrap', 2)] });
const routedTask = (id) => task(id, 'routed', { resultGroups: [group('Yield', 'ore')] });
const progressiveTask = (id) =>
  task(id, 'progressive', {
    resultGroups: [
      {
        id: `${id}-g`,
        name: 'Stages',
        results: [
          { id: `${id}-s1`, componentId: 'scrap', quantity: 1 },
          { id: `${id}-s2`, componentId: 'ore', quantity: 1 },
        ],
      },
    ],
  });

// Three rows one roll of 75 clears together: thresholds 11, 71 and 41.
const threeRowTask = (id) =>
  task(id, 'd100', {
    dropRows: [row(`${id}-a`, 'scrap', 90), row(`${id}-b`, 'ore', 30), row(`${id}-c`, 'gem', 60)],
  });

// One 25% row under +10, +15 and -7 biome modifiers: 33% when strongest of each, 43% when
// cumulative and 40% when dominant, so rolls of 60 and 62 tell the three apart.
const BIOMES = ['grassland', 'forest', 'cave'];
const biomeTask = (id) =>
  task(id, 'd100', {
    dropRows: [
      {
        ...row(`${id}-a`, 'gem', 25),
        conditionModifiers: {
          biome: [
            { id: 'bm-grassland', conditionId: 'grassland', value: 10 },
            { id: 'bm-forest', conditionId: 'forest', value: 15 },
            { id: 'bm-cave', conditionId: 'cave', value: -7 },
          ],
        },
      },
    ],
  });

// One 50% row under a +20 forest modifier: 70% additive, 60% multiplicative; a roll of 35 splits.
const forestTask = (id) =>
  task(id, 'd100', {
    dropRows: [
      {
        ...row(`${id}-a`, 'gem', 50),
        conditionModifiers: { biome: [{ id: 'bm-forest', conditionId: 'forest', value: 20 }] },
      },
    ],
  });

const event = (id, dropRate) => ({ id, name: id, enabled: true, dropRate });

function biomeCase(aggregation) {
  return {
    label: `biome modifiers ${aggregation}`,
    slice: { rules: { rewardSelectionMode: 'allDrops', biomeModifierAggregation: aggregation } },
    environment: { biomes: BIOMES },
    tasks: [biomeTask(`biome-${aggregation}`)],
    attempts: [
      { taskId: `biome-${aggregation}`, rolls: [60] },
      { taskId: `biome-${aggregation}`, rolls: [62] },
    ],
  };
}

// A blind site of one d100 task and one event that fails the attempt: event rolls of 10 and 90
// give a success and a failure. The reveal keys name who each reveal was recorded for.
function revealCase(revealPolicy, revealScope, label = `${revealPolicy} to ${revealScope}`) {
  const id = `reveal-${revealPolicy}-${revealScope}`;
  return {
    label: `blind reveal ${label}`,
    slice: {
      rules: { eventPolicy: 'failureWithEvent', revealPolicy, revealScope },
      events: [event(`${id}-event`, 50)],
    },
    environment: { selectionMode: 'blind' },
    observe: ['reveals'],
    tasks: [task(id, 'd100', { dropRows: [row(`${id}-a`, 'scrap', 50)] })],
    attempts: [
      { taskId: null, rolls: [90, 10] },
      { taskId: null, rolls: [90, 90] },
    ],
  };
}

// A routed task whose one library tool breaks on every attempt.
function toolCase(toolBreakagePolicy) {
  const id = `tools-${toolBreakagePolicy}`;
  return {
    label: `tool breakage ${toolBreakagePolicy}`,
    slice: { rules: { toolBreakagePolicy } },
    system: { tools: [{ id: 'tool-axe', name: 'Axe', componentId: 'scrap', enabled: true }] },
    toolBreakage: {
      plan: async () => [{ toolId: 'tool-axe', broken: true }],
      apply: async () => [],
    },
    tasks: [{ ...routedTask(id), toolIds: ['tool-axe'] }],
    attempts: [{ taskId: id, rollTotal: 18 }],
  };
}

// A blind site whose one task costs more stamina than the gatherer has.
function blindGateCase(blindCandidateGate) {
  const id = `gate-${blindCandidateGate}`;
  return {
    label: `blind candidate gate ${blindCandidateGate}`,
    slice: { rules: { rewardSelectionMode: 'allDrops', blindCandidateGate } },
    environment: { selectionMode: 'blind' },
    observe: ['refusal'],
    tasks: [{ ...d100Task(id), staminaCost: 10 }],
    attempts: [{ taskId: null, rolls: [90] }],
  };
}

/** A system check with routed and progressive rules, and `enabled: true` unless `noFlag`. */
export function systemCheck({ noFlag = false } = {}) {
  return {
    ...(!noFlag && { enabled: true }),
    routed: {
      rollFormula: '1d20',
      dc: 15,
      type: 'relative',
      thresholdMode: 'meet',
      relativeOutcomes: [
        { id: 'tier-Yield', name: 'Yield', success: true, dc: 0 },
        { id: 'tier-Ruined', name: 'Ruined', success: false, dc: -10 },
      ],
      checkBreakage: { triggers: [] },
    },
    progressive: { rollFormula: '1d20', awardMode: 'equal' },
  };
}

/**
 * Each case: the system's tasks, whether its check stores no `enabled` flag, and the attempts to
 * run, each with its scripted d100 faces and the routed or progressive roll total. A case may also
 * carry its stored `slice` fields, `environment` and `system` overrides, a `toolBreakage` double,
 * and the extra fields it `observe`s.
 */
export const WORLD_CASES = [
  {
    label: 'uniform d100',
    tasks: [d100Task('d100-a'), d100Task('d100-b')],
    attempts: [
      { taskId: 'd100-a', rolls: [40, 30] },
      { taskId: 'd100-b', rolls: [80, 80] },
      { taskId: 'd100-a', rolls: [40, 30], timed: true },
    ],
  },
  {
    label: 'uniform routed',
    tasks: [routedTask('routed-a'), routedTask('routed-b')],
    attempts: [
      { taskId: 'routed-a', rollTotal: 18 },
      { taskId: 'routed-b', rollTotal: 3 },
      { taskId: 'routed-a', rollTotal: 18, timed: true },
    ],
  },
  {
    label: 'mixed',
    tasks: [d100Task('mixed-d100-a'), d100Task('mixed-d100-b'), straightTask('mixed-straight')],
    attempts: [
      { taskId: 'mixed-d100-a', rolls: [40, 30] },
      { taskId: 'mixed-straight' },
      { taskId: 'mixed-straight', timed: true },
    ],
  },
  {
    label: 'tied',
    tasks: [routedTask('tied-routed'), progressiveTask('tied-progressive')],
    attempts: [
      { taskId: 'tied-routed', rollTotal: 18 },
      { taskId: 'tied-progressive', rollTotal: 18 },
    ],
  },
  {
    label: 'straight only, no check flag',
    noCheckFlag: true,
    tasks: [straightTask('straight-a'), straightTask('straight-b')],
    attempts: [{ taskId: 'straight-a' }, { taskId: 'straight-b', timed: true }],
  },
  {
    label: 'rewards highest ranked',
    slice: { rules: { rewardSelectionMode: 'highestRankedDrop' } },
    tasks: [threeRowTask('rewards-highest')],
    attempts: [{ taskId: 'rewards-highest', rolls: [75] }],
  },
  {
    label: 'events highest ranked, success with event',
    slice: {
      rules: {
        rewardSelectionMode: 'allDrops',
        eventSelectionMode: 'highestRankedDrop',
        eventPolicy: 'successWithEvent',
      },
      events: [event('event-a', 50), event('event-b', 50)],
    },
    observe: ['events'],
    tasks: [threeRowTask('events-highest')],
    attempts: [{ taskId: 'events-highest', rolls: [75, 80, 80] }],
  },
  biomeCase('strongestOfEach'),
  biomeCase('cumulative'),
  biomeCase('dominant'),
  {
    label: 'drop modifiers multiplicative',
    slice: { rules: { rewardSelectionMode: 'allDrops', dropModifierMode: 'multiplicative' } },
    environment: { biomes: ['forest'] },
    tasks: [forestTask('modifiers-multiplicative')],
    attempts: [{ taskId: 'modifiers-multiplicative', rolls: [35] }],
  },
  {
    label: 'drop modifiers additive',
    slice: { rules: { rewardSelectionMode: 'allDrops', dropModifierMode: 'additive' } },
    environment: { biomes: ['forest'] },
    tasks: [forestTask('modifiers-additive')],
    attempts: [{ taskId: 'modifiers-additive', rolls: [35] }],
  },
  revealCase('onSuccess', 'actor'),
  revealCase('onAttempt', 'user'),
  // The gatherer is in no party, so the party scope falls back to the actor's own key.
  revealCase('onAttempt', 'party', 'onAttempt to party, with no party: the actor fallback'),
  revealCase('onAttempt', 'global'),
  toolCase('failureOnBreak'),
  toolCase('successDespiteBreak'),
  blindGateCase('attemptableOnly'),
  blindGateCase('allMatching'),
];

export { COMPONENTS };
