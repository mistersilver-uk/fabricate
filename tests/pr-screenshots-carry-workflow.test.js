import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { carryOutputs, planCarry } from '../scripts/lib/viewLabCarry.js';

import { evaluate, parseJobs, unwrap } from './helpers/workflow-source.js';
import { seededRandom } from './helpers/worldScopeCorpus.js';

const WORKFLOW = '.github/workflows/pr-screenshots.yml';
const jobs = parseJobs(readFileSync(WORKFLOW, 'utf8'));
const RESULTS = ['success', 'failure', 'cancelled', 'skipped'];

const stepNamed = (job, name) => {
  const step = job.steps.find((candidate) => candidate.name === name);
  assert.ok(step, `no step named "${name}"`);
  return step;
};
const flagOf = (run, flag) =>
  new RegExp(String.raw`${flag}\s+"?([^"\s\\]+)`).exec(run)?.[1] ?? null;

/** The `capture` context: the run, the fork question, and each need's result and outputs. */
function captureContext({
  select = 'success',
  render,
  verify,
  outputs,
  cancelled = false,
  fork = false,
}) {
  return {
    cancelled,
    github: {
      repository: 'owner/repo',
      event: { pull_request: { head: { repo: { full_name: fork ? 'fork/repo' : 'owner/repo' } } } },
    },
    needs: {
      select: { result: select, outputs },
      render: { result: render },
      'verify-chrome': { result: verify },
    },
  };
}

const capturesIn = (context) => Boolean(evaluate(unwrap(jobs.capture.if), context));

const OUTPUTS = [];
for (const apps of ['', 'case-a']) {
  for (const carry of ['', 'case-b']) {
    for (const library of ['', 'coverage']) {
      for (const verify of ['true', 'false']) OUTPUTS.push({ apps, carry, library, verify });
    }
  }
}

describe("the capture job's condition, over every need's result", () => {
  it('never publishes past a failed or cancelled stage, a cancelled run or a fork', () => {
    for (const outputs of OUTPUTS) {
      for (const select of RESULTS) {
        for (const render of RESULTS) {
          for (const verify of RESULTS) {
            const results = [select, render, verify];
            const row = JSON.stringify({ outputs, results });
            const context = { select, render, verify, outputs };
            if (results.includes('failure') || results.includes('cancelled')) {
              assert.equal(capturesIn(captureContext(context)), false, row);
            }
            assert.equal(capturesIn(captureContext({ ...context, cancelled: true })), false, row);
            assert.equal(capturesIn(captureContext({ ...context, fork: true })), false, row);
          }
        }
      }
    }
  });

  it('accepts a skipped stage only when it had nothing to do', () => {
    for (const outputs of OUTPUTS) {
      const row = JSON.stringify(outputs);
      const something = outputs.apps !== '' || outputs.carry !== '' || outputs.library !== '';
      const renders = outputs.apps !== '' || outputs.library !== '';
      const verifies = outputs.verify === 'true';
      const at = (render, verify) => capturesIn(captureContext({ render, verify, outputs }));
      assert.equal(at('success', 'success'), something, row);
      assert.equal(at('skipped', 'success'), something && !renders, row);
      assert.equal(at('success', 'skipped'), something && !verifies, row);
      assert.equal(at('skipped', 'skipped'), something && !renders && !verifies, row);
      assert.equal(
        capturesIn(
          captureContext({ select: 'skipped', render: 'skipped', verify: 'skipped', outputs })
        ),
        false,
        row
      );
    }
  });

  it('runs exactly when the plan renders or carries, simulated through every producer job', () => {
    const random = seededRandom(5);
    const ids = ['case-a', 'case-b', 'case-c'];
    const subset = () => ids.filter(() => random() < 0.5);
    for (let round = 0; round < 300; round += 1) {
      const required = subset();
      const library = random() < 0.3 ? 'coverage' : '';
      const plan = planCarry({
        selected: required,
        required,
        render: random() < 0.8,
        library,
        publication: random() < 0.7 ? { head: 'h', cases: subset() } : null,
        delta: random() < 0.8 ? [] : null,
      });
      const cacheHit = random() < 0.5 ? 'true' : 'false';
      const outputs = { library, foundry_cache_hit: cacheHit, ...carryOutputs(plan) };
      const ran = simulateProducer(outputs);
      const row = JSON.stringify(outputs);
      assert.equal(ran['warm-foundry'], outputs.verify === 'true' && cacheHit !== 'true', row);
      assert.equal(ran['verify-chrome'], outputs.verify === 'true', row);
      assert.equal(ran.render, outputs.apps !== '' || outputs.library !== '', row);
      const due = outputs.apps !== '' || outputs.carry !== '' || outputs.library !== '';
      assert.equal(ran.capture, due, row);
    }
  });
});

/** Which producer jobs run, every one that runs succeeding, for one `select` output set. */
function simulateProducer(outputs) {
  const select = { result: 'success', outputs };
  const runs = (name, needs) => Boolean(evaluate(unwrap(jobs[name].if), { needs }));
  const result = (ran) => (ran ? 'success' : 'skipped');
  const warm = runs('warm-foundry', { select });
  const after = { select, 'warm-foundry': { result: result(warm) } };
  const render = runs('render', after);
  const verify = runs('verify-chrome', after);
  const context = captureContext({ render: result(render), verify: result(verify), outputs });
  return { 'warm-foundry': warm, render, 'verify-chrome': verify, capture: capturesIn(context) };
}

describe('the carry in the capture workflow', () => {
  it('plans the carry from the live body after selecting, and shards only what renders', () => {
    const { select } = jobs;
    const order = [
      'Fetch the changed files',
      'Compute the selected cases',
      'Plan which frames render and which carry forward',
      'Plan the render shards',
    ];
    const positions = order.map((name) => select.steps.indexOf(stepNamed(select, name)));
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions
    );
    const fetch = stepNamed(select, order[0]);
    const plan = stepNamed(select, order[2]);
    assert.ok(
      fetch.run.includes(`> ${flagOf(plan.run, '--body-file')}`),
      'plan reads the fetched body'
    );
    assert.equal(plan.env.REQUIRED, '${{ steps.select.outputs.required }}');
    for (const name of order.slice(1)) {
      assert.equal(stepNamed(select, name).if, fetch.if, name);
    }
  });

  it('fetches every carried frame after the merge and before publishing, as publish expects', () => {
    const { steps } = jobs.capture;
    const names = steps.map((step) => step.name);
    const fetch = stepNamed(jobs.capture, 'Fetch the carried frames');
    const publish = stepNamed(jobs.capture, "Publish into the PR's screenshot block");
    const at = names.indexOf(fetch.name);
    assert.ok(names.indexOf('Merge the shards into one frame set') < at);
    assert.ok(at < names.indexOf(publish.name));
    assert.equal(unwrap(fetch.if), "needs.select.outputs.carry != ''");
    assert.equal(fetch['continue-on-error'], undefined, 'a failed fetch must fail the capture');
    assert.equal(flagOf(fetch.run, '--output-dir'), flagOf(publish.run, '--output-dir'));
    assert.equal(flagOf(fetch.run, '--record'), flagOf(publish.run, '--carried-file'));
    assert.equal(flagOf(publish.run, '--rendered-sha'), '$RENDERED_SHA');
    assert.equal(publish.env.RENDERED_SHA, '${{ github.sha }}');
  });

  it('seeds a carry from no workflow but the capture', () => {
    const writers = readdirSync('.github/workflows')
      .filter((file) =>
        readFileSync(`.github/workflows/${file}`, 'utf8').includes('--rendered-sha')
      )
      .map((file) => `.github/workflows/${file}`);
    assert.deepEqual(writers, [WORKFLOW]);
    const inJobs = Object.entries(jobs).filter(([, job]) =>
      job.steps.some((step) => step.run.includes('--rendered-sha'))
    );
    assert.deepEqual(
      inJobs.map(([name]) => name),
      ['capture']
    );
    assert.ok(!readFileSync('package.json', 'utf8').includes('--rendered-sha'));
  });
});
