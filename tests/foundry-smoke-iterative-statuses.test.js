/**
 * The iterative smoke's workpiece status probe: its fixture patch is walked through the
 * shipped resolver and must produce the rows the walk expects, the judges fail on each wrong read,
 * and the probe takes in order, compares the second client, and restores the forge library.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ITERATIVE_SMOKE_FORGE_LIBRARY,
  ITERATIVE_SMOKE_RECIPE,
  ITERATIVE_SMOKE_STATUS_PATCH,
  mergeStatusPatch,
} from '../scripts/foundry-smoke/fixtures/iterativeLibrary.mjs';
import { pickCreatedByName } from '../scripts/foundry-smoke/pageOps/createdByName.mjs';
import { patchSystem, restoreSystem } from '../scripts/foundry-smoke/pageOps/iterativeForge.mjs';
import {
  STATUS_PATCH,
  STATUS_PROBE_CODES,
  STATUS_WALK,
  judgePatchedTerms,
  judgeSameState,
  judgeStatusTake,
  judgeUnpatchedRun,
  proveStatuses,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-statuses.mjs';
import { createIterativeStepState } from '../src/systems/iterative/iterativeStepState.js';
import { resolveAttempt } from '../src/systems/iterative/resolveAttempt.js';
import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { normalizeIterativeLibrary } from '../src/systems/normalize/iterativeLibrary.js';

const page = { evaluate: async (fn, arg) => await fn(arg) };
const clone = (value) => structuredClone(value);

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

const foundry = { utils: { deepClone: clone } };

/** Walks `STATUS_WALK` through the shipped resolver over the merged library, answering each entry and next state. */
function walk({
  library = mergeStatusPatch(ITERATIVE_SMOKE_FORGE_LIBRARY),
  actions = STATUS_WALK,
} = {}) {
  const built = buildStepTerms(library, { iterative: ITERATIVE_SMOKE_RECIPE });
  let state = createIterativeStepState({
    counters: [
      { counterId: 'heat', value: 0 },
      { counterId: 'fuel', value: 6 },
    ],
    startedWith: [],
  });
  return actions.map(({ actionId }) => {
    const action = built.actions.find((entry) => entry.id === actionId);
    const result = resolveAttempt({ state, action, stepTerms: built, rollData: {}, check: null });
    assert.equal(result.ok, true, `${actionId}: ${JSON.stringify(result)}`);
    state = result.next;
    return { statuses: state.statuses, entry: result.entry };
  });
}

test('the merged library normalizes whole, keeping the patch and the forge library', () => {
  const merged = mergeStatusPatch(ITERATIVE_SMOKE_FORGE_LIBRARY);
  const normalized = normalizeIterativeLibrary(clone(merged));
  assert.deepEqual(
    normalized.statuses.map((entry) => entry.id),
    ['glowing']
  );
  assert.deepEqual(
    normalized.everySession.map((entry) => entry.id),
    ['cool']
  );
  assert.deepEqual(
    normalized.actions.map((entry) => entry.id),
    ['stoke', 'hammer', 'steady', 'tend']
  );
  assert.equal(
    ITERATIVE_SMOKE_FORGE_LIBRARY.statuses,
    undefined,
    'the shared library is untouched'
  );
  assert.equal(ITERATIVE_SMOKE_FORGE_LIBRARY.actions.length, 3);
  assert.equal(
    ITERATIVE_SMOKE_FORGE_LIBRARY.actions.find((entry) => entry.id === 'stoke').effects.length,
    1
  );
  assert.equal(ITERATIVE_SMOKE_STATUS_PATCH.actions[0].id, 'tend');
});

test('the shipped resolver gives each take the statuses and rows the walk expects', () => {
  const results = walk();
  for (const [index, { statuses, entry }] of results.entries()) {
    const expected = STATUS_WALK[index];
    assert.deepEqual(statuses, expected.statuses, expected.actionId);
    assert.deepEqual(entry.everySession, expected.everySession, expected.actionId);
    assert.deepEqual(entry.statusChanges, expected.statusChanges, expected.actionId);
  }
});

test('the free action neither counts a status down nor runs an every-session row', () => {
  const free = STATUS_WALK.find((entry) => entry.actionId === 'steady');
  assert.deepEqual(free.statuses, [{ statusId: 'glowing', remaining: 1, stacks: 1 }]);
  assert.deepEqual(free.everySession, []);
  const countdown = walk({
    actions: [{ actionId: 'stoke' }, { actionId: 'tend' }, { actionId: 'steady' }],
  });
  assert.equal(countdown[2].statuses[0].remaining, 1);
});

const read = (extra = {}) => ({
  found: true,
  statuses: [],
  last: { everySession: [], statusChanges: [] },
  terms: { statusIds: [], everySessionIds: [] },
  ...extra,
});
const readFor = (index) =>
  read({ statuses: STATUS_WALK[index].statuses, last: STATUS_WALK[index] });

test('a take judges only the walk row it expects, and each clause is required', () => {
  for (const [index, expected] of STATUS_WALK.entries()) {
    judgeStatusTake('ok', readFor(index), expected);
  }
  const [stoke, tend, steady] = STATUS_WALK;
  const breaks = [
    [readFor(1), stoke],
    [readFor(0), tend],
    [{ ...readFor(2), statuses: [{ statusId: 'glowing', remaining: 0, stacks: 1 }] }, steady],
    [{ ...readFor(2), last: { ...steady, everySession: stoke.everySession } }, steady],
    [{ ...readFor(0), last: { ...stoke, statusChanges: [] } }, stoke],
    [{ ...readFor(0), found: false }, stoke],
  ];
  for (const [reading, expected] of breaks) {
    assert.throws(() => judgeStatusTake('bad', reading, expected), /bad read/);
  }
});

test('the run begun before the patch must carry no status and none of the patch in its terms', () => {
  judgeUnpatchedRun(read());
  assert.throws(() => judgeUnpatchedRun(read({ statuses: [{ statusId: 'glowing' }] })));
  assert.throws(() =>
    judgeUnpatchedRun(read({ terms: { statusIds: ['glowing'], everySessionIds: [] } }))
  );
  assert.throws(() =>
    judgeUnpatchedRun(read({ terms: { statusIds: [], everySessionIds: ['cool'] } }))
  );
  assert.throws(() => judgeUnpatchedRun(read({ found: false })));
});

test('the fresh run terms must carry the patch whole', () => {
  judgePatchedTerms(read({ terms: { statusIds: ['glowing'], everySessionIds: ['cool'] } }));
  assert.throws(() => judgePatchedTerms(read()));
  assert.throws(() =>
    judgePatchedTerms(read({ terms: { statusIds: ['glowing'], everySessionIds: [] } }))
  );
});

test('a second client reading other statuses, or nothing, fails the comparison', () => {
  const gm = readFor(3);
  judgeSameState('the player', gm, clone(gm));
  assert.throws(
    () => judgeSameState('the player', gm, { ...gm, statuses: STATUS_WALK[0].statuses }),
    { code: STATUS_PROBE_CODES.STATE_DIFFERS }
  );
  assert.throws(() => judgeSameState('the player', gm, { ...gm, found: false }));
  assert.throws(() =>
    judgeSameState('the player', { ...gm, found: false }, { ...gm, found: false })
  );
});

/** A forge whose system manager keeps the merged `iterative`. */
function fakeForge() {
  const system = {
    name: 'Smoke Iterative Forge',
    features: { chatOutput: true },
    iterative: clone(ITERATIVE_SMOKE_FORGE_LIBRARY),
  };
  const csm = {
    getSystem: async () => clone(system),
    updateSystem: async (_id, update) => Object.assign(system, clone(update)),
  };
  return { system, csm };
}

test('the patch is merged for the probe and the restore writes the prior library back', async () => {
  const forge = fakeForge();
  const before = clone(forge.system);
  await withGlobals(
    { foundry, game: { fabricate: { getCraftingSystemManager: () => forge.csm } } },
    async () => {
      const prior = await patchSystem(page, 'forge', STATUS_PATCH);
      assert.deepEqual(Object.keys(prior), ['iterative']);
      assert.deepEqual(prior, { iterative: before.iterative });
      assert.deepEqual(forge.system.iterative, mergeStatusPatch(prior.iterative));
      await restoreSystem(page, 'forge', prior);
      assert.deepEqual(forge.system, before);
    }
  );
});

const PATCHED_TERMS = {
  statuses: ITERATIVE_SMOKE_STATUS_PATCH.statuses,
  everySession: ITERATIVE_SMOKE_STATUS_PATCH.everySession,
};

/**
 * The probe on fakes: each take advances the shipped resolver's walk, and each page reads the run
 * the walk has reached. `playerRun` and `mainRun` may alter what the second client and the main
 * run read; a take at `refuseAt` is refused.
 */
async function probeWith({
  playerRun = (run) => run,
  mainRun = (run) => run,
  refuseAt = null,
  reloadReads = null,
  afterReload = null,
  dropRestore = false,
  failApply = false,
} = {}) {
  const forge = fakeForge();
  const before = clone(forge.system);
  const writes = forge.csm.updateSystem;
  forge.csm.updateSystem = async (id, update) => {
    const merged = update.iterative.statuses !== undefined;
    if (failApply && merged) {
      await writes(id, update);
      throw new Error('the write failed after landing');
    }
    if (dropRestore && !merged) return;
    await writes(id, update);
  };
  const results = walk();
  let taken = 0;
  let reloaded = false;
  const calls = [];
  const runOf = (runId) => {
    if (runId === 'main') {
      return { runRevision: 3, steps: [{ iterative: { counters: [], statuses: [], log: [] } }] };
    }
    const done = results.slice(0, taken);
    return {
      runRevision: 1 + taken,
      termsSnapshot: { iterative: clone(PATCHED_TERMS) },
      steps: [
        {
          iterative: {
            counters: [],
            statuses: done.at(-1)?.statuses ?? [],
            log: done.map(({ entry }) => entry),
          },
        },
      ],
    };
  };
  const gameFor = (who) => ({
    user: { id: 'player' },
    documentTypes: { Item: ['loot'] },
    actors: {
      get: () => ({
        createEmbeddedDocuments: async (_type, docs) =>
          docs.map((data, index) => ({ ...data, id: `held-${index}` })),
      }),
    },
    fabricate: {
      getCraftingSystemManager: () => ({
        ...forge.csm,
        addItemFromUuid: async (_system, uuid) => ({ item: { id: `component-${uuid}` } }),
      }),
      getRecipeManager: () => ({
        createRecipe: async () => ({ id: 'glow-recipe' }),
        getRecipe: (id) => ({ id }),
      }),
      craft: async () => ({ success: true, runId: 'glow-run' }),
      getCraftingRunManager: () => ({
        invalidateCache: () => {},
        getActiveRun: (_crafter, runId) => {
          let run = clone(runOf(runId));
          if (runId === 'main') return mainRun(run);
          if (reloaded && afterReload) run = afterReload(run);
          if (who === 'player' && reloaded && reloadReads) return reloadReads(run);
          return who === 'player' ? playerRun(run) : run;
        },
      }),
    },
  });
  const pageFor = (who, extra = {}) => ({
    evaluate: async (fn, arg) =>
      await withGlobals(
        {
          foundry,
          game: gameFor(who),
          Item: {
            createDocuments: async ([data]) => [{ ...data, id: data.name, uuid: data.name }],
          },
          __fabricateSmokePickCreated: pickCreatedByName,
        },
        // The picker a string installs is supplied as a global above.
        () => (typeof fn === 'string' ? undefined : fn(arg))
      ),
    ...extra,
  });
  const cleanup = { crafterId: 'crafter' };
  const ctx = { page: pageFor('gm'), shared: { cleanup } };
  const player = {
    clientPage: pageFor('player', {
      reload: async () => {
        reloaded = true;
      },
      waitForFunction: async () => {},
    }),
  };
  const takeFrom = async (_page, { runId, actionId }) => {
    calls.push({ runId, actionId });
    if (calls.length === refuseAt) return { success: false, reason: 'refused' };
    taken += 1;
    return { success: true };
  };
  const run = () =>
    proveStatuses(ctx, player, { systemId: 'forge' }, { runId: 'main' }, takeFrom, {
      timeoutMs: 40,
      intervalMs: 5,
    });
  return { forge, before, calls, cleanup, run, wasReloaded: () => reloaded };
}

test('the probe takes the four actions in order, reloads, and restores the library', async () => {
  const probe = await probeWith();
  const { wallMs } = await probe.run();
  assert.equal(typeof wallMs, 'number');
  assert.deepEqual(
    probe.calls.map((call) => call.actionId),
    STATUS_WALK.map((entry) => entry.actionId)
  );
  assert.ok(probe.calls.every((call) => call.runId === 'glow-run'));
  assert.equal(probe.wasReloaded(), true);
  assert.deepEqual(probe.forge.system, probe.before);
  assert.deepEqual(probe.cleanup.recipeIds, ['glow-recipe']);
  assert.equal(probe.cleanup.executionItemIds.length, 2);
});

test('the library is restored when a take is refused', async () => {
  const probe = await probeWith({ refuseAt: 3 });
  await assert.rejects(probe.run(), /take 3 \(steady\) refused/);
  assert.deepEqual(probe.forge.system, probe.before);
});

test('must fail: a countdown on the free action', () => {
  const counting = clone(mergeStatusPatch(ITERATIVE_SMOKE_FORGE_LIBRARY));
  counting.actions.find((entry) => entry.id === 'steady').usesSession = true;
  const steady = walk({ library: counting })[2];
  const reading = read({
    statuses: steady.statuses,
    last: { everySession: steady.entry.everySession, statusChanges: steady.entry.statusChanges },
  });
  assert.throws(
    () => judgeStatusTake('the steady take', reading, STATUS_WALK[2]),
    /steady take read/
  );
});

test('must fail: statuses differing on the second client', async () => {
  const probe = await probeWith({
    playerRun: (run) => {
      run.steps[0].iterative.statuses = [{ statusId: 'glowing', remaining: 1, stacks: 1 }];
      return run;
    },
  });
  await assert.rejects(probe.run(), { code: STATUS_PROBE_CODES.STATE_DIFFERS });
  assert.deepEqual(probe.forge.system, probe.before);
});

test('must fail: a status that returns after the reload', async () => {
  const probe = await probeWith({
    reloadReads: (run) => {
      run.steps[0].iterative.statuses = [{ statusId: 'glowing', remaining: 1, stacks: 1 }];
      return run;
    },
  });
  await assert.rejects(probe.run(), /the reloaded player reads/);
});

test('must fail: the patch leaking into the main run terms', async () => {
  const probe = await probeWith({
    mainRun: (run) => {
      run.termsSnapshot = { iterative: clone(PATCHED_TERMS) };
      return run;
    },
  });
  await assert.rejects(probe.run(), { code: STATUS_PROBE_CODES.STATE_READ_WRONG });
  assert.deepEqual(probe.forge.system, probe.before);
});

test('must fail: a restore whose read-back still shows the patch', async () => {
  const probe = await probeWith({ dropRestore: true });
  await assert.rejects(probe.run(), { code: STATUS_PROBE_CODES.LIBRARY_UNRESTORED });
});

test('a write that fails after landing is still restored', async () => {
  const probe = await probeWith({ failApply: true });
  await assert.rejects(probe.run(), /the write failed after landing/);
  assert.deepEqual(probe.forge.system, probe.before);
  assert.equal(probe.calls.length, 0);
  assert.equal(probe.cleanup.recipeIds, undefined, 'nothing was seeded');
});

test('must fail: a status still held after the reload even when both clients agree', async () => {
  const probe = await probeWith({
    afterReload: (run) => {
      run.steps[0].iterative.statuses = [{ statusId: 'glowing', remaining: 1, stacks: 1 }];
      return run;
    },
  });
  await assert.rejects(probe.run(), /the reloaded player statuses read/);
});
