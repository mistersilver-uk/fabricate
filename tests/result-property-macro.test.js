/** The result property macro runner's order, with every Foundry edge injected. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyResultMacro, runResultPropertyMacro } from '../src/systems/resultPropertyMacro.js';

const SCRIPT = { type: 'script', command: 'return {};' };

/** The runner with a spy on each edge; `overrides` replaces any of them. */
async function run(overrides = {}) {
  const calls = { resolved: [], executed: [], warned: [], notified: [], built: 0 };
  const answer = await runResultPropertyMacro({
    macroUuid: 'Macro.m',
    isAllowed: () => true,
    buildContext: () => {
      calls.built += 1;
      return { built: true };
    },
    resolveMacro: async (uuid) => {
      calls.resolved.push(uuid);
      return SCRIPT;
    },
    execute: async (uuid, context) => {
      calls.executed.push([uuid, context]);
      return { 'system.mark': 1 };
    },
    warn: (message) => {
      calls.warned.push(message);
    },
    notifyError: (message) => {
      calls.notified.push(message);
    },
    ...overrides,
  });
  return { answer, ...calls };
}

describe('runResultPropertyMacro', () => {
  it('runs an allowed script macro with the built context', async () => {
    const { answer, executed } = await run();
    assert.deepEqual(answer, { 'system.mark': 1 });
    assert.deepEqual(executed, [['Macro.m', { built: true }]]);
  });

  it('never resolves an off-list uuid, nor builds its context', async () => {
    const asked = [];
    const outcome = await run({
      isAllowed: (uuid) => {
        asked.push(uuid);
        return false;
      },
    });
    assert.equal(outcome.answer, null);
    assert.deepEqual(asked, ['Macro.m']);
    assert.deepEqual(outcome.resolved, [], 'the gate runs before resolution');
    assert.equal(outcome.built, 0);
    assert.deepEqual(outcome.executed, []);
  });

  it('asks nothing for an empty uuid', async () => {
    const outcome = await run({ macroUuid: '', isAllowed: () => assert.fail('asked') });
    assert.equal(outcome.answer, null);
    assert.deepEqual(outcome.resolved, []);
  });

  for (const [label, resolveMacro] of [
    ['a miss', async () => null],
    [
      'a resolve throw',
      async () => {
        throw new Error('gone');
      },
    ],
    ['a chat macro', async () => ({ type: 'chat', command: 'Hello' })],
    ['a script with no command', async () => ({ type: 'script' })],
  ]) {
    it(`skips ${label} with one warning, no notification and no execution`, async () => {
      const outcome = await run({ resolveMacro });
      assert.equal(outcome.answer, null);
      assert.deepEqual(outcome.executed, []);
      assert.deepEqual(outcome.notified, []);
      assert.equal(outcome.warned.length, 1);
      assert.ok(outcome.warned[0].includes('Macro.m'), 'the warning names the macro');
    });
  }

  it('treats a null return as no change and warns on a non-object or an array', async () => {
    assert.equal((await run({ execute: async () => undefined })).answer, null);
    for (const value of [7, ['system.mark']]) {
      const outcome = await run({ execute: async () => value });
      assert.equal(outcome.answer, null);
      assert.equal(outcome.warned.length, 1);
      assert.ok(outcome.warned[0].includes('Macro.m'), 'the warning names the macro');
      assert.deepEqual(outcome.notified, []);
    }
  });

  it('logs a body throw and notifies it once', async (t) => {
    const error = t.mock.method(console, 'error', () => {});
    const outcome = await run({
      execute: async () => {
        throw new Error('boom');
      },
    });
    assert.equal(outcome.answer, null);
    assert.equal(outcome.notified.length, 1);
    assert.ok(outcome.notified[0].includes('boom'), 'the notification carries the thrown message');
    assert.equal(error.mock.callCount(), 1);
  });

  it('resolves the uuid exactly once on the happy path', async () => {
    assert.deepEqual((await run()).resolved, ['Macro.m']);
  });

  for (const [label, resolveMacro] of [
    ['a miss', async () => null],
    ['a chat macro', async () => ({ type: 'chat', command: 'Hi' })],
    ['a script with no command', async () => ({ type: 'script' })],
  ]) {
    it(`builds no context for ${label}`, async () => {
      assert.equal((await run({ resolveMacro })).built, 0);
    });
  }

  it('is silent for a null or undefined return', async () => {
    for (const value of [null, undefined]) {
      const outcome = await run({ execute: async () => value });
      assert.equal(outcome.answer, null);
      assert.deepEqual(outcome.warned, []);
      assert.deepEqual(outcome.notified, []);
    }
  });

  it('names the uuid when a thrown error carries no message', async (t) => {
    t.mock.method(console, 'error', () => {});
    const outcome = await run({
      execute: async () => {
        const blank = new Error('blank');
        blank.message = '';
        throw blank;
      },
    });
    assert.equal(outcome.notified.length, 1);
    assert.ok(outcome.notified[0].includes('Macro.m'), 'the notification names the uuid instead');
  });

  it('skips without executing when the context answers null (facts it cannot hand over)', async () => {
    const outcome = await run({ buildContext: () => null });
    assert.equal(outcome.answer, null);
    assert.deepEqual(outcome.executed, []);
    assert.deepEqual(outcome.notified, []);
  });

  it('does not report a context build failure as a macro failure', async () => {
    const failing = run({
      buildContext: () => {
        throw new Error('context');
      },
    });
    await assert.rejects(failing, /context/);
  });
});

describe('applyResultMacro', () => {
  const setProperty = (target, path, value) => {
    target[path] = value;
  };

  it('applies each path and answers whether one applied', () => {
    const itemData = {};
    assert.equal(applyResultMacro(itemData, { a: 1, b: 2 }, { setProperty }), true);
    assert.deepEqual(itemData, { a: 1, b: 2 });
    for (const none of [null, {}, undefined]) {
      assert.equal(applyResultMacro(itemData, none, { setProperty }), false);
    }
  });

  it('applies nothing for a non-object answer', () => {
    const writes = [];
    const record = (target, path) => {
      writes.push(path);
    };
    for (const none of ['ab', 7, true]) {
      assert.equal(applyResultMacro({}, none, { setProperty: record }), false);
    }
    assert.deepEqual(writes, []);
  });
});
