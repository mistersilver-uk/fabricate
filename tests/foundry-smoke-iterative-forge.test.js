/**
 * The smoke seeds over a fake world behind a Playwright-faithful stub page (issue 3173): each seed
 * makes the golden documents with the golden data in the golden order.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { GOLDEN_CASES } from './helpers/smokeForgeGoldenCases.js';
import { createSmokeWorld, createStubPage } from './helpers/smokeForgeWorld.js';

const GOLDENS = JSON.parse(
  readFileSync(new URL('fixtures/smokeForgeSeeds.golden.json', import.meta.url), 'utf8')
);
const CLOSED_OVER = 'a module constant';

const project = (value, keys) => Object.fromEntries(keys.map((key) => [key, value[key]]));

for (const [name, run] of Object.entries(GOLDEN_CASES)) {
  test(`${name} makes the golden documents, with the golden data, in order`, async () => {
    const world = createSmokeWorld();
    const returned = await run(createStubPage(world), world);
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
    const returned = await GOLDEN_CASES[name](createStubPage(world), world);
    assert.deepEqual(returned.itemIds, GOLDENS[name].returned.itemIds, name);
  }
});
