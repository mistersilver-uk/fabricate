import assert from 'node:assert/strict';
import test from 'node:test';

import { runOperations } from '../scripts/foundry-operations-run.mjs';
import { CHECKS, pipelineExitCode, splitCliArguments } from '../scripts/foundry-test.mjs';
import { createRunSummary } from '../scripts/lib/foundryOperationsSummary.js';
import { BarrierTimeout } from '../scripts/lib/foundryWireGate.js';

/** A stand-in for `process` that keeps one handler per signal. */
function fakeSignals() {
  const handlers = new Map();
  return {
    once: (name, handler) => handlers.set(name, handler),
    on: (name, handler) => handlers.set(name, handler),
    off: (name) => handlers.delete(name),
    emit: (name, ...args) => handlers.get(name)?.(...args),
    has: (name) => handlers.has(name),
  };
}

const passing = (id) => ({ id, run: async () => ({ failures: [], witness: { id } }) });

/** A run over fakes: `scenarios` run through their own `run`, and the summary is captured. */
function fakeRun(scenarios, overrides = {}) {
  const written = [];
  const summary = createRunSummary({ required: scenarios.map((s) => s.id) });
  const options = {
    scenarios,
    summary,
    prepare: async () => {},
    runScenario: (scenario) => scenario.run(),
    reset: async () => {},
    consoleWindow: () => ({ close: () => [] }),
    writeSummary: async (s) => {
      written.push(s.toJSON());
    },
    signals: fakeSignals(),
    exit: () => {},
    ...overrides,
  };
  return { options, written, run: () => runOperations(options) };
}

const statuses = (json) => json.scenarios.map(({ id, status }) => [id, status]);

test('a run where every scenario passes with its witness exits 0', async () => {
  const { run, written } = fakeRun([passing('a'), passing('b')]);
  assert.equal(await run(), 0);
  assert.equal(written.length, 1);
});

test('a failed reset makes every remaining scenario notRun and exits 2', async () => {
  const ran = [];
  const scenario = (id) => ({
    id,
    async run() {
      ran.push(id);
      return { failures: [], witness: {} };
    },
  });
  const { run, written } = fakeRun([scenario('a'), scenario('b'), scenario('c')], {
    reset: async () => {
      throw new Error('the claim was left');
    },
  });
  assert.equal(await run(), 2);
  assert.deepEqual(ran, ['a']);
  assert.deepEqual(statuses(written[0]), [
    ['a', 'passed'],
    ['b', 'notRun'],
    ['c', 'notRun'],
  ]);
  assert.ok(written[0].aborted);
});

test('a failed preparation runs nothing and exits 2', async () => {
  const { run, written } = fakeRun([passing('a')], {
    prepare: async () => {
      throw new Error('a ledger already exists');
    },
  });
  assert.equal(await run(), 2);
  assert.deepEqual(statuses(written[0]), [['a', 'notRun']]);
});

test('SIGTERM writes the summary with every unfinished scenario notRun and exits 2', async () => {
  const signals = fakeSignals();
  const exits = [];
  let started;
  const begun = new Promise((resolve) => (started = resolve));
  const hanging = { id: 'b', run: () => (started(), new Promise(() => {})) };
  const { run, written } = fakeRun([passing('a'), hanging, passing('c')], {
    signals,
    exit: (code) => {
      exits.push(code);
    },
  });
  void run();
  await begun;
  signals.emit('SIGTERM');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(exits, [2]);
  assert.deepEqual(statuses(written[0]), [
    ['a', 'passed'],
    ['b', 'notRun'],
    ['c', 'notRun'],
  ]);
});

test('SIGTERM during preparation, before any browser, still writes the summary', async () => {
  const signals = fakeSignals();
  const exits = [];
  let preparing;
  const begun = new Promise((resolve) => (preparing = resolve));
  const { run, written } = fakeRun([passing('a')], {
    signals,
    prepare: () => (preparing(), new Promise(() => {})),
    exit: (code) => {
      exits.push(code);
    },
  });
  void run();
  await begun;
  assert.ok(signals.has('SIGTERM'));
  signals.emit('SIGTERM');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(exits, [2]);
  assert.deepEqual(statuses(written[0]), [['a', 'notRun']]);
});

test('a scenario that gives up on a page call keeps exit 2 when that call rejects later', async () => {
  const signals = fakeSignals();
  const resets = [];
  const giveUp = {
    id: 'a',
    run: async () => {
      assert.ok(signals.has('unhandledRejection'), 'a stray rejection is caught during the run');
      signals.emit(
        'unhandledRejection',
        new Error('Target page, context or browser has been closed')
      );
      throw new BarrierTimeout('both claim creates', 'infrastructure');
    },
  };
  const { run, written } = fakeRun([giveUp, passing('b')], {
    signals,
    reset: async (_scenario, options) => {
      resets.push(options);
    },
  });
  assert.equal(await run(), 2);
  assert.deepEqual(statuses(written[0]), [
    ['a', 'notRun'],
    ['b', 'passed'],
  ]);
  assert.equal(written[0].strayRejections.count, 1);
  assert.deepEqual(resets, [{ threw: true }, { threw: false }]);
  assert.ok(!signals.has('unhandledRejection'));
});

test('a failed scenario followed by a failed reset still exits 1', async () => {
  const failing = { id: 'a', run: async () => ({ failures: ['paid twice'], witness: {} }) };
  const { run, written } = fakeRun([failing, passing('b')], {
    reset: async () => {
      throw new Error('the server still shows a claim');
    },
  });
  assert.equal(await run(), 1);
  assert.deepEqual(statuses(written[0]), [
    ['a', 'failed'],
    ['b', 'notRun'],
  ]);
});

test('an undeclared console error in a scenario window fails that scenario', async () => {
  const declared = {
    id: 'a',
    run: async () => ({ failures: [], witness: {}, declaredErrors: [{ includes: 'expected' }] }),
  };
  const { run, written } = fakeRun([declared], {
    consoleWindow: () => ({
      close: () => [
        { label: 'A1', text: 'boom' },
        { label: 'A2', text: 'expected' },
      ],
    }),
  });
  assert.equal(await run(), 1);
  assert.equal(written[0].scenarios[0].status, 'failed');
});

test('the outer harness passes the check exit 2 through and forwards its own arguments', () => {
  const operations = CHECKS.operations;
  assert.equal(pipelineExitCode({ runCode: 2, check: operations }), 2);
  assert.equal(pipelineExitCode({ runCode: 124, check: operations }), 2);
  assert.equal(pipelineExitCode({ runCode: 1, check: operations }), 1);
  assert.equal(pipelineExitCode({ runCode: 0, check: operations }), 0);
  assert.equal(pipelineExitCode({ runCode: 2, check: CHECKS.full }), 1);
  assert.equal(operations.timeoutMs, 30 * 60_000);
  assert.deepEqual(splitCliArguments(['--check=operations', '--arm=v13', '--only', 'x']), {
    harness: ['--check=operations', '--arm=v13'],
    check: ['--only', 'x'],
  });
});

test('a stray rejection no thrown scenario accounts for keeps a passing run from exit 0', async () => {
  const signals = fakeSignals();
  const late = {
    id: 'a',
    run: async () => {
      signals.emit('unhandledRejection', new Error('a page call failed late'));
      return { failures: [], witness: {} };
    },
  };
  const { run, written } = fakeRun([late], { signals });
  assert.equal(await run(), 2);
  assert.equal(written[0].strayRejections.unexplained, 1);
});

test('console errors during the reset are judged by the reset allowance, at most its max', async () => {
  const windows = [
    [],
    [
      { label: 'A2', seq: 0, text: 'FabRunAuthority1 exists' },
      { label: 'A1', seq: 1, text: 'FabRunAuthority1 exists' },
    ],
  ];
  const { run, written } = fakeRun([passing('a')], {
    consoleWindow: () => ({ close: () => windows.shift() }),
    resetAllowed: [{ label: ['A1', 'A2'], includes: 'FabRunAuthority1', max: 1 }],
  });
  assert.equal(await run(), 1);
  assert.equal(written[0].scenarios[0].status, 'failed');
  assert.equal(written[0].scenarios[0].reason, 'undeclared console error on A1 during the reset');
});
