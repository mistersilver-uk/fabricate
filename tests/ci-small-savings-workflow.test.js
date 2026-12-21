/**
 * Smaller CI contracts: the AWS credentials action is pinned to one commit everywhere, the lint job
 * validates the agent bindings, the Foundry warm-up runs only on a cold cache, the beta unit shards
 * restore the Chromium cache the CI shards use, and the screenshot cleanup runs on a closed pull
 * request or on demand for one.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  SCREENSHOTS_WORKFLOW,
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

const AWS_ACTION = 'aws-actions/configure-aws-credentials';
const RESULTS = ['success', 'skipped', 'failure', 'cancelled'];

/** Every workflow and composite action file under a directory, recursively. */
function yamlFilesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return yamlFilesUnder(file);
    return /\.ya?ml$/.test(entry.name) ? [file] : [];
  });
}

test('every use of the AWS credentials action is pinned to one full commit SHA', () => {
  const uses = yamlFilesUnder('.github').flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)@(\S+)/gm)]
      .filter((match) => match[1] === AWS_ACTION)
      .map((match) => ({ file, ref: match[2] }))
  );
  const cleanup = path.join('.github', 'workflows', 'pr-screenshots-cleanup.yml');
  assert.ok(
    uses.some(({ file }) => file === cleanup),
    'the cleanup still assumes the AWS role'
  );
  assert.ok(uses.length >= 2, `only ${uses.length} use(s) of ${AWS_ACTION} found`);
  for (const { file, ref } of uses) assert.match(ref, /^[0-9a-f]{40}$/, file);
  assert.equal(new Set(uses.map(({ ref }) => ref)).size, 1, 'every use pins the same commit');
});

test('the lint job validates the agent bindings first, and no job of its own does', () => {
  const jobs = parseJobs(readFileSync('.github/workflows/ci.yml', 'utf8'));
  const runsValidation = (step) => /\bnpm run validate:agents\b/.test(step.run);
  const owners = Object.entries(jobs).filter(([, job]) => job.steps.some(runsValidation));
  assert.deepEqual(
    owners.map(([name]) => name),
    ['lint']
  );

  const { steps } = jobs.lint;
  const validation = steps.findIndex(runsValidation);
  const install = steps.findIndex((step) => /\bnpm ci\b/.test(step.run));
  const node = steps.findIndex((step) => step.uses.startsWith('actions/setup-node@'));
  assert.ok(node !== -1 && node < validation && validation < install, 'node, bindings, install');
  assert.equal(steps[validation].if, '', 'the bindings are validated on every lint run');
  const before = steps.slice(0, validation);
  assert.ok(
    before.every((step) => !/\bnpm\b/.test(step.run)),
    'no npm step runs ahead of the bindings'
  );
});

const screenshotJobs = () => parseJobs(readFileSync(SCREENSHOTS_WORKFLOW, 'utf8'));

/** The context `render` and `verify-chrome` are judged in, with every output they read. */
function afterWarmUp({ select, warm, cancelled = false, outputs = {} }) {
  return {
    cancelled,
    needs: {
      select: {
        result: select,
        outputs: { apps: 'case-a', library: '', verify: 'true', ...outputs },
      },
      'warm-foundry': { result: warm },
    },
  };
}

test('the Foundry warm-up runs only when a verification is due on a cold cache', () => {
  const warmIf = unwrap(screenshotJobs()['warm-foundry'].if);
  assert.deepEqual(needsOf(screenshotJobs()['warm-foundry']), ['select']);
  for (const verify of ['true', 'false']) {
    for (const hit of ['true', 'false', '']) {
      const context = {
        needs: { select: { result: 'success', outputs: { verify, foundry_cache_hit: hit } } },
      };
      const row = JSON.stringify({ verify, hit });
      assert.equal(evaluate(warmIf, context), verify === 'true' && hit !== 'true', row);
    }
  }
});

test('render and verify-chrome run after a warm-up that succeeded or was skipped, never one that failed', () => {
  const jobs = screenshotJobs();
  for (const name of ['render', 'verify-chrome']) {
    assert.deepEqual(needsOf(jobs[name]), ['select', 'warm-foundry'], name);
    const jobIf = unwrap(jobs[name].if);
    for (const select of RESULTS) {
      for (const warm of RESULTS) {
        const row = JSON.stringify({ name, select, warm });
        const expected = select === 'success' && (warm === 'success' || warm === 'skipped');
        assert.equal(evaluate(jobIf, afterWarmUp({ select, warm })), expected, row);
        assert.equal(evaluate(jobIf, afterWarmUp({ select, warm, cancelled: true })), false, row);
      }
    }
  }
  // Each still keys on its own share of the plan.
  const nothing = { apps: '', library: '', verify: 'false' };
  for (const name of ['render', 'verify-chrome']) {
    const context = afterWarmUp({ select: 'success', warm: 'skipped', outputs: nothing });
    assert.equal(evaluate(unwrap(jobs[name].if), context), false, name);
  }
  const libraryOnly = afterWarmUp({
    select: 'success',
    warm: 'skipped',
    outputs: { apps: '', library: 'coverage' },
  });
  assert.equal(evaluate(unwrap(jobs.render.if), libraryOnly), true);
});

test('a skipped warm-up neither withholds the capture nor reads as a failed producer', () => {
  const jobs = screenshotJobs();
  assert.ok(!needsOf(jobs.capture).includes('warm-foundry'), 'capture judges each need it reads');
  const outputs = { apps: 'case-a', library: '', verify: 'true', carry: '' };
  const context = {
    ...forkContext(true),
    needs: {
      select: { result: 'success', outputs },
      render: { result: 'success' },
      'verify-chrome': { result: 'success' },
    },
  };
  assert.equal(evaluate(unwrap(jobs.capture.if), context), true);

  const resultOf = (needs) =>
    evaluate(unwrap(gateStepOf(jobs['check-screenshots']).env.CAPTURE_RESULT), { needs });
  // The stages after the warm-up end `downstream`; a skipped warm-up leaves capture's result.
  for (const [warm, downstream, expected] of [
    ['skipped', 'success', 'success'],
    ['failure', 'skipped', 'failure'],
    ['cancelled', 'skipped', 'cancelled'],
  ]) {
    const needs = producerNeeds(downstream, { select: 'success', 'warm-foundry': warm });
    assert.equal(resultOf(needs), expected, JSON.stringify({ warm, downstream }));
  }
});

test('the beta unit shards restore the Chromium cache the CI shards use, before installing', () => {
  const cacheStep = (job) => {
    const step = job.steps.find(
      (candidate) =>
        candidate.uses.startsWith('actions/cache@') &&
        candidate.with.path === '~/.cache/ms-playwright'
    );
    assert.ok(step, 'no Chromium cache step');
    return step;
  };
  const ciJob = parseJobs(readFileSync('.github/workflows/ci.yml', 'utf8'))['unit-test-shards'];
  const ci = cacheStep(ciJob);
  const { steps } = parseJobs(readFileSync('.github/workflows/beta.yml', 'utf8'))['unit-tests'];
  const beta = cacheStep({ steps });
  assert.equal(beta.uses, ci.uses);
  assert.equal(beta.with.key, ci.with.key);
  assert.equal(beta.with.path, ci.with.path);

  const install = steps.findIndex((step) => /\bplaywright install chromium\b/.test(step.run));
  assert.ok(steps.indexOf(beta) < install, 'the cache is restored before the install');
  const installIf = unwrap(steps[install].if);
  const hit = (value) => ({ steps: { [beta.id]: { outputs: { 'cache-hit': value } } } });
  assert.equal(evaluate(installIf, hit('true')), false, 'a warm cache skips the install');
  assert.equal(evaluate(installIf, hit('')), true, 'a cold cache installs');

  // The same bounded install, so a stalled mirror cannot hang the merge's unit shards.
  const ciInstall = ciJob.steps.find((step) => /\bplaywright install chromium\b/.test(step.run));
  assert.equal(steps[install].run, ciInstall.run);
  assert.equal(steps[install]['timeout-minutes'], ciInstall['timeout-minutes']);
  assert.ok(Number(steps[install]['timeout-minutes']) > 0);
});

test('the screenshot cleanup runs when a pull request closes, and on demand only for a closed one', () => {
  const cleanup = path.join('.github', 'workflows', 'pr-screenshots-cleanup.yml');
  const source = readFileSync(cleanup, 'utf8');
  const triggers = section(entries(source), 'on')
    .filter((entry) => entry.indent === 2)
    .map((entry) => key(entry.text));
  assert.deepEqual(
    triggers.toSorted((a, b) => a.localeCompare(b)),
    ['pull_request', 'workflow_dispatch']
  );
  assert.deepEqual(parseWorkflow(source).types, ['closed']);

  const { steps } = parseJobs(source).cleanup;
  const guard = steps.findIndex(
    (step) => /\.state\b/.test(step.run) && /\bexit 1\b/.test(step.run)
  );
  const checkout = steps.findIndex((step) => step.uses.startsWith('actions/checkout@'));
  assert.ok(
    guard !== -1 && guard < checkout,
    'the open-PR guard runs before anything is checked out'
  );
  const guardIf = unwrap(steps[guard].if);
  assert.equal(evaluate(guardIf, { github: { event_name: 'workflow_dispatch' } }), true);
  assert.equal(evaluate(guardIf, { github: { event_name: 'pull_request' } }), false);
});
