/** The persisted Iterative Step State: its closed key set, its bounded log, and its archive. */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { resolveStartedWith } from '../src/systems/iterative/iterativeStepStart.js';
import {
  appendAttemptEntry,
  archiveRunTerms,
  createIterativeStepState,
  findAttemptEntry,
  ITERATIVE_ARCHIVE_LOG_LIMIT,
  ITERATIVE_LOG_LIMIT,
  pendingRestOf,
  readIterativeStepState,
} from '../src/systems/iterative/iterativeStepState.js';
import { iterativeTermsEntry } from '../src/systems/iterative/iterativeTerms.js';
import { ITERATIVE_STEP_STATE_VERSION } from '../src/systems/iterative/preflightAttempt.js';
import { resolveAttempt } from '../src/systems/iterative/resolveAttempt.js';
import { fromMatchesAction } from '../src/systems/normalize/iterativeAdjustments.js';
import { ITERATIVE_LIBRARY_VERSION } from '../src/systems/normalize/iterativeLibrary.js';
import { snapshotRunTerms } from '../src/systems/runTerms.js';

import { action, cost, effect, library, state } from './helpers/iterativeAttemptFixtures.js';
import { FakeActor, setupRunManagerGlobals } from './helpers/run-manager-fakes.js';
import { scriptedRollDie } from './helpers/scriptedRollDie.js';

const STATE_KEYS = [
  'version',
  'counters',
  'statuses',
  'attemptCount',
  'sessionCount',
  'startedWith',
  'log',
  'compacted',
  'labels',
  'toolBreakOwed',
  'terminal',
  'rest',
  'circumstanceId',
];
const NULLABLE = ['compacted', 'labels', 'toolBreakOwed', 'terminal', 'rest', 'circumstanceId'];

/** A 16-character Attempt id, as the facade mints one. */
const attemptIdOf = (n) => `attempt-${String(n).padStart(8, '0')}`;

/** Pays 1 heat-fuel and adds 1 ember; every other attempt counts a session. */
const STOKE = action({
  id: 'stoke',
  usesSession: false,
  costs: [cost('fuelCost', 'fuel', '1', false)],
  effects: [effect('warm', 'ember', 'add', '1')],
});

function runAttempts(count, start = createStarted()) {
  let current = start;
  const totals = { paid: 0, changed: 0, sessions: 0 };
  for (let n = 1; n <= count; n += 1) {
    const usesSession = n % 2 === 0;
    const resolved = resolveAttempt({
      state: current,
      action: { ...STOKE, usesSession },
      stepTerms: library({ step: { ...library().step, success: [] } }),
      check: null,
      rollDie: () => 1,
    });
    assert.equal(resolved.ok, true, JSON.stringify(resolved));
    totals.paid += resolved.entry.paid.reduce((sum, row) => sum + row.delta, 0);
    totals.changed += resolved.entry.changed.reduce((sum, row) => sum + row.delta, 0);
    if (resolved.entry.sessionNumber !== null) totals.sessions += 1;
    current = appendAttemptEntry(resolved.next, resolved.entry, attemptIdOf(n));
  }
  return { state: current, totals };
}

function createStarted() {
  const die = scriptedRollDie([], { fill: 1 });
  const started = resolveStartedWith({ stepTerms: library(), rollDie: die.rollDie });
  return createIterativeStepState(started);
}

const sumRows = (rows) => rows.reduce((sum, row) => sum + (row.total ?? row.delta), 0);

describe('createIterativeStepState', () => {
  it('writes the closed key set, a scripted start included', () => {
    const die = scriptedRollDie([3]);
    const lib = library({
      instances: [{ counterId: 'heat', start: 0, startFormula: '1d6', visible: true }],
    });
    const started = resolveStartedWith({ stepTerms: lib, rollDie: die.rollDie });
    const created = createIterativeStepState(started);
    assert.deepEqual(Object.keys(created), STATE_KEYS);
    assert.deepEqual(created.counters, [{ counterId: 'heat', value: 3 }]);
    assert.deepEqual(created.startedWith, [
      { counterId: 'heat', value: 3, formulaValue: 3, rolls: [3], clamped: false },
    ]);
    assert.equal(created.attemptCount, 0);
    for (const key of NULLABLE) assert.equal(created[key], null, key);
  });
});

describe('the attempt log', () => {
  it('stamps the Attempt id as requestId and keeps the newest entries oldest first', () => {
    const { state: held } = runAttempts(3);
    assert.deepEqual(
      held.log.map((entry) => [entry.attempt, entry.requestId]),
      [1, 2, 3].map((n) => [n, attemptIdOf(n)])
    );
    assert.deepEqual(Object.keys(held.log[0]), [
      'attempt',
      'sessionNumber',
      'actionId',
      'requestId',
      'check',
      'rolls',
      'paid',
      'changed',
      'used',
      'everySession',
      'statusChanges',
      'circumstance',
    ]);
    assert.deepEqual(held.log[0].used, [], 'an action with no materials uses none');
  });

  it('keeps 25 entries after 1000 attempts and folds the rest so the totals still add up', () => {
    const { state: held, totals } = runAttempts(1000);
    assert.equal(held.log.length, ITERATIVE_LOG_LIMIT);
    assert.equal(held.compacted.attempts, 975);
    assert.equal(held.log[0].attempt, 976);
    const logged = (key) => held.log.reduce((sum, entry) => sum + sumRows(entry[key]), 0);
    assert.equal(sumRows(held.compacted.paid) + logged('paid'), totals.paid);
    assert.equal(sumRows(held.compacted.changed) + logged('changed'), totals.changed);
    const loggedSessions = held.log.filter((entry) => entry.sessionNumber !== null).length;
    assert.equal(held.compacted.sessions + loggedSessions, totals.sessions);
    assert.deepEqual(
      held.compacted.paid.map((row) => row.counterId),
      ['fuel']
    );
  });

  it('grows by at most 256 bytes past its first fold, and stays under 8 KiB', () => {
    const bytes = (count) => Buffer.byteLength(JSON.stringify(runAttempts(count).state));
    const early = bytes(ITERATIVE_LOG_LIMIT + 1);
    const late = bytes(1000);
    assert.ok(late - early <= 256, `${late} - ${early}`);
    assert.ok(late < 8 * 1024, String(late));
  });

  it('finds an entry by its Attempt id on any step, with the end it caused', () => {
    const { state: first } = runAttempts(2);
    const ended = { ...first, terminal: { kind: 'success', attempt: 2, resultGroupId: null } };
    const run = { steps: [{ iterative: ended }, { iterative: runAttempts(1).state }] };
    assert.deepEqual(findAttemptEntry(run, attemptIdOf(2)), {
      attempt: ended.log[1],
      stepEnd: ended.terminal,
      rest: null,
    });
    assert.equal(findAttemptEntry(run, attemptIdOf(1)).stepEnd, null);
    run.steps[0].iterative = { ...ended, rest: { readyAt: 5000 } };
    assert.deepEqual(findAttemptEntry(run, attemptIdOf(2)).rest, { readyAt: 5000 });
    assert.equal(findAttemptEntry(run, attemptIdOf(1)).rest, null, 'only the end began it');
    assert.equal(findAttemptEntry(run, 'never-taken'), null);
    assert.equal(findAttemptEntry(run, ''), null);
  });
});

/** Two materials: `fuel` paid by coal, then by coin, and `flux` always by sand. */
const USES = [
  {
    materialId: 'fuel',
    optionId: 'coal',
    match: { type: 'component', componentId: 'c' },
    quantity: 2,
  },
  {
    materialId: 'flux',
    optionId: 'sand',
    match: { type: 'component', componentId: 's' },
    quantity: 1,
  },
];
const COIN = {
  materialId: 'fuel',
  optionId: 'coin',
  match: { type: 'currency', unit: 'gp' },
  quantity: 5,
};

/** `count` entries using `USES`, every third paying fuel in coin, appended under their Attempt ids. */
function usedAttempts(count) {
  let current = createStarted();
  for (let n = 1; n <= count; n += 1) {
    const used = n % 3 === 0 ? [COIN, USES[1]] : USES;
    const entry = { attempt: n, sessionNumber: n, actionId: 'stoke', paid: [], changed: [], used };
    current = appendAttemptEntry(current, entry, attemptIdOf(n));
  }
  return current;
}

/** Each option's total over `log` and `compacted.used`, keyed `materialId:optionId`. */
function usedTotals(held) {
  const totals = {};
  const add = (row, amount) => {
    const key = `${row.materialId}:${row.optionId}`;
    totals[key] = (totals[key] ?? 0) + amount;
  };
  for (const row of held.compacted?.used ?? []) add(row, row.total);
  for (const row of held.log.flatMap((entry) => entry.used)) add(row, row.quantity);
  return totals;
}

describe('the material log', () => {
  it('stamps each entry with its used rows and folds them per option in first-touch order', () => {
    const held = usedAttempts(30);
    assert.deepEqual(held.log.at(-1).used, [COIN, USES[1]]);
    assert.deepEqual(
      held.compacted.used.map(({ materialId, optionId, match }) => [materialId, optionId, match]),
      [
        ['fuel', 'coal', USES[0].match],
        ['flux', 'sand', USES[1].match],
        ['fuel', 'coin', COIN.match],
      ]
    );
    assert.deepEqual(usedTotals(held), { 'fuel:coal': 40, 'flux:sand': 30, 'fuel:coin': 50 });
  });

  it('keeps the unbounded totals through the archive trim to 10', () => {
    const run = {
      termsSnapshot: { iterative: { version: 2, counters: [], actions: [] } },
      steps: [{ iterative: usedAttempts(30) }],
    };
    archiveRunTerms(run);
    const held = run.steps[0].iterative;
    assert.equal(held.log.length, ITERATIVE_ARCHIVE_LOG_LIMIT);
    assert.deepEqual(usedTotals(held), { 'fuel:coal': 40, 'flux:sand': 30, 'fuel:coin': 50 });
  });

  it('answers a replayed Attempt id with its used rows', () => {
    const run = { steps: [{ iterative: usedAttempts(3) }] };
    assert.deepEqual(findAttemptEntry(run, attemptIdOf(3)).attempt.used, [COIN, USES[1]]);
  });
});

describe('a version-1 step state', () => {
  const v1Entry = (attempt) => ({
    attempt,
    sessionNumber: attempt,
    actionId: 'stoke',
    requestId: attemptIdOf(attempt),
    check: null,
    rolls: [],
    paid: [],
    changed: [],
  });
  const v1State = (compacted) => ({
    ...state(),
    version: 1,
    log: [v1Entry(1), v1Entry(2)],
    compacted,
  });

  it('reads as this version with used on every entry, a null compacted kept null', () => {
    const read = readIterativeStepState(v1State(null));
    assert.equal(read.supported, true);
    assert.equal(read.state.version, ITERATIVE_STEP_STATE_VERSION);
    assert.equal(ITERATIVE_STEP_STATE_VERSION, 4);
    assert.deepEqual(
      read.state.log.map((entry) => entry.used),
      [[], []]
    );
    assert.equal(read.state.compacted, null);
    assert.deepEqual(
      readIterativeStepState(read.state).state,
      read.state,
      'a second read is equal'
    );
  });

  it('adds used to a non-null compacted, and a second read changes nothing', () => {
    const compacted = { attempts: 4, sessions: 4, paid: [], changed: [] };
    const read = readIterativeStepState(v1State(compacted));
    assert.deepEqual(read.state.compacted, { ...compacted, used: [], everySession: [] });
    assert.deepEqual(readIterativeStepState(read.state).state, read.state);
  });

  it('is written at this version by the next attempt, and replays with used', () => {
    const { state: next } = readIterativeStepState(v1State(null));
    const entry = { attempt: 3, sessionNumber: 3, actionId: 'stoke', paid: [], changed: [] };
    const written = appendAttemptEntry({ ...next, version: 1 }, entry, attemptIdOf(3));
    assert.equal(written.version, ITERATIVE_STEP_STATE_VERSION);
    assert.deepEqual(
      written.log.map((logged) => logged.used),
      [[], [], []]
    );
    const run = { steps: [{ iterative: v1State(null) }] };
    assert.deepEqual(findAttemptEntry(run, attemptIdOf(1)).attempt.used, []);
  });
});

describe('readIterativeStepState', () => {
  it('drops unknown keys and keeps a newer version verbatim as unsupported', () => {
    const read = readIterativeStepState({ ...state(), stray: true });
    assert.equal(read.supported, true);
    assert.deepEqual(Object.keys(read.state), STATE_KEYS);
    const future = { ...state(), version: ITERATIVE_STEP_STATE_VERSION + 1, stray: true };
    assert.deepEqual(readIterativeStepState(future), { supported: false, state: future });
    assert.equal(readIterativeStepState(undefined), null);
  });

  it('reads a version-2 state as this version with rest null', () => {
    const read = readIterativeStepState({ ...state(), version: 2 });
    assert.equal(read.supported, true);
    assert.equal(read.state.version, ITERATIVE_STEP_STATE_VERSION);
    assert.equal(read.state.rest, null);
    assert.deepEqual(readIterativeStepState(read.state).state, read.state, 'a second read');
  });

  it('reads the prior version as this version, its entries unchanged and none landed', () => {
    const entry = { ...runAttempts(1).state.log[0] };
    const previous = { ...state(), version: ITERATIVE_STEP_STATE_VERSION - 1, log: [entry] };
    const read = readIterativeStepState(structuredClone(previous));
    assert.equal(read.state.version, ITERATIVE_STEP_STATE_VERSION);
    assert.deepEqual(read.state.log, [entry]);
    assert.ok(!Object.hasOwn(read.state.log[0], 'landed'));
    assert.ok(!Object.hasOwn(read.state.log[0].check ?? {}, 'landed'));
  });

  it('keeps a rest as its readyAt alone, and anything else as null', () => {
    const rest = { readyAt: 86_400, stray: true };
    assert.deepEqual(readIterativeStepState({ ...state(), rest }).state.rest, { readyAt: 86_400 });
    for (const rest of [{}, { readyAt: 'x' }, { readyAt: NaN }, { readyAt: Infinity }]) {
      const read = readIterativeStepState({ ...state(), rest });
      assert.deepEqual(read.state.rest, { readyAt: 0 }, JSON.stringify(rest));
    }
    for (const garbage of ['soon', 7, [86_400]]) {
      assert.equal(readIterativeStepState({ ...state(), rest: garbage }).state.rest, null);
    }
  });
});

describe('the persisted flag', () => {
  let actor;
  let manager;
  beforeEach(() => {
    setupRunManagerGlobals(1000);
    actor = new FakeActor('Smith');
    globalThis.game.actors = [actor];
    manager = new CraftingRunManager();
  });

  const recipe = { id: 'recipe', craftingSystemId: 'system', getExecutionSteps: () => [{}] };

  async function persistedRun(extra = {}) {
    return manager.createRun(actor, recipe, [actor], 'gm', { lifecycleVersion: 1, ...extra });
  }

  it('keeps an explicit null for every nullable key across two rewrites', async () => {
    const run = await persistedRun();
    run.steps[0].iterative = {
      ...createStarted(),
      compacted: { attempts: 1, sessions: 0, paid: [], changed: [] },
      toolBreakOwed: { attempt: 1 },
      terminal: { kind: 'failure', attempt: 1, resultGroupId: null },
    };
    let current = await manager.updateRun(actor, run, { expectedRevision: 0 });
    for (let pass = 0; pass < 2; pass += 1) {
      current.steps[0].iterative = createStarted();
      current = await manager.updateRun(actor, current, { expectedRevision: current.runRevision });
    }
    const raw = actor.getFlag('fabricate', 'fabricate.craftingRuns').active[run.id].steps[0]
      .iterative;
    assert.deepEqual(Object.keys(raw), STATE_KEYS);
    for (const key of NULLABLE) {
      assert.ok(Object.hasOwn(raw, key) && raw[key] === null, key);
    }
  });

  it('completeRun trims each step state to 10, labels it once and drops the terms', async () => {
    const system = {
      resolutionMode: 'iterative',
      iterative: { ...library(), actions: [STOKE] },
    };
    const run = await persistedRun({
      termsSnapshot: { recipe: {}, craftingCheck: null, ...iterativeTermsEntry({}, system) },
    });
    run.steps[0].iterative = runAttempts(1000).state;
    const current = await manager.updateRun(actor, run, { expectedRevision: 0 });
    await manager.completeRun(actor, current, 'succeeded');
    const [archived] = manager.getRunHistory(actor);
    const held = archived.steps[0].iterative;
    assert.equal(archived.termsSnapshot, undefined);
    assert.equal(held.log.length, ITERATIVE_ARCHIVE_LOG_LIMIT);
    assert.equal(held.compacted.attempts, 990);
    assert.deepEqual(held.labels, {
      counters: [
        { id: 'ember', label: 'Label ember' },
        { id: 'fuel', label: 'Label fuel' },
      ],
      actions: [{ id: 'stoke', label: 'Work' }],
      circumstances: [],
    });
  });

  it('never trims or labels an unsupported state at archive', () => {
    const future = { ...runAttempts(30).state, version: ITERATIVE_STEP_STATE_VERSION + 1 };
    const run = {
      termsSnapshot: { iterative: { version: 2, counters: [], actions: [] } },
      steps: [{ iterative: structuredClone(future) }],
    };
    archiveRunTerms(run);
    assert.deepEqual(run.steps[0].iterative, future);
    assert.equal(run.termsSnapshot, undefined);
  });
});

describe('the terms snapshot', () => {
  const recipe = (stepActions) => ({
    toJSON: () => ({ id: 'recipe' }),
    iterative: { counters: [{ counterId: 'heat', start: 0, visible: true }], step: stepActions },
  });
  const system = (mode) => ({
    resolutionMode: mode,
    craftingCheck: null,
    iterative: {
      version: 2,
      counters: [
        { id: 'heat', label: 'Heat', limit: 'none' },
        { id: 'fuel', label: 'Fuel', limit: 'none' },
        { id: 'unused', label: 'Unused', limit: 'none' },
      ],
      actions: [action({ id: 'stoke', costs: [cost('c', 'fuel', '1')] }), action({ id: 'idle' })],
    },
  });

  it('carries iterative only for an iterative system', () => {
    const only = { actions: { mode: 'only', actionIds: ['stoke'] } };
    assert.equal(
      Object.hasOwn(snapshotRunTerms(recipe(only), system('simple')), 'iterative'),
      false
    );
    const terms = snapshotRunTerms(recipe(only), system('iterative'));
    assert.deepEqual(
      terms.iterative.counters.map((entry) => entry.id),
      ['heat', 'fuel']
    );
    assert.deepEqual(
      terms.iterative.actions.map((entry) => entry.id),
      ['stoke']
    );
    assert.equal(terms.iterative.version, 2);
  });

  it('never carries the session supply policy, which is read live', () => {
    const withPolicy = system('iterative');
    withPolicy.iterative.sessionSupply = { mode: 'gm', start: 1 };
    const only = { actions: { mode: 'only', actionIds: ['stoke'] } };
    const terms = snapshotRunTerms(recipe(only), withPolicy);
    assert.deepEqual(Object.keys(terms.iterative), ['version', 'counters', 'actions']);
  });

  it('carries the check switch when the library authors one, so a begun workpiece keeps it', () => {
    const checked = system('iterative');
    checked.iterative.check = { enabled: false, landingOutcomeId: 'hit' };
    const only = { actions: { mode: 'only', actionIds: ['stoke'] } };
    const terms = snapshotRunTerms(recipe(only), checked);
    assert.deepEqual(terms.iterative.check, { enabled: false, landingOutcomeId: 'hit' });
    checked.iterative.check.enabled = true;
    assert.equal(terms.iterative.check.enabled, false, 'the terms hold a copy');
  });

  it('copies an action whole, so a begun workpiece keeps the materials it started with', () => {
    const materials = [
      {
        id: 'fuel',
        options: [{ id: 'coal', quantity: 1, match: { type: 'component', componentId: 'c' } }],
      },
    ];
    const withMaterials = system('iterative');
    withMaterials.iterative.actions[0].materials = materials;
    const only = { actions: { mode: 'only', actionIds: ['stoke'] } };
    const terms = snapshotRunTerms(recipe(only), withMaterials);
    materials[0].options[0].quantity = 9;
    assert.equal(terms.iterative.actions[0].materials[0].options[0].quantity, 1);
  });

  it('reaches every action of a step that allows them all', () => {
    const all = { actions: { mode: 'all', actionIds: [] } };
    const terms = snapshotRunTerms(recipe(all), system('iterative'));
    assert.deepEqual(
      terms.iterative.actions.map((entry) => entry.id),
      ['stoke', 'idle']
    );
  });
});

describe('a pending Post-goal Rest', () => {
  const resting = (terminal, rest, status = 'inProgress') => ({
    currentStepIndex: 0,
    steps: [{ status, iterative: { ...createIterativeStepState({}), terminal, rest } }],
  });
  const success = { kind: 'success', attempt: 3, resultGroupId: 'plain' };

  it('is the current step once its goal is met with a rest, until the step completes', () => {
    assert.deepEqual(pendingRestOf(resting(success, { readyAt: 900 })), {
      stepIndex: 0,
      readyAt: 900,
      terminal: success,
    });
    assert.equal(pendingRestOf(resting(success, { readyAt: 900 }, 'succeeded')), null);
  });

  it('is nothing for a failure, an unrested success or a newer state', () => {
    const failure = { ...success, kind: 'failure' };
    assert.equal(pendingRestOf(resting(failure, { readyAt: 900 })), null);
    assert.equal(pendingRestOf(resting(success, null)), null);
    const newer = resting(success, { readyAt: 900 });
    newer.steps[0].iterative.version = ITERATIVE_STEP_STATE_VERSION + 1;
    assert.equal(pendingRestOf(newer), null);
  });
});

describe('the start contributions a step state records', () => {
  const contribution = {
    componentId: 'comp-ore',
    ruleId: 'warm',
    source: 'component',
    units: 2,
    delta: 4,
    rolls: [2],
  };
  const started = (extra = {}) => ({
    counterId: 'heat',
    value: 4,
    formulaValue: null,
    rolls: [],
    clamped: false,
    ...extra,
  });

  it('keeps a row’s contributions when it lists one, and writes none for an empty list', () => {
    const created = createIterativeStepState({
      counters: [{ counterId: 'heat', value: 4 }],
      startedWith: [started({ contributions: [contribution] }), started({ contributions: [] })],
    });
    assert.deepEqual(created.startedWith[0].contributions, [contribution]);
    assert.ok(!Object.hasOwn(created.startedWith[1], 'contributions'));
  });

  it('drops a row’s contributions when they are not a list', () => {
    for (const contributions of ['x', 7, { componentId: 'comp-ore' }]) {
      const created = createIterativeStepState({
        counters: [{ counterId: 'heat', value: 4 }],
        startedWith: [started({ contributions })],
      });
      assert.ok(!Object.hasOwn(created.startedWith[0], 'contributions'), String(contributions));
    }
  });

  it('reads a version-3 state, which has none, as having none, and a second read is equal', () => {
    const read = readIterativeStepState({ ...state(), version: 3, startedWith: [started()] });
    assert.equal(read.state.version, ITERATIVE_STEP_STATE_VERSION);
    assert.deepEqual(read.state.startedWith, [started()]);
    assert.deepEqual(readIterativeStepState(read.state).state, read.state);
  });
});

describe('the terms snapshot of the Action Adjustment, Recipe Value, Character Prerequisite and component rule keys', () => {
  const STRONG = { id: 'strong', name: 'Strong', type: 'formula', formula: '@str >= 2' };
  const KEEN = { id: 'keen', name: 'Keen', type: 'formula', formula: '@wis >= 2' };
  const adjustment = (id, from) => ({ id, op: 'add', target: 'cost', amount: '1', from });
  const componentOption = (componentId, extra = {}) => ({
    quantity: 1,
    match: { type: 'component', componentId },
    ...extra,
  });
  const recipe = {
    id: 'recipe',
    ingredientSets: [
      {
        ingredientGroups: [
          { options: [componentOption('ore', { alternatives: [componentOption('slag')] })] },
        ],
      },
    ],
    steps: [
      {
        iterative: { actions: { mode: 'only', actionIds: ['stoke'] } },
        ingredientSets: [{ ingredientGroups: [{ options: [componentOption('coal')] }] }],
      },
    ],
    iterative: { counters: [{ counterId: 'heat', start: 0, visible: true }] },
  };
  const rules = (componentId) => ({
    componentId,
    rules: [{ id: 'warm', counterId: 'heat', op: 'add', amount: '1', per: 'unit' }],
  });
  const system = () => ({
    resolutionMode: 'iterative',
    craftingCheck: null,
    characterPrerequisites: [{ id: 'legacy', name: 'Legacy', type: 'formula', formula: '1' }],
    iterative: {
      version: 2,
      counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
      actions: [
        action({
          id: 'stoke',
          categories: ['fire'],
          prerequisiteIds: ['strong', 'legacy', 'gone'],
        }),
        action({ id: 'idle', prerequisiteIds: ['keen'] }),
      ],
      actionAdjustments: [
        adjustment('everyAction', { kind: 'all' }),
        adjustment('fireOnly', { kind: 'category', category: 'fire' }),
        adjustment('waterOnly', { kind: 'category', category: 'water' }),
        adjustment('stokeOnly', { kind: 'action', actionId: 'stoke' }),
        adjustment('idleOnly', { kind: 'action', actionId: 'idle' }),
        { id: 'unreadable', op: 'divide', target: 'cost', amount: '1' },
      ],
      recipeValues: [{ id: 'quench', label: 'Quench', defaultValue: 2 }],
      componentRules: [rules('ore'), rules('slag'), rules('coal'), rules('gem')],
    },
  });
  const world = () => {
    const entries = [structuredClone(STRONG), structuredClone(KEEN)];
    return { entries, store: { isSeeded: () => true, listCharacterPrerequisites: () => entries } };
  };

  it('carries the adjustments a reachable action can meet, every value and the named rules', () => {
    const { iterative } = iterativeTermsEntry(recipe, system(), world().store);
    assert.deepEqual(
      iterative.actionAdjustments.map((entry) => entry.id),
      ['everyAction', 'fireOnly', 'stokeOnly', 'unreadable']
    );
    assert.deepEqual(iterative.recipeValues, system().iterative.recipeValues);
    assert.deepEqual(
      iterative.componentRules.map((entry) => entry.componentId),
      ['ore', 'slag', 'coal']
    );
  });

  it('carries an adjustment whose category differs in case from a reachable action, as authored', () => {
    const sys = system();
    sys.iterative.actionAdjustments = [
      adjustment('fireCase', { kind: 'category', category: 'Fire' }),
    ];
    const { iterative } = iterativeTermsEntry(recipe, sys, world().store);
    assert.deepEqual(
      iterative.actionAdjustments.map((entry) => [entry.id, entry.from.category]),
      [['fireCase', 'Fire']]
    );
    assert.deepEqual(iterative.actions[0].categories, ['fire']);
  });

  it('does not carry a Fire adjustment for a snapshot holding only a Fireball action', () => {
    const sys = system();
    sys.iterative.actions[0].categories = ['Fireball'];
    sys.iterative.actionAdjustments = [
      adjustment('fireCase', { kind: 'category', category: 'Fire' }),
    ];
    const { iterative } = iterativeTermsEntry(recipe, sys, world().store);
    assert.equal(iterative.actionAdjustments, undefined);
  });

  it('applies a carried adjustment to a differently-cased action in the same snapshot', () => {
    const sys = system();
    sys.iterative.actions = [
      action({ id: 'stoke', categories: ['Fire'] }),
      action({ id: 'idle', categories: [' fire'] }),
    ];
    sys.iterative.actionAdjustments = [
      adjustment('fireCase', { kind: 'category', category: 'Fire' }),
    ];
    const both = {
      ...recipe,
      steps: [{ iterative: { actions: { mode: 'only', actionIds: ['stoke', 'idle'] } } }],
    };
    const { iterative } = iterativeTermsEntry(both, sys, world().store);
    assert.deepEqual(
      iterative.actionAdjustments.map((entry) => entry.id),
      ['fireCase']
    );
    assert.deepEqual(
      iterative.actions.map((entry) => entry.id),
      ['stoke', 'idle']
    );
    assert.equal(
      fromMatchesAction(iterative.actionAdjustments[0].from, iterative.actions[1]),
      true
    );
  });

  it('reads the components a real Recipe names, in its steps and at any alternative depth', () => {
    const deep = componentOption('ore', {
      alternatives: [componentOption('slag', { alternatives: [componentOption('gem')] })],
    });
    const real = new Recipe({
      id: 'blade',
      name: 'Blade',
      iterative: recipe.iterative,
      ingredientSets: [{ id: 'set', ingredientGroups: [{ id: 'g', options: [deep] }] }],
      steps: [
        {
          id: 's-1',
          ingredientSets: [
            { id: 'set-2', ingredientGroups: [{ id: 'g2', options: [componentOption('coal')] }] },
          ],
        },
      ],
    });
    const { iterative } = iterativeTermsEntry(real, system(), world().store);
    assert.deepEqual(
      iterative.componentRules.map((entry) => entry.componentId),
      ['ore', 'slag', 'coal', 'gem']
    );
  });

  it('resolves each prerequisite a reachable action names from the read union, and no other', () => {
    const { iterative } = iterativeTermsEntry(recipe, system(), world().store);
    assert.deepEqual(iterative.prerequisites, [STRONG, system().characterPrerequisites[0]]);
  });

  it('keeps the definitions it started with when the world library is edited or deleted', () => {
    const { entries, store } = world();
    const { iterative } = iterativeTermsEntry(recipe, system(), store);
    entries[0].formula = '@str >= 9';
    entries.shift();
    assert.deepEqual(iterative.prerequisites[0], STRONG);
    assert.deepEqual(iterativeTermsEntry(recipe, system(), store).iterative.prerequisites, [
      system().characterPrerequisites[0],
    ]);
  });

  it('emits none of the four keys when the library and its actions hold none', () => {
    const bare = system();
    for (const key of ['actionAdjustments', 'recipeValues', 'componentRules']) {
      delete bare.iterative[key];
    }
    for (const entry of bare.iterative.actions) delete entry.prerequisiteIds;
    const { iterative } = iterativeTermsEntry(recipe, bare, world().store);
    assert.deepEqual(Object.keys(iterative), ['version', 'counters', 'actions']);
  });
});

describe('a landed attempt in the log', () => {
  const LANDED = Object.freeze({ success: true, outcomeId: 'hit', value: null, landed: true });

  function landedState() {
    const resolved = resolveAttempt({
      state: createStarted(),
      action: { ...STOKE, id: 'hammer', check: 'roll' },
      stepTerms: library({
        check: { enabled: false, landingOutcomeId: null },
        step: { ...library().step, success: [] },
      }),
      check: LANDED,
      rollDie: () => 1,
    });
    assert.equal(resolved.ok, true, JSON.stringify(resolved));
    return appendAttemptEntry(resolved.next, resolved.entry, 'landed');
  }

  it('keeps landed: true and no value through a read, a replay and the archive trim', () => {
    const held = landedState();
    assert.deepEqual(held.log[0].check, LANDED);
    const read = readIterativeStepState(structuredClone(held));
    assert.deepEqual(read.state.log[0].check, LANDED);
    assert.deepEqual(readIterativeStepState(read.state).state, read.state, 'a second read');
    const run = { steps: [{ iterative: held }] };
    assert.deepEqual(findAttemptEntry(run, 'landed').attempt.check, LANDED);
    const archived = { termsSnapshot: { iterative: { counters: [], actions: [] } }, ...run };
    archiveRunTerms(archived);
    assert.deepEqual(archived.steps[0].iterative.log[0].check, LANDED);
  });

  it('writes no landed key on a rolled entry', () => {
    const resolved = resolveAttempt({
      state: createStarted(),
      action: { ...STOKE, check: 'roll' },
      stepTerms: library({ step: { ...library().step, success: [] } }),
      check: { success: false, outcomeId: 'miss', value: 4 },
      rollDie: () => 1,
    });
    const held = appendAttemptEntry(resolved.next, resolved.entry, 'rolled');
    assert.deepEqual(Object.keys(held.log[0].check), ['success', 'outcomeId', 'value']);
  });
});

describe('statuses, every-session rows and status changes', () => {
  const MOLTEN = { statusId: 'molten', remaining: 2, stacks: 1 };
  const entryOf = (attempt, extra = {}) => ({
    attempt,
    sessionNumber: attempt,
    actionId: 'stoke',
    paid: [],
    changed: [],
    ...extra,
  });
  const cool = (delta) => ({ everySessionId: 'cool', counterId: 'heat', delta, rolled: null });
  const flare = (delta) => ({ everySessionId: 'flare', counterId: 'ember', delta, rolled: delta });

  it('reads a version-3 state with no statuses and empty rows on every entry', () => {
    const older = { ...state(), version: 3, log: [entryOf(1), entryOf(2)] };
    const read = readIterativeStepState(older);
    assert.equal(read.state.version, ITERATIVE_STEP_STATE_VERSION);
    assert.deepEqual(read.state.statuses, []);
    for (const entry of read.state.log) {
      assert.deepEqual(entry.everySession, [], 'everySession');
      assert.deepEqual(entry.statusChanges, [], 'statusChanges');
    }
    assert.deepEqual(readIterativeStepState(read.state).state, read.state);
    const logged = { ...older, log: [{ ...entryOf(1), requestId: 'a1' }] };
    const { attempt } = findAttemptEntry({ steps: [{ iterative: logged }] }, 'a1');
    assert.deepEqual(
      [attempt.everySession, attempt.statusChanges],
      [[], []],
      'a replay reads both'
    );
  });

  it('keeps the statuses in order, and an older compacted gains an empty everySession', () => {
    const compacted = { attempts: 2, sessions: 2, paid: [], changed: [], used: [] };
    const read = readIterativeStepState({
      ...state(),
      statuses: [MOLTEN, { statusId: 'brittle', remaining: null, stacks: 2 }],
      compacted,
    });
    assert.deepEqual(
      read.state.statuses.map((row) => row.statusId),
      ['molten', 'brittle']
    );
    assert.deepEqual(read.state.compacted, { ...compacted, everySession: [] });
    assert.ok(!Object.hasOwn(read.state.compacted, 'statusChanges'));
  });

  it('stamps both lists on an appended entry, and replays them', () => {
    const change = { statusId: 'molten', change: 'applied', remaining: 2, stacks: 1 };
    const written = appendAttemptEntry(
      { ...state(), statuses: [MOLTEN] },
      entryOf(1, { everySession: [cool(-1)], statusChanges: [change] }),
      'attempt-1'
    );
    assert.deepEqual(written.statuses, [MOLTEN]);
    assert.deepEqual(written.log[0].everySession, [cool(-1)]);
    assert.deepEqual(written.log[0].statusChanges, [change]);
    const bare = appendAttemptEntry(state(), entryOf(1), 'attempt-1');
    assert.deepEqual([bare.log[0].everySession, bare.log[0].statusChanges], [[], []]);
    const replay = findAttemptEntry({ steps: [{ iterative: written }] }, 'attempt-1');
    assert.deepEqual(replay.attempt.statusChanges, [change]);
    assert.deepEqual(replay.attempt.everySession, [cool(-1)]);
  });

  it('folds every-session rows per counter into compacted, and never folds status changes', () => {
    let held = state();
    const totals = { heat: 0, ember: 0 };
    for (let attempt = 1; attempt <= ITERATIVE_LOG_LIMIT + 3; attempt += 1) {
      const rows = [cool(-1), flare(attempt % 4), cool(-2)];
      for (const row of rows) totals[row.counterId] += row.delta;
      const change = { statusId: 'molten', change: 'ended', remaining: 1, stacks: 1 };
      held = appendAttemptEntry(
        held,
        entryOf(attempt, { everySession: rows, statusChanges: [change] }),
        `attempt-${attempt}`
      );
    }
    assert.equal(held.compacted.attempts, 3);
    const logged = (counterId) =>
      held.log
        .flatMap((entry) => entry.everySession)
        .filter((row) => row.counterId === counterId)
        .reduce((sum, row) => sum + row.delta, 0);
    const folded = new Map(held.compacted.everySession.map((row) => [row.counterId, row.total]));
    assert.deepEqual([...folded.keys()], ['heat', 'ember'], 'first-touch order');
    assert.equal(folded.get('heat') + logged('heat'), totals.heat);
    assert.equal(folded.get('ember') + logged('ember'), totals.ember);
    assert.ok(!Object.hasOwn(held.compacted, 'statusChanges'), 'status changes are not folded');
  });
});

describe('the circumstance a step state holds', () => {
  const COMPACTED_KEYS = ['attempts', 'sessions', 'paid', 'changed', 'used', 'everySession'];
  const CIRCUMSTANCE = {
    id: 'good',
    checkBonus: 2,
    rolls: [{ kind: 'roll', total: 71 }],
    nextId: 'good',
  };
  const withCircumstance = (entry) => ({ ...entry, circumstance: structuredClone(CIRCUMSTANCE) });

  it('reads the prior version, or this version with none, as no circumstance on it or its entries', () => {
    const { circumstance, ...entry } = runAttempts(1).state.log[0];
    assert.equal(circumstance, null, 'the premise: a written entry holds null');
    const compacted = { attempts: 1, sessions: 0, paid: [], changed: [], used: [] };
    for (const version of [ITERATIVE_STEP_STATE_VERSION - 1, ITERATIVE_STEP_STATE_VERSION]) {
      const { circumstanceId, ...raw } = { ...state(), version, log: [entry], compacted };
      assert.equal(circumstanceId, undefined);
      const read = readIterativeStepState(raw).state;
      assert.equal(read.circumstanceId, null, `version ${version}`);
      assert.equal(read.log[0].circumstance, null);
      assert.deepEqual(Object.keys(read.compacted), COMPACTED_KEYS, 'compacted gains no key');
      assert.deepEqual(readIterativeStepState(read).state, read, 'a second read');
    }
  });

  it('keeps a written circumstance id and entry, and reads any other id as null', () => {
    const { state: held } = runAttempts(1);
    const raw = { ...held, circumstanceId: 'good', log: held.log.map(withCircumstance) };
    const read = readIterativeStepState(raw).state;
    assert.equal(read.circumstanceId, 'good');
    assert.deepEqual(read.log[0].circumstance, CIRCUMSTANCE);
    for (const circumstanceId of [7, {}, undefined]) {
      assert.equal(readIterativeStepState({ ...raw, circumstanceId }).state.circumstanceId, null);
    }
  });

  it('folds an entry’s circumstance away as it folds its rolls and check', () => {
    const { state: full } = runAttempts(ITERATIVE_LOG_LIMIT);
    const marked = { ...full, log: full.log.map(withCircumstance) };
    const { state: folded } = runAttempts(1, marked);
    assert.equal(folded.compacted.attempts, 1);
    assert.deepEqual(Object.keys(folded.compacted), COMPACTED_KEYS);
    assert.deepEqual(folded.log[0].circumstance, CIRCUMSTANCE, 'a kept entry keeps its own');
    assert.equal(folded.log.at(-1).circumstance, null);
  });

  it('answers an entry’s circumstance by its Attempt id', () => {
    const { state: held } = runAttempts(1);
    const run = { steps: [{ iterative: { ...held, log: held.log.map(withCircumstance) } }] };
    assert.deepEqual(findAttemptEntry(run, attemptIdOf(1)).attempt.circumstance, CIRCUMSTANCE);
  });

  it('labels each circumstance at archive from the terms snapshot', () => {
    const circumstances = {
      enabled: false,
      startId: 'good',
      roll: '1d100',
      list: [{ id: 'good', label: 'Good', tint: null, range: null, next: null, checkBonus: 2 }],
    };
    const run = {
      termsSnapshot: {
        recipe: {},
        iterative: { version: ITERATIVE_LIBRARY_VERSION, counters: [], actions: [], circumstances },
      },
      steps: [{ iterative: runAttempts(1).state }],
    };
    archiveRunTerms(run);
    assert.deepEqual(run.steps[0].iterative.labels.circumstances, [{ id: 'good', label: 'Good' }]);
  });

  it('snapshots the circumstances with the terms, on or off, and none when unauthored', () => {
    const recipe = { toJSON: () => ({ id: 'recipe' }), iterative: { counters: [] } };
    const circumstances = { enabled: false, startId: null, roll: '1d100', list: [] };
    const iterative = { version: ITERATIVE_LIBRARY_VERSION, counters: [], actions: [] };
    const withBlock = iterativeTermsEntry(recipe, {
      resolutionMode: 'iterative',
      iterative: { ...iterative, circumstances },
    });
    assert.deepEqual(withBlock.iterative.circumstances, circumstances);
    assert.notEqual(withBlock.iterative.circumstances, circumstances, 'a copy');
    const without = iterativeTermsEntry(recipe, { resolutionMode: 'iterative', iterative });
    assert.ok(!Object.hasOwn(without.iterative, 'circumstances'));
  });
});
