/**
 * A gathering world of one crafting system per case, each with its own task library, that the
 * mode-world characterization drives through real composition and the real engine.
 */

const COMPONENTS = [
  { id: 'scrap', name: 'Scrap', difficulty: 1 },
  { id: 'ore', name: 'Ore', difficulty: 1 },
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
 * run, each with its scripted d100 faces and the routed or progressive roll total.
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
];

export { COMPONENTS };
