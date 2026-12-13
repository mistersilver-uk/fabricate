/** Each property macro of an iterative award receives its own copy of `context.iterative`. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { Result } from '../src/models/Result.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { iterativeEnginePort } from '../src/systems/iterativeEnginePort.js';

import {
  installEngineGlobals,
  makeCapturingActor,
  makeEssence,
  makeScriptMacro,
  publishSystem,
} from './helpers/essenceFixtures.js';

const SYSTEM_ID = 'sys-iterative-macros';
const INGOT = { id: 'ingot', name: 'Iron Ingot' };
const RECIPE = { id: 'r-1', craftingSystemId: SYSTEM_ID, toJSON: () => ({ id: 'r-1' }) };
const FACTS = Object.freeze({
  counters: { heat: 9, temper: 2 },
  terminal: { kind: 'success', attempt: 3, resultGroupId: 'g1' },
  check: { success: true, outcomeId: 'hit', value: 17 },
});

installEngineGlobals();

/** A macro recording its name, `context.iterative` as it arrived, and its essence. */
const recorder = (name, extra = '') =>
  makeScriptMacro(
    `globalThis.__iterativeSeen.push({ name: ${JSON.stringify(name)}, iterative: structuredClone(context.iterative), essence: context.essence?.id ?? null }); ${extra} return null;`
  );

async function award(macro, resultMacroUuid = 'Macro.result') {
  const seen = [];
  Object.assign(globalThis, { __iterativeSeen: seen });
  publishSystem(
    {
      id: SYSTEM_ID,
      components: [INGOT],
      essenceDefinitions: [
        makeEssence({ id: 'fire', propertyMacroUuid: 'Macro.fire' }),
        makeEssence({ id: 'water', name: 'Water', propertyMacroUuid: 'Macro.water' }),
      ],
      features: { essences: true, propertyMacros: true },
    },
    {
      'Macro.fire': recorder('fire', 'context.iterative.counters.heat = 999;'),
      'Macro.water': recorder('water'),
      'Macro.result': recorder('result'),
    }
  );
  const engine = new CraftingEngine({ canCraft: () => ({ canCraft: false }) }, null, null);
  const result = new Result({
    id: 'out',
    componentId: INGOT.id,
    quantity: 1,
    propertyMacroUuid: resultMacroUuid,
  }).toJSON();
  const { items } = await iterativeEnginePort(engine).awards.createResultItems({
    actor: makeCapturingActor(),
    recipe: RECIPE,
    step: { resultGroups: [{ id: 'g1', results: [result] }] },
    ingredientSet: null,
    consumedItems: [],
    toolItems: [],
    checkResult: null,
    resultGroupId: 'g1',
    precomputedEssences: { fire: 1, water: 2 },
    essenceEnabled: null,
    resolveComponent: undefined,
    deferRewards: true,
    macro,
  });
  return { seen, created: items[0] };
}

test('every essence and result macro gets its own iterative copy, unchanged by an earlier one', async () => {
  const { seen } = await award({ iterative: FACTS });
  assert.deepEqual(
    seen.map(({ name, essence }) => [name, essence]),
    [
      ['fire', 'fire'],
      ['water', 'water'],
      ['result', null],
    ]
  );
  for (const { name, iterative } of seen) assert.deepEqual(iterative, FACTS, name);
  assert.equal(FACTS.counters.heat, 9, 'the facts the award holds are untouched');
});

test('a non-iterative award hands no macro an iterative member', async () => {
  for (const macro of [undefined, null, { iterative: null }]) {
    const { seen } = await award(macro);
    assert.equal(seen.length, 3);
    assert.ok(
      seen.every(({ iterative }) => iterative === undefined),
      JSON.stringify(seen)
    );
  }
});

/** Each console warning's first argument, as text. */
const warnings = (warn) => warn.mock.calls.map((call) => String(call.arguments[0]));

test('facts no macro can be handed skip each macro with a warning, and the award still lands', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const uncloneable = { ...FACTS, terminal: { kind: () => 'success' } };
  const { seen, created } = await award({ iterative: uncloneable });
  assert.ok(created, 'the item is still created');
  assert.deepEqual(seen, [], 'no macro ran');
  const uuids = ['Macro.fire', 'Macro.water', 'Macro.result'];
  assert.deepEqual(
    warnings(warn).flatMap((message) => uuids.filter((uuid) => message.includes(uuid))),
    uuids,
    'one warning names each skipped macro, in award order'
  );
});

test('a padded stored result macro uuid runs, and is named when skipped, trimmed', async (t) => {
  const { seen } = await award({ iterative: FACTS }, '  Macro.result  ');
  assert.deepEqual(
    seen.map(({ name }) => name),
    ['fire', 'water', 'result']
  );
  const warn = t.mock.method(console, 'warn', () => {});
  await award({ iterative: { ...FACTS, terminal: { kind: () => 'success' } } }, '  Macro.result  ');
  const messages = warnings(warn);
  assert.ok(
    messages.some((m) => m.includes('Macro.result')),
    'the skip names the macro'
  );
  assert.ok(
    messages.every((m) => !m.includes('  Macro.result')),
    'by its trimmed uuid'
  );
});
