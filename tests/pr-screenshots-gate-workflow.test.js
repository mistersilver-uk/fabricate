/**
 * The code-event screenshot gate in the capture workflow: it decides once the producer concludes,
 * from the result the producer's own jobs report, and never waits.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { carryOutputs, planCarry } from '../scripts/lib/viewLabCarry.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import {
  EDIT_WORKFLOW,
  GATE_COMMAND,
  SCREENSHOTS_WORKFLOW,
  flagValue,
  forkContext,
  gateStepOf,
  producerNeeds,
} from './helpers/screenshot-gate-workflow.js';
import {
  entries,
  evaluate,
  key,
  needsOf,
  parseJobs,
  parseWorkflow,
  section,
  unwrap,
} from './helpers/workflow-source.js';

test('the expression evaluator judges the status functions from the needs results', () => {
  const needs = (...results) =>
    Object.fromEntries(results.map((result, i) => [`j${i}`, { result }]));
  assert.equal(evaluate('success()', { needs: needs('success', 'success') }), true);
  assert.equal(evaluate('success()', { needs: needs('success', 'skipped') }), false);
  assert.equal(evaluate('success()', { needs: needs('success'), cancelled: true }), false);
  assert.equal(evaluate('failure()', { needs: needs('success', 'failure') }), true);
  assert.equal(evaluate('failure()', { needs: needs('success', 'cancelled') }), false);
  assert.equal(evaluate('always() && !cancelled()', { needs: needs('failure') }), true);
  assert.equal(evaluate('!cancelled()', { needs: needs('success'), cancelled: true }), false);
  assert.equal(
    evaluate("contains(needs.*.result, 'failure')", { needs: needs('success', 'failure') }),
    true
  );
  assert.equal(evaluate("contains(needs.*.result, 'failure')", { needs: needs('success') }), false);
  assert.equal(
    evaluate("contains(github.ref, 'main')", { github: { ref: 'refs/heads/main' } }),
    true
  );
  assert.throws(() => evaluate('hashFiles()', {}), assert.AssertionError);
});

test('a code event decides the screenshot gate where the capture finishes, without waiting', () => {
  const workflow = parseWorkflow(readFileSync(SCREENSHOTS_WORKFLOW, 'utf8'));
  const { capture, 'check-screenshots': gate } = workflow.jobs;
  assert.ok(gate, 'pr-screenshots.yml no longer carries the code-event gate');
  assert.deepEqual(workflow.types, ['opened', 'synchronize', 'reopened']);
  assert.equal(workflow.concurrency['cancel-in-progress'], 'true');

  // Every producer stage: a failed or cancelled one leaves `capture` skipped, not failed.
  const producer = Object.keys(workflow.jobs).filter((name) => name !== 'check-screenshots');
  assert.deepEqual(needsOf(gate).sort(byCodePoint), producer.sort(byCodePoint));

  // It decides whatever the producer did, forks included, and in a cancelled run, because a skipped
  // required check passes.
  const gateIf = unwrap(gate.if);
  for (const result of ['success', 'failure', 'cancelled', 'skipped']) {
    assert.equal(evaluate(gateIf, { needs: producerNeeds(result) }), true, result);
  }
  const fork = { ...forkContext(false), needs: producerNeeds('skipped') };
  assert.equal(evaluate(gateIf, fork), true, 'a fork PR must still be decided');
  assert.equal(evaluate(gateIf, { needs: producerNeeds('cancelled'), cancelled: true }), true);

  // It waits on nothing, so its ceiling is short and outside the awaiting path's bounds.
  const step = gateStepOf(gate);
  assert.doesNotMatch(step.run, /--await-capture/);
  assert.ok(Number(gate['timeout-minutes']) <= 5, 'the code-event gate waits on nothing');
  assert.ok(!/\$\{\{/.test(step.run), 'pass workflow expressions through env:');
  for (const [flag, variable] of [
    ['--capture-eligible', 'CAPTURE_ELIGIBLE'],
    ['--capture-result', 'CAPTURE_RESULT'],
    ['--capture-selected', 'CAPTURE_SELECTED'],
    ['--head-sha', 'HEAD_SHA'],
  ]) {
    assert.equal(flagValue(step.run, flag), `$${variable}`, flag);
    assert.ok(step.run.includes(`${flag} "$${variable}"`), `${flag} must be quoted`);
  }
  assert.equal(step.env.HEAD_SHA, '${{ github.event.pull_request.head.sha }}');

  // The producer's result: a failed, then a cancelled, stage stands for the whole producer.
  const resultOf = (needs) => evaluate(unwrap(step.env.CAPTURE_RESULT), { needs });
  for (const [result, overrides, expected] of [
    ['success', {}, 'success'],
    ['skipped', { select: 'success' }, 'skipped'],
    ['skipped', { select: 'success', capture: 'success' }, 'success'],
    ['success', { render: 'failure', capture: 'skipped' }, 'failure'],
    ['success', { 'verify-chrome': 'cancelled', capture: 'skipped' }, 'cancelled'],
    ['success', { render: 'failure', 'verify-chrome': 'cancelled', capture: 'skipped' }, 'failure'],
    ['skipped', { select: 'failure' }, 'failure'],
    ['success', { capture: 'failure' }, 'failure'],
  ]) {
    const row = JSON.stringify({ result, overrides });
    assert.equal(resultOf(producerNeeds(result, overrides)), expected, row);
  }

  // Selected exactly when the producer verifies or carries, so a carry-only run still reports.
  const selected = unwrap(step.env.CAPTURE_SELECTED);
  for (const ids of ['', 'case-a']) {
    for (const [library, publication] of [
      ['', null],
      ['coverage', null],
      ['', { cases: [ids] }],
    ]) {
      const cases = ids ? [ids] : [];
      const plan = { selected: cases, required: cases, render: true, library, delta: [] };
      const outputs = { ids, library, ...carryOutputs(planCarry({ ...plan, publication })) };
      const row = JSON.stringify(outputs);
      const due = outputs.verify === 'true' || outputs.carry !== '';
      assert.equal(evaluate(selected, { needs: producerNeeds('success', {}, outputs) }), due, row);
    }
  }
  assert.equal(evaluate(selected, { needs: producerNeeds('success', {}, { ids: 'a' }) }), true);
  for (const sameRepo of [true, false]) {
    const context = forkContext(sameRepo);
    assert.equal(
      evaluate(unwrap(step.env.CAPTURE_ELIGIBLE), context),
      evaluate(unwrap(capture.if), context),
      `sameRepo=${sameRepo}`
    );
  }
  assert.equal(evaluate(unwrap(step.env.CAPTURE_ELIGIBLE), forkContext(false)), false);

  // Both gates read the pull request the same way before they decide.
  const editGate = gateStepOf(parseJobs(readFileSync(EDIT_WORKFLOW, 'utf8'))['check-screenshots']);
  const readsOf = (run) => run.slice(0, run.indexOf(GATE_COMMAND));
  assert.match(readsOf(step.run), /> changed-files\.jsonl/);
  assert.equal(readsOf(step.run), readsOf(editGate.run));
});

const WORKFLOWS = '.github/workflows';
const GATE = 'check-screenshots';

/** Every workflow a `pull_request` of `action` triggers, with its jobs; unlisted types default. */
function triggeredBy(action) {
  return readdirSync(WORKFLOWS)
    .filter((file) => /\.ya?ml$/.test(file))
    .flatMap((file) => {
      const source = readFileSync(`${WORKFLOWS}/${file}`, 'utf8');
      const on = section(entries(source), 'on');
      assert.ok(on.length > 0, `${file} declares its triggers inline`);
      const topLevel = on
        .filter((entry) => entry.indent === on[0].indent)
        .map(({ text }) => key(text));
      if (!topLevel.includes('pull_request')) return [];
      const { types, jobs } = parseWorkflow(source);
      const triggered = types.length > 0 ? types : ['opened', 'synchronize', 'reopened'];
      return triggered.includes(action) ? [{ file: `${WORKFLOWS}/${file}`, jobs }] : [];
    });
}

/** Whether a job's `if:` holds for this event whatever its needs ended as, forks included. */
function runsUnconditionally(job, action) {
  if (!job.if) return true;
  return [true, false].every((sameRepo) =>
    ['success', 'failure', 'cancelled', 'skipped'].every((result) =>
      [true, false].every((cancelled) => {
        const fork = forkContext(sameRepo);
        const github = { ...fork.github, event_name: 'pull_request' };
        github.event = { ...github.event, action };
        return (
          evaluate(unwrap(job.if), { github, needs: producerNeeds(result), cancelled }) === true
        );
      })
    )
  );
}

test('every event posts the screenshot gate only from a job that runs, so none reads as a skipped pass', () => {
  for (const action of ['opened', 'synchronize', 'reopened']) {
    const posting = triggeredBy(action).filter(({ jobs }) => jobs[GATE]);
    assert.deepEqual(
      posting.map(({ file }) => file),
      [SCREENSHOTS_WORKFLOW],
      action
    );
    for (const { file, jobs } of posting) {
      assert.ok(runsUnconditionally(jobs[GATE], action), `${file} may skip ${GATE} on ${action}`);
    }
  }

  const edited = triggeredBy('edited').filter(({ jobs }) => jobs[GATE]);
  assert.deepEqual(
    edited.map(({ file }) => file),
    [EDIT_WORKFLOW]
  );
  assert.ok(runsUnconditionally(edited[0].jobs[GATE], 'edited'));

  const edit = parseWorkflow(readFileSync(EDIT_WORKFLOW, 'utf8'));
  assert.deepEqual(edit.types, ['edited']);
  assert.deepEqual(Object.keys(edit.jobs), [GATE]);
  assert.equal(edit.concurrency['cancel-in-progress'], 'true');
  assert.notEqual(
    edit.concurrency.group,
    parseWorkflow(readFileSync(SCREENSHOTS_WORKFLOW, 'utf8')).concurrency.group,
    'a body edit must not cancel the capture'
  );
  assert.match(gateStepOf(edit.jobs[GATE]).run, /--await-capture/);
});
