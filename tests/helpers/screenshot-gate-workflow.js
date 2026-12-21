/**
 * Shared readings of the screenshot gate's workflows: the gate step, and the `needs` and fork
 * contexts its `if:` and `env:` expressions are evaluated in.
 */

import assert from 'node:assert/strict';

export const SCREENSHOTS_WORKFLOW = '.github/workflows/pr-screenshots.yml';
/** The workflow that re-checks the gate on a body edit, awaiting the capture workflow's run. */
export const EDIT_WORKFLOW = '.github/workflows/pr-screenshots-edit.yml';
export const GATE_COMMAND = 'node scripts/ui-pr-screenshot-evidence.mjs check';

/** The capture workflow's producer jobs, every job but the gate. */
export const PRODUCER_JOBS = Object.freeze([
  'select',
  'warm-foundry',
  'render',
  'verify-chrome',
  'capture',
]);

/**
 * The value a long-form CLI flag carries in a shell body, or null when the flag is absent.
 *
 * @param {string} body The shell body.
 * @param {string} flag The flag, `--like-this`.
 * @returns {string|null} The value.
 */
export function flagValue(body, flag) {
  const match = new RegExp(String.raw`${flag}\s+"?([^"\s\\]+)"?`).exec(body);
  return match ? match[1] : null;
}

/** The gate step of a job: the one that runs the evidence script's `check`. */
export function gateStepOf(job) {
  const step = job.steps.find((candidate) => candidate.run.includes(GATE_COMMAND));
  assert.ok(step, 'the job no longer runs the evidence script');
  return step;
}

/** A `needs` context for pr-screenshots.yml's gate: every producer job ended `result`. */
export function producerNeeds(result, overrides = {}, outputs = {}) {
  const needs = {};
  for (const name of PRODUCER_JOBS) {
    needs[name] = { result: overrides[name] ?? result, outputs: name === 'select' ? outputs : {} };
  }
  return needs;
}

/**
 * A context in which the fork-eligibility question has a known answer.
 *
 * @param {boolean} sameRepo Whether the head branch lives in this repository.
 * @returns {object} The evaluation context.
 */
export function forkContext(sameRepo) {
  return {
    github: {
      repository: 'misterpotts/fabricate',
      event: {
        pull_request: {
          head: { repo: { full_name: sameRepo ? 'misterpotts/fabricate' : 'forker/fabricate' } },
        },
      },
    },
    // Every producer stage succeeded with frames to publish, so only the fork condition decides.
    needs: producerNeeds('success', {}, { apps: 'case-a', verify: 'true', carry: '', library: '' }),
  };
}
