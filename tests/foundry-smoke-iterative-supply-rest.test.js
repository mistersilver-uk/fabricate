/**
 * The iterative smoke's supply and rest judges (issue 3081), run against a fake `page.evaluate`
 * with stubbed globals: a spend outside the run's own `updateActor` diff fails, and a rest's card
 * is counted by the crafter and recipe it names, never by how many messages arrived.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  installSpendProbe,
  judgeRestSettled,
  judgeSessionSpend,
  readRestState,
  readSpendProbe,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-supply-rest.mjs';

const page = { evaluate: async (fn, arg) => await fn(arg) };
const SUPPLY = 'flags.fabricate.fabricate.sessionSupply';
const RUNS = 'flags.fabricate.fabricate.craftingRuns';
const PROBE = { crafterId: 'crafter', systemId: 'forge', supplyPath: SUPPLY, runsPath: RUNS };

/** `Reflect.set`: these page functions read globals the test must supply, then restore. */
async function withGlobals(globals, body) {
  const saved = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  for (const [key, value] of Object.entries(globals)) Reflect.set(globalThis, key, value);
  try {
    return await body();
  } finally {
    for (const [key, value] of Object.entries(saved)) Reflect.set(globalThis, key, value);
  }
}

/** The probe's summaries after the crafter's `updateActor` hook fires once per diff. */
async function probeDiffs(diffs) {
  const hooks = new Map();
  const Hooks = {
    on: (name, fn) => {
      hooks.set(name, fn);
      return 7;
    },
    off: (name, id) => {
      assert.equal(id, 7);
      hooks.delete(name);
    },
  };
  return await withGlobals({ Hooks }, async () => {
    await installSpendProbe(page, PROBE);
    for (const diff of diffs) hooks.get('updateActor')({ id: 'crafter' }, diff);
    hooks.get('updateActor')({ id: 'someone-else' }, { flags: { fabricate: { fabricate: {} } } });
    const read = await readSpendProbe(page, { timeoutMs: 0 });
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
  assert.throws(() => judgeSessionSpend(diffs, 1), /the spend from 1 was written as/);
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

/** The settled rest as `readRestState` reads it, over `messages` with `old` seen before. */
async function settledWith(messages, old = ['old-card']) {
  const items = [{ flags: { fabricate: { roles: { forge: { componentId: 'bar' } } } } }];
  const crafter = {
    getFlag: (scope, key) => {
      assert.deepEqual([scope, key], ['fabricate', 'fabricate.craftingRuns']);
      return { active: {}, history: [{ id: 'rest-run', status: 'succeeded' }] };
    },
    items: { filter: (fn) => items.filter(fn) },
  };
  const game = {
    actors: { get: (id) => (id === 'crafter' ? crafter : null) },
    messages: { contents: [card('old-card', 'crafter', 'Smoke iterative cooling'), ...messages] },
  };
  return await withGlobals({ game }, () => readRestState(page, IDS, { since: old }));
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
  assert.throws(() => judgeRestSettled(state), /the rest settled as/);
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
