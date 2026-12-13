/**
 * The iterative smoke's supply and rest judges, run against a fake `page.evaluate`
 * with stubbed globals: a spend outside the run's own `updateActor` diff fails, and a rest's card
 * is counted by the crafter and recipe it names, never by how many messages arrived. Fake Items and
 * actors read flags as Foundry's `getFlag` does, so a lookup that skips the `fabricate.` key fails.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SUPPLY_REST_CODES,
  installSpendProbe,
  judgeResting,
  judgeRestSettled,
  judgeSessionSpend,
  proveSessionSupply,
  readRestState,
  readSpendProbe,
  readSupply,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-supply-rest.mjs';
import { readSupplyEntry, supplyEntryOf } from '../src/systems/iterative/sessionSupply.js';

import { createSmokeWorld, createStubPage } from './helpers/smokeForgeWorld.js';

const page = { evaluate: async (fn, arg) => await fn(arg) };
const SUPPLY = 'flags.fabricate.fabricate.sessionSupply';
const RUNS = 'flags.fabricate.fabricate.craftingRuns';
const PROBE = { crafterId: 'crafter', systemId: 'forge', supplyPath: SUPPLY, runsPath: RUNS };

/** `Reflect.set`: these page functions read globals the test must supply, then restore or delete. */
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

/** Foundry's `getFlag`: the dotted `key` read under `flags[scope]`. */
function getFlag(scope, key) {
  return key.split('.').reduce((value, segment) => value?.[segment], this.flags?.[scope]);
}

const fakeHooks = () => {
  const hooks = new Map();
  return {
    hooks,
    Hooks: {
      on: (name, fn) => {
        hooks.set(name, fn);
        return 7;
      },
      off: (name, id) => {
        assert.equal(id, 7);
        hooks.delete(name);
      },
    },
  };
};

/** The probe's summaries after the crafter's `updateActor` hook fires once per diff. */
async function probeDiffs(diffs) {
  const { hooks, Hooks } = fakeHooks();
  return await withGlobals({ Hooks }, async () => {
    await installSpendProbe(page, PROBE);
    for (const diff of diffs) hooks.get('updateActor')({ id: 'crafter' }, diff);
    hooks.get('updateActor')({ id: 'someone-else' }, { flags: { fabricate: { fabricate: {} } } });
    const read = await readSpendProbe(page, { timeoutMs: 0, quietMs: 0 });
    assert.equal(hooks.size, 0, 'the probe removes its hook');
    return read;
  });
}

const fabricate = (inner) => ({ flags: { fabricate: { fabricate: inner } } });
const spend = (available) => ({ sessionSupply: { forge: { available, accruedThrough: 0 } } });
const runs = { craftingRuns: { active: { run: { runRevision: 9 } } } };

test('a spend written in the run write itself passes', async () => {
  const diffs = await probeDiffs([fabricate({ ...runs, ...spend(0) })]);
  assert.deepEqual(diffs, [{ supply: true, runs: true, available: 0 }]);
  judgeSessionSpend(diffs, 1);
});

test('a flattened V13 spelling reads as the same single write', async () => {
  const diffs = await probeDiffs([
    {
      [`${RUNS}.active.run.runRevision`]: 9,
      [`${SUPPLY}.==forge`]: { available: 0, accruedThrough: 0 },
    },
  ]);
  judgeSessionSpend(diffs, 1);
});

test('the spend landing in a second updateActor diff is rejected', async () => {
  const diffs = await probeDiffs([fabricate(runs), fabricate(spend(0))]);
  assert.throws(() => judgeSessionSpend(diffs, 1), { code: SUPPLY_REST_CODES.SPEND_MISWRITTEN });
});

test('two spends, each beside a run write, are rejected', async () => {
  const diffs = await probeDiffs([fabricate({ ...runs, ...spend(0) }), fabricate(spend(0))]);
  assert.throws(() => judgeSessionSpend(diffs, 1));
});

test('a spend leaving the wrong count is rejected', async () => {
  const diffs = await probeDiffs([fabricate({ ...runs, ...spend(1) })]);
  assert.throws(() => judgeSessionSpend(diffs, 1));
});

test('no spend at all is rejected', async () => {
  const diffs = await probeDiffs([fabricate(runs)]);
  assert.throws(() => judgeSessionSpend(diffs, 1));
});

test('a duplicate spend arriving after the first is still caught and rejected', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { hooks, Hooks } = fakeHooks();
  const diffs = await withGlobals({ Hooks }, async () => {
    await installSpendProbe(page, PROBE);
    const fire = (diff) => hooks.get('updateActor')({ id: 'crafter' }, diff);
    fire(fabricate({ ...runs, ...spend(0) }));
    setTimeout(() => fire(fabricate(spend(0))), 50);
    const reading = readSpendProbe(page, { timeoutMs: 1000, quietMs: 250 });
    // Step to 1 ms short of the duplicate and flush, so a quiet window under 50 ms ends first.
    const flush = () => new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(49);
    await flush();
    t.mock.timers.tick(1);
    await flush();
    t.mock.timers.tick(200);
    return await reading;
  });
  assert.equal(diffs.length, 2);
  assert.throws(() => judgeSessionSpend(diffs, 1));
});

/** The count `readSupply` reads for the crafter's `sessionSupply` flag under a `start: 1` policy. */
async function supplyFor(flag) {
  const crafter = { flags: { fabricate: { fabricate: { sessionSupply: flag } } }, getFlag };
  const game = { actors: { get: (id) => (id === 'crafter' ? crafter : null) } };
  const ids = { crafterId: 'crafter', systemId: 'forge', start: 1 };
  return (await withGlobals({ game }, () => readSupply(page, ids))).available;
}

test('an absent supply entry reads as the policy start', async () => {
  assert.equal(await supplyFor(undefined), 1);
  assert.equal(await supplyFor({ other: { available: 4 } }), 1);
  assert.equal(await supplyFor({ forge: { available: 0 } }), 0);
});

test('the page supply read agrees with sessionSupply.js on every entry shape', async () => {
  const flags = [
    undefined,
    null,
    {},
    { forge: undefined },
    { forge: null },
    { forge: { available: 3 } },
    { forge: { available: -1 } },
    { forge: { available: 1.5 } },
    { forge: { available: '2' } },
    { forge: [] },
    { forge: 'garbage' },
    'garbage',
    [],
    Object.create({ forge: { available: 5 } }),
  ];
  for (const flag of flags) {
    const expected = readSupplyEntry(supplyEntryOf(flag, 'forge'), { start: 1 }).available;
    assert.equal(await supplyFor(flag), expected, `drift on ${JSON.stringify(flag)}`);
  }
});

test('a supply write that lands and then throws is restored, and no take happens', async () => {
  const world = createSmokeWorld();
  const csm = world.globals.game.fabricate.getCraftingSystemManager();
  const { id: systemId } = await csm.createSystem({ name: 'Smoke Iterative Forge' });
  const before = structuredClone(world.systems.get(systemId));
  world.failAt('csm.updateSystem', 1, { afterLanding: true });
  let playerReads = 0;
  const player = {
    clientPage: {
      evaluate: async () => {
        playerReads += 1;
      },
    },
  };
  const ctx = { page: createStubPage(world), shared: { cleanup: { crafterId: 'crafter' } } };
  await assert.rejects(
    proveSessionSupply(ctx, player, { runId: 'run' }, { systemId }),
    /failed after landing/
  );
  assert.deepEqual(world.systems.get(systemId), before);
  assert.equal(playerReads, 0);
  const writes = world.worldOps().filter((entry) => entry.op === 'csm.updateSystem');
  assert.equal(writes.length, 2, 'the patch, then the restore');
  assert.equal(world.worldOps().at(-1).op, 'csm.updateSystem');
});

const IDS = Object.freeze({
  crafterId: 'crafter',
  runId: 'rest-run',
  systemId: 'forge',
  barComponentId: 'bar',
  recipeName: 'Smoke iterative cooling',
});
const card = (id, actor, content) => ({ id, speaker: { actor }, content });
const RUN_CARD = card('rest-card', 'crafter', '<h3>Smoke iterative cooling</h3>');
const GATHER_CARD = card('bloom-card', 'crafter', '<h3>Tend Slow Bloom</h3>');

const BAR = {
  flags: { fabricate: { fabricate: { roles: { forge: { componentId: 'bar' } } } } },
  getFlag,
};
const SETTLED_RUNS = { active: {}, history: [{ id: 'rest-run', status: 'succeeded' }] };

/**
 * `readRestState` over a world that `frame(readCount)` describes as `{ runs, items, messages }`
 * on each read, after an `old-card` naming the recipe that `old` may mark as seen.
 */
async function readWorld(frame, options = {}) {
  let reads = 0;
  const current = () => frame(reads);
  const crafter = {
    flags: {},
    getFlag(scope, key) {
      reads += 1;
      this.flags = { fabricate: { fabricate: { craftingRuns: current().runs } } };
      return getFlag.call(this, scope, key);
    },
    items: { filter: (fn) => current().items.filter(fn) },
  };
  const game = {
    actors: { get: (id) => (id === 'crafter' ? crafter : null) },
    messages: {
      get contents() {
        return [card('old-card', 'crafter', 'Smoke iterative cooling'), ...current().messages];
      },
    },
  };
  const { old = ['old-card'], ...rest } = options;
  return await withGlobals({ game }, () => readRestState(page, IDS, { since: old, ...rest }));
}

/** The settled rest as `readRestState` reads it, over `messages` with `old` seen before. */
async function settledWith(messages, old = ['old-card']) {
  return await readWorld(() => ({ runs: SETTLED_RUNS, items: [BAR], messages }), { old });
}

test('the settle counts its own card when another settles in the same tick', async () => {
  const state = await settledWith([GATHER_CARD, RUN_CARD]);
  assert.equal(state.messages, 1, 'a size delta would read 2');
  judgeRestSettled(state);
});

test('the settle counted by a game.messages.size delta is not used', async () => {
  // One new message, as a size delta would accept, but it is another settlement's card.
  const state = await settledWith([GATHER_CARD]);
  assert.equal(state.messages, 0);
  assert.throws(() => judgeRestSettled(state), { code: SUPPLY_REST_CODES.REST_NOT_SETTLED });
});

test('a card from before the advance is never counted', async () => {
  const state = await settledWith([], ['some-other-card']);
  assert.equal(state.messages, 1, 'the old card is counted only when not seen before');
  assert.equal((await settledWith([])).messages, 0);
});

test('a second card of the same run is rejected', async () => {
  const state = await settledWith([RUN_CARD, { ...RUN_CARD, id: 'rest-card-2' }]);
  assert.throws(() => judgeRestSettled(state));
});

test('another actor naming the recipe is not this run', async () => {
  const state = await settledWith([card('x', 'observer', 'Smoke iterative cooling'), RUN_CARD]);
  assert.equal(state.messages, 1);
});

test('the settled state is archived with one result Item', async () => {
  assert.deepEqual(await settledWith([RUN_CARD]), {
    active: false,
    stepStatus: null,
    archivedStatus: 'succeeded',
    bars: 1,
    messages: 1,
  });
});

test('a result Item is found only by its fabricate.roles flag, as the product stamps it', async () => {
  const legacy = { flags: { fabricate: { roles: { forge: { componentId: 'bar' } } } }, getFlag };
  const state = await readWorld(() => ({
    runs: SETTLED_RUNS,
    items: [legacy],
    messages: [RUN_CARD],
  }));
  assert.equal(state.bars, 0);
  assert.equal((await settledWith([RUN_CARD])).bars, 1);
});

const SETTLED = Object.freeze({
  active: false,
  stepStatus: null,
  archivedStatus: 'succeeded',
  bars: 1,
  messages: 1,
});

test('each settled clause is required', () => {
  judgeRestSettled(SETTLED);
  for (const broken of [
    { active: true },
    { archivedStatus: 'failed' },
    { archivedStatus: null },
    { bars: 0 },
    { bars: 2 },
    { messages: 0 },
    { messages: 2 },
  ]) {
    assert.throws(() => judgeRestSettled({ ...SETTLED, ...broken }), {
      code: SUPPLY_REST_CODES.REST_NOT_SETTLED,
    });
  }
});

const RESTING = Object.freeze({
  active: true,
  stepStatus: 'inProgress',
  archivedStatus: null,
  bars: 0,
  messages: 0,
});

test('the resting run has posted no card and awarded nothing', () => {
  assert.equal(judgeResting(RESTING), true);
  for (const broken of [
    { active: false },
    { stepStatus: 'succeeded' },
    { bars: 1 },
    { messages: 1 },
  ]) {
    assert.equal(judgeResting({ ...RESTING, ...broken }), false, JSON.stringify(broken));
  }
});

const RESTING_RUNS = { active: { 'rest-run': { steps: [{ status: 'inProgress' }] } }, history: [] };

test('the settle poll waits for the card that arrives on a later read', async () => {
  const state = await readWorld(
    (reads) =>
      reads < 3
        ? { runs: RESTING_RUNS, items: [], messages: [] }
        : { runs: SETTLED_RUNS, items: [BAR], messages: [RUN_CARD] },
    { settleMs: 5000, rereadMs: 10 }
  );
  assert.equal(state.messages, 1);
  assert.equal(state.bars, 1);
  assert.doesNotThrow(() => judgeRestSettled(state));
});

test('a second card posted just after the settle is counted by the final reread', async () => {
  const state = await readWorld(
    (reads) => ({
      runs: SETTLED_RUNS,
      items: [BAR],
      messages: reads < 2 ? [RUN_CARD] : [RUN_CARD, { ...RUN_CARD, id: 'rest-card-late' }],
    }),
    { settleMs: 5000, rereadMs: 10 }
  );
  assert.equal(state.messages, 2);
  assert.throws(() => judgeRestSettled(state));
});
