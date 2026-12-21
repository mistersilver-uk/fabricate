/**
 * The `check-screenshots` gate suites' standing pull request, and the drivers that decide it through
 * `decideScreenshotGate` or through the `check` command with the real predicates.
 */

import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

import { decideScreenshotGate } from '../../scripts/lib/screenshotEvidenceMatching.js';
import { mapChangedFilesToCases } from '../../scripts/lib/viewLabCases.js';
import {
  explainScreenshotEvidenceFailure,
  hasUiChanges,
  isExemptByLabel,
  main,
  validateChangedFilesForCheck,
} from '../../scripts/ui-pr-screenshot-evidence.mjs';

import {
  DEFAULT_HEAD_BRANCH,
  captureConsole,
  isJobsQuery,
  managedScreenshotBlock,
  runPreservingExitCode,
  writeGateCliInputs,
} from './screenshot-gate-fakes.js';

export const PR = 1133;
export const REPO = 'misterpotts/fabricate';
/** The same branch {@link workflowRun} reports, so the `head_branch` fallback is reachable. */
export const HEAD_BRANCH = DEFAULT_HEAD_BRANCH;
export const HEAD = 'a'.repeat(40);
export const PREVIOUS_HEAD = 'b'.repeat(40);
export const NEXT_HEAD = 'c'.repeat(40);
export const CAPTURE_WORKFLOW = 'pr-screenshots.yml';

/** A render change that selects a small, stable case set — small enough to name a proper subset. */
export const CHANGED_FILES = ['src/ui/svelte/apps/manager/ToolsBrowserView.svelte'];
export const EXPECTED_CASE_IDS = mapChangedFilesToCases(CHANGED_FILES).map(
  (viewCase) => viewCase.id
);

/** The real predicates, passed through a cycle-avoidance seam rather than as test doubles. */
const REAL_EVALUATE = Object.freeze({
  isExempt: isExemptByLabel,
  validateChangedFiles: validateChangedFilesForCheck,
  isArmed: hasUiChanges,
  explainMissingEvidence: explainScreenshotEvidenceFailure,
});

/** Small bounds so a poll loop is a handful of iterations rather than an hour of fake clock. */
export const FAST_BOUNDS = Object.freeze({
  captureTimeoutMs: 60_000,
  graceMs: 10_000,
  slackMs: 5000,
  maxWaitMs: 100_000,
  maxPolls: 240,
  pollIntervalMs: 1000,
});

/**
 * One `decideScreenshotGate` call with the suites' standing pull request, its collaborators, and
 * whatever the case overrides.
 *
 * @param {object} options The case's fakes and overrides.
 * @returns {Promise<object>} The verdict.
 */
export function decide({ gh, clock, bounds = FAST_BOUNDS, ...overrides }) {
  return decideScreenshotGate({
    runGh: gh.runGh,
    sleep: clock.sleep,
    now: clock.now,
    evaluate: REAL_EVALUATE,
    changedFiles: CHANGED_FILES,
    changedFilesRequired: true,
    body: '',
    headSha: HEAD,
    prNumber: PR,
    repo: REPO,
    headBranch: HEAD_BRANCH,
    headRepository: REPO,
    captureWorkflow: CAPTURE_WORKFLOW,
    awaitCapture: true,
    captureEligible: true,
    exemptLabel: 'screenshots-exempt',
    labels: [],
    ...bounds,
    ...overrides,
  });
}

/**
 * A body carrying only the managed block, for a head and a case set.
 *
 * @param {object} options The block's shape.
 * @returns {string} The body.
 */
export function bodyWithBlock({ headSha = HEAD, caseIds = EXPECTED_CASE_IDS } = {}) {
  return `Some description.\n\n${managedScreenshotBlock({ prNumber: PR, caseIds, headSha })}\n`;
}

/** A body whose Screenshots section holds a drag-and-dropped GitHub attachment. */
export const HUMAN_PASTED_BODY =
  '## Screenshots\n\n![a screenshot](https://github.test/attachments/9f3a)\n';

/**
 * Assert a verdict failed with a given code, quoting the message when it did not.
 *
 * @param {object} decision The verdict.
 * @param {string} code The expected code.
 */
export function assertFailedWith(decision, code) {
  assert.equal(decision.exitCode, 1, `expected a failing gate, got: ${decision.message}`);
  assert.equal(decision.code, code, `expected ${code}, got ${decision.code}: ${decision.message}`);
}

/**
 * The CLI's file inputs, removed when the case ends.
 *
 * @param {object} t The running test, whose `after` hook owns the cleanup.
 * @param {object} [inputs] Overrides for the written files.
 * @returns {Record<string, string>} Their absolute paths.
 */
export function cliInputs(t, inputs = {}) {
  const paths = writeGateCliInputs({ changedFiles: CHANGED_FILES, ...inputs });
  t.after(() => rmSync(paths.root, { recursive: true, force: true }));
  return paths;
}

/**
 * Drive the real `main(['check', …])` with faked collaborators and captured output.
 *
 * @param {string[]} argv The argument vector.
 * @param {object} collaborators The `gh` fake and the fake clock.
 * @returns {Promise<{exitCode: number, captured: object}>} The exit code and console output.
 */
export async function runCheck(argv, { gh, clock }) {
  let exitCode;
  const captured = await captureConsole(async () => {
    exitCode = await runPreservingExitCode(() =>
      main(argv, { runGh: gh.runGh, sleep: clock.sleep, now: clock.now })
    );
  });
  return { exitCode, captured };
}

/**
 * The runs-list queries a case's `gh` fake was asked for.
 *
 * @param {object} gh The `gh` fake.
 * @returns {string[]} The query paths.
 */
export function runsQueries(gh) {
  return gh.calls.filter((args) => args[0] === 'api' && !isJobsQuery(args)).map((args) => args[1]);
}

/**
 * Assert the adapter annotated its verdict with one gate code, rather than printing prose or
 * nothing at all — the annotation being what puts the diagnosis on the pull request.
 *
 * @param {object} captured The captured console output.
 * @param {string} code The expected gate code.
 * @param {string} [names] Text the diagnostic must also carry.
 */
export function assertAnnotated(captured, code, names = '') {
  const naming = names ? ' naming ' + names : '';
  assert.ok(
    captured.error.some((line) => line.startsWith(`::error::${code}: `) && line.includes(names)),
    `expected a ::error::${code} line${naming}, got ${JSON.stringify(captured.error)}`
  );
}
