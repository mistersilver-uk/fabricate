/**
 * The result property macro runner, pinned through `_createSingleResult` with the real
 * `MacroExecutor`: characterized before it moved to `resultPropertyMacro.js`, then retargeted to
 * the silent skip of a non-script or unresolvable macro.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { CraftingEngine } from '../src/systems/CraftingEngine.js';

import {
  installEngineGlobals,
  makeCapturingActor,
  makeOwnedStack,
  makeScriptMacro,
  publishSystem,
} from './helpers/essenceFixtures.js';

const SYSTEM_ID = 'sys-result-macro';
const INGOT = { id: 'ingot', name: 'Iron Ingot' };
const RECIPE = { id: 'r-1', craftingSystemId: SYSTEM_ID, toJSON: () => ({ id: 'r-1' }) };

const notifications = installEngineGlobals();

function world(command, { propertyMacros = true } = {}) {
  notifications.errors.length = 0;
  notifications.warnings.length = 0;
  const calls = [];
  const macro = command === null ? null : makeScriptMacro(command);
  publishSystem(
    { id: SYSTEM_ID, components: [INGOT], essenceDefinitions: [], features: { propertyMacros } },
    macro ? { 'Macro.result': macro } : {}
  );
  Object.assign(globalThis, { __resultMacroCalls: calls });
  return calls;
}

async function award(actor = makeCapturingActor()) {
  const engine = new CraftingEngine({ canCraft: () => ({ canCraft: false }) }, null, null);
  const result = {
    id: 'out',
    componentId: INGOT.id,
    quantity: 1,
    propertyMacroUuid: 'Macro.result',
  };
  await engine._createSingleResult(actor, result, [], [], RECIPE, null, {});
  return actor;
}

test('the result macro runs nothing while the property macros gate is off', async () => {
  const calls = world('globalThis.__resultMacroCalls.push("ran"); return null;', {
    propertyMacros: false,
  });
  await award();
  assert.deepEqual(calls, [], 'the macro body never ran');
});

test('a result macro body that throws raises exactly one error notification', async (t) => {
  t.mock.method(console, 'error', () => {});
  world('throw new Error("boom");');
  const actor = await award();
  assert.equal(notifications.errors.length, 1, JSON.stringify(notifications.errors));
  assert.match(notifications.errors[0], /^Property macro failed: boom$/);
  assert.equal(actor.captured.length, 1, 'the item is still created');
});

test('a result macro returning a non-object warns and applies nothing', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  world('return 7;');
  const actor = await award();
  assert.ok(
    warn.mock.calls.some((call) => /did not return an object/.test(call.arguments[0])),
    'the non-object return warned'
  );
  assert.equal(notifications.errors.length, 0);
  assert.equal(actor.captured[0].system?.flavor, undefined);
});

test("a result macro's returned path lands on the created item data", async () => {
  world('return { "system.flavor": "smoky" };');
  const actor = await award();
  assert.equal(actor.captured.length, 1);
  assert.equal(actor.captured[0].system.flavor, 'smoky');
});

/** The two skips: `fromUuid` misses, or it answers a chat Macro. */
const SKIPS = [
  ['an unresolvable', null],
  ['a chat', { type: 'chat', command: 'Hello table' }],
];

for (const [label, macro] of SKIPS) {
  test(`${label} result macro is warned to the console and skipped, with no notification`, async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    world(null);
    Object.assign(globalThis, {
      fromUuid: async (uuid) => (uuid === 'Macro.result' ? macro : null),
    });
    const actor = await award();
    assert.deepEqual(notifications.errors, [], 'no error notification');
    assert.deepEqual(notifications.warnings, [], 'no warning notification');
    const lines = warn.mock.calls
      .map((call) => String(call.arguments[0]))
      .filter((line) => /macro/.test(line));
    assert.equal(lines.length, 1, lines.join(' | '));
    assert.match(lines[0], /to a script macro and was skipped \(Macro\.result\)$/);
    assert.equal(actor.captured.length, 1, 'the item is still created');
    assert.equal(actor.captured[0].system?.flavor, undefined, 'unchanged');
  });
}

test('a result macro that applied a path is never stacked; one that returned null stacks', async () => {
  for (const [command, created, quantity] of [
    ['return { "system.flavor": "smoky" };', 1, 3],
    ['return null;', 0, 4],
  ]) {
    world(command);
    const owned = makeOwnedStack(INGOT.name, 3);
    const actor = await award(makeCapturingActor([owned]));
    assert.equal(actor.captured.length, created, command);
    assert.equal(owned.system.quantity, quantity, command);
  }
});
