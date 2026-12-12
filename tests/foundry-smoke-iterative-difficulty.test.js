/**
 * The iterative smoke's Action Difficulty probe, run against a fake `page.evaluate`
 * with stubbed globals: the fixture's tiers are pinned to the shipped routing and landing, each
 * judge clause fails on its own, a landed take that posts or carries a value fails, messages are
 * counted by id, and the probe takes in order and restores the forge even when a judge fails.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ITERATIVE_SMOKE_DIFFICULTY_ACTIONS,
  ITERATIVE_SMOKE_DIFFICULTY_CHECK,
  ROUTED_D20_CHECK,
} from '../scripts/foundry-smoke/fixtures/iterativeLibrary.mjs';
import { patchSystem, restoreSystem } from '../scripts/foundry-smoke/pageOps/iterativeForge.mjs';
import { takeFrom } from '../scripts/foundry-smoke/scenarios/phase-e-iterative-attempts.mjs';
import {
  DIFFICULTY_PATCH,
  DIFFICULTY_PROBE_CODES,
  DIFFICULTY_TAKE_LABELS,
  FAILURE_OUTCOME_IDS,
  LANDED_CHECK,
  SUCCESS_OUTCOME_IDS,
  awaitRunSeen,
  giveIngots,
  judgeLanded,
  judgeRolled,
  proveActionDifficulty,
  switchCheckOff,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-difficulty.mjs';
import { classifyCheckTotal } from '../src/systems/checkRouting.js';
import { craftingCheckAnchorDc } from '../src/systems/craftingCheckRefusal.js';
import { resolveActionDifficulty } from '../src/systems/iterative/actionDifficulty.js';
import { landedCheckSummary } from '../src/systems/iterative/checkLanding.js';
import { normalizeRoutedCraftingCheck } from '../src/systems/normalize/craftingCheck.js';
import { recipeWithDifficulty } from '../src/systems/runTerms.js';

const page = { evaluate: async (fn, arg) => await fn(arg) };
const clone = (value) => structuredClone(value);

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

const foundry = { utils: { deepClone: clone, randomID: () => 'random-id' } };
const routed = () =>
  withGlobals({ foundry }, () => normalizeRoutedCraftingCheck(ITERATIVE_SMOKE_DIFFICULTY_CHECK));
const actionNamed = (id) => ITERATIVE_SMOKE_DIFFICULTY_ACTIONS.find((action) => action.id === id);

test('the landed check the smoke expects is the one checkLanding.js answers', async () => {
  const summary = landedCheckSummary({ enabled: false }, await routed());
  assert.deepEqual(summary, { ...LANDED_CHECK });
  assert.notEqual(
    ITERATIVE_SMOKE_DIFFICULTY_CHECK.relativeOutcomes.find((outcome) => outcome.success).id,
    LANDED_CHECK.outcomeId,
    'the least demanding success tier is not the first authored one'
  );
});

test("the probe's tier ids are the fixture's success and failure tiers", () => {
  const ids = (success) =>
    ITERATIVE_SMOKE_DIFFICULTY_CHECK.relativeOutcomes
      .filter((outcome) => outcome.success === success)
      .map((outcome) => outcome.id);
  assert.deepEqual(new Set(SUCCESS_OUTCOME_IDS), new Set(ids(true)));
  assert.equal(SUCCESS_OUTCOME_IDS.length, ids(true).length);
  assert.deepEqual([...FAILURE_OUTCOME_IDS], ids(false));
});

test("every d20 face succeeds at hammerDefault's anchor and misses at hammerImpossible's", async () => {
  const check = await routed();
  const anchorOf = (id) =>
    craftingCheckAnchorDc(
      check,
      recipeWithDifficulty({}, resolveActionDifficulty({ routed: check, action: actionNamed(id) }))
    );
  const classify = (total, dc) =>
    classifyCheckTotal({ ...check, total, dc, comparison: 'meet', triggers: [] });
  assert.deepEqual([anchorOf('hammerDefault'), anchorOf('hammerImpossible')], [1, 100]);
  for (let face = 1; face <= 20; face += 1) {
    const base = classify(face, anchorOf('hammerDefault'));
    assert.equal(base.success, true, `face ${face} at the base DC`);
    assert.ok(SUCCESS_OUTCOME_IDS.includes(base.matched.id));
    const hard = classify(face, anchorOf('hammerImpossible'));
    assert.equal(hard.success, false, `face ${face} at the impossible tier`);
    assert.deepEqual([hard.matched.id], [...FAILURE_OUTCOME_IDS]);
  }
});

test('hammerImpossible resolves to the impossible tier and hammerDefault to the base', async () => {
  const check = await routed();
  const recipe = {};
  const of = (id) => resolveActionDifficulty({ routed: check, recipe, action: actionNamed(id) });
  assert.equal(of('hammerImpossible').source, 'action');
  assert.equal(of('hammerImpossible').tierId, 'impossible');
  assert.equal(of('hammerDefault').source, 'system');
  assert.ok(ITERATIVE_SMOKE_DIFFICULTY_ACTIONS.every((action) => action.check === 'roll'));
});

test('the D0 routed check is untouched, so no D0 frame moves', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(ROUTED_D20_CHECK)), {
    rollFormula: '1d20',
    type: 'fixed',
    fixedOutcomes: [
      { id: 'miss', name: 'Miss', success: false, start: 1, end: 9 },
      { id: 'hit', name: 'Hit', success: true, start: 10, end: 20 },
    ],
  });
});

const rolledReply = (check) => ({
  success: true,
  check: { success: true, outcomeId: 'great', value: 14, ...check },
  postedByMe: 1,
  myLastRolls: 1,
});
const onSuccess = { success: true, outcomeIds: SUCCESS_OUTCOME_IDS };

test('a rolled success passes, and each rolled clause is required', () => {
  judgeRolled('ok', rolledReply({}), onSuccess);
  const breaks = [
    ['refused', { ...rolledReply({}), success: false }],
    ['no check', { ...rolledReply({}), check: null }],
    ['landed', rolledReply({ landed: true })],
    ['no value', rolledReply({ value: null })],
    ['the failure disposition', rolledReply({ success: false })],
    ['another tier', rolledReply({ outcomeId: 'miss' })],
    ['nothing posted', { ...rolledReply({}), postedByMe: 0 }],
    ['two posted', { ...rolledReply({}), postedByMe: 2 }],
    ['no roll on the message', { ...rolledReply({}), myLastRolls: 0 }],
  ];
  for (const [name, reply] of breaks) {
    assert.throws(
      () => judgeRolled(name, reply, onSuccess),
      { code: DIFFICULTY_PROBE_CODES.UNEXPECTED_REPLY, what: name },
      name
    );
  }
});

test('the impossible take must answer the failure tier', () => {
  const failure = { success: false, outcomeIds: FAILURE_OUTCOME_IDS };
  judgeRolled('miss', rolledReply({ success: false, outcomeId: 'miss' }), failure);
  assert.throws(() => judgeRolled('hit', rolledReply({ outcomeId: 'hit' }), failure));
});

const landedReply = (check, extra = {}) => ({
  success: true,
  check: { ...LANDED_CHECK, ...check },
  postedByMe: 0,
  ...extra,
});

test('a landed take with the exact landed check and no message passes', () => {
  assert.doesNotThrow(() => judgeLanded(landedReply({})));
});

test('a landed take that posts a message fails', () => {
  assert.throws(() => judgeLanded(landedReply({}, { postedByMe: 1 })), {
    code: DIFFICULTY_PROBE_CODES.UNEXPECTED_REPLY,
    what: DIFFICULTY_TAKE_LABELS.LANDED,
  });
});

test('a landed take that returns a value fails, even zero', () => {
  assert.throws(() => judgeLanded(landedReply({ value: 7 })));
  assert.throws(() => judgeLanded(landedReply({ value: 0 })));
});

test('each landed clause is required', () => {
  const withoutLanded = landedReply({});
  delete withoutLanded.check.landed;
  const breaks = [
    landedReply({}, { success: false }),
    landedReply({}, { check: null }),
    withoutLanded,
    landedReply({ landed: false }),
    landedReply({ success: false }),
    landedReply({ outcomeId: 'great' }),
    landedReply({ circumstanceBonus: 0 }),
  ];
  for (const reply of breaks) {
    assert.throws(() => judgeLanded(reply), undefined, JSON.stringify(reply));
  }
});

/** `takeFrom` against a chat log whose take removes `dropped` and adds `added`, as the facade posts. */
async function takeWith({ dropped = [], added = [], check, circumstance }) {
  const messages = [
    { id: 'old-1', rolls: [{}], author: { id: 'player' } },
    { id: 'old-2', rolls: [], author: { id: 'gm' } },
  ];
  const game = {
    user: { id: 'player' },
    i18n: { localize: (key) => key },
    messages: {
      get contents() {
        return [...messages];
      },
      get size() {
        return messages.length;
      },
    },
    fabricate: {
      takeCraftingAction: async () => {
        for (const id of dropped)
          messages.splice(
            messages.findIndex((m) => m.id === id),
            1
          );
        messages.push(...added);
        return { success: true, iterative: { attempt: { attempt: 2, check, circumstance } } };
      },
    },
  };
  return await withGlobals({ game }, () =>
    takeFrom(page, { crafterId: 'crafter', runId: 'run', actionId: 'hammerDefault' })
  );
}

test("takeFrom answers the attempt's check and counts the messages it added", async () => {
  const check = { success: true, outcomeId: 'hit', value: 9 };
  const reply = await takeWith({
    added: [{ id: 'new', rolls: [{}], author: { id: 'player' } }],
    check,
  });
  assert.deepEqual(reply.check, check);
  assert.equal(reply.checked, true);
  assert.equal(reply.posted, 1);
  assert.equal(reply.lastRolls, 1);
  assert.equal(reply.lastByMe, true);
  assert.equal(reply.postedByMe, 1);
  assert.equal(reply.myLastRolls, 1);
});

test("takeFrom answers the attempt's circumstance and the formula of the player's own roll", async () => {
  const circumstance = {
    id: 'steady',
    checkBonus: 3,
    rolls: [{ kind: 'roll', total: 75 }],
    nextId: 'hot',
  };
  const reply = await takeWith({
    added: [
      { id: 'mine', rolls: [{ formula: '1d20 + 3[Circumstance]' }], author: { id: 'player' } },
      { id: 'gm-roll', rolls: [{ formula: '1d100' }], author: { id: 'gm' } },
    ],
    check: { success: true, outcomeId: 'hit', value: 17 },
    circumstance,
  });
  assert.deepEqual(reply.circumstance, circumstance);
  assert.equal(reply.formula, '1d20 + 3[Circumstance]', 'never the GM roll the window caught');
  assert.equal(reply.lastByMe, false);
  const none = await takeWith({
    added: [{ id: 'gm-roll', rolls: [{ formula: '1d100' }], author: { id: 'gm' } }],
    check: null,
  });
  assert.equal(none.formula, null, 'no formula when the player posted nothing');
  assert.equal(none.circumstance, null);
});

test("takeFrom's player count ignores a GM message the take's window caught", async () => {
  const reply = await takeWith({
    added: [
      { id: 'mine', rolls: [{}], author: { id: 'player' } },
      { id: 'gm-note', rolls: [], author: { id: 'gm' } },
    ],
    check: { success: true, outcomeId: 'hit', value: 9 },
  });
  assert.equal(reply.posted, 2, 'the other steps still count every new message');
  assert.equal(reply.lastByMe, false);
  assert.equal(reply.postedByMe, 1);
  assert.equal(reply.myLastRolls, 1);
  judgeRolled('caught', reply, onSuccess);
  const landed = await takeWith({
    added: [{ id: 'gm-note', rolls: [], author: { id: 'gm' } }],
    check: LANDED_CHECK,
  });
  assert.equal(landed.postedByMe, 0);
  judgeLanded(landed);
});

test('takeFrom counts a posted message by id, not by a size delta another delete hides', async () => {
  const reply = await takeWith({
    dropped: ['old-1'],
    added: [{ id: 'new', rolls: [], author: { id: 'player' } }],
    check: LANDED_CHECK,
  });
  assert.equal(reply.posted, 1);
  assert.throws(() => judgeLanded(reply));
});

test('takeFrom reads no roll from an older message when the take posted none', async () => {
  const reply = await takeWith({ check: null });
  assert.equal(reply.check, null);
  assert.equal(reply.checked, false);
  assert.equal(reply.posted, 0);
  assert.equal(reply.lastRolls, 0);
  assert.equal(reply.myLastRolls, 0);
});

/** A forge whose system manager records each update and keeps the merged system. */
function fakeForge(onCreate = () => {}, { failFirstWrite = false, shortReply = false } = {}) {
  const system = {
    name: 'Smoke Iterative Forge',
    features: { chatOutput: true },
    craftingCheck: { enabled: true, routed: clone(ROUTED_D20_CHECK) },
    iterative: { version: 3, actions: [{ id: 'stoke' }], check: { enabled: true } },
  };
  const updates = [];
  const created = [];
  const csm = {
    getSystem: async () => clone(system),
    updateSystem: async (_id, update) => {
      updates.push(clone(update));
      Object.assign(system, clone(update));
      if (failFirstWrite && updates.length === 1) throw new Error('the write failed after landing');
    },
  };
  const ingot = { name: 'Ingot', type: 'loot', img: 'ingot.webp', uuid: 'Item.ingot' };
  const deletes = [];
  const crafter = {
    items: new Map(),
    createEmbeddedDocuments: async (_type, data) => {
      onCreate();
      created.push(...data);
      return (shortReply ? data.slice(0, 1) : data).map((entry) => {
        const item = { ...entry, id: `held-${crafter.items.size + 1}` };
        crafter.items.set(item.id, item);
        return item;
      });
    },
    deleteEmbeddedDocuments: async (_type, ids) => {
      deletes.push([...ids]);
      for (const id of ids) {
        if (!crafter.items.delete(id)) throw new Error(`no held item ${id}`);
      }
    },
  };
  return { system, updates, created, deletes, csm, ingot, crafter };
}

const forgeGlobals = (forge, fabricate = {}) => ({
  foundry,
  game: {
    items: { get: (id) => (id === 'ingot' ? forge.ingot : null) },
    actors: { get: (id) => (id === 'crafter' ? forge.crafter : null) },
    fabricate: { getCraftingSystemManager: () => forge.csm, ...fabricate },
  },
});

test('the difficulty check is applied with the actions appended, and two ingots are held', async () => {
  const forge = fakeForge();
  const before = clone(forge.system);
  const prior = await withGlobals(forgeGlobals(forge), async () => {
    const answered = await patchSystem(page, 'forge', DIFFICULTY_PATCH);
    assert.equal(forge.created.length, 0, 'the ingots come inside the restored body');
    await giveIngots(page, { crafterId: 'crafter', ingotItemId: 'ingot' });
    return answered;
  });
  assert.deepEqual(Object.keys(prior), ['craftingCheck', 'iterative']);
  assert.deepEqual(prior, { craftingCheck: before.craftingCheck, iterative: before.iterative });
  assert.deepEqual(forge.system.craftingCheck, {
    enabled: true,
    routed: ITERATIVE_SMOKE_DIFFICULTY_CHECK,
  });
  assert.deepEqual(
    forge.system.iterative.actions.map((action) => action.id),
    ['stoke', 'hammerDefault', 'hammerImpossible']
  );
  assert.equal(forge.created.length, 2);
  assert.ok(forge.created.every((item) => item.flags.core.sourceId === 'Item.ingot'));
});

test('switching the check off keeps the library, and the restore writes the prior back', async () => {
  const forge = fakeForge();
  await withGlobals(forgeGlobals(forge), async () => {
    const before = clone(forge.system);
    const prior = await patchSystem(page, 'forge', DIFFICULTY_PATCH);
    await switchCheckOff(page, 'forge');
    assert.deepEqual(forge.system.iterative.check, { enabled: false });
    assert.equal(forge.system.iterative.actions.length, 3);
    await restoreSystem(page, 'forge', prior);
    assert.deepEqual(forge.system, before);
  });
});

test('awaitRunSeen waits for a run the page reads late, and reports one it never reads', async () => {
  let reads = 0;
  const manager = {
    invalidateCache: () => {},
    getActiveRun: (_actor, runId) => (runId === 'late' && ++reads >= 3 ? { id: runId } : null),
  };
  const game = {
    actors: { get: () => ({}) },
    fabricate: { getCraftingRunManager: () => manager },
  };
  await withGlobals({ game }, async () => {
    assert.equal(await awaitRunSeen(page, { crafterId: 'crafter', runId: 'late' }, 2000), true);
    assert.equal(await awaitRunSeen(page, { crafterId: 'crafter', runId: 'gone' }, 0), false);
  });
});

/**
 * Runs the probe on a fake forge whose takes answer `answer(call, nth)`, each call carrying the
 * check state its run began with; a start in `unread` is never read back, and `onCreate` runs as
 * ingots are given. Answers the forge and calls.
 */
async function probeWith(answer, { unread = [], onCreate, failFirstWrite, shortReply } = {}) {
  const forge = fakeForge(onCreate, { failFirstWrite, shortReply });
  const before = clone(forge.system);
  const calls = [];
  const begunEnabled = new Map();
  const fabricate = {
    getRecipeManager: () => ({ getRecipe: (id) => ({ id }) }),
    craft: async () => {
      // A start consumes one held ingot, as the real run start does.
      forge.crafter.items.delete([...forge.crafter.items.keys()][0]);
      const runId = `run-${begunEnabled.size + 1}`;
      begunEnabled.set(runId, forge.system.iterative.check?.enabled !== false);
      return { success: true, runId };
    },
    getCraftingRunManager: () => ({
      getActiveRun: (_actor, runId) =>
        begunEnabled.has(runId) && !unread.includes(runId) ? { id: runId } : null,
    }),
  };
  const fakeTake = async (_page, { runId, actionId }) => {
    const call = { runId, actionId, enabled: begunEnabled.get(runId) };
    calls.push(call);
    return answer(call, calls.length);
  };
  const ctx = { page, shared: { cleanup: { crafterId: 'crafter' } } };
  const player = { clientPage: page };
  const probe = withGlobals(forgeGlobals(forge, fabricate), () =>
    proveActionDifficulty(
      ctx,
      player,
      { systemId: 'forge', recipeId: 'blade', itemIds: ['ingot'] },
      fakeTake
    )
  );
  return { forge, before, calls, probe };
}

const honest = ({ runId, actionId }) => {
  if (runId === 'run-2') return landedReply({});
  return actionId === 'hammerImpossible'
    ? rolledReply({ success: false, outcomeId: 'miss' })
    : rolledReply({});
};

test('the probe takes default and impossible, switches off, lands, rolls the first run, restores', async () => {
  const { forge, before, calls, probe } = await probeWith(honest);
  const { wallMs } = await probe;
  assert.ok(Number.isFinite(wallMs));
  assert.deepEqual(calls, [
    { runId: 'run-1', actionId: 'hammerDefault', enabled: true },
    { runId: 'run-1', actionId: 'hammerImpossible', enabled: true },
    { runId: 'run-2', actionId: 'hammerImpossible', enabled: false },
    { runId: 'run-1', actionId: 'hammerDefault', enabled: true },
  ]);
  assert.deepEqual(forge.system, before);
});

test('a landed take that posts fails the probe, and the forge is still restored', async () => {
  const { forge, before, probe } = await probeWith((call) =>
    call.runId === 'run-2' ? landedReply({}, { postedByMe: 1 }) : honest(call)
  );
  await assert.rejects(probe, { what: DIFFICULTY_TAKE_LABELS.LANDED });
  assert.deepEqual(forge.system, before);
});

test('the first run landing after the switch fails the probe', async () => {
  const { probe } = await probeWith((call, nth) => (nth === 4 ? landedReply({}) : honest(call)));
  await assert.rejects(probe, { what: DIFFICULTY_TAKE_LABELS.RUN_BEGUN_ON });
});

test('a default take on the failure tier fails the probe, and the forge is still restored', async () => {
  const { forge, before, probe } = await probeWith((call) =>
    call.actionId === 'hammerDefault'
      ? rolledReply({ success: false, outcomeId: 'miss' })
      : honest(call)
  );
  await assert.rejects(probe, { what: DIFFICULTY_TAKE_LABELS.DEFAULT });
  assert.deepEqual(forge.system, before);
});

test('an impossible take on a success tier fails the probe', async () => {
  const { calls, probe } = await probeWith((call) =>
    call.runId === 'run-1' && call.actionId === 'hammerImpossible' ? rolledReply({}) : honest(call)
  );
  await assert.rejects(probe, { what: DIFFICULTY_TAKE_LABELS.IMPOSSIBLE });
  assert.equal(calls.length, 2);
});

test('a run the player never reads fails the probe before any take on it', async (t) => {
  let now = 0;
  t.mock.method(Date, 'now', () => (now += 6000));
  const { calls, forge, before, probe } = await probeWith(honest, { unread: ['run-2'] });
  await assert.rejects(probe, { code: DIFFICULTY_PROBE_CODES.RUN_NOT_READ, runId: 'run-2' });
  assert.ok(calls.every((call) => call.runId === 'run-1'));
  assert.deepEqual(forge.system, before);
});

test('ingots that cannot be given fail the probe, and the forge is still restored', async () => {
  const { forge, before, calls, probe } = await probeWith(honest, {
    onCreate: () => {
      throw new Error('no ingots');
    },
  });
  await assert.rejects(probe, /no ingots/);
  assert.equal(calls.length, 0);
  assert.deepEqual(forge.system, before);
});

test('a difficulty write that lands and then throws is restored, and no ingot is given', async () => {
  const { forge, before, calls, probe } = await probeWith(honest, { failFirstWrite: true });
  await assert.rejects(probe, /the write failed after landing/);
  assert.equal(forge.created.length, 0);
  assert.equal(calls.length, 0);
  assert.deepEqual(forge.system, before);
  const prior = { craftingCheck: before.craftingCheck, iterative: before.iterative };
  assert.deepEqual(forge.updates, [DIFFICULTY_PATCH.apply(clone(prior)), prior]);
});

test('a walk that fails after the ingots are given deletes the copies still held, then restores', async () => {
  const { forge, before, probe } = await probeWith((call) =>
    call.actionId === 'hammerDefault'
      ? rolledReply({ success: false, outcomeId: 'miss' })
      : honest(call)
  );
  await assert.rejects(probe, { what: DIFFICULTY_TAKE_LABELS.DEFAULT });
  assert.equal(forge.crafter.items.size, 0);
  assert.deepEqual(forge.deletes, [['held-2']], 'the copy the first run consumed is skipped');
  assert.deepEqual(forge.system, before);
});

test('a walk that succeeds deletes nothing, leaving the copies to the runs that consume them', async () => {
  const { forge, probe } = await probeWith(honest);
  await probe;
  assert.equal(forge.crafter.items.size, 0);
  assert.deepEqual(forge.deletes, []);
});

test('an ingot reply short of two fails the probe, deletes the copy given, and restores', async () => {
  const { forge, before, calls, probe } = await probeWith(honest, { shortReply: true });
  await assert.rejects(probe, { code: DIFFICULTY_PROBE_CODES.INGOTS_SHORT });
  assert.equal(calls.length, 0);
  assert.equal(forge.crafter.items.size, 0);
  assert.deepEqual(forge.deletes, [['held-1']]);
  assert.deepEqual(forge.system, before);
});
