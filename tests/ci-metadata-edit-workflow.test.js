/**
 * What a pull request description edit may run. Editing one must never replace the verdict of a
 * check that is still running for the same head.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { evaluate, parseWorkflow, unwrap } from './helpers/workflow-source.js';

function gateValue(raw, context) {
  return Boolean(evaluate(unwrap(raw).replaceAll('always()', "'x' == 'x'"), context));
}

function contextFor(action, draft = false) {
  return {
    github: {
      event_name: 'pull_request',
      event: { action, pull_request: { number: 874, draft } },
      sha: 'abc1234',
    },
  };
}

function jobsFor(workflow, action, draft = false) {
  const context = contextFor(action, draft);
  return Object.entries(workflow.jobs)
    .filter(([, job]) => !job.if || gateValue(job.if, context))
    .map(([name]) => name)
    .sort((a, b) => a.localeCompare(b));
}

function renderGroup(template, action) {
  const context = contextFor(action);
  return template.replaceAll(/\$\{\{\s*(.*?)\s*\}\}/g, (_, expression) =>
    String(evaluate(expression, context))
  );
}

test('CI runs every gate for source events in either draft state and none for a metadata edit', () => {
  const workflow = parseWorkflow(readFileSync('.github/workflows/ci.yml', 'utf8'));
  assert.deepEqual(workflow.types, ['opened', 'synchronize', 'reopened']);
  for (const action of workflow.types) {
    for (const draft of [true, false]) {
      assert.deepEqual(
        jobsFor(workflow, action, draft),
        ['lint', 'unit-test-shards', 'unit-tests'],
        `${action} must run every full gate when draft=${draft}`
      );
    }
  }

  const commitLint = parseWorkflow(readFileSync('.github/workflows/commit-lint.yml', 'utf8'));
  assert.deepEqual(commitLint.types, ['opened', 'synchronize', 'reopened', 'edited']);
  assert.deepEqual(Object.keys(commitLint.jobs), ['lint-commits']);
  const editGroup = renderGroup(commitLint.group, 'edited');
  for (const { group } of [workflow, commitLint]) {
    assert.notEqual(editGroup, renderGroup(group, 'synchronize'), 'an edit cancels no push run');
  }
});

// GitHub counts a skipped required check as a pass, so a job skipped on an edit replaces the
// verdict of the one still running for the same head, and auto-merge goes through early.
test('no workflow that listens for `edited` skips a job on it', () => {
  const listeners = readdirSync('.github/workflows')
    .filter((file) => file.endsWith('.yml'))
    .map((file) => [file, parseWorkflow(readFileSync(`.github/workflows/${file}`, 'utf8'))])
    .filter(([, workflow]) => workflow.types.includes('edited'));
  assert.deepEqual(
    listeners.map(([file]) => file),
    ['commit-lint.yml', 'pr-screenshots-edit.yml']
  );
  // The parser reads only an inline `pull_request` list, so no other spelling may name the event.
  const mentions = readdirSync('.github/workflows').filter(
    (file) =>
      file.endsWith('.yml') &&
      /^\s*(?:- |types:.*\b)edited\b/m.test(readFileSync(`.github/workflows/${file}`, 'utf8'))
  );
  assert.deepEqual(
    mentions,
    listeners.map(([file]) => file)
  );
  for (const [file, { jobs }] of listeners) {
    for (const [name, job] of Object.entries(jobs)) {
      assert.ok(!job.if, `${file}: ${name} must run on every event it listens for`);
    }
  }
});
