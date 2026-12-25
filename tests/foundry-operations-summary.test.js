import assert from 'node:assert/strict';
import test from 'node:test';

import {
  OPERATIONS_EXIT,
  createRunSummary,
  exitCodeFor,
  formatSummary,
  interruptedScenario,
  judgeScenario,
  operationsPreflight,
  parseOperationsArgs,
  undeclaredErrors,
} from '../scripts/lib/foundryOperationsSummary.js';
import { BarrierTimeout } from '../scripts/lib/foundryWireGate.js';

const WITNESS = { refusedOn: 'A2' };

test('met expectations pass only with a witness; without one the scenario is notRun', () => {
  assert.equal(judgeScenario({ id: 's', failures: [], witness: WITNESS }).status, 'passed');
  const unwitnessed = judgeScenario({ id: 's', failures: [], witness: null });
  assert.equal(unwitnessed.status, 'notRun');
  assert.ok(unwitnessed.reason);
});

test('unmet expectations fail, with or without the witness', () => {
  assert.equal(
    judgeScenario({ id: 's', failures: ['two records'], witness: null }).status,
    'failed'
  );
  assert.equal(
    judgeScenario({ id: 's', failures: ['two records'], witness: WITNESS }).status,
    'failed'
  );
});

test('an undeclared console error fails a scenario whose expectations held', () => {
  const result = judgeScenario({
    id: 's',
    failures: [],
    witness: WITNESS,
    undeclaredErrors: [{ label: 'A1', text: 'boom' }],
  });
  assert.equal(result.status, 'failed');
});

test('console declarations cover errors by text and, when named, by page', () => {
  const errors = [
    { label: 'A2', text: 'id FabRunAuthority1 exists' },
    { label: 'A1', text: 'id FabRunAuthority1 exists' },
    { label: 'B', text: 'other' },
  ];
  assert.deepEqual(undeclaredErrors(errors, [{ includes: 'FabRunAuthority1' }]), [errors[2]]);
  assert.deepEqual(undeclaredErrors(errors, [{ label: 'A2', includes: 'FabRunAuthority1' }]), [
    errors[1],
    errors[2],
  ]);
});

test('a product timeout fails a scenario, an infrastructure timeout leaves it notRun', () => {
  const product = new BarrierTimeout('recovery', 'product');
  const infrastructure = new BarrierTimeout('the join', 'infrastructure');
  assert.equal(interruptedScenario('s', product).status, 'failed');
  assert.equal(interruptedScenario('s', infrastructure).status, 'notRun');
});

test('every required scenario is reported, and exit codes follow the worst result', () => {
  const summary = createRunSummary({ required: ['a', 'b'] });
  summary.record({ id: 'a', status: 'passed' });
  const json = summary.toJSON();
  assert.deepEqual(
    json.scenarios.map(({ id, status }) => [id, status]),
    [
      ['a', 'passed'],
      ['b', 'notRun'],
    ]
  );
  assert.equal(summary.exitCode(), OPERATIONS_EXIT.cannotCheck);
  summary.record({ id: 'b', status: 'passed' });
  assert.equal(summary.exitCode(), OPERATIONS_EXIT.passed);
  summary.record({ id: 'b', status: 'failed', reason: 'two writes' });
  assert.equal(summary.exitCode(), OPERATIONS_EXIT.failed);
});

test('a missing witness exits 2', () => {
  const summary = createRunSummary({ required: ['a'] });
  summary.record(judgeScenario({ id: 'a', failures: [], witness: null }));
  assert.equal(summary.exitCode(), OPERATIONS_EXIT.cannotCheck);
});

test('a narrowed run exits 2 even when everything passed, and its last line says so', () => {
  const summary = createRunSummary({ required: ['a'], narrowed: true });
  summary.record({ id: 'a', status: 'passed' });
  const json = summary.toJSON();
  assert.equal(exitCodeFor(json), OPERATIONS_EXIT.cannotCheck);
  assert.ok(formatSummary(json).trim().split('\n').at(-1).includes('--only'));
  assert.ok(!formatSummary({ ...json, narrowed: false }).includes('--only'));
});

test('the summary names modules by id and version only', () => {
  const summary = createRunSummary({
    required: [],
    modules: [{ id: 'fabricate', version: '1.2.3', path: '/home/someone/dist', url: 'https://x' }],
  });
  assert.deepEqual(summary.toJSON().modules, [{ id: 'fabricate', version: '1.2.3' }]);
});

test('arguments and preflight refuse unknown names and missing credentials before anything starts', () => {
  assert.deepEqual(parseOperationsArgs(['--only', 'a,b']).only, ['a', 'b']);
  assert.deepEqual(parseOperationsArgs(['--only=a']).only, ['a']);
  assert.equal(parseOperationsArgs([]).only, null);
  const env = { FOUNDRY_USERNAME: 'u', FOUNDRY_PASSWORD: 'p' };
  const ok = { env, dockerAvailable: true, knownIds: ['a'] };
  assert.deepEqual(operationsPreflight({ ...ok, args: parseOperationsArgs(['--only=a']) }), []);
  assert.equal(operationsPreflight({ ...ok, args: parseOperationsArgs(['--only=z']) }).length, 1);
  assert.equal(operationsPreflight({ ...ok, args: parseOperationsArgs(['--bogus']) }).length, 1);
  assert.equal(operationsPreflight({ ...ok, env: {}, args: parseOperationsArgs([]) }).length, 1);
  assert.equal(
    operationsPreflight({ ...ok, dockerAvailable: false, args: parseOperationsArgs([]) }).length,
    1
  );
});

test('a result that arrives after the run stopped does not replace its notRun', () => {
  const summary = createRunSummary({ required: ['a', 'b'] });
  summary.record({ id: 'a', status: 'passed' });
  summary.abort('terminated by the run budget');
  summary.record({ id: 'b', status: 'passed' });
  assert.deepEqual(
    summary.toJSON().scenarios.map(({ id, status }) => [id, status]),
    [
      ['a', 'passed'],
      ['b', 'notRun'],
    ]
  );
});
