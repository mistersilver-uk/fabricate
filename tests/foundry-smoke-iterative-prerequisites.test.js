/**
 * The iterative smoke's prerequisite and start-rule probe: its fixture walked through
 * the shipped resolver gives what the walk expects, each judge fails on a wrong read, the probe
 * seeds the prerequisite only after capturing the raw setting and always writes that setting back,
 * raw, and its page reads never count chat by the message log's size.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ITERATIVE_SMOKE_E6_LIBRARY,
  ITERATIVE_SMOKE_E6_PREREQUISITE,
  ITERATIVE_SMOKE_E6_RECIPE,
} from '../scripts/foundry-smoke/fixtures/iterativeLibrary.mjs';
import { cleanupRegister } from '../scripts/foundry-smoke/pageOps/iterativeForge.mjs';
import {
  CHARACTER_LIBRARIES_SETTING,
  PREREQUISITE_TAKES,
  RULE_HEAT,
  judgeGatedRefusal,
  judgeHalvedCost,
  judgeKindled,
  judgeRecipeRefusal,
  judgeStartedWith,
  provePrerequisites,
  readPrerequisiteRun,
  seedPrerequisiteForge,
  restoreRawPrerequisites,
  startRefused,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-prerequisites.mjs';
import { createIterativeStepState } from '../src/systems/iterative/iterativeStepState.js';
import { resolveAttempt } from '../src/systems/iterative/resolveAttempt.js';
import { withContributions } from '../src/systems/iterative/startContributions.js';
import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { normalizeIterativeLibrary } from '../src/systems/normalize/iterativeLibrary.js';

import { createSmokeWorld, createStubPage } from './helpers/smokeForgeWorld.js';

const INGOT = 'ingot-1';
const clone = (value) => structuredClone(value);
const noDie = () => {
  throw new Error('the walk draws no die');
};

/** The fixture as the GM's system holds it once the ingot's rule joins it, normalized. */
function normalized() {
  const raw = clone(ITERATIVE_SMOKE_E6_LIBRARY);
  raw.componentRules = [
    {
      componentId: INGOT,
      rules: [{ id: 'ingotHeat', counterId: 'heat', op: 'add', amount: String(RULE_HEAT) }],
    },
  ];
  return normalizeIterativeLibrary(raw);
}

/** The run's library from terms holding the seeded prerequisite, as the start snapshots it. */
const library = () =>
  buildStepTerms(
    { ...normalized(), prerequisites: [clone(ITERATIVE_SMOKE_E6_PREREQUISITE)] },
    { iterative: ITERATIVE_SMOKE_E6_RECIPE }
  );

const started = () =>
  createIterativeStepState({
    counters: [
      { counterId: 'heat', value: 0 },
      { counterId: 'fuel', value: 6 },
    ],
    startedWith: [
      { counterId: 'heat', value: 0, formulaValue: null, rolls: [], clamped: false },
      { counterId: 'fuel', value: 6, formulaValue: null, rolls: [], clamped: false },
    ],
  });

/** What the fresh start records: the ingot's one unit through the shipped contributions. */
function startedRun() {
  const built = library();
  const made = withContributions(started(), {
    stepTerms: built,
    consumed: [{ componentId: INGOT, units: 1, override: null }],
    componentRules: normalized().componentRules,
    rollData: {},
    rollDie: noDie,
  });
  assert.equal(made.ok, true, JSON.stringify(made));
  return {
    found: true,
    runRevision: 1,
    startedWith: made.state.startedWith,
    log: 0,
    paid: null,
    adjustments: null,
    termIds: [ITERATIVE_SMOKE_E6_PREREQUISITE.id],
    flag: '{"id":"run"}',
  };
}

const take = (actionId, rollData, state = started()) => {
  const built = library();
  const action = built.actions.find((entry) => entry.id === actionId);
  return resolveAttempt({
    state,
    action,
    stepTerms: built,
    rollData,
    check: null,
    rollDie: noDie,
  });
};
const DND5E = Object.freeze({ abilities: { str: { value: 18 } } });

test('the fixture normalizes whole and the start records the ingot’s contribution', () => {
  const run = startedRun();
  judgeStartedWith(run, { ingotId: INGOT, prerequisiteId: ITERATIVE_SMOKE_E6_PREREQUISITE.id });
});

test('the shipped resolver refuses the gated take and halves the ungated cost once kindled', () => {
  const gated = take(PREREQUISITE_TAKES.gated, DND5E);
  assert.equal(gated.ok, false);
  assert.equal(gated.reason, 'prerequisite-unmet');
  const titan = take(PREREQUISITE_TAKES.gated, { abilities: { str: { value: 99 } } });
  assert.equal(titan.ok, true, 'positive control: a crafter at 99 meets it');
  const unkindled = take(PREREQUISITE_TAKES.adjusted, DND5E);
  assert.deepEqual(
    unkindled.entry.paid,
    [{ counterId: 'fuel', delta: -2 }],
    'Bellows needs Kindled'
  );
  const kindled = take(PREREQUISITE_TAKES.kindle, DND5E);
  assert.equal(kindled.ok, true, JSON.stringify(kindled));
  const adjusted = take(PREREQUISITE_TAKES.adjusted, DND5E, kindled.next);
  assert.equal(adjusted.ok, true, JSON.stringify(adjusted));
  judgeHalvedCost(
    { success: true },
    { paid: adjusted.entry.paid, adjustments: adjusted.entry.adjustments }
  );
});

test('each judge passes the expected read and fails on each wrong clause', () => {
  const ids = { ingotId: INGOT, prerequisiteId: ITERATIVE_SMOKE_E6_PREREQUISITE.id };
  const run = startedRun();
  assert.throws(() => judgeStartedWith({ ...run, termIds: [] }, ids), /the fresh start/);
  assert.throws(() => judgeStartedWith(run, { ...ids, ingotId: 'other' }), /the fresh start/);

  const refused = { success: false, reason: 'prerequisite-unmet', posted: 0 };
  judgeGatedRefusal(refused, run, { ...run });
  // The take's own posts are counted, never the chat log's size.
  assert.throws(() => judgeGatedRefusal({ ...refused, posted: 1 }, run, run), /gated take/);
  assert.throws(() => judgeGatedRefusal(refused, run, { ...run, runRevision: 2 }), /gated take/);
  assert.throws(() => judgeGatedRefusal(refused, run, { ...run, log: 1 }), /gated take/);
  assert.throws(() => judgeGatedRefusal(refused, run, { ...run, flag: '{}' }), /gated take/);

  judgeKindled({ success: true });
  assert.throws(() => judgeKindled({ success: false, reason: 'unavailable' }), Error);

  const paid = [{ counterId: 'fuel', delta: -2 }];
  assert.throws(() => judgeHalvedCost({ success: true }, { paid, adjustments: [] }), /adjusted/);

  judgeRecipeRefusal({ success: false, reason: 'recipe-prerequisite-unmet', before: 0, after: 0 });
  assert.throws(
    () =>
      judgeRecipeRefusal({
        success: false,
        reason: 'recipe-prerequisite-unmet',
        before: 0,
        after: 1,
      }),
    /required start/
  );
  assert.throws(
    () =>
      judgeRecipeRefusal({ success: false, reason: 'iterative-not-ready', before: 0, after: 0 }),
    /required start/
  );
});

/** A fake `game` the page functions run against, whose message log's size may not be read. */
function fakeGame({ calls, run = null, craft = null }) {
  const store = {
    load: () => {
      calls.push(['load']);
    },
    saveCharacterPrerequisites: async () => {
      calls.push(['saveCharacterPrerequisites']);
    },
    listCharacterPrerequisites: () => [],
  };
  return {
    messages: {
      contents: [],
      get size() {
        throw new Error('the chat log is counted by size');
      },
    },
    settings: {
      get: () => ({ characterPrerequisites: [] }),
      set: async (...args) => {
        calls.push(['set', ...args]);
      },
    },
    actors: { get: () => ({ id: 'crafter' }) },
    time: { worldTime: 100 },
    fabricate: {
      getCharacterLibrariesStore: () => store,
      getRecipeManager: () => ({ getRecipe: (id) => ({ id }) }),
      getCraftingRunManager: () => ({
        invalidateCache: () => {},
        getActiveRun: () => run,
        getActiveRuns: () => [],
      }),
      craft: async () => craft,
    },
  };
}

/** A page whose `evaluate` runs the function with `game` in scope. */
function pageOver(game) {
  return {
    evaluate: async (fn, arg) => {
      const saved = globalThis.game;
      Reflect.set(globalThis, 'game', game);
      try {
        return await fn(arg);
      } finally {
        Reflect.set(globalThis, 'game', saved);
      }
    },
  };
}

test('must fail: the restore writing back through saveCharacterPrerequisites', async () => {
  const calls = [];
  const raw = { value: { characterPrerequisites: [{ id: 'kept' }] } };
  await restoreRawPrerequisites(pageOver(fakeGame({ calls })), raw);
  const { namespace, key } = CHARACTER_LIBRARIES_SETTING;
  assert.deepEqual(calls, [['set', namespace, key, raw.value], ['load']]);
});

test('must fail: a page read counting chat by the message log’s size', async () => {
  const calls = [];
  const run = { runRevision: 3, steps: [{ iterative: { startedWith: [], log: [] } }] };
  const craft = { success: false, reason: 'recipe-prerequisite-unmet' };
  const page = pageOver(fakeGame({ calls, run, craft }));
  const read = await readPrerequisiteRun(page, { crafterId: 'crafter', runId: 'run' });
  assert.equal(read.runRevision, 3);
  const refused = await startRefused(page, { crafterId: 'crafter', recipeId: 'recipe' });
  judgeRecipeRefusal(refused);
});

/** Fake page operations recording their order; `fail` names the one that throws. */
function fakeOps(order, { fail = null, moved = 0 } = {}) {
  const step =
    (name, value = null) =>
    async () => {
      order.push(name);
      if (fail === name) throw new Error(`${name} threw`);
      return value;
    };
  let time = 0;
  return {
    seedForge: async (page, crafterId, register) => {
      assert.equal(crafterId, 'crafter');
      register('system', ['sys']);
      register('recipe', ['fresh', 'required']);
      register('item', ['i1', 'i2']);
      return step('seedForge', {
        systemId: 'sys',
        ingotId: INGOT,
        freshRecipeId: 'fresh',
        requiredRecipeId: 'required',
        recipeIds: ['fresh', 'required'],
        itemIds: ['i1', 'i2'],
      })(page);
    },
    captureRaw: step('captureRaw', { value: { raw: true } }),
    seedPrerequisite: step('seedPrerequisite'),
    restoreRaw: async (_page, raw) => {
      order.push(['restoreRaw', raw.value]);
    },
    start: step('start', { runId: 'run' }),
    readRun: (() => {
      const begun = startedRun();
      let reads = 0;
      return async () => {
        order.push('readRun');
        reads += 1;
        if (reads === 3) {
          return {
            ...begun,
            log: 1,
            runRevision: 2,
            paid: [{ counterId: 'fuel', delta: -1 }],
            adjustments: [{ kind: 'cost', entryId: 'burn', adjustmentIds: ['bellows'] }],
          };
        }
        return begun;
      };
    })(),
    startRefused: step('startRefused', {
      success: false,
      reason: 'recipe-prerequisite-unmet',
      before: 0,
      after: 0,
    }),
    worldTime: async () => {
      order.push('worldTime');
      time += order.filter((entry) => entry === 'worldTime').length > 1 ? moved : 0;
      return time;
    },
    runSeen: step('runSeen', true),
  };
}

const takeFrom = async (_page, { actionId }) =>
  actionId === PREREQUISITE_TAKES.gated
    ? { success: false, reason: 'prerequisite-unmet', posted: 0 }
    : { success: true, posted: 0 };

const ctxOf = () => ({ page: {}, shared: { cleanup: { crafterId: 'crafter', recipeIds: ['x'] } } });

test('the probe captures the raw setting before seeding, walks, restores it raw, and cleans up', async () => {
  const order = [];
  const ctx = ctxOf();
  await provePrerequisites(ctx, { clientPage: {} }, takeFrom, { ops: fakeOps(order) });
  const names = order.map((entry) => (Array.isArray(entry) ? entry[0] : entry));
  assert.ok(names.indexOf('captureRaw') < names.indexOf('seedPrerequisite'));
  assert.ok(
    names.indexOf('seedPrerequisite') < names.indexOf('seedForge'),
    'the required recipe enables only once the library holds its prerequisite'
  );
  assert.ok(names.indexOf('seedPrerequisite') < names.indexOf('start'), 'seeded before any start');
  assert.deepEqual(order.at(-1), ['restoreRaw', { raw: true }]);
  assert.deepEqual(ctx.shared.cleanup.recipeIds, ['x', 'fresh', 'required']);
  assert.deepEqual(ctx.shared.cleanup.executionSystemIds, ['sys']);
  assert.deepEqual(ctx.shared.cleanup.executionItemIds, ['i1', 'i2']);
});

test('the raw setting is written back when the walk throws', async () => {
  for (const fail of ['seedPrerequisite', 'seedForge', 'start', 'startRefused']) {
    const order = [];
    await assert.rejects(
      provePrerequisites(ctxOf(), { clientPage: {} }, takeFrom, { ops: fakeOps(order, { fail }) }),
      new RegExp(`${fail} threw`)
    );
    assert.deepEqual(order.at(-1), ['restoreRaw', { raw: true }], fail);
  }
});

test('must fail: a walk that moves world time backwards', async () => {
  const order = [];
  await assert.rejects(
    provePrerequisites(ctxOf(), { clientPage: {} }, takeFrom, {
      ops: fakeOps(order, { moved: -60 }),
    }),
    /moved world time back by 60/
  );
  assert.deepEqual(order.at(-1), ['restoreRaw', { raw: true }]);
});

test('a walk that world time advances past is not a failure', async () => {
  const order = [];
  await provePrerequisites(ctxOf(), { clientPage: {} }, takeFrom, {
    ops: fakeOps(order, { moved: 60 }),
  });
  assert.deepEqual(order.at(-1), ['restoreRaw', { raw: true }]);
});

test('a restore that throws never masks the walk error', async () => {
  const order = [];
  const ops = {
    ...fakeOps(order, { fail: 'start' }),
    restoreRaw: async () => {
      throw new Error('restore threw');
    },
  };
  await assert.rejects(
    provePrerequisites(ctxOf(), { clientPage: {} }, takeFrom, { ops }),
    /start threw/
  );
});

test('a restore that throws after a clean walk surfaces', async () => {
  const ops = {
    ...fakeOps([]),
    restoreRaw: async () => {
      throw new Error('restore threw');
    },
  };
  await assert.rejects(
    provePrerequisites(ctxOf(), { clientPage: {} }, takeFrom, { ops }),
    /restore threw/
  );
});

/** Seeds the prerequisite forge on a fake world whose `op` call `nth` throws. */
async function seedFailing(op, nth) {
  const world = createSmokeWorld();
  world.failAt(op, nth);
  const cleanup = { crafterId: 'crafter', executionSystemIds: ['kept'] };
  const seeded = seedPrerequisiteForge(createStubPage(world), 'crafter', cleanupRegister(cleanup));
  await assert.rejects(seeded, new RegExp(`${op} #${nth} failed`));
  return { world, cleanup };
}

test('a seed that throws after creating its system rolls it back and keeps it registered', async () => {
  const { world, cleanup } = await seedFailing('csm.updateSystem', 1);
  assert.deepEqual(world.holdings().systems, []);
  assert.deepEqual(cleanup.executionSystemIds, ['kept', 'system-1']);
  assert.equal(cleanup.recipeIds, undefined, 'no recipe was seeded');
});

for (const [what, op, nth] of [
  ['the second recipe', 'rm.createRecipe', 2],
  ['the componentRules write', 'csm.updateSystem', 2],
]) {
  test(`a seed that throws at ${what} rolls back everything it made`, async () => {
    const { world, cleanup } = await seedFailing(op, nth);
    assert.deepEqual(world.holdings(), {
      items: [],
      held: [],
      systems: [],
      recipes: [],
      components: [],
    });
    assert.equal(cleanup.executionItemIds.length, 4);
  });
}
