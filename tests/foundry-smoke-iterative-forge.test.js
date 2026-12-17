/**
 * The smoke seeds over a fake world behind a Playwright-faithful stub page: each seed
 * makes the golden documents with the golden data in the golden order, registers each id as it is
 * made, and rolls back on a throw; a patch reads its prior before its write and restores it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { CREATED_BY_NAME_CODES } from '../scripts/foundry-smoke/pageOps/createdByName.mjs';
import {
  ITERATIVE_FORGE_CODES,
  cleanupRegister,
  createWorldItems,
  patchSystem,
  seedForge,
  seedForgeOn,
  seedIterativeRecipe,
  seedRecipeOn,
  seedWithRollback,
  withRestore,
  withSystemPatch,
} from '../scripts/foundry-smoke/pageOps/iterativeForge.mjs';
import { seedAttemptsForge } from '../scripts/foundry-smoke/scenarios/phase-e-iterative-attempts.mjs';

import { GOLDEN_CASES, RECIPE_NAMES, sharedForge } from './helpers/smokeForgeGoldenCases.js';
import {
  EMPTY,
  createShortReplyWorld,
  createSmokeWorld,
  createStubPage,
  createdIds,
  loggingRegister,
  registered,
  seedIn,
} from './helpers/smokeForgeWorld.js';

const GOLDENS = JSON.parse(
  readFileSync(new URL('fixtures/smokeForgeSeeds.golden.json', import.meta.url), 'utf8')
);
const CLOSED_OVER = 'a module constant';

const project = (value, keys) => Object.fromEntries(keys.map((key) => [key, value[key]]));

for (const [name, run] of Object.entries(GOLDEN_CASES)) {
  test(`${name} makes the golden documents, with the golden data, in order`, async () => {
    const world = createSmokeWorld();
    const returned = await run(createStubPage(world), world, loggingRegister(world));
    const golden = GOLDENS[name];
    assert.deepEqual(world.worldOps(), golden.ops);
    assert.deepEqual(project(returned, Object.keys(golden.returned)), golden.returned);
  });
}

test('every golden case is pinned, and every pin has its case', () => {
  const sorted = (object) => Object.keys(object).sort((a, b) => a.localeCompare(b));
  assert.deepEqual(sorted(GOLDENS), sorted(GOLDEN_CASES));
});

test('the stub page rejects a callback that closes over a module constant', async () => {
  const page = createStubPage(createSmokeWorld());
  assert.equal(CLOSED_OVER, 'a module constant');
  await assert.rejects(
    page.evaluate(() => CLOSED_OVER),
    ReferenceError
  );
});

test('the stub page rejects a function handed over in its argument', async () => {
  const page = createStubPage(createSmokeWorld());
  await assert.rejects(
    page.evaluate((arg) => arg.apply({}), { apply: (value) => value }),
    {
      name: 'DataCloneError',
    }
  );
});

test('the stub page hands the callback a copy of its argument, and answers a copy', async () => {
  const world = createSmokeWorld();
  const page = createStubPage(world);
  const arg = { list: [1] };
  const answered = await page.evaluate((value) => {
    value.list.push(2);
    return game.items;
  }, arg);
  assert.deepEqual(arg, { list: [1] });
  assert.notEqual(answered, world.items);
});

test('a string runs as page script, and the global it defines reaches later evaluates only', async () => {
  const page = createStubPage(createSmokeWorld());
  await page.evaluate('globalThis.__smokeStubProbe = 41;');
  assert.equal(Object.hasOwn(globalThis, '__smokeStubProbe'), false);
  assert.equal(await page.evaluate(() => globalThis.__smokeStubProbe + 1), 42);
});

test('the golden seeds wire the same documents from a reply in reversed order', async () => {
  for (const name of ['chatCardForge', 'awardForge']) {
    const world = createSmokeWorld({ reorder: (created) => created.toReversed() });
    const returned = await GOLDEN_CASES[name](createStubPage(world), world, () => {});
    assert.deepEqual(returned.itemIds, GOLDENS[name].returned.itemIds, name);
  }
});

const FORGE_SPEC = Object.freeze({
  crafterId: 'crafter',
  system: { name: 'Smoke Test Forge', description: 'Test.' },
  routed: { rollFormula: '1d20' },
  library: (componentIds) => ({ actions: [], componentIds }),
  items: [
    { name: 'Smoke Test Ingot', img: 'ingot.webp' },
    { name: 'Smoke Test Coal', img: 'coal.webp' },
  ],
  recipe: { name: 'Smoke test blade', description: 'Test.', resultName: 'Blade', iterative: {} },
});
const RECIPE_SPEC = Object.freeze({
  crafterId: 'crafter',
  names: RECIPE_NAMES,
  description: 'A bar.',
  recipeBlock: {},
});
const seedOwnForge = (page, register) => seedForge(page, FORGE_SPEC, register);

const OWN_FORGE_FAILURES = [
  ['Item.createDocuments', 2],
  ['csm.createSystem', 1],
  ['csm.addItemFromUuid', 1],
  ['csm.addItemFromUuid', 2],
  ['csm.updateSystem', 1],
  ['rm.createRecipe', 1],
  ['actor.createEmbeddedDocuments', 1],
];

for (const [op, nth] of OWN_FORGE_FAILURES) {
  test(`a forge seed failing at ${op} #${nth} rolls back whole and keeps what it registered`, async () => {
    const world = createSmokeWorld();
    world.failAt(op, nth);
    const { cleanup, error } = await seedIn(world, seedOwnForge);
    assert.equal(error?.message, `${op} #${nth} failed`);
    assert.deepEqual(world.holdings(), EMPTY);
    assert.deepEqual(registered(cleanup), createdIds(world));
  });
}

const SHARED_FAILURES = [
  ['Item.createDocuments', 2],
  ['csm.addItemFromUuid', 1],
  ['csm.addItemFromUuid', 2],
  ['rm.createRecipe', 1],
  ['actor.createEmbeddedDocuments', 1],
];

for (const [op, nth] of SHARED_FAILURES) {
  test(`the shared seed failing at ${op} #${nth} rolls back on a forge it does not own`, async () => {
    const world = createSmokeWorld();
    const systemId = await sharedForge(world);
    world.failAt(op, nth);
    const { cleanup, error } = await seedIn(world, (page, register) =>
      seedIterativeRecipe(page, { ...RECIPE_SPEC, systemId }, register)
    );
    assert.equal(error?.message, `${op} #${nth} failed`);
    assert.deepEqual(world.holdings(), { ...EMPTY, systems: [systemId] });
    assert.ok(world.worldOps().every((entry) => entry.op !== 'csm.deleteSystem'));
    assert.deepEqual(registered(cleanup), createdIds(world));
  });
}

test('each id is registered as soon as its create answers, before the next evaluate', async () => {
  const world = createSmokeWorld();
  const { error } = await seedIn(world, seedOwnForge);
  assert.equal(error, undefined);
  const registers = world.ops.flatMap((entry, index) => (entry.op === 'register' ? [index] : []));
  assert.equal(registers.length, 4, 'two items, the system and the recipe');
  for (const index of registers) {
    assert.equal(world.ops[index - 1].op, 'evaluate:end');
    const next = world.ops[index + 1]?.op;
    assert.ok(next === undefined || next === 'evaluate:start', `register at ${index}`);
  }
});

test('a create that lands and then throws leaves exactly that one document', async () => {
  const world = createSmokeWorld();
  world.failAt('Item.createDocuments', 2, { afterLanding: true });
  const { cleanup, error } = await seedIn(world, seedOwnForge);
  assert.match(error.message, /failed after landing/);
  assert.deepEqual(world.holdings(), { ...EMPTY, items: ['item-2'] });
  assert.deepEqual(cleanup.executionItemIds, ['item-1']);
});

test('a tracked item already gone is skipped, and the rest of the rollback still runs', async () => {
  const world = createSmokeWorld();
  world.crafter.createEmbeddedDocuments = async () => {
    world.items.delete('item-1');
    throw new Error('the embed failed');
  };
  const { error } = await seedIn(world, seedOwnForge);
  assert.equal(error.message, 'the embed failed');
  assert.deepEqual(world.holdings(), EMPTY);
});

/** Seeds the test forge whole, then throws, so every kind of document needs rolling back. */
const failAfterHeld = (page, register) =>
  seedWithRollback(page, register, async (track) => {
    await seedForgeOn(page, FORGE_SPEC, track);
    throw new Error('after the held copies');
  });

test('a tracked held copy already gone is skipped, and the strict batch deletes the rest', async () => {
  const world = createSmokeWorld();
  const { error } = await seedIn(world, (page, register) =>
    seedWithRollback(page, register, async (track) => {
      await seedForgeOn(page, FORGE_SPEC, track);
      world.crafter.items.delete('held-1');
      throw new Error('after the held copies');
    })
  );
  assert.equal(error.message, 'after the held copies');
  assert.deepEqual(world.holdings(), EMPTY);
  const deletes = world.worldOps().filter((entry) => entry.op === 'actor.deleteEmbeddedDocuments');
  assert.deepEqual(
    deletes.map((entry) => entry.args[1]),
    [['held-2']]
  );
});

const DELETES = [
  'actor.deleteEmbeddedDocuments',
  'rm.deleteRecipe',
  'csm.deleteSystem',
  'Item.deleteDocuments',
];

for (const [op, left] of [
  ['actor.deleteEmbeddedDocuments', { held: ['held-1', 'held-2'] }],
  ['csm.deleteSystem', { systems: ['system-1'], components: ['component-1', 'component-2'] }],
]) {
  test(`a rollback whose ${op} throws still runs every other delete in order`, async () => {
    const world = createSmokeWorld();
    world.failAt(op, 1);
    const { cleanup, error } = await seedIn(world, failAfterHeld);
    assert.equal(error.message, 'after the held copies');
    assert.deepEqual(world.holdings(), { ...EMPTY, ...left });
    const deletes = world.worldOps().filter((entry) => DELETES.includes(entry.op));
    assert.deepEqual(
      deletes.map((entry) => entry.op),
      DELETES
    );
    assert.deepEqual(registered(cleanup), createdIds(world));
  });
}

test('the shared seed rolls back its held copies, recipe, components and items', async () => {
  const world = createSmokeWorld();
  const systemId = await sharedForge(world);
  const { error } = await seedIn(world, (page, register) =>
    seedWithRollback(page, register, async (track) => {
      await seedRecipeOn(page, { ...RECIPE_SPEC, systemId, ingotCount: 2 }, track);
      throw new Error('after the shared seed');
    })
  );
  assert.equal(error.message, 'after the shared seed');
  assert.deepEqual(world.holdings(), { ...EMPTY, systems: [systemId] });
});

test('cleanupRegister appends to each list, keeps duplicates, and refuses an unknown kind', () => {
  const cleanup = { recipeIds: ['older'] };
  const register = cleanupRegister(cleanup);
  register('recipe', ['r1']);
  register('recipe', ['r1']);
  register('system', ['s1']);
  register('item', ['i1', 'i2']);
  assert.deepEqual(cleanup, {
    recipeIds: ['older', 'r1', 'r1'],
    executionSystemIds: ['s1'],
    executionItemIds: ['i1', 'i2'],
  });
  assert.throws(() => register('held', ['h1']), {
    code: ITERATIVE_FORGE_CODES.CLEANUP_KIND_UNKNOWN,
  });
});

const ITERATIVE_PATCH = Object.freeze({
  pick: ['iterative'],
  apply: (prior) => ({ iterative: { ...prior.iterative, patched: true } }),
});

/** A world holding one system, and its state as the patch found it. */
async function patchedWorld() {
  const world = createSmokeWorld();
  const systemId = await sharedForge(world);
  const before = structuredClone(world.systems.get(systemId));
  return { world, systemId, before, page: createStubPage(world) };
}

test('the prior is read in its own evaluate, handed over, then written in a later one', async () => {
  const { world, systemId, page } = await patchedWorld();
  await patchSystem(page, systemId, ITERATIVE_PATCH, () => {
    world.ops.push({ op: 'onPrior' });
  });
  const ops = world.ops.map((entry) => entry.op);
  const read = ops.indexOf('csm.getSystem');
  const handed = ops.indexOf('onPrior');
  const write = ops.indexOf('csm.updateSystem');
  assert.ok(read < handed && handed < write);
  assert.ok(
    ops.slice(read, write).includes('evaluate:end'),
    'the read and write share no evaluate'
  );
});

test('an onPrior that throws, or a prior read that throws, writes nothing', async () => {
  const thrown = await patchedWorld();
  await assert.rejects(
    patchSystem(thrown.page, thrown.systemId, ITERATIVE_PATCH, () => {
      throw new Error('onPrior threw');
    }),
    /onPrior threw/
  );
  const unread = await patchedWorld();
  unread.world.failAt('csm.getSystem', 1);
  let ran = false;
  await assert.rejects(
    withSystemPatch(unread.page, unread.systemId, ITERATIVE_PATCH, async () => {
      ran = true;
    }),
    /csm.getSystem #1 failed/
  );
  assert.equal(ran, false);
  for (const { world } of [thrown, unread]) {
    assert.ok(world.worldOps().every((entry) => entry.op !== 'csm.updateSystem'));
  }
});

for (const afterLanding of [true, false]) {
  test(`a write that throws ${afterLanding ? 'after' : 'before'} landing is restored and rethrown`, async () => {
    const { world, systemId, before, page } = await patchedWorld();
    world.failAt('csm.updateSystem', 1, { afterLanding });
    let ran = false;
    await assert.rejects(
      withSystemPatch(page, systemId, ITERATIVE_PATCH, async () => {
        ran = true;
      }),
      /csm.updateSystem #1 failed/
    );
    assert.equal(ran, false);
    assert.deepEqual(world.systems.get(systemId), before);
  });
}

test('a body that throws is restored, and a restore that throws too surfaces beside it', async () => {
  const restored = await patchedWorld();
  await assert.rejects(
    withSystemPatch(restored.page, restored.systemId, ITERATIVE_PATCH, async () => {
      assert.equal(restored.world.systems.get(restored.systemId).iterative.patched, true);
      throw new Error('the body threw');
    }),
    /the body threw/
  );
  assert.deepEqual(restored.world.systems.get(restored.systemId), restored.before);
  const both = await patchedWorld();
  both.world.failAt('csm.updateSystem', 2);
  const failure = await withSystemPatch(both.page, both.systemId, ITERATIVE_PATCH, async () => {
    throw new Error('the body threw');
  }).catch((error_) => error_);
  assert.ok(failure instanceof AggregateError);
  assert.deepEqual(
    failure.errors.map((entry) => entry.message),
    ['the body threw', 'csm.updateSystem #2 failed']
  );
});

test('an apply that mutates its argument leaves the restored prior untouched', async () => {
  const { world, systemId, before, page } = await patchedWorld();
  const mutating = {
    pick: ['iterative'],
    apply: (prior) => {
      prior.iterative.actions.push({ id: 'leaked' });
      return { iterative: prior.iterative };
    },
  };
  await withSystemPatch(page, systemId, mutating, async () => {});
  assert.deepEqual(world.systems.get(systemId), before);
});

test('a failing restore surfaces beside the body failure, never instead of it', async () => {
  const bodyError = new Error('body');
  const restoreError = new Error('restore');
  const fail = (error) => async () => {
    throw error;
  };
  const both = await withRestore(fail(bodyError), fail(restoreError)).catch((error) => error);
  assert.ok(both instanceof AggregateError);
  assert.deepEqual(both.errors, [bodyError, restoreError]);
  await assert.rejects(
    withRestore(fail(bodyError), async () => {}),
    bodyError
  );
  await assert.rejects(
    withRestore(async () => {}, fail(restoreError)),
    restoreError
  );
  let restored = false;
  await withRestore(
    async () => {},
    async () => {
      restored = true;
    }
  );
  assert.ok(restored);
});

test('an attempts seed whose held Coal count is wrong rolls back whole', async () => {
  const world = createSmokeWorld();
  const embed = world.crafter.createEmbeddedDocuments;
  world.crafter.createEmbeddedDocuments = async (...args) => {
    const held = await embed(...args);
    return [...held, { ...held[1], id: 'held-2' }];
  };
  const { cleanup, error } = await seedIn(world, (page, register) =>
    seedAttemptsForge(page, 'crafter', register)
  );
  assert.equal(error.code, ITERATIVE_FORGE_CODES.HELD_NOT_ONE);
  assert.deepEqual(world.holdings(), EMPTY);
  assert.deepEqual(registered(cleanup), createdIds(world));
});

test('a batch reply short of entries that share a name fails, and its one item is rolled back', async () => {
  const world = createShortReplyWorld();
  const entry = { name: 'Smoke Twin Ingot', img: 'ingot.webp' };
  const { cleanup, error } = await seedIn(world, (page, register) =>
    seedWithRollback(page, register, (track) => createWorldItems(page, [entry, entry], track))
  );
  assert.equal(error.code, ITERATIVE_FORGE_CODES.ITEMS_SHORT);
  assert.deepEqual(cleanup.executionItemIds, ['item-1']);
  assert.deepEqual(world.holdings(), EMPTY);
});

test('an in-page picker error keeps its code across the page boundary', async () => {
  const world = createSmokeWorld();
  const entry = { name: 'Smoke Twin Ingot', img: 'ingot.webp' };
  const { cleanup, error } = await seedIn(world, (page, register) =>
    createWorldItems(page, [entry, entry], register)
  );
  assert.equal(error.code, CREATED_BY_NAME_CODES.CREATED_NOT_ONE);
  assert.deepEqual(registered(cleanup), createdIds(world));
});

test('an in-page error without a code crosses the page boundary with no code property', async () => {
  const world = createSmokeWorld({
    reorder: (created) =>
      created.map((item) =>
        Object.defineProperty({ ...item }, 'name', {
          get() {
            throw new Error('name unreadable');
          },
        })
      ),
  });
  const entry = { name: 'Smoke Twin Ingot', img: 'ingot.webp' };
  const { error } = await seedIn(world, (page, register) =>
    createWorldItems(page, [entry], register)
  );
  assert.equal(error.message, 'name unreadable');
  assert.equal(Object.hasOwn(error, 'code'), false);
});

test('a held reply short of its entries fails after tracking the copies it holds', async () => {
  const world = createSmokeWorld();
  const embed = world.crafter.createEmbeddedDocuments;
  world.crafter.createEmbeddedDocuments = async (...args) => {
    const held = await embed(...args);
    world.crafter.items.delete(held.at(-1).id);
    return held.slice(0, -1);
  };
  const { error } = await seedIn(world, seedOwnForge);
  assert.equal(error.code, ITERATIVE_FORGE_CODES.HELD_SHORT);
  assert.deepEqual(world.holdings(), EMPTY);
  const deletes = world.worldOps().filter((entry) => entry.op === 'actor.deleteEmbeddedDocuments');
  assert.deepEqual(
    deletes.map((entry) => entry.args[1]),
    [['held-1']]
  );
});
