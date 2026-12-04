/**
 * The iterative smoke's circumstance probe (issue 3090): its fixture walked through the shipped
 * resolver gives the circumstance the walk expects, the judges fail on each wrong read, and the
 * probe seeds its forge into the cleanup, counts the GM's actor writes around the checked take and
 * always disarms that counter.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ITERATIVE_SMOKE_CIRCUMSTANCE_LIBRARY,
  ITERATIVE_SMOKE_CIRCUMSTANCE_RECIPE,
} from '../scripts/foundry-smoke/fixtures/iterativeLibrary.mjs';
import { pickCreatedByName } from '../scripts/foundry-smoke/pageOps/createdByName.mjs';
import {
  CIRCUMSTANCE_TAKES,
  CIRCUMSTANCE_TERM,
  EXPECTED_CIRCUMSTANCE,
  judgeCheckedTake,
  judgeFreeTake,
  proveCircumstances,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-circumstance.mjs';
import { circumstanceCheckContributions } from '../src/systems/iterative/circumstanceCheckBonus.js';
import { circumstanceLibraryRows } from '../src/systems/iterative/circumstanceReadiness.js';
import { createIterativeStepState } from '../src/systems/iterative/iterativeStepState.js';
import { resolveAttempt } from '../src/systems/iterative/resolveAttempt.js';
import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { normalizeIterativeLibrary } from '../src/systems/normalize/iterativeLibrary.js';
import { appendToolBonusTerms } from '../src/systems/toolCheckBonus.js';

const clone = (value) => structuredClone(value);
const HIT = Object.freeze({ success: true, outcomeId: 'hit', value: 14 });

async function withGlobals(globals, body) {
  const keys = Object.keys(globals);
  const saved = keys.map((key) => [key, Object.hasOwn(globalThis, key), globalThis[key]]);
  for (const key of keys) Reflect.set(globalThis, key, globals[key]);
  try {
    return await body();
  } finally {
    for (const [key, had, value] of saved) {
      if (had) Reflect.set(globalThis, key, value);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

/** Walks the checked then the free take through the shipped resolver, from a Steady start. */
function walk(library = ITERATIVE_SMOKE_CIRCUMSTANCE_LIBRARY) {
  const built = buildStepTerms(normalizeIterativeLibrary(clone(library)), {
    iterative: ITERATIVE_SMOKE_CIRCUMSTANCE_RECIPE,
  });
  let state = {
    ...createIterativeStepState({ counters: [{ counterId: 'heat', value: 0 }], startedWith: [] }),
    circumstanceId: 'steady',
  };
  const rollDie = () => {
    throw new Error('the constant roll draws no die');
  };
  return [CIRCUMSTANCE_TAKES.checked, CIRCUMSTANCE_TAKES.free].map((actionId) => {
    const action = built.actions.find((entry) => entry.id === actionId);
    const check = action.check === 'roll' ? { ...HIT, circumstanceBonus: 3 } : null;
    const contributions = circumstanceCheckContributions(built, state);
    const result = resolveAttempt({
      state,
      action,
      stepTerms: built,
      rollData: {},
      check,
      rollDie,
    });
    assert.equal(result.ok, true, `${actionId}: ${JSON.stringify(result)}`);
    assert.equal(result.terminal, null, `${actionId} ends nothing`);
    state = result.next;
    return { entry: result.entry, state, contributions };
  });
}

test('the fixture normalizes whole and raises no circumstance issue', () => {
  const normalized = normalizeIterativeLibrary(clone(ITERATIVE_SMOKE_CIRCUMSTANCE_LIBRARY));
  assert.deepEqual(
    normalized.circumstances.list.map(({ id, range, checkBonus }) => [id, range, checkBonus]),
    [
      ['steady', { min: 1, max: 50 }, 3],
      ['hot', { min: 51, max: 100 }, 0],
    ]
  );
  assert.equal(normalized.circumstances.startId, 'steady');
  assert.deepEqual(circumstanceLibraryRows(normalized), []);
});

test('the shipped resolver records Steady’s bonus, rolls 75 and moves to Hot; the free take stays', () => {
  const [checked, free] = walk();
  assert.deepEqual(checked.entry.circumstance, EXPECTED_CIRCUMSTANCE);
  assert.equal(checked.state.circumstanceId, 'hot');
  assert.equal(free.entry.sessionNumber, null, 'pause spends no session');
  assert.deepEqual(free.entry.circumstance.rolls, []);
  assert.equal(free.state.circumstanceId, 'hot');
});

test('the checked take’s prepared formula carries the term the probe looks for', () => {
  const [checked, free] = walk();
  const formula = appendToolBonusTerms('1d20', checked.contributions);
  assert.equal(formula, `1d20 ${CIRCUMSTANCE_TERM}`);
  assert.deepEqual(free.contributions, [], 'Hot adds nothing');
});

/** A run write as V13 spells it: the run's own key replaced under the runs flag. */
const RUN_DIFF = Object.freeze({
  flags: { fabricate: { fabricate: { craftingRuns: { '==circ-run': { runRevision: 2 } } } } },
});
const RUN_AFTER_CHECKED = Object.freeze({ found: true, log: 1, circumstanceId: 'hot' });
const goodChecked = () => ({
  success: true,
  checked: true,
  posted: 1,
  lastByMe: true,
  circumstance: clone(EXPECTED_CIRCUMSTANCE),
  formula: `1d20 ${CIRCUMSTANCE_TERM}`,
});

test('the checked judge passes the expected read and fails on each clause', () => {
  judgeCheckedTake(goodChecked(), { writes: 1, run: RUN_AFTER_CHECKED });
  const reordered = {
    nextId: 'hot',
    rolls: [{ total: 75, kind: 'roll' }],
    checkBonus: 3,
    id: 'steady',
  };
  judgeCheckedTake(
    { ...goodChecked(), circumstance: reordered },
    { writes: 1, run: RUN_AFTER_CHECKED }
  );
  const breaks = [
    [{ ...goodChecked(), success: false }, 1, RUN_AFTER_CHECKED],
    [{ ...goodChecked(), posted: 2 }, 1, RUN_AFTER_CHECKED],
    [{ ...goodChecked(), posted: 0 }, 1, RUN_AFTER_CHECKED],
    [{ ...goodChecked(), lastByMe: false }, 1, RUN_AFTER_CHECKED],
    [{ ...goodChecked(), checked: false }, 1, RUN_AFTER_CHECKED],
    [
      { ...goodChecked(), circumstance: { ...EXPECTED_CIRCUMSTANCE, checkBonus: 0 } },
      1,
      RUN_AFTER_CHECKED,
    ],
    [
      { ...goodChecked(), circumstance: { ...EXPECTED_CIRCUMSTANCE, nextId: null } },
      1,
      RUN_AFTER_CHECKED,
    ],
    [{ ...goodChecked(), circumstance: null }, 1, RUN_AFTER_CHECKED],
    [{ ...goodChecked(), formula: '1d20' }, 1, RUN_AFTER_CHECKED],
    [goodChecked(), 2, RUN_AFTER_CHECKED],
    [goodChecked(), 0, RUN_AFTER_CHECKED],
    [goodChecked(), null, RUN_AFTER_CHECKED],
    [goodChecked(), 1, { ...RUN_AFTER_CHECKED, circumstanceId: 'steady' }],
    [goodChecked(), 1, { ...RUN_AFTER_CHECKED, log: 0 }],
    [goodChecked(), 1, { ...RUN_AFTER_CHECKED, found: false }],
  ];
  for (const [reply, writes, run] of breaks) {
    assert.throws(() => judgeCheckedTake(reply, { writes, run }), /the checked take read/);
  }
});

test('the free judge fails when the free take moves the circumstance or logs nothing', () => {
  const run = { found: true, log: 2, circumstanceId: 'hot' };
  judgeFreeTake({ success: true }, run);
  assert.throws(() => judgeFreeTake({ success: false }, run), /the free take read/);
  assert.throws(() => judgeFreeTake({ success: true }, { ...run, circumstanceId: 'steady' }));
  assert.throws(() => judgeFreeTake({ success: true }, { ...run, log: 1 }));
});

/**
 * The probe on fakes: each take appends a log entry, sets the run's circumstance by `moves`, and
 * fires `writes(index)` GM `updateActor` hooks for the crafter; `answer` may rewrite a reply.
 */
function probeWith({
  unrelated = () => [],
  writes = () => 1,
  moves = ['hot', 'hot'],
  answer = (reply) => reply,
  throwAt = null,
} = {}) {
  const hooks = new Map();
  let nextHook = 1;
  const Hooks = {
    on: (name, fn) => {
      const id = nextHook++;
      hooks.set(id, { name, fn });
      return id;
    },
    off: (_name, id) => hooks.delete(id),
  };
  const run = { circumstanceId: 'steady', log: [] };
  const created = [];
  const game = {
    documentTypes: { Item: ['loot'] },
    actors: {
      get: () => ({
        createEmbeddedDocuments: async (_type, docs) => {
          created.push(docs);
          return docs.map((data, index) => ({ ...data, id: `held-${index}` }));
        },
      }),
    },
    fabricate: {
      getCraftingSystemManager: () => ({
        createSystem: async () => ({ id: 'circ-system' }),
        addItemFromUuid: async (_system, uuid) => ({ item: { id: `component-${uuid}` } }),
        getSystem: async () => ({ features: {}, craftingCheck: {} }),
        updateSystem: async () => {},
      }),
      getRecipeManager: () => ({
        createRecipe: async () => ({ id: 'circ-recipe' }),
        getRecipe: (id) => ({ id }),
      }),
      craft: async () => ({ success: true, runId: 'circ-run' }),
      getCraftingRunManager: () => ({
        invalidateCache: () => {},
        getActiveRun: () => ({ steps: [{ iterative: clone(run) }] }),
      }),
    },
  };
  const Item = {
    createDocuments: async (docs) => {
      created.push(docs);
      return docs.map((data) => ({ ...data, id: data.name, uuid: data.name }));
    },
  };
  const foundry = { utils: { deepClone: structuredClone } };
  const page = {
    evaluate: async (fn, arg) =>
      await withGlobals(
        { game, Hooks, Item, foundry, __fabricateSmokePickCreated: pickCreatedByName },
        // The picker a string installs is supplied as a global above.
        () => (typeof fn === 'string' ? undefined : fn(arg))
      ),
  };
  const calls = [];
  const takeFrom = async (_page, { runId, actionId }) => {
    const index = calls.length;
    calls.push({ runId, actionId });
    if (index === throwAt) throw new Error('the take failed');
    run.log.push({ actionId });
    run.circumstanceId = moves[index];
    for (const diff of unrelated(index)) {
      for (const { name, fn } of hooks.values())
        if (name === 'updateActor') fn({ id: 'crafter' }, diff);
    }
    for (let count = 0; count < writes(index); count += 1) {
      for (const { name, fn } of hooks.values())
        if (name === 'updateActor') fn({ id: 'crafter' }, RUN_DIFF);
    }
    return answer(index === 0 ? goodChecked() : { success: true, checked: false }, index);
  };
  const cleanup = { crafterId: 'crafter', recipeIds: ['older'] };
  const ctx = { page, shared: { cleanup } };
  const player = { clientPage: page };
  const go = () =>
    proveCircumstances(ctx, player, takeFrom, { settleMs: 5, timeoutMs: 40, intervalMs: 5 });
  return { calls, cleanup, created, hooks, go };
}

test('the probe seeds its own forge into the cleanup, takes checked then free, and disarms', async () => {
  const probe = probeWith();
  const { wallMs } = await probe.go();
  assert.equal(typeof wallMs, 'number');
  assert.deepEqual(
    probe.calls.map((call) => [call.runId, call.actionId]),
    [
      ['circ-run', 'strike'],
      ['circ-run', 'pause'],
    ]
  );
  assert.deepEqual(probe.cleanup.executionSystemIds, ['circ-system']);
  assert.deepEqual(probe.cleanup.executionItemIds, ['Smoke Circumstance Ingot']);
  assert.deepEqual(probe.cleanup.recipeIds, ['older', 'circ-recipe']);
  assert.ok(
    probe.created.every((docs) => docs.length === 1),
    'every create is a single document'
  );
  assert.equal(probe.hooks.size, 0, 'the updateActor counter is disarmed');
});

test('must fail: a second actor write for the checked take', async () => {
  const probe = probeWith({ writes: (index) => (index === 0 ? 2 : 1) });
  await assert.rejects(probe.go(), /the checked take read.*"writes":2/);
  assert.equal(probe.hooks.size, 0);
});

test('must fail: a posted formula without the circumstance term', async () => {
  const probe = probeWith({
    answer: (reply, index) => (index === 0 ? { ...reply, formula: '1d20' } : reply),
  });
  await assert.rejects(probe.go(), /the checked take read/);
});

test('must fail: a run the checked take left in Steady', async () => {
  const probe = probeWith({ moves: ['steady', 'steady'] });
  await assert.rejects(probe.go(), /the checked take read/);
});

test('must fail: a free take that moves the circumstance', async () => {
  const probe = probeWith({ moves: ['hot', 'steady'] });
  await assert.rejects(probe.go(), /the free take read/);
});

test('the counter is disarmed when the checked take throws', async () => {
  const probe = probeWith({ throwAt: 0 });
  await assert.rejects(probe.go(), /the take failed/);
  assert.equal(probe.hooks.size, 0);
});

test('an update to the crafter that touches no run is not counted', async () => {
  const probe = probeWith({
    unrelated: (index) =>
      index === 0
        ? [
            { name: 'Renamed' },
            { flags: { fabricate: { fabricate: { sessionSupply: { forge: { available: 1 } } } } } },
            { 'flags.core.sheetClass': 'x' },
          ]
        : [],
  });
  const { wallMs } = await probe.go();
  assert.equal(typeof wallMs, 'number');
});

test('must fail: the checked take posting a second message, or none by the player', async () => {
  const twice = probeWith({
    answer: (reply, index) => (index === 0 ? { ...reply, posted: 2 } : reply),
  });
  await assert.rejects(twice.go(), /the checked take read/);
  const theirs = probeWith({
    answer: (reply, index) => (index === 0 ? { ...reply, lastByMe: false } : reply),
  });
  await assert.rejects(theirs.go(), /the checked take read/);
});

test('a dotted run write counts once, as a nested one does', async () => {
  const probe = probeWith({
    writes: () => 0,
    unrelated: (index) =>
      [{ 'flags.fabricate.fabricate.craftingRuns.-=old-run': null }].slice(0, index === 0 ? 1 : 0),
  });
  const { wallMs } = await probe.go();
  assert.equal(typeof wallMs, 'number');
});
