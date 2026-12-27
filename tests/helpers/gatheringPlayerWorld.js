/**
 * A gathering world whose blind task holds one unique sentinel per secret, read through the real
 * rich state and engine, for the tests that prove what a player's browser receives.
 */
import { byCodePoint } from './codePointOrder.js';
import { environment, makeEngine, makeFakeActor, makeRichState } from './gathering.js';

export const SYSTEM_ID = 'system-test';
export const ENVIRONMENT_ID = 'env-test';
export const PLAYER = Object.freeze({ id: 'user-player', isGM: false });
export const GM = Object.freeze({ id: 'user-gm', isGM: true });
export const TIERS = ['dangerLevelOnly', 'encounterChance', 'full'];
export const MODES = ['simple-on', 'simple-off', 'd100', 'routed', 'progressive'];

export const SENTINEL = Object.freeze({
  task: 'sentinel-task',
  name: 'Sentinel Patch',
  description: 'sentinel-description',
  cost: 6133,
  nodeMax: 4219,
  dc: 7919,
  event: 'sentinel-event',
  failure: 'sentinel-failure',
  drop: 'sentinel-drop',
  tool: 'sentinel-tool',
  modifier: 'sentinel-modifier',
  provider: 'sentinel-provider',
  minutes: 3907,
  yield: 'sentinel-yield',
  amount: '7d13',
  failureYield: 'sentinel-failure-yield',
});

/** The Routed outcome `routedFailure` adds, failing, and the set it routes to. */
const SPOIL_TIER = Object.freeze({ id: 'tier-spoil', name: 'Spoil', success: false, dc: -5 });
const SPOILS = Object.freeze({
  id: 'spoils',
  name: 'Spoils',
  checkOutcomeIds: [SPOIL_TIER.id],
  results: [{ id: SENTINEL.failureYield, componentId: 'herb', quantity: 1 }],
});

const STAMINA = { current: 9000, max: 9000 };

export function sentinelTask(overrides = {}) {
  return {
    id: SENTINEL.task,
    name: SENTINEL.name,
    description: SENTINEL.description,
    enabled: true,
    staminaCost: SENTINEL.cost,
    nodes: {
      enabled: true,
      max: SENTINEL.nodeMax,
      current: SENTINEL.nodeMax,
      depletionTiming: 'onSuccess',
      respawn: { policy: 'nonRegenerating' },
    },
    toolIds: ['tool-axe'],
    timeRequirement: { minutes: SENTINEL.minutes },
    // Drop rows on a non-d100 task and result sets on a d100 task are inactive-mode data.
    dropRows: [
      {
        id: SENTINEL.drop,
        componentId: 'herb',
        quantity: 1,
        dropRate: 50,
        characterModifiers: [{ id: 'ref-1', modifierId: SENTINEL.modifier, operator: '+' }],
      },
    ],
    resultGroups: [
      {
        id: 'haul',
        name: 'Haul',
        checkOutcomeIds: ['tier-haul'],
        results: [
          {
            id: SENTINEL.yield,
            componentId: 'herb',
            quantity: 1,
            quantityFormula: SENTINEL.amount,
          },
        ],
      },
      {
        id: SENTINEL.failure,
        name: SENTINEL.failure,
        role: 'failure',
        results: [{ id: 'fail-r', componentId: 'herb', quantity: 1 }],
      },
    ],
    ...overrides,
  };
}

/** A second task, so the opaque row always stands for more than one candidate. */
export function plainTask(id, overrides = {}) {
  return {
    id,
    name: `Plain ${id}`,
    enabled: true,
    staminaCost: 1,
    dropRows: [{ id: `${id}-row`, componentId: 'herb', quantity: 1, dropRate: 40 }],
    resultGroups: [
      {
        id: `${id}-g`,
        name: 'Yield',
        results: [{ id: `${id}-r`, componentId: 'herb', quantity: 1 }],
      },
    ],
    ...overrides,
  };
}

function modeSlice(mode) {
  if (mode === 'simple-on' || mode === 'simple-off') return 'simple';
  return mode;
}

function gatheringCheck(mode, d100, routedFailure) {
  const spoil = routedFailure ? [SPOIL_TIER] : [];
  return {
    enabled: true,
    ...(routedFailure && { failureResultPolicy: routedFailure }),
    // An unreadable formula, as a GM can store one.
    simple: mode === 'simple-off' ? {} : { rollFormula: '1d20 + @@unreadable', dc: SENTINEL.dc },
    // A stored threshold outside 2 to 99 reads as the default bar.
    d100: d100 ?? { failureRule: 'threshold', failureBelow: 150 },
    routed: {
      rollFormula: '1d20',
      dc: SENTINEL.dc,
      type: 'relative',
      thresholdMode: 'meet',
      relativeOutcomes: [{ id: 'tier-haul', name: 'Haul', success: true, dc: 0 }, ...spoil],
      checkBreakage: { triggers: [] },
    },
    progressive: { rollFormula: '1d20', awardMode: 'equal' },
  };
}

/**
 * @param {object} [options]
 * @param {string} [options.mode] One of {@link MODES}.
 * @param {string} [options.selectionMode] `blind` or `targeted`.
 * @param {string} [options.tier] The event visibility tier.
 * @param {object[]} [options.tasks] The library tasks; the sentinel task and one plain task.
 * @param {object[]} [options.events] The library events.
 * @param {object} [options.rules] Extra slice rules.
 * @param {object} [options.env] Environment overrides.
 * @param {Function} [options.toolCheck] The tool availability check.
 * @param {object} [options.runManager] A run manager in place of the helper's fake.
 * @param {object} [options.d100] The system's d100 failure rule, in place of the default.
 * @param {object} [options.economy] The system's economy block, in place of both switches on.
 * @param {?string} [options.routedFailure] A failure-result policy: the Routed check gains a
 *   failing outcome, and the sentinel task a set it routes to, holding `SENTINEL.failureYield`.
 */
export async function playerWorld({
  mode = 'd100',
  selectionMode = 'blind',
  tier = 'full',
  tasks = [sentinelTask(), plainTask('plain-task')],
  events = [
    { id: 'event-a', name: SENTINEL.event, enabled: true, dropRate: 10 },
    { id: 'event-b', name: 'Second Event', enabled: true, dropRate: 10 },
  ],
  rules = {},
  env = {},
  toolCheck = () => ({ available: true, missing: [], failedRequirements: [] }),
  rolls = [90, 90, 90, 90, 90, 90],
  runManager = null,
  d100 = null,
  economy = { stamina: { enabled: true }, nodes: { enabled: true } },
  routedFailure = null,
} = {}) {
  const spoiled = (task) =>
    routedFailure && task.id === SENTINEL.task
      ? { ...task, resultGroups: [...task.resultGroups, structuredClone(SPOILS)] }
      : task;
  const config = {
    systems: {
      [SYSTEM_ID]: {
        resolutionMode: modeSlice(mode),
        economy,
        rules: { eventVisibility: tier, revealPolicy: 'onAttempt', revealScope: 'actor', ...rules },
        tasks: tasks.map(spoiled),
        events,
      },
    },
  };
  const modifiers = [{ id: SENTINEL.modifier, label: 'Keen Eye', expression: '2' }];
  const rich = makeRichState({ config, modifiers, rolls, evaluateExpression: async () => 2 });
  const system = {
    ...rich.system,
    tools: [{ id: 'tool-axe', name: SENTINEL.tool, componentId: 'herb', enabled: true }],
    gatheringCraftingCheck: gatheringCheck(mode, d100, routedFailure),
  };
  const actor = makeFakeActor();
  await actor.setFlag('fabricate', 'gatheringState', { stamina: { [SYSTEM_ID]: STAMINA } });
  const calls = {};
  const engine = makeEngine({
    richState: rich.service,
    env: environment({ selectionMode, ...env }),
    system,
    actingActor: actor,
    calls,
    runManager,
  });
  engine.toolAvailability = { check: toolCheck };
  return { engine, actor, service: rich.service, calls, system };
}

/** Everything a viewer's browser receives for one place: the listing and every breakdown. */
export async function playerPayload(
  world,
  viewer = PLAYER,
  taskIds = [SENTINEL.task, 'plain-task']
) {
  const listing = await world.engine.listForActor({ viewer, actor: world.actor });
  const breakdowns = [];
  for (const taskId of taskIds) {
    breakdowns.push(
      await world.engine.getTaskDropBreakdown({ environmentId: ENVIRONMENT_ID, taskId, viewer })
    );
  }
  return { listing, breakdowns };
}

/** The place's composed environment as the engine reads it, the control a seed is spelt right. */
export function composedWorld(world) {
  return world.engine._findEnvironment(ENVIRONMENT_ID);
}

/** Whether `json` holds `value`: a number only as a whole JSON number, a string anywhere. */
export function holds(json, value) {
  if (typeof value === 'number')
    return new RegExp(String.raw`(?<![\d.])${value}(?![\d.])`).test(json);
  return json.includes(value);
}

/** Every key path of a value, arrays read through as `[]`, sorted. */
export function keyPaths(value, prefix = '') {
  if (Array.isArray(value)) return value.flatMap((entry) => keyPaths(entry, `${prefix}[]`));
  if (!value || typeof value !== 'object') return prefix ? [prefix] : [];
  const paths = Object.entries(value).flatMap(([key, entry]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    const nested = keyPaths(entry, path);
    return nested.length > 0 ? nested : [path];
  });
  return [...new Set(paths)].sort(byCodePoint);
}
