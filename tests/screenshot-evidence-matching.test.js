/**
 * The `check-screenshots` gate's composed decision. Each lettered case pins one
 * direction of the verdict, so a mutation of the gate that inverts it fails that case.
 */

import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import test, { describe, it } from 'node:test';

import {
  CAPTURE_TIMEOUT_MS,
  COLLECT_ERROR_CODES,
  GATE_CODES,
  GATE_REASONS,
  GRACE_MS,
  MAX_POLLS,
  MAX_WAIT_MS,
  POLL_INTERVAL_MS,
  SLACK_MS,
  classifyPublishedFrameUrl,
  decideScreenshotGate,
  parseScreenshotEvidenceImages,
} from '../scripts/lib/screenshotEvidenceMatching.js';
import {
  FALLBACK_CASE_ID,
  VIEW_LAB_CASES,
  VIEW_LAB_CASE_FILES,
  hasUiChanges as labHasUiChanges,
  mapChangedFilesToCases,
} from '../scripts/lib/viewLabCases.js';
import {
  VIEW_RECIPES,
  buildCappedScreenshotBlock,
  explainScreenshotEvidenceFailure,
  hasScreenshotEvidence,
  hasUiChanges,
  isExemptByLabel,
  main,
  mapChangedFilesToViews,
  upsertScreenshotsBlock,
  validateChangedFilesForCheck,
} from '../scripts/ui-pr-screenshot-evidence.mjs';
import { byCodePoint } from './helpers/codePointOrder.js';
import {
  compactListGroups,
  embeddedCaseIds,
  realCaseIds,
  uploadedFrames,
} from './helpers/screenshot-capped-frames.js';
import {
  BLOCK_END,
  BLOCK_START,
  DEFAULT_HEAD_BRANCH,
  atClock,
  captureConsole,
  gateCheckArgv,
  makeGateClock,
  makeGhFake,
  managedScreenshotBlock,
  publishedFrameMarkdown,
  runPreservingExitCode,
  workflowRun,
  writeGateCliInputs,
} from './helpers/screenshot-gate-fakes.js';

const PR = 1133;
const REPO = 'misterpotts/fabricate';
/** The same branch {@link workflowRun} reports, so the `head_branch` fallback is reachable. */
const HEAD_BRANCH = DEFAULT_HEAD_BRANCH;
const HEAD = 'a'.repeat(40);
const PREVIOUS_HEAD = 'b'.repeat(40);
const NEXT_HEAD = 'c'.repeat(40);
const CAPTURE_WORKFLOW = 'pr-screenshots.yml';
const MS_PER_MINUTE = 60_000;

/** A render change that selects a small, stable case set — small enough to name a proper subset. */
const CHANGED_FILES = ['src/ui/svelte/apps/manager/ToolsBrowserView.svelte'];
const EXPECTED_CASE_IDS = mapChangedFilesToCases(CHANGED_FILES).map((viewCase) => viewCase.id);

/** The case file declaring the fallback case: both a lab input and a patch-attributable one. */
const REGISTRY_PATH = VIEW_LAB_CASE_FILES.map(({ path }) => path).find((path) =>
  readFileSync(path, 'utf8').includes(`    id: '${FALLBACK_CASE_ID}',`)
);
assert.ok(REGISTRY_PATH, `no case file declares ${FALLBACK_CASE_ID} inline`);

/**
 * The 1-based line on which that file declares the fallback case's id, asserted present so a
 * rename fails loudly instead of quietly turning the patch below into an assertion about a missing line.
 *
 * @returns {number} The line number.
 */
function fallbackCaseIdLine() {
  const source = readFileSync(REGISTRY_PATH, 'utf8').split('\n');
  const index = source.indexOf(`    id: '${FALLBACK_CASE_ID}',`);
  assert.notEqual(index, -1, `${REGISTRY_PATH} no longer declares ${FALLBACK_CASE_ID} inline`);
  return index + 1;
}

/**
 * A unified diff claiming one line of that case file was just added, with the three lines of
 * context either side that `git` emits.
 *
 * @param {number} line The 1-based line to mark as added.
 * @returns {string} The patch.
 */
function registryPatchAddingLine(line) {
  const source = readFileSync(REGISTRY_PATH, 'utf8').split('\n');
  const from = Math.max(1, line - 3);
  const to = Math.min(source.length, line + 3);
  const body = [];
  for (let number = from; number <= to; number += 1) {
    body.push(`${number === line ? '+' : ' '}${source[number - 1]}`);
  }
  return [`@@ -${from},${body.length - 1} +${from},${body.length} @@`, ...body].join('\n');
}

/** The REAL predicates. This is a cycle-avoidance seam, not a test double — see the file header. */
const REAL_EVALUATE = Object.freeze({
  isExempt: isExemptByLabel,
  validateChangedFiles: validateChangedFilesForCheck,
  isArmed: hasUiChanges,
  explainMissingEvidence: explainScreenshotEvidenceFailure,
});

/** Small bounds so a poll loop is a handful of iterations rather than an hour of fake clock. */
const FAST_BOUNDS = Object.freeze({
  captureTimeoutMs: 60_000,
  graceMs: 10_000,
  slackMs: 5_000,
  maxWaitMs: 100_000,
  maxPolls: 240,
  pollIntervalMs: 1_000,
});

/** The module's own exported defaults, for the cases whose point is the production arithmetic. */
const PRODUCTION_BOUNDS = Object.freeze({
  captureTimeoutMs: CAPTURE_TIMEOUT_MS,
  graceMs: GRACE_MS,
  slackMs: SLACK_MS,
  maxWaitMs: MAX_WAIT_MS,
  maxPolls: MAX_POLLS,
  pollIntervalMs: POLL_INTERVAL_MS,
});

/**
 * One `decideScreenshotGate` call with this suite's standing pull request, its collaborators, and
 * whatever the case overrides.
 *
 * @param {object} options The case's fakes and overrides.
 * @returns {Promise<object>} The verdict.
 */
function decide({ gh, clock, bounds = FAST_BOUNDS, ...overrides }) {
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
function bodyWithBlock({ headSha = HEAD, caseIds = EXPECTED_CASE_IDS } = {}) {
  return `Some description.\n\n${managedScreenshotBlock({ prNumber: PR, caseIds, headSha })}\n`;
}

/**
 * A `gh` fake whose producer run stays `queued` for the first N polls and then runs forever.
 *
 * @param {number} queuedPolls How many polls report the run as `queued`.
 * @returns {object} The fake.
 */
function neverConcludingRun(queuedPolls) {
  return makeGhFake({
    runs: (state) => [
      workflowRun({
        status: state.runListCalls < queuedPolls ? 'queued' : 'in_progress',
        conclusion: null,
        runStartedAt: atClock(0),
      }),
    ],
    body: '',
  });
}

/** A body whose Screenshots section holds a drag-and-dropped GitHub attachment. */
const HUMAN_PASTED_BODY =
  '## Screenshots\n\n![a screenshot](https://github.test/attachments/9f3a)\n';

/**
 * Assert a verdict failed with a given code, quoting the message when it did not.
 *
 * @param {object} decision The verdict.
 * @param {string} code The expected code.
 */
function assertFailedWith(decision, code) {
  assert.equal(decision.exitCode, 1, `expected a failing gate, got: ${decision.message}`);
  assert.equal(decision.code, code, `expected ${code}, got ${decision.code}: ${decision.message}`);
}

describe('decideScreenshotGate', () => {
  it('(a) still fails a frame-less UI PR after waiting for the capture run to conclude', async () => {
    const gh = makeGhFake({
      runs: (state) => [
        workflowRun({ status: state.runListCalls === 0 ? 'in_progress' : 'completed' }),
      ],
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_PUBLISHED_NOTHING);
    assert.equal(decision.waited, true, 'the gate must have actually waited');
    assert.equal(decision.runConclusion, 'success');
    assert.ok(clock.sleepCalls > 0, 'the gate must have slept at least once');
    // The post-conclusion re-read is SCOPED to this repository.
    assert.deepEqual(
      gh.calls.find((args) => args.includes('body')),
      ['pr', 'view', String(PR), '--repo', REPO, '--json', 'body', '--jq', '.body']
    );
  });

  it('(b) passes within one run once the capture concludes and republishes the body', async () => {
    const published = bodyWithBlock();
    const gh = makeGhFake({
      runs: (state) => [
        workflowRun({ status: state.runListCalls === 0 ? 'in_progress' : 'completed' }),
      ],
      // The block appears only AFTER the second poll, i.e. only after the run completed. A gate that
      // decided on the pre-fetch copy, or that skipped the post-conclusion re-read, sees ''.
      body: (state) => (state.runListCalls >= 2 ? published : ''),
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.waited, true);
    assert.equal(clock.sleepCalls, 1, 'exactly one wait cycle, and no manual re-run');
  });

  it('(c) reds on frames published for the previous head', async () => {
    const stale = bodyWithBlock({ headSha: PREVIOUS_HEAD });
    const gh = makeGhFake({ runs: [workflowRun({})], body: stale });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock, body: stale });

    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
    assert.match(decision.message, new RegExp(PREVIOUS_HEAD));
  });

  it('(d) reds when this head’s frames depict none of the selected views', async () => {
    const wrong = bodyWithBlock({ caseIds: ['player-gathering-environments'] });
    const gh = makeGhFake({ runs: [workflowRun({})], body: wrong });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock, body: wrong });

    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_CHANGED_VIEWS);
  });

  it('(e1) decides a fork immediately, calling neither the API nor sleep, and still fails', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({ gh, clock, captureEligible: false });

    assertFailedWith(decision, GATE_CODES.NO_SCREENSHOTS_SECTION);
    assert.equal(gh.calls.length, 0, 'a fork has no producer run to look for');
    assert.equal(clock.sleepCalls, 0);
    assert.equal(decision.waited, false);
  });

  it('(e2) fails an already-terminal capture that published nothing, without waiting', async () => {
    const gh = makeGhFake({ runs: [workflowRun({})], body: '' });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_PUBLISHED_NOTHING);
    assert.equal(decision.waited, false);
    assert.equal(decision.polls, 1, 'a run that is already terminal needs exactly one poll');
  });

  it('(f1) passes a head whose capture was cancelled because a newer head superseded it', async () => {
    const gh = makeGhFake({
      runs: [workflowRun({ conclusion: 'cancelled' })],
      headOid: NEXT_HEAD,
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.code, GATE_CODES.SUPERSEDED);
    assert.match(decision.message, new RegExp(NEXT_HEAD));
  });

  it('(f2) fails a cancelled capture whose head has not moved', async () => {
    const gh = makeGhFake({
      runs: [workflowRun({ conclusion: 'cancelled' })],
      headOid: HEAD,
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_CANCELLED);
  });

  it('(f3) does not pass a FAILED capture as superseded, however far the head has since moved', async () => {
    // The superseded pass is scoped to `cancelled` because a newer push cancels its predecessor's
    // capture through workflow concurrency — the run produced nothing through no fault of the head
    // it was drawn for.
    const gh = makeGhFake({
      runs: [workflowRun({ conclusion: 'failure' })],
      headOid: NEXT_HEAD,
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_FAILED);
    assert.ok(
      !gh.calls.some((args) => args.includes('headRefOid')),
      'only a cancelled run raises the question of whether a newer head superseded this one'
    );
  });

  it('(f4) fails a cancelled capture whose live head could not be read, rather than passing it as superseded', async () => {
    // The failed read's stderr is non-empty and differs from HEAD, so a read that handed it back as
    // the head would pass this head as superseded.
    const gh = makeGhFake({
      runs: [workflowRun({ conclusion: 'cancelled' })],
      headOidFails: 'HTTP 502: Bad Gateway',
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: 1000 });

    let decision;
    const captured = await captureConsole(async () => {
      decision = await decide({ gh, clock });
    });

    assertFailedWith(decision, GATE_CODES.CAPTURE_CANCELLED);
    assert.ok(
      gh.calls.some((args) => args.includes('headRefOid')),
      'the cancelled run must have asked for the live head'
    );
    assert.ok(
      captured.warn.some((line) => line.startsWith('::warning::') && line.includes('headRefOid')),
      'the failed head read is warned about'
    );
  });

  it('(g1) fails on the deadline when the capture never concludes and the clock advances', async () => {
    const gh = makeGhFake({ runs: [workflowRun({ status: 'in_progress', conclusion: null })] });
    const clock = makeGateClock({ start: 0, step: 10_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_DID_NOT_CONCLUDE);
    // The DEADLINE ended this, not the iteration cap. Without this assertion the two are
    // indistinguishable and deleting the deadline would leave the case green.
    assert.ok(
      decision.polls < FAST_BOUNDS.maxPolls,
      `expected the deadline to end the wait well before the ${FAST_BOUNDS.maxPolls}-poll cap, but it took ${decision.polls} polls`
    );
  });

  it('(g2) terminates on the iteration cap when the clock is frozen', async () => {
    const gh = makeGhFake({ runs: [workflowRun({ status: 'in_progress', conclusion: null })] });
    const clock = makeGateClock({ start: 0, step: 0 });

    const decision = await decide({ gh, clock, maxPolls: 5 });

    assertFailedWith(decision, GATE_CODES.CAPTURE_DID_NOT_CONCLUDE);
    assert.equal(decision.polls, 5, 'the cap, not the clock, is what ended this loop');
  });

  it('(g3) gives up on a producer that never appears within the grace window, at production bounds', async () => {
    // AT PRODUCTION BOUNDS, on a clock advancing one real poll interval per sleep, so the assertion
    // is wall-clock minutes rather than fixture units.
    const gh = makeGhFake({ runs: [], body: '' });
    const clock = makeGateClock({ start: 0, step: POLL_INTERVAL_MS });

    const decision = await decide({ gh, clock, bounds: PRODUCTION_BOUNDS });

    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_NOT_FOUND);
    assert.ok(
      clock.now() <= GRACE_MS,
      `the search for a producer run must end at the ${GRACE_MS / MS_PER_MINUTE}-minute grace window, but the clock read ${clock.now() / MS_PER_MINUTE} minute(s)`
    );
    assert.ok(
      decision.polls < MAX_POLLS,
      `the grace window, not the ${MAX_POLLS}-poll cap, must be what ended this — the cap alone runs ${(MAX_POLLS * POLL_INTERVAL_MS) / MS_PER_MINUTE} minutes, past the job's own ceiling`
    );
  });

  it('(g4) stops at its own wall-clock ceiling on a capture that queues for most of it, at production bounds', async () => {
    // The ceiling is the ONLY bound that can end this: the run is queued for 50 minutes, so its
    // anchored deadline (job start + capture timeout + slack) lands at 130 minutes, well past both
    // the ceiling and the 110-minute job timeout.
    const gh = neverConcludingRun((50 * MS_PER_MINUTE) / POLL_INTERVAL_MS);
    const clock = makeGateClock({ start: 0, step: POLL_INTERVAL_MS });

    const decision = await decide({ gh, clock, bounds: PRODUCTION_BOUNDS });

    assertFailedWith(decision, GATE_CODES.CAPTURE_DID_NOT_CONCLUDE);
    assert.ok(
      clock.now() <= MAX_WAIT_MS,
      `the whole gate must end by its ${MAX_WAIT_MS / MS_PER_MINUTE}-minute ceiling — which tests/ci-workflow-semantics.test.js pins below the job's timeout-minutes — but the clock read ${clock.now() / MS_PER_MINUTE} minute(s)`
    );
    assert.ok(
      decision.polls < MAX_POLLS,
      `the ceiling, not the ${MAX_POLLS}-poll cap, must be what ended this`
    );
  });

  it('(g5) anchors the capture deadline ONCE, so a run observed repeatedly cannot push it forward', async () => {
    // The anchor is recorded at the FIRST non-queued observation.
    const queuedPolls = (10 * MS_PER_MINUTE) / POLL_INTERVAL_MS;
    const deadline = queuedPolls * POLL_INTERVAL_MS + CAPTURE_TIMEOUT_MS + SLACK_MS;
    assert.ok(
      deadline < MAX_WAIT_MS,
      `this fixture only discriminates while the anchored deadline (${deadline}) is inside the ceiling (${MAX_WAIT_MS})`
    );
    const gh = neverConcludingRun(queuedPolls);
    const clock = makeGateClock({ start: 0, step: POLL_INTERVAL_MS });

    const decision = await decide({ gh, clock, bounds: PRODUCTION_BOUNDS });

    assertFailedWith(decision, GATE_CODES.CAPTURE_DID_NOT_CONCLUDE);
    assert.ok(
      clock.now() >= deadline && clock.now() < deadline + POLL_INTERVAL_MS,
      `expected the wait to end at the anchored deadline (${deadline / MS_PER_MINUTE} minutes), but the clock read ${clock.now() / MS_PER_MINUTE} minute(s)`
    );
    assert.ok(
      clock.now() < MAX_WAIT_MS,
      'the anchored deadline, not the wall-clock ceiling, must be what ended this'
    );
  });

  it('(h) passes on a human-pasted attachment even beside a stale managed block', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});
    const body = `${HUMAN_PASTED_BODY}\n${managedScreenshotBlock({ prNumber: PR, caseIds: EXPECTED_CASE_IDS, headSha: PREVIOUS_HEAD })}\n`;

    const decision = await decide({ gh, clock, body });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(gh.calls.length, 0, 'maintainer-supplied evidence needs no producer run');
  });

  it('(i) awaits the newer in-flight run rather than reading the older finished one', async () => {
    const older = workflowRun({
      id: 1,
      createdAt: atClock(0),
      htmlUrl: 'https://github.test/run/older',
    });
    const newer = (status) =>
      workflowRun({
        id: 2,
        status,
        createdAt: atClock(5_000),
        htmlUrl: 'https://github.test/run/newer',
      });
    const published = bodyWithBlock();
    const gh = makeGhFake({
      runs: (state) => [older, newer(state.runListCalls === 0 ? 'in_progress' : 'completed')],
      body: (state) => (state.runListCalls >= 2 ? published : ''),
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.runUrl, 'https://github.test/run/newer');
  });

  it('(i2) ignores a run for the same head SHA that belongs to a different pull request', async () => {
    const gh = makeGhFake({ runs: [workflowRun({ prNumber: 999 })], body: bodyWithBlock() });
    const clock = makeGateClock({ start: 0, step: 10_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_NOT_FOUND);
  });

  it('(i3) prefers the in-flight run even when a later-created run has already finished', async () => {
    // A RE-RUN KEEPS ITS ORIGINAL `created_at`, so "most recently created" is not the same rule as
    // "prefer the unfinished one" — this fixture is the one that tells them apart.
    const inFlight = (status) =>
      workflowRun({
        id: 1,
        status,
        createdAt: atClock(0),
        htmlUrl: 'https://github.test/run/rerun',
      });
    const finished = workflowRun({
      id: 2,
      createdAt: atClock(9_000),
      htmlUrl: 'https://github.test/run/finished',
    });
    const published = bodyWithBlock();
    const gh = makeGhFake({
      runs: (state) => [inFlight(state.runListCalls === 0 ? 'in_progress' : 'completed'), finished],
      body: (state) => (state.runListCalls >= 2 ? published : ''),
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.runUrl, 'https://github.test/run/rerun');
  });

  it('(i4) reports the newer of two equally-classed runs, not the one the list happens to lead with', async () => {
    // THE TIE-BREAK ITSELF, which (i) and (i3) do not reach: both of those put their two runs in
    // DIFFERENT terminality classes, so `pending` narrows to a single candidate and the recency
    // reduce never compares a pair.
    const older = workflowRun({
      id: 1,
      conclusion: 'failure',
      createdAt: atClock(0),
      htmlUrl: 'https://github.test/run/first-attempt',
    });
    const newer = workflowRun({
      id: 2,
      conclusion: 'success',
      createdAt: atClock(5_000),
      htmlUrl: 'https://github.test/run/second-attempt',
    });
    const gh = makeGhFake({ runs: [older, newer], body: bodyWithBlock() });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.runUrl, 'https://github.test/run/second-attempt');
    assert.equal(decision.runConclusion, 'success');
  });

  it('(x1) narrows an unattached run by head branch, and keeps the one that matches', async () => {
    // The API leaves `pull_requests` empty often enough that the head-branch fallback is load-
    // bearing, and every other fixture here carries an attached number — so the fallback was dead
    // code as far as this suite could see, and deleting it outright left the suite green.
    const mine = workflowRun({ id: 1, prNumber: null, htmlUrl: 'https://github.test/run/mine' });
    const theirs = workflowRun({
      id: 2,
      prNumber: null,
      headBranch: 'agent/9999-someone-else',
      createdAt: atClock(9_000),
      htmlUrl: 'https://github.test/run/theirs',
    });
    const gh = makeGhFake({ runs: [mine, theirs], body: bodyWithBlock() });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(
      decision.runUrl,
      'https://github.test/run/mine',
      "the newer run is on another branch; matching it would report another pull request's capture"
    );
  });

  it('(x2) still finds the run when the head repository is unknown, as a deleted fork makes it', async () => {
    // `ci.yml` renders `--head-repository ''` when a contributor deletes their fork while the pull
    // request is open (`head.repo` is then null).
    const gh = makeGhFake({
      runs: [workflowRun({ prNumber: null, headRepository: 'deleted-fork/fabricate' })],
      body: bodyWithBlock(),
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock, headRepository: '' });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.runUrl, 'https://github.test/run/1');
  });

  it('(j) tolerates a queue longer than the capture timeout, because the anchor is job start', async () => {
    // Against a gate-start anchor this is a guaranteed fail, and against a `run_started_at` anchor
    // populated DURING the queued phase it is too — which is what makes it discriminate rather than
    // pass under either reading.
    const runStartedAtMs = 60_000;
    const step = 5 * 60_000;
    const mutantDeadline = runStartedAtMs + CAPTURE_TIMEOUT_MS + SLACK_MS;
    const queuedFor = Math.floor(mutantDeadline / step) + 1;
    assert.ok(
      (queuedFor + 1) * step < MAX_WAIT_MS,
      `this fixture concludes at ${(queuedFor + 1) * step}ms, which is not inside the gate ceiling (${MAX_WAIT_MS}ms), so the ceiling would end it rather than the anchor`
    );
    const gh = makeGhFake({
      runs: (state) => {
        if (state.runListCalls < queuedFor) {
          return [
            workflowRun({
              status: 'queued',
              conclusion: null,
              runStartedAt: atClock(runStartedAtMs),
            }),
          ];
        }
        if (state.runListCalls === queuedFor) {
          return [
            workflowRun({
              status: 'in_progress',
              conclusion: null,
              runStartedAt: atClock(runStartedAtMs),
            }),
          ];
        }
        return [workflowRun({ runStartedAt: atClock(runStartedAtMs) })];
      },
      body: bodyWithBlock(),
    });
    const clock = makeGateClock({ start: 0, step });

    const decision = await decide({ gh, clock, bounds: PRODUCTION_BOUNDS });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.ok(
      queuedFor * step > mutantDeadline,
      `the fixture must spend longer queued (${queuedFor * step}ms) than either mutant deadline (${mutantDeadline}ms), or neither anchor reading is discriminated against`
    );
  });

  it('(k) keeps looking for the producer run through the grace window', async () => {
    const gh = makeGhFake({
      runs: (state) => (state.runListCalls < 3 ? [] : [workflowRun({})]),
      body: bodyWithBlock(),
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.polls, 4, 'three empty polls then the run');
  });

  it('(k2) reports an expected producer that never appeared as such, never as missing evidence', async () => {
    const gh = makeGhFake({ runs: [], body: '' });
    const clock = makeGateClock({ start: 0, step: 4_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_NOT_FOUND);
    assert.notEqual(
      decision.code,
      GATE_CODES.NO_SCREENSHOTS_SECTION,
      'blaming the author for the producer not having appeared is a false red the gate must not raise'
    );
  });

  it('(l) names a failed capture run distinctly from an infrastructure gap', async () => {
    const gh = makeGhFake({
      runs: [workflowRun({ conclusion: 'failure', htmlUrl: 'https://github.test/run/failed' })],
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock });

    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_FAILED);
    assert.match(decision.message, /https:\/\/github\.test\/run\/failed/);
    assert.equal(decision.runUrl, 'https://github.test/run/failed');
  });

  it('(m) blames the stale frames, not the failed run, when the previous head’s block survives', async () => {
    const stale = bodyWithBlock({ headSha: PREVIOUS_HEAD });
    const gh = makeGhFake({ runs: [workflowRun({ conclusion: 'failure' })], body: stale });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const decision = await decide({ gh, clock, body: stale });

    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
  });

  it('(n) takes the fast path when the body already carries this head’s matched block', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({ gh, clock, body: bodyWithBlock() });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.waited, false);
    assert.equal(gh.calls.length, 0, 'the fast path costs zero API calls');
    assert.equal(clock.sleepCalls, 0);
  });

  it('(n2) takes the fast path on a human-pasted image too', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({ gh, clock, body: HUMAN_PASTED_BODY });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.waited, false);
    assert.equal(gh.calls.length, 0);
    assert.equal(clock.sleepCalls, 0);
  });

  it('(o) accepts a proper non-empty subset of the selected views — intersection, not equality', async () => {
    assert.ok(
      EXPECTED_CASE_IDS.length > 1,
      'this case needs a selection with more than one member to be a PROPER subset'
    );
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({
      gh,
      clock,
      body: bodyWithBlock({ caseIds: EXPECTED_CASE_IDS.slice(0, 1) }),
    });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(gh.calls.length, 0);
  });

  it('(r) honours the screenshots-exempt label before anything else', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({ gh, clock, labels: ['screenshots-exempt'] });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(gh.calls.length, 0, 'an exempted PR must not wait out the producer first');
    assert.equal(clock.sleepCalls, 0);
  });

  it('(s) fails closed on an empty required changed-file input, with no API call', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({ gh, clock, changedFiles: [], changedFilesRequired: true });

    assert.equal(decision.exitCode, 1);
    assert.equal(decision.code, null, 'the relocated guard is deliberately code-less');
    assert.equal(decision.reason, GATE_REASONS.CHANGED_FILES_REJECTED);
    assert.equal(gh.calls.length, 0);
    assert.equal(clock.sleepCalls, 0, 'a guard that fails closed must not wait first');

    const optional = await decide({ gh, clock, changedFiles: [], changedFilesRequired: false });
    assert.equal(optional.exitCode, 0, 'only the required flag makes an empty input a failure');
  });

  it('(t) passes an unarmed, non-UI changed set with no API call', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({ gh, clock, changedFiles: ['docs/README.md', 'lang/en.json'] });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(gh.calls.length, 0);
    assert.equal(clock.sleepCalls, 0, 'an unarmed gate must not wait out a producer either');
  });

  it('(u) does not accept an image outside a Screenshots section', async () => {
    const gh = makeGhFake({});
    const clock = makeGateClock({});
    const body =
      'A description with an inline diagram.\n\n![diagram](https://example.test/d.png)\n';

    const decision = await decide({ gh, clock, body, captureEligible: false });

    assertFailedWith(decision, GATE_CODES.NO_SCREENSHOTS_SECTION);
    assert.equal(gh.calls.length, 0);
  });

  it('(v) does not call a published block stale when no head SHA was supplied to judge it against', async () => {
    // THE PRE-CHANGE DEFAULT INVOCATION, exactly: no `awaitCapture` and no `headSha`, which is how
    // `npm run screenshots:ui:check` and every other non-CI caller reach the gate.
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({
      gh,
      clock,
      body: bodyWithBlock({ headSha: PREVIOUS_HEAD }),
      headSha: '',
      awaitCapture: false,
      captureEligible: false,
    });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.equal(decision.code, null);
    assert.match(decision.message, new RegExp(EXPECTED_CASE_IDS[0]));
    assert.equal(gh.calls.length, 0, 'the default path must make no API call at all');
    assert.equal(clock.sleepCalls, 0);
  });

  it('(v2) still reds on the previous head’s frames the moment a head SHA IS available', async () => {
    // The control for (v). The degradation above is scoped to "cannot judge head" and must not have
    // relaxed the staleness rule anywhere a head SHA exists — including on the same default,
    // non-await path (v) exercises, which is where (c) and (m) do not reach.
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({
      gh,
      clock,
      body: bodyWithBlock({ headSha: PREVIOUS_HEAD }),
      awaitCapture: false,
      captureEligible: false,
    });

    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
    assert.ok(decision.message.includes(HEAD), 'the head must be named, not empty');
    assert.equal(gh.calls.length, 0);
  });

  it('(v3) accepts a legacy published key, whose location carries no head SHA to judge', async () => {
    // The third member of the family, and the one the module's own docstring PROMISES: a key with
    // no SHA segment answers `headSha: null`, which the matcher must read as "cannot judge THIS
    // FRAME's head" and fall back to the case-id rule.
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({
      gh,
      clock,
      body: bodyWithBlock({ headSha: null }),
      awaitCapture: false,
      captureEligible: false,
    });

    assert.equal(decision.exitCode, 0, decision.message);
    assert.match(decision.message, new RegExp(EXPECTED_CASE_IDS[0]));
    assert.equal(gh.calls.length, 0);
  });

  it('(w) does not name a managed screenshot block the body does not contain', async () => {
    // `containsImage` in the evaluation bundle accepts an `<img>` with an empty `src`, while
    // `imageUrlsIn` reads no URL out of it — so the gate arrives at the matcher with no missing-
    // evidence explanation AND no frames, having never seen a managed block.
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const decision = await decide({
      gh,
      clock,
      body: '## Screenshots\n\n<img src="">\n',
      awaitCapture: false,
      captureEligible: false,
    });

    assert.equal(decision.exitCode, 1);
    assert.equal(
      decision.reason,
      GATE_REASONS.NO_MANAGED_BLOCK,
      'no managed block exists in this body, so the diagnosis must not describe one'
    );
    assert.equal(gh.calls.length, 0);
  });

  it('(w2) finds the managed block below a stray end delimiter, rather than reading its frames as hand-supplied', async () => {
    // A hand-edited body can carry an end delimiter ABOVE the real block.
    const gh = makeGhFake({});
    const clock = makeGateClock({});
    const stale = managedScreenshotBlock({
      prNumber: PR,
      caseIds: EXPECTED_CASE_IDS,
      headSha: PREVIOUS_HEAD,
    });

    const decision = await decide({
      gh,
      clock,
      body: `Some description.\n\n${BLOCK_END}\n\n${stale}\n`,
      awaitCapture: false,
      captureEligible: false,
    });

    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
    assert.match(decision.message, new RegExp(PREVIOUS_HEAD));
  });

  it('(w3) names the head in its prose, or says it has none, but never renders a hole in the sentence', async () => {
    // `headSha` is optional, so every message that quotes it can render `run for ` with nothing
    // after it — a sentence with a hole in it, which reads as a bug in the gate rather than as a
    // diagnosis of the pull request.
    const gh = makeGhFake({ runs: [], body: '' });
    const clock = makeGateClock({ start: 0, step: 4_000 });

    const decision = await decide({ gh, clock, headSha: '' });

    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_NOT_FOUND);
    assert.equal(decision.reason, GATE_REASONS.RUN_NOT_DISPATCHED);
    assert.ok(decision.message.includes(CAPTURE_WORKFLOW), 'the workflow is named');
    assert.ok(!decision.message.includes('  '), 'never an empty interpolation');
  });

  it('(k3) does not blame the producer for a run list it never managed to read', async () => {
    // A sustained API outage or a rate-limit 403 makes `listCaptureRuns` answer `[]`, which is
    // byte-identical to "the producer never dispatched".
    const gh = makeGhFake({ runs: [], body: '' });
    const runGh = (args) => {
      if (args[0] !== 'api') return gh.runGh(args);
      gh.calls.push([...args]);
      return { status: 1, stdout: '', stderr: 'HTTP 403: API rate limit exceeded' };
    };
    const clock = makeGateClock({ start: 0, step: 4_000 });

    let decision;
    const captured = await captureConsole(async () => {
      decision = await decide({ gh: { runGh, calls: gh.calls }, clock });
    });

    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_NOT_FOUND);
    assert.ok(gh.calls.length > 1, 'the grace window must have been polled more than once');
    assert.equal(
      decision.reason,
      GATE_REASONS.RUN_LIST_UNREADABLE,
      'an unread run list is no evidence about whether the producer dispatched'
    );
    assert.ok(decision.message.includes(String(gh.calls.length)), 'the attempt count is stated');
    assert.ok(captured.warn.length > 0, 'each failed list call is still warned about');
  });

  it('(z1) codes a body it could not read, instead of dying with a bare message', async () => {
    // The body read runs on EVERY awaited run — twice on a cancelled one — so it is the most
    // exercised `gh` call in the module. Unguarded, a rate-limited `gh pr view` throws past the
    // adapter and the required check prints `Failed to read body for pull request <number>: HTTP
    // 403…` with no `::error::<code>` at all.
    const gh = makeGhFake({ runs: [workflowRun({})], body: '' });
    const runGh = (args) => {
      if (args[0] !== 'pr') return gh.runGh(args);
      gh.calls.push([...args]);
      return { status: 1, stdout: '', stderr: 'HTTP 403: API rate limit exceeded' };
    };
    const clock = makeGateClock({ start: 0, step: 1_000 });

    let decision;
    const captured = await captureConsole(async () => {
      decision = await decide({ gh: { runGh, calls: gh.calls }, clock });
    });

    assertFailedWith(decision, GATE_CODES.PULL_REQUEST_READ_FAILED);
    assert.ok(decision.message.includes(`#${PR}`), 'the pull request is named');
    assert.match(decision.message, /HTTP 403/);
    assert.notEqual(
      decision.code,
      GATE_CODES.CAPTURE_PUBLISHED_NOTHING,
      'an unread body is no evidence that the producer published nothing'
    );
    assert.ok(captured.warn.length > 0, 'the failed read is warned about, as the list call is');
  });
});

describe('decideScreenshotGate on a producer result its own workflow reports', () => {
  const RUN_URL = 'https://github.test/runs/7';

  /** A decision where the caller reports the concluded producer instead of awaiting it. */
  async function decideReported({ body = '', headOid = HEAD, ...overrides }) {
    const gh = makeGhFake({ headOid });
    const clock = makeGateClock({});
    const decision = await decide({
      gh,
      clock,
      body,
      awaitCapture: false,
      captureSelected: true,
      runUrl: RUN_URL,
      ...overrides,
    });
    assert.ok(
      gh.calls.every((args) => args[0] !== 'api'),
      'a reported result needs no run list'
    );
    assert.equal(clock.sleepCalls, 0, 'a reported result is never waited on');
    return { decision, gh };
  }

  it('names a failed producer as a failed run, and reports this run', async () => {
    const { decision } = await decideReported({ captureResult: 'failure' });
    assertFailedWith(decision, GATE_CODES.CAPTURE_RUN_FAILED);
    assert.equal(decision.runUrl, RUN_URL);
    assert.equal(decision.runConclusion, 'failure');
  });

  it('fails a cancelled producer whose head has not moved, and excuses one a newer head superseded', async () => {
    const unmoved = await decideReported({ captureResult: 'cancelled' });
    assertFailedWith(unmoved.decision, GATE_CODES.CAPTURE_CANCELLED);
    assert.ok(unmoved.gh.calls.some((args) => args.includes('headRefOid')));

    const moved = await decideReported({ captureResult: 'cancelled', headOid: NEXT_HEAD });
    assert.equal(moved.decision.exitCode, 0, moved.decision.message);
    assert.equal(moved.decision.code, GATE_CODES.SUPERSEDED);
  });

  it('reports a skipped or successful producer that published nothing as such', async () => {
    for (const captureResult of ['skipped', 'success']) {
      const { decision, gh } = await decideReported({ captureResult });
      assertFailedWith(decision, GATE_CODES.CAPTURE_PUBLISHED_NOTHING);
      assert.ok(
        gh.calls.every((args) => !args.includes('headRefOid')),
        captureResult
      );
    }
  });

  it('passes a body that carries evidence for this head, whatever the producer did', async () => {
    for (const body of [bodyWithBlock(), HUMAN_PASTED_BODY]) {
      for (const captureResult of ['success', 'failure', 'cancelled', 'skipped']) {
        const { decision } = await decideReported({ body, captureResult });
        assert.equal(decision.exitCode, 0, `${captureResult}: ${decision.message}`);
        assert.equal(decision.code, null, captureResult);
      }
    }
  });

  it('lets the body name stale or unrelated frames ahead of the producer result', async () => {
    const stale = await decideReported({
      body: bodyWithBlock({ headSha: PREVIOUS_HEAD }),
      captureResult: 'failure',
    });
    assertFailedWith(stale.decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
    const wrong = await decideReported({
      body: bodyWithBlock({ caseIds: ['player-gathering-environments'] }),
      captureResult: 'success',
    });
    assertFailedWith(wrong.decision, GATE_CODES.NO_FRAMES_FOR_CHANGED_VIEWS);
  });

  it('decides a fork, an empty selection and an absent result on the body alone', async () => {
    for (const overrides of [
      { captureEligible: false, captureResult: 'failure' },
      { captureEligible: false, captureResult: 'skipped' },
      { captureSelected: false, captureResult: 'skipped' },
      { captureSelected: false, captureResult: 'success' },
      { captureResult: '' },
    ]) {
      const { decision } = await decideReported(overrides);
      assertFailedWith(decision, GATE_CODES.NO_SCREENSHOTS_SECTION);
    }
  });

  it('blames a selection that failed or was cancelled on the producer, not on the body', async () => {
    const failed = await decideReported({ captureSelected: false, captureResult: 'failure' });
    assertFailedWith(failed.decision, GATE_CODES.CAPTURE_RUN_FAILED);
    const cancelled = await decideReported({ captureSelected: false, captureResult: 'cancelled' });
    assertFailedWith(cancelled.decision, GATE_CODES.CAPTURE_CANCELLED);
  });

  it('honours the exempt label and an unarmed change before the producer result', async () => {
    const exempt = await decideReported({
      captureResult: 'failure',
      labels: ['screenshots-exempt'],
    });
    assert.equal(exempt.decision.exitCode, 0, exempt.decision.message);
    const unarmed = await decideReported({ captureResult: 'failure', changedFiles: ['README.md'] });
    assert.equal(unarmed.decision.exitCode, 0, unarmed.decision.message);
  });
});

describe('the check command adapter', () => {
  /** The flags the CI step passes for a same-repository pull request, minus the case's own. */
  const AWAIT_FLAGS = Object.freeze([
    '--repo',
    REPO,
    '--head-sha',
    HEAD,
    '--head-branch',
    HEAD_BRANCH,
    '--head-repository',
    REPO,
    '--await-capture',
    '--capture-eligible',
    'true',
    '--capture-workflow',
    CAPTURE_WORKFLOW,
  ]);

  /**
   * The CLI's file inputs, removed when the case ends.
   *
   * @param {object} t The running test, whose `after` hook owns the cleanup.
   * @param {object} [inputs] Overrides for the written files.
   * @returns {Record<string, string>} Their absolute paths.
   */
  function cliInputs(t, inputs = {}) {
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
  async function runCheck(argv, { gh, clock }) {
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
  function runsQueries(gh) {
    return gh.calls.filter((args) => args[0] === 'api').map((args) => args[1]);
  }

  /**
   * Assert the adapter annotated its verdict with one gate code, rather than printing prose or
   * nothing at all — the annotation being what puts the diagnosis on the pull request.
   *
   * @param {object} captured The captured console output.
   * @param {string} code The expected gate code.
   * @param {string} [names] Text the diagnostic must also carry.
   */
  function assertAnnotated(captured, code, names = '') {
    assert.ok(
      captured.error.some((line) => line.startsWith(`::error::${code}: `) && line.includes(names)),
      `expected a ::error::${code} line${names ? ` naming ${names}` : ''}, got ${JSON.stringify(captured.error)}`
    );
  }

  it('(p) forwards the head SHA, the repo, the workflow, the await flag and the module’s own bounds, and applies the exit code', async (t) => {
    const paths = cliInputs(t);
    const gh = makeGhFake({
      runs: [workflowRun({ status: 'in_progress', conclusion: null })],
      body: '',
    });
    // Frozen, so the iteration cap is what ends the wait — which is how this case observes the
    // module's exported `MAX_POLLS` through the adapter rather than restating a bound.
    const clock = makeGateClock({ start: 0, step: 0 });

    const { exitCode, captured } = await runCheck(
      gateCheckArgv(paths, {
        prNumber: PR,
        extra: [...AWAIT_FLAGS, '--capture-timeout-minutes', '40'],
      }),
      { gh, clock }
    );

    assert.equal(exitCode, 1, 'the adapter must apply the returned exit code');
    assertAnnotated(captured, GATE_CODES.CAPTURE_DID_NOT_CONCLUDE);

    // --await-capture reached the call: without it this decides on the body alone and never polls.
    const queries = runsQueries(gh);
    assert.ok(queries.length > 0, '--await-capture must be forwarded into the call');
    assert.ok(clock.sleepCalls > 0, 'waited === true when --await-capture is passed');

    // repo and --capture-workflow reached the call too.
    assert.ok(
      queries.every((query) =>
        query.startsWith(`repos/${REPO}/actions/workflows/${CAPTURE_WORKFLOW}/runs`)
      ),
      `expected every runs query under repos/${REPO}/actions/workflows/${CAPTURE_WORKFLOW}, got ${JSON.stringify([...new Set(queries)])}`
    );

    // --head-sha reached the call as the HEAD sha, not some other revision.
    assert.ok(
      queries.every((query) => query.includes(`head_sha=${HEAD}`)),
      `expected every runs query to carry head_sha=${HEAD}, got ${JSON.stringify([...new Set(queries)])}`
    );

    // The bounds the module observed are the module's exported defaults, not adapter literals.
    assert.equal(queries.length, MAX_POLLS);
    assert.ok(
      clock.sleeps.every((ms) => ms === POLL_INTERVAL_MS),
      `expected every sleep to be POLL_INTERVAL_MS (${POLL_INTERVAL_MS}), got ${JSON.stringify([...new Set(clock.sleeps)])}`
    );
  });

  it('(p2) forwards --capture-timeout-minutes as the producer deadline, not merely validating it', async (t) => {
    // The flag was VALIDATED by a test and its value pinned by nothing: an adapter that parsed it
    // and then passed `undefined` left the whole suite green.
    const paths = cliInputs(t);
    const gh = makeGhFake({
      runs: [workflowRun({ status: 'in_progress', conclusion: null })],
      body: '',
    });
    // Advancing, so the DEADLINE ends this wait rather than the iteration cap — the deadline being
    // the only thing the forwarded value can be observed through.
    const clock = makeGateClock({ start: 0, step: POLL_INTERVAL_MS });

    const { exitCode, captured } = await runCheck(
      gateCheckArgv(paths, {
        prNumber: PR,
        extra: [...AWAIT_FLAGS, '--capture-timeout-minutes', '1'],
      }),
      { gh, clock }
    );

    assert.equal(exitCode, 1);
    assertAnnotated(captured, GATE_CODES.CAPTURE_DID_NOT_CONCLUDE);

    // One minute plus the module's own slack, observed on the injected clock: the wait ended at the
    // first poll at or after that deadline, so it lands inside one poll interval of it.
    const deadline = MS_PER_MINUTE + SLACK_MS;
    assert.ok(
      clock.now() >= deadline && clock.now() < deadline + POLL_INTERVAL_MS,
      `expected the wait to end at the 1-minute deadline (${deadline}ms + slack), but the clock read ${clock.now()}ms`
    );
    assert.ok(
      clock.now() < CAPTURE_TIMEOUT_MS,
      `a discarded --capture-timeout-minutes falls back to the module's ${CAPTURE_TIMEOUT_MS}ms default, which this clock reading (${clock.now()}ms) must be nowhere near`
    );
  });

  it('(p3) forwards --head-branch and --head-repository, so another PR’s run is not adopted', async (t) => {
    // Both are pure run-selection inputs, invisible in the runs query, and each degrades to "narrow
    // on nothing" when empty — so forwarding either as `''` is silent.
    const paths = cliInputs(t);
    const gh = makeGhFake({
      runs: [
        workflowRun({ id: 1, prNumber: null, headBranch: 'agent/9999-someone-else' }),
        workflowRun({ id: 2, prNumber: null, headRepository: 'someone-else/fabricate' }),
      ],
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: MS_PER_MINUTE });

    const { exitCode, captured } = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: [...AWAIT_FLAGS] }),
      { gh, clock }
    );

    assert.equal(exitCode, 1);
    assertAnnotated(captured, GATE_CODES.CAPTURE_RUN_NOT_FOUND);
    assert.ok(runsQueries(gh).length > 1, 'the grace window must have been polled more than once');
  });

  it('(p4) forwards --patches-file, so the narrowed case selection actually narrows', async (t) => {
    // `--patches-file` is the only input that changes WHICH frames count as evidence, and an
    // adapter that read the file and passed `undefined` was invisible: every other case here
    // changes files whose selection is patch-independent.
    const patches = { [REGISTRY_PATH]: registryPatchAddingLine(fallbackCaseIdLine()) };
    // The registry ships BESIDE a render file, because the registry alone does not arm this gate —
    // and that is the realistic shape anyway: a case is added in the same push as the view it draws.
    const changedFiles = [...CHANGED_FILES, REGISTRY_PATH];
    const publishedCaseId = 'player-gathering-environments';
    // The fixture's own preconditions, stated rather than assumed: a patch that stopped narrowing
    // would make the assertions below pass for the wrong reason.
    const narrowed = mapChangedFilesToCases(changedFiles, { patches }).map(
      (viewCase) => viewCase.id
    );
    assert.ok(
      narrowed.includes(FALLBACK_CASE_ID) && !narrowed.includes(publishedCaseId),
      `the patch must narrow the registry onto ${FALLBACK_CASE_ID} and off ${publishedCaseId}, but selected ${JSON.stringify(narrowed)}`
    );
    assert.ok(
      mapChangedFilesToCases(changedFiles)
        .map((viewCase) => viewCase.id)
        .includes(publishedCaseId),
      'and the same change with no patch must select it, or this case cannot see the difference'
    );

    const paths = cliInputs(t, {
      changedFiles,
      body: bodyWithBlock({ caseIds: [publishedCaseId] }),
      patches,
    });
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const { exitCode, captured } = await runCheck(
      gateCheckArgv(paths, {
        prNumber: PR,
        extra: ['--repo', REPO, '--head-sha', HEAD, '--patches-file', paths.patchesFile],
      }),
      { gh, clock }
    );

    assert.equal(exitCode, 1, 'a frame for a case the patch does not touch is not evidence for it');
    assertAnnotated(captured, GATE_CODES.NO_FRAMES_FOR_CHANGED_VIEWS, FALLBACK_CASE_ID);
    assert.equal(gh.calls.length, 0, 'this decision needs no producer run');
  });

  it('(p5) reaches a coded verdict on an EMPTY --head-repository, and the exempt label still clears it', async (t) => {
    // `ci.yml` passes `--head-repository "$PR_HEAD_REPO"`, and that variable renders EMPTY when a
    // contributor deletes their fork while the pull request is open (`head.repo` is then null).
    const paths = cliInputs(t, { body: 'No evidence here.' });
    const emptyHeadRepository = ['--repo', REPO, '--head-sha', HEAD, '--head-repository', ''];
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const failing = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: emptyHeadRepository }),
      { gh, clock }
    );

    assert.equal(failing.exitCode, 1);
    assert.ok(
      failing.captured.error.every((line) => line.startsWith('::error::')),
      `a verdict is annotated, never bare; got ${JSON.stringify(failing.captured.error)}`
    );
    assertAnnotated(failing.captured, GATE_CODES.NO_SCREENSHOTS_SECTION);

    const exempt = cliInputs(t, { body: 'No evidence here.', labels: ['screenshots-exempt'] });
    const exempted = await runCheck(
      gateCheckArgv(exempt, { prNumber: PR, extra: emptyHeadRepository }),
      { gh, clock }
    );

    assert.equal(exempted.exitCode, 0, exempted.captured.error.join('\n'));
    assert.ok(
      exempted.captured.log.some((line) => line.includes('screenshots-exempt')),
      'the maintainer label must still be readable on this path'
    );
  });

  it('(p6) fails closed on an EMPTY changed-file input, the condition that guard exists for', async (t) => {
    // `--changed-files` is the sixth adapter-forwarded input, and the only one whose failure
    // direction is a silent pass on EVERY pull request: `changedFilesRequired: false` makes the
    // relocated step-2 guard return nothing, an empty file list then arms nothing, and the gate
    // reports "No UI files changed - screenshot check skipped." for a pull request whose changed-file
    // set it simply failed to fetch — which is exactly what an empty `gh api …/files` result looks
    // like. Case (s) pins the guard at module level; nothing pinned that the adapter ASKS for it.
    const paths = cliInputs(t, { changedFiles: [] });
    const gh = makeGhFake({ runs: [workflowRun({})], body: bodyWithBlock() });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const { exitCode, captured } = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: [...AWAIT_FLAGS] }),
      { gh, clock }
    );

    assert.equal(exitCode, 1);
    // Deliberately code-less: the relocated guard is reported as an error annotation.
    assert.ok(
      captured.error.some((line) => line.startsWith('::error::')),
      `expected an error annotation, got ${JSON.stringify(captured.error)}`
    );
    assert.equal(gh.calls.length, 0, 'a guard that fails closed must not wait out the producer');
    assert.equal(clock.sleepCalls, 0);
  });

  it('(p7) reads an EMPTY --capture-workflow and --capture-timeout-minutes as absent, so the module’s defaults apply', async (t) => {
    // Both branches became REACHABLE when an empty flag value stopped being parsed as a missing one
    // (case (p5)), and neither was tested.
    const paths = cliInputs(t);
    const gh = makeGhFake({
      runs: [workflowRun({ status: 'in_progress', conclusion: null })],
      body: '',
    });
    const clock = makeGateClock({ start: 0, step: POLL_INTERVAL_MS });

    const { exitCode, captured } = await runCheck(
      gateCheckArgv(paths, {
        prNumber: PR,
        extra: [
          '--repo',
          REPO,
          '--head-sha',
          HEAD,
          '--await-capture',
          '--capture-eligible',
          'true',
          '--capture-workflow',
          '',
          '--capture-timeout-minutes',
          '',
        ],
      }),
      { gh, clock }
    );

    assert.equal(exitCode, 1);
    assertAnnotated(captured, GATE_CODES.CAPTURE_DID_NOT_CONCLUDE);
    assert.ok(
      runsQueries(gh).every((query) =>
        query.startsWith(`repos/${REPO}/actions/workflows/${CAPTURE_WORKFLOW}/runs`)
      ),
      `an empty --capture-workflow must fall back to the module's own default, got ${JSON.stringify([...new Set(runsQueries(gh))])}`
    );
    const deadline = CAPTURE_TIMEOUT_MS + SLACK_MS;
    assert.ok(
      clock.now() >= deadline && clock.now() < deadline + POLL_INTERVAL_MS,
      `an empty --capture-timeout-minutes must fall back to the module's ${CAPTURE_TIMEOUT_MS}ms default, but the wait ended at ${clock.now()}ms`
    );
  });

  it('(p8) reads an EMPTY --capture-eligible as NOT eligible, so no such invocation enters the wait loop', async (t) => {
    const paths = cliInputs(t, { body: 'No evidence here.' });
    // A body the producer's run would satisfy, so entering the wait loop is observable as a PASS as
    // well as as an API call — the mutation's real-world shape, not just an extra request.
    const gh = makeGhFake({ runs: [workflowRun({})], body: bodyWithBlock() });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const { exitCode, captured } = await runCheck(
      gateCheckArgv(paths, {
        prNumber: PR,
        extra: ['--repo', REPO, '--head-sha', HEAD, '--await-capture', '--capture-eligible', ''],
      }),
      { gh, clock }
    );

    assert.equal(exitCode, 1);
    assertAnnotated(captured, GATE_CODES.NO_SCREENSHOTS_SECTION);
    assert.equal(gh.calls.length, 0, "an empty flag is not the literal 'true'");
    assert.equal(clock.sleepCalls, 0);
  });

  it('(p9) still refuses a genuinely missing flag value, in both of the shapes that produce one', async (t) => {
    // The other half of (p5). An empty value is a VALUE, but a flag at the end of the vector and a
    // flag followed by another flag still carry none — and a parser that accepted those would read
    // `--head-sha --await-capture` as a head SHA of `--await-capture` while silently consuming the
    // flag behind it. `grep "Missing value for" tests/` returned nothing repo-wide before this case.
    const paths = cliInputs(t);
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    await assert.rejects(
      () =>
        runCheck(gateCheckArgv(paths, { prNumber: PR, extra: ['--repo', REPO, '--head-sha'] }), {
          gh,
          clock,
        }),
      { code: 'MISSING_FLAG_VALUE', message: /--head-sha/ },
      'a flag at the END of the argument vector carries no value at all'
    );
    await assert.rejects(
      () =>
        runCheck(gateCheckArgv(paths, { prNumber: PR, extra: ['--head-sha', '--await-capture'] }), {
          gh,
          clock,
        }),
      { code: 'MISSING_FLAG_VALUE', message: /--head-sha/ },
      'a following flag is an omitted value, not the string "--await-capture"'
    );
    assert.equal(gh.calls.length, 0);
  });

  it('(p10) reads an EMPTY --head-sha as “cannot judge head”, and reds the same body once one is supplied', async (t) => {
    // The two fixes interact here: `--head-sha ''` parses as a value, and
    // `framesForThisHead` reads an empty head as "cannot judge", so the staleness rule switches
    // itself off and a body carrying the PREVIOUS head's block passes.
    const paths = cliInputs(t, { body: bodyWithBlock({ headSha: PREVIOUS_HEAD }) });
    const gh = makeGhFake({});
    const clock = makeGateClock({});

    const degraded = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: ['--repo', REPO, '--head-sha', ''] }),
      { gh, clock }
    );
    assert.equal(degraded.exitCode, 0, degraded.captured.error.join('\n'));

    const judged = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: ['--repo', REPO, '--head-sha', HEAD] }),
      { gh, clock }
    );
    assert.equal(judged.exitCode, 1);
    assertAnnotated(judged.captured, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD, PREVIOUS_HEAD);
    assert.equal(gh.calls.length, 0, 'neither decision needs a producer run');
  });

  it('(q) parses --capture-eligible as a literal string, so a fork never enters the wait loop', async (t) => {
    const paths = cliInputs(t);
    const gh = makeGhFake({ runs: [workflowRun({})], body: bodyWithBlock() });
    const clock = makeGateClock({ start: 0, step: 1_000 });

    const { exitCode } = await runCheck(
      gateCheckArgv(paths, {
        prNumber: PR,
        extra: [
          '--repo',
          REPO,
          '--head-sha',
          HEAD,
          '--await-capture',
          '--capture-eligible',
          'false',
        ],
      }),
      { gh, clock }
    );

    assert.equal(exitCode, 1);
    assert.equal(
      gh.calls.length,
      0,
      "Boolean('false') is true — a coerced flag would put every fork into the wait loop"
    );
    assert.equal(clock.sleepCalls, 0);
  });

  /** The flags the producer workflow's own gate passes, given what its producer reported. */
  const reportedFlags = (result, selected = 'true') => [
    '--repo',
    REPO,
    '--head-sha',
    HEAD,
    '--capture-eligible',
    'true',
    '--capture-result',
    result,
    '--capture-selected',
    selected,
    '--capture-workflow',
    CAPTURE_WORKFLOW,
    '--run-url',
    'https://github.test/runs/7',
  ];

  it('(p11) forwards --capture-result, --capture-selected and --run-url, and decides without a wait', async (t) => {
    const paths = cliInputs(t);
    const gh = makeGhFake({ headOid: HEAD });
    const clock = makeGateClock({});

    const failed = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: reportedFlags('failure') }),
      {
        gh,
        clock,
      }
    );
    assert.equal(failed.exitCode, 1);
    assertAnnotated(failed.captured, GATE_CODES.CAPTURE_RUN_FAILED, 'https://github.test/runs/7');

    const unselected = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: reportedFlags('success', 'false') }),
      { gh, clock }
    );
    assertAnnotated(unselected.captured, GATE_CODES.NO_SCREENSHOTS_SECTION);

    const absent = await runCheck(
      gateCheckArgv(paths, { prNumber: PR, extra: reportedFlags('') }),
      {
        gh,
        clock,
      }
    );
    assertAnnotated(absent.captured, GATE_CODES.NO_SCREENSHOTS_SECTION);
    assert.equal(runsQueries(gh).length, 0, 'a reported result never lists the producer runs');
    assert.equal(clock.sleepCalls, 0);
  });

  it('(p12) refuses a --capture-result or --capture-selected it cannot read', async (t) => {
    const paths = cliInputs(t);
    const gh = makeGhFake({});
    const clock = makeGateClock({});
    for (const [extra, code] of [
      [reportedFlags('neutral'), COLLECT_ERROR_CODES.CAPTURE_RESULT_INVALID],
      [reportedFlags('failure', 'yes'), COLLECT_ERROR_CODES.CAPTURE_SELECTED_INVALID],
    ]) {
      await assert.rejects(
        () => runCheck(gateCheckArgv(paths, { prNumber: PR, extra }), { gh, clock }),
        {
          code,
        }
      );
    }
    assert.equal(gh.calls.length, 0);
  });
});

test('the published key discriminator anchors on the PR number, not on a hex-looking segment', () => {
  assert.deepEqual(
    classifyPublishedFrameUrl(
      'https://cdn.test/pr-screenshots/1133/deadbeef/manager-tools.png',
      1133
    ),
    { caseId: 'manager-tools', headSha: 'deadbeef' }
  );
  assert.deepEqual(
    classifyPublishedFrameUrl('https://cdn.test/pr-screenshots/1133/manager-tools.png', 1133),
    { caseId: 'manager-tools', headSha: null },
    'a legacy key carries no head segment and must degrade to the case-id rule, not hard-fail'
  );
  assert.equal(
    classifyPublishedFrameUrl('https://github.test/user-attachments/assets/9f3a', 1133),
    null,
    'a drag-and-dropped attachment carries no identity at all'
  );
  assert.equal(
    classifyPublishedFrameUrl('https://cdn.test/pr-screenshots/999/abc/manager-tools.png', 1133),
    null,
    "another pull request's frame is not this one's"
  );
});

/**
 * The image URLs a body's Screenshots section carries, for the two tests below.
 *
 * @param {string} markup The section's markup.
 * @returns {string[]} The URLs.
 */
function screenshotSectionUrls(markup) {
  return parseScreenshotEvidenceImages(`## Screenshots\n\n${markup}\n`).outsideBlock;
}

test('the image parser reads a URL out of each markup form, and none out of the empty ones', () => {
  // The single-regex forms these rules were extracted from were AMBIGUOUS and backtracked
  // super-linearly (SonarCloud S5852), so the narrowing moved into plain code — where it is
  // testable, and where it was untested: no fixture in either suite carried an `<img>` tag, a
  // titled Markdown target or an empty target, so four mutations of that code survived the suite.
  assert.deepEqual(screenshotSectionUrls('<img alt="a shot" src="https://cdn.test/one.png">'), [
    'https://cdn.test/one.png',
  ]);
  assert.deepEqual(
    screenshotSectionUrls('<img src=one.png src="two.png">'),
    ['two.png'],
    'the RIGHTMOST src wins, as the greedy single-regex form it replaced did'
  );
  assert.deepEqual(
    screenshotSectionUrls('![a shot](https://cdn.test/three.png "A title")'),
    ['https://cdn.test/three.png'],
    "CommonMark's optional title is not part of the destination"
  );
  assert.deepEqual(
    screenshotSectionUrls('![a]()\n\n<img src="">\n\n![b](   )'),
    [],
    'markup with no destination is markup without an image; counting it would satisfy the gate on nothing'
  );
});

/**
 * The markup forms the two hand-maintained "what counts as an image" implementations are most
 * likely to disagree about: both syntaxes, both quoting styles, an unquoted value, a repeated
 * attribute, a tag broken over lines, and every empty-destination shape.
 */
const IMAGE_MARKUP_SAMPLES = Object.freeze([
  '![a shot](https://cdn.test/a.png)',
  '![a shot](https://cdn.test/a.png "A title")',
  '![](https://cdn.test/a.png)',
  'Some prose ![a shot](https://cdn.test/a.png) around it.',
  '![a shot](<https://cdn.test/a.png>)',
  '<img src="https://cdn.test/a.png">',
  "<IMG SRC='https://cdn.test/a.png'>",
  '<img alt="a shot" src=https://cdn.test/a.png>',
  '<img src="a.png" src="b.png">',
  '<img\n  alt="a shot"\n  src="https://cdn.test/a.png"\n>',
  '![a]()',
  '![a](   )',
  '<img src="">',
  '<img alt="no source at all">',
]);

test('the image parser never claims a URL the evidence predicate would not call evidence', () => {
  // `containsImage`/`hasScreenshotEvidence` in `scripts/ui-pr-screenshot-evidence.mjs` and
  // `imageUrlsIn`/`screenshotSections` here are two hand-maintained mirrors of one rule, and the
  // ESM cycle described in this module's header is why they cannot be one.
  let withUrls = 0;
  for (const markup of IMAGE_MARKUP_SAMPLES) {
    const body = `## Screenshots\n\n${markup}\n`;
    if (parseScreenshotEvidenceImages(body).outsideBlock.length === 0) continue;
    withUrls += 1;
    assert.ok(
      hasScreenshotEvidence(body),
      `the parser reads an image URL out of markup the evidence predicate rejects: ${JSON.stringify(markup)}`
    );
  }
  // NON-VACUITY. A parser that read nothing at all would satisfy the loop above for free.
  assert.ok(
    withUrls >= 10,
    `only ${withUrls} sample(s) produced a URL, so this check is near-vacuous`
  );

  // The OTHER direction is a KNOWN, one-way gap rather than an oversight: the predicate accepts an
  // empty `src` and an empty target as images while the parser reads no URL out of either.
  const emptySource = '## Screenshots\n\n<img src="">\n';
  assert.equal(hasScreenshotEvidence(emptySource), true);
  assert.deepEqual(parseScreenshotEvidenceImages(emptySource).outsideBlock, []);
});

/**
 * The producer and this gate arm on two hand-maintained mirrors of one predicate — `hasUiChanges`
 * in `scripts/lib/viewLabCases.js` for `capture`, and `hasUiChanges` in
 * `scripts/ui-pr-screenshot-evidence.mjs` for `check-screenshots` — despite a workflow comment
 * asserting they are "exactly the same predicate".
 */

/** Regex metacharacters this reducer does not handle; a source still carrying one is skipped. */
const UNREDUCED_METACHARACTER = /[\\[\]()|*+?{}^$]/;

/**
 * A concrete repository path a `matches` / `sourceMatches` pattern would select, or null when the
 * pattern cannot be reduced to one literally.
 *
 * @param {RegExp} pattern The trigger pattern.
 * @returns {string|null} A path, or null.
 */
function samplePathFor(pattern) {
  let source = pattern.source;
  if (!source.startsWith('^')) return null;
  source = source.slice(1);
  const anchoredEnd = source.endsWith('$');
  if (anchoredEnd) source = source.slice(0, -1);
  source = source.replace(/\(\?![^)]*\)/g, '');
  source = source.replace(/\(\?:([^)|]*)(?:\|[^)]*)*\)/g, '$1');
  source = source.replace(/\.[+*]/g, 'Sample');
  source = source.replace(/\\([./])/g, '$1');
  if (UNREDUCED_METACHARACTER.test(source)) return null;
  if (!anchoredEnd) source += 'Sample.svelte';
  return source;
}

test('the gate and the producer arm on the same predicate, and an armed gate selects frames', () => {
  const derived = [
    ...VIEW_RECIPES.flatMap((recipe) => recipe.matches),
    ...VIEW_LAB_CASES.flatMap((viewCase) => viewCase.sourceMatches),
  ]
    .map(samplePathFor)
    .filter(Boolean);

  // NON-VACUITY. A reducer that silently stopped reducing anything would leave this test asserting
  // over the boundary cases alone and reporting success — the exact failure mode a drift detector
  // must not have.
  assert.ok(
    derived.length >= 50,
    `derived only ${derived.length} sample paths from the two registries, so this drift detector is close to vacuous`
  );

  const boundary = [
    'lang/en.json',
    'lang/de.json',
    'tests/view-lab/cascade.css',
    'tests/view-lab/world/labContent.js',
    'tests/view-lab/primitives/page.css',
    'tests/view-lab/primitives/fixtures/StepperFormatted.svelte',
    'tests/view-lab/primitives/catalogue/controls.json',
    'src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte',
    'styles/fabricate.css',
    'src/ui/model/componentBrowserModel.js',
    'src/utils/bulkSelectionModel.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'scripts/lib/viewLabCases.js',
    REGISTRY_PATH,
    'docs/README.md',
    'main.js',
  ];

  for (const path of [...new Set([...derived, ...boundary])]) {
    assert.equal(
      hasUiChanges([path]),
      labHasUiChanges([path]),
      `the gate and the producer disagree about whether "${path}" needs screenshot evidence`
    );
    if (!hasUiChanges([path])) continue;
    assert.ok(
      mapChangedFilesToCases([path]).length > 0,
      `"${path}" arms the gate but selects no publishable View Lab case, so the gate would wait for frames the producer will never render`
    );
  }

  // The MIXED case the two predicates exist to get right: a localization file alone is not
  // evidence-worthy, but shipped beside a render file it is.
  assert.equal(hasUiChanges(['lang/en.json']), false);
  assert.equal(labHasUiChanges(['lang/en.json']), false);
  const mixed = ['lang/en.json', 'src/ui/svelte/apps/manager/ToolsBrowserView.svelte'];
  assert.equal(hasUiChanges(mixed), true);
  assert.equal(labHasUiChanges(mixed), true);
  assert.ok(mapChangedFilesToCases(mixed).length > 0);

  // The catalogue arms the gate as any `src/ui/` path does, so its anchor must admit the `.json`.
  assert.ok(
    mapChangedFilesToCases(['src/ui/svelte/util/foundryIconCatalogue.json']).some(
      (viewCase) => viewCase.id === 'manager-system-edit-lists'
    ),
    'the committed icon catalogue must select the case whose frame renders the icon picker'
  );
});

describe('design-library frames are not application evidence', () => {
  const CDN = 'https://cdn.example.test/pr-screenshots';
  const LIBRARY_FRAME = '3-0-stepper.png';
  // Both published key shapes: revision-addressed, and the legacy one with no head segment.
  const LIBRARY_URLS = Object.freeze({
    revisioned: `${CDN}/${PR}/${HEAD}/library/${LIBRARY_FRAME}`,
    legacy: `${CDN}/${PR}/library/${LIBRARY_FRAME}`,
  });

  /** A managed block carrying the given app case ids, then a Library section of library URLs. */
  function blockWithLibrary({ caseIds = [], libraryUrls }) {
    const apps = caseIds.map((id) => `![pr-${PR} ${id}](${CDN}/${PR}/${HEAD}/${id}.png)`);
    const library = libraryUrls.map((url) => `![pr-${PR} Library · Stepper](${url})`);
    const inner = [...apps, '### Library', ...library].join('\n\n');
    return `Some description.\n\n${BLOCK_START}\n## Screenshots\n\n${inner}\n${BLOCK_END}\n`;
  }

  for (const [shape, url] of Object.entries(LIBRARY_URLS)) {
    it(`classifies a ${shape} library key as no published frame at all`, () => {
      assert.equal(classifyPublishedFrameUrl(url, PR), null);
    });

    it(`answers none, never stale, for a ${shape} library-only block on an armed gate`, async () => {
      const body = blockWithLibrary({ libraryUrls: [url] });
      const decision = await decide({
        gh: makeGhFake({}),
        clock: makeGateClock({}),
        body,
        awaitCapture: false,
        captureEligible: false,
      });
      assertFailedWith(decision, GATE_CODES.NO_SCREENSHOTS_SECTION);
      assert.deepEqual(
        parseScreenshotEvidenceImages(body, { prNumber: PR }).inBlock.map((frame) => frame.caseId),
        [null]
      );
    });

    it(`reports a concluded ${shape} library-only run as having published nothing`, async () => {
      const body = blockWithLibrary({ libraryUrls: [url] });
      const gh = makeGhFake({ runs: [workflowRun({})], body });
      const decision = await decide({ gh, clock: makeGateClock({ start: 0, step: 1000 }) });
      assertFailedWith(decision, GATE_CODES.CAPTURE_PUBLISHED_NOTHING);
    });

    it(`matches a mixed block on its app frames only, beside a ${shape} library frame`, async () => {
      const body = blockWithLibrary({ caseIds: EXPECTED_CASE_IDS, libraryUrls: [url] });
      const parsed = parseScreenshotEvidenceImages(body, { prNumber: PR });
      assert.deepEqual(
        parsed.inBlock.map((frame) => frame.caseId),
        [...EXPECTED_CASE_IDS, null]
      );
      assert.deepEqual(parsed.outsideBlock, [], 'library frames sit inside the managed block');

      const decision = await decide({
        gh: makeGhFake({}),
        clock: makeGateClock({}),
        body,
        headSha: '',
        awaitCapture: false,
        captureEligible: false,
      });
      assert.equal(decision.exitCode, 0, decision.message);
      assert.doesNotMatch(decision.message, /3-0-stepper/);
    });
  }
});

test('CONTRIBUTING lists every failing gate code, and only those', () => {
  const lead = 'A failing check names which problem it is';
  const lines = readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith(lead));
  assert.equal(lines.length, 1, `CONTRIBUTING.md must state "${lead}" on exactly one line`);
  // A code is a bare lowercase token, so the `::error::<code>` prefix on the same line is not one.
  const listed = [...lines[0].matchAll(/`([a-z][a-z-]*)`/g)].map(([, code]) => code);
  const failing = Object.values(GATE_CODES).filter((code) => code !== GATE_CODES.SUPERSEDED);
  assert.deepEqual(
    [...new Set(listed)].sort(byCodePoint),
    [...failing].sort(byCodePoint),
    'the gate codes CONTRIBUTING.md lists have drifted from GATE_CODES'
  );
});

describe('one managed block per body, read the way the publisher writes it', () => {
  const HUMAN_URL = 'https://github.test/attachments/human';
  const HUMAN_SECTION = `## Screenshots\n\n![by hand](${HUMAN_URL})\n`;
  const stale = (headSha) =>
    managedScreenshotBlock({ prNumber: PR, caseIds: EXPECTED_CASE_IDS, headSha });
  const unterminated = (headSha) => stale(headSha).replace(`\n${BLOCK_END}`, '');
  const decideOn = (body) =>
    decide({
      gh: makeGhFake({}),
      clock: makeGateClock({}),
      body,
      awaitCapture: false,
      captureEligible: false,
    });

  it('reads a long run of container markers in linear time', () => {
    const hostile = `${'- '.repeat(5000)}x\n${' '.repeat(20_000)}>\n${'> '.repeat(5000)}\n`;
    const started = Date.now();
    parseScreenshotEvidenceImages(`${hostile}\n${unterminated(PREVIOUS_HEAD)}\n`, { prNumber: PR });
    assert.ok(Date.now() - started < 2000, 'a hostile body must not stall the scanner');
  });

  it('reads an unterminated block as the block, up to the next top-level heading', () => {
    const body = `Intro.\n\n${unterminated(PREVIOUS_HEAD)}\n\n## Notes\n\nKept.\n\n${HUMAN_SECTION}`;
    const parsed = parseScreenshotEvidenceImages(body, { prNumber: PR });
    assert.deepEqual(
      parsed.inBlock.map((frame) => frame.caseId),
      EXPECTED_CASE_IDS
    );
    assert.deepEqual(parsed.outsideBlock, [HUMAN_URL]);
    assert.equal(parsed.hasManagedBlock, true);
  });

  it('fails an unterminated stale block for this head instead of passing it as hand-supplied', async () => {
    const decision = await decideOn(`Intro.\n\n${unterminated(PREVIOUS_HEAD)}\n`);
    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
  });

  it('masks two blocks as one, so no frame of the second counts as outside it', async () => {
    const body = `Intro.\n\n${stale(PREVIOUS_HEAD)}\n\n${stale(NEXT_HEAD)}\n`;
    assert.deepEqual(parseScreenshotEvidenceImages(body, { prNumber: PR }).outsideBlock, []);
    assertFailedWith(await decideOn(body), GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
  });

  it('keeps a stray end marker from turning two publishes into a pass on stale frames', async () => {
    let body = `Intro.\n\n${BLOCK_END}\n\n## Testing\n\nRan.\n`;
    for (const headSha of [PREVIOUS_HEAD, NEXT_HEAD]) {
      const frames = publishedFrameMarkdown({ prNumber: PR, caseIds: EXPECTED_CASE_IDS, headSha });
      body = upsertScreenshotsBlock(body, frames);
    }
    assert.equal(body.split(BLOCK_START).length - 1, 1, body);
    const decision = await decideOn(body);
    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
    assert.match(decision.message, new RegExp(NEXT_HEAD));
  });

  it('fails a complete block followed by an unterminated stale one, not passing it as hand-supplied', async () => {
    const body = `${stale(PREVIOUS_HEAD)}\n\n${unterminated(NEXT_HEAD)}\n\n## Notes\n\nKept.\n`;
    assert.deepEqual(parseScreenshotEvidenceImages(body, { prNumber: PR }).outsideBlock, []);
    assertFailedWith(await decideOn(body), GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
  });

  it('ends an unterminated block at the next start marker, so what follows that block is read', () => {
    const human = `### Screenshots\n\n![by hand](${HUMAN_URL})\n`;
    const body = `${unterminated(PREVIOUS_HEAD)}\n\n${BLOCK_START}\n${BLOCK_END}\n\n${human}`;
    assert.deepEqual(parseScreenshotEvidenceImages(body, { prNumber: PR }).outsideBlock, [
      HUMAN_URL,
    ]);
  });

  it('fails closed on a block a fence hides, rather than counting its frames as hand-supplied', async () => {
    const body = `\`\`\`md\n${stale(PREVIOUS_HEAD)}\n\`\`\`\n`;
    assert.deepEqual(parseScreenshotEvidenceImages(body, { prNumber: PR }).outsideBlock, []);
    assert.equal((await decideOn(body)).exitCode, 1);
  });

  it('names a missing end marker when the block carries no frame it can identify', async () => {
    const library = `![pr-${PR} Library](https://cdn.example.test/pr-screenshots/${PR}/${HEAD}/library/1.png)`;
    const decision = await decideOn(`${BLOCK_START}\n## Screenshots\n\n${library}\n`);
    assertFailedWith(decision, GATE_CODES.NO_SCREENSHOTS_SECTION);
    assert.equal(decision.reason, GATE_REASONS.BLOCK_UNTERMINATED);
  });

  it('still counts hand-supplied images below a marker quoted in prose', async () => {
    const body = `Quotes \`${BLOCK_START}\` in passing.\n\n${HUMAN_SECTION}`;
    assert.deepEqual(parseScreenshotEvidenceImages(body, { prNumber: PR }).outsideBlock, [
      HUMAN_URL,
    ]);
    assert.equal((await decideOn(body)).exitCode, 0);
  });

  /** Bodies the publisher must replace one block in and the gate must read one block out of. */
  const EDGE_BODIES = Object.freeze({
    'a stray end above': `Intro.\n\n${BLOCK_END}\n\n${stale(PREVIOUS_HEAD)}\n`,
    'two blocks': `${stale(PREVIOUS_HEAD)}\n\n${stale(NEXT_HEAD)}\n`,
    'an unterminated block': `Intro.\n\n${unterminated(PREVIOUS_HEAD)}\n`,
    'a marker quoted inline': `Quotes \`${BLOCK_START}\`.\n\n${stale(PREVIOUS_HEAD)}\n`,
    'markers in a code fence': `\`\`\`md\n${BLOCK_START}\n${BLOCK_END}\n\`\`\`\n\n${stale(PREVIOUS_HEAD)}\n`,
    'CRLF line endings': `${stale(PREVIOUS_HEAD)}\n`.replaceAll('\n', '\r\n'),
    'a stray end below': `${stale(PREVIOUS_HEAD)}\n\n## Testing\n\nRan.\n\n${BLOCK_END}\n`,
    'a complete block, then an unterminated one': `${stale(PREVIOUS_HEAD)}\n\n${unterminated(NEXT_HEAD)}\n`,
    'a fence opened on a list item': `1. \`\`\`bash\n   npm test\n   \`\`\`\n\n${stale(PREVIOUS_HEAD)}\n\n\`\`\`\nlater\n\`\`\`\n`,
    'an unclosed fence': `\`\`\`js\nnever closed\n\n${stale(PREVIOUS_HEAD)}\n`,
  });

  for (const [shape, body] of Object.entries(EDGE_BODIES)) {
    it(`reads what the publisher wrote as the one block, in a body with ${shape}`, () => {
      const frames = publishedFrameMarkdown({
        prNumber: PR,
        caseIds: ['probe-case'],
        headSha: HEAD,
      });
      const published = upsertScreenshotsBlock(`${body}\n${HUMAN_SECTION}`, frames);
      const parsed = parseScreenshotEvidenceImages(published, { prNumber: PR });
      assert.deepEqual(
        parsed.inBlock.map((frame) => frame.caseId),
        ['probe-case'],
        published
      );
      assert.deepEqual(parsed.outsideBlock, [HUMAN_URL], published);
    });
  }
});

/** The Tool Studio's own views: the recipes `toolStudio.js`, a file no other recipe names, maps to. */
const TOOL_STUDIO_VIEW_IDS = mapChangedFilesToViews([
  'src/ui/svelte/apps/manager/tools/toolStudio.js',
]).map((view) => view.id);

const ENVIRONMENT_EDITOR_FRAMES = Object.freeze({
  cases: [
    'manager-environment-edit-placeholder',
    'manager-environment-edit-events',
    'manager-environment-validation',
  ],
  views: ['manager-environments'],
});

/**
 * Render modules that are not themselves `.svelte` files, each with the exact View Lab cases and
 * gate views a change to it alone selects: a representative frame per
 * screen it feeds, never the shell's whole set.
 */
const MODULE_FRAMES = Object.freeze({
  'src/ui/model/browserGroupCounts.js': {
    cases: [
      'manager-recipes-grouped-continuation',
      'manager-components-grouped-continuation',
      'manager-essences-normal',
    ],
    views: ['manager-recipes-grouped-continuation', 'manager-components-grouped-continuation'],
  },
  'src/ui/model/browserPagination.js': {
    cases: [
      'manager-recipes-grouped-continuation',
      'manager-components-grouped-continuation',
      'world-tool-catalogue-page-two',
      'world-component-catalogue-bulk',
    ],
    views: ['manager-recipes-grouped-continuation', 'manager-components-grouped-continuation'],
  },
  'src/ui/model/complicationSummary.js': {
    cases: [
      'manager-component-complications-collapsed',
      'manager-component-complications-salvage-stage-strip',
      'manager-recipe-complications-stage-strip',
    ],
    views: ['manager-component-edit'],
  },
  'src/ui/model/componentBulkEditModel.js': {
    cases: [
      'manager-components-bulk-edit',
      'manager-components-bulk-edit-unstaged',
      'manager-components-bulk-edit-progressive',
    ],
    views: [
      'manager-components-bulk-edit',
      'manager-components-bulk-edit-unstaged',
      'manager-components-bulk-edit-progressive',
    ],
  },
  'src/ui/model/matchFolderVocabulary.js': {
    cases: ['manager-import-folder-mapping'],
    views: ['manager-import-folder-mapping'],
  },
  'src/ui/model/recipeAccessRoster.js': {
    cases: ['manager-recipe-edit-access-rail', 'manager-recipe-edit-access-inspector'],
    views: ['manager-recipe-edit-access-rail', 'manager-access-view'],
  },
  'src/ui/model/vocabularyCascade.js': {
    cases: ['manager-tags-categories-normal', 'manager-tags-categories-stacked'],
    views: ['manager-tags-categories'],
  },
  'src/ui/model/vocabularyUsage.js': {
    cases: [
      'manager-tags-categories-normal',
      'manager-tags-categories-tags-tab',
      'world-vocabulary-tags',
      'manager-recipe-edit-tag-picker',
    ],
    views: ['manager-tags-categories', 'manager-tags-categories-tags-tab'],
  },
  'src/ui/model/environmentComposition.js': ENVIRONMENT_EDITOR_FRAMES,
  'src/ui/model/environmentValidation.js': ENVIRONMENT_EDITOR_FRAMES,
  'src/ui/svelte/stores/adminEnvironmentDraftSection.js': ENVIRONMENT_EDITOR_FRAMES,
  'src/ui/svelte/stores/adminEnvironmentWriteActions.js': ENVIRONMENT_EDITOR_FRAMES,
  'src/ui/svelte/stores/adminCurrencySection.js': {
    cases: [
      'currency-actor-property',
      'currency-macro',
      'currency-actor-inventory',
      'manager-world-currency-subunit-expanded',
    ],
    views: ['manager-currency'],
  },
  'src/ui/svelte/stores/adminToolDraftSection.js': {
    cases: [
      'manager-tool-editor-dirty-1280x720',
      'manager-tool-editor-save-failed',
      'manager-tool-parity-03-breakage-1280x720',
      'manager-tool-parity-05-validation-1280x720',
    ],
    views: TOOL_STUDIO_VIEW_IDS,
  },
  'src/ui/svelte/stores/adminKnowledgeSection.js': {
    cases: [
      'manager-knowledge-scope-switch',
      'manager-knowledge-loading',
      'manager-knowledge-error',
    ],
    views: ['manager-knowledge', 'manager-knowledge-delete-armed'],
  },
  'src/ui/svelte/apps/manager/browserListState.svelte.js': {
    cases: [
      'manager-default-selection',
      'manager-environments-browse-normal',
      'manager-gathering-tasks-browse-normal',
      'manager-gathering-events-normal',
      'manager-tool-parity-01-library-1280x720',
      'manager-components-normal',
      'manager-essences-normal',
      'manager-recipes-normal',
    ],
    views: [
      'manager-systems',
      'manager-environments',
      'manager-gathering-tasks',
      'manager-gathering-events',
      'manager-components-grouped-continuation',
      'manager-essences',
      'manager-recipes-grouped-continuation',
      ...TOOL_STUDIO_VIEW_IDS,
    ],
  },
  'src/ui/svelte/apps/manager/bulkSelection.svelte.js': {
    cases: [
      'manager-components-bulk-edit',
      'manager-essences-bulk-edit',
      'manager-recipes-bulk-edit',
    ],
    views: [
      'manager-components-bulk-edit',
      'manager-components-bulk-edit-unstaged',
      'manager-essences',
      'manager-recipes-bulk-edit',
      'manager-recipes-bulk-edit-unstaged',
    ],
  },
});

/** A module selects a representative frame per screen it feeds; this many is a whole surface. */
const MODULE_FRAME_CEILING = 8;

/** The shells whose selections a module must not inherit wholesale. */
const SHELL_FILES = Object.freeze([
  'src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte',
  'src/ui/svelte/stores/adminStore.js',
]);

describe('a render module selects the frames that draw it', () => {
  const sorted = (ids) => [...ids].sort(byCodePoint);
  const shellSelections = SHELL_FILES.map((file) =>
    mapChangedFilesToCases([file]).map((viewCase) => viewCase.id)
  );

  for (const [path, expected] of Object.entries(MODULE_FRAMES)) {
    it(`${path} selects its own cases and views, and arms the gate`, () => {
      assert.ok(hasUiChanges([path]), `${path} no longer arms the gate, so this row is moot`);
      const cases = mapChangedFilesToCases([path]).map((viewCase) => viewCase.id);
      assert.ok(cases.length <= MODULE_FRAME_CEILING, `${cases.length} cases is a whole surface`);
      for (const [index, shell] of shellSelections.entries()) {
        assert.ok(
          shell.some((id) => !cases.includes(id)),
          `${path} inherits every frame ${SHELL_FILES[index]} selects`
        );
      }
      assert.deepEqual(sorted(cases), sorted(expected.cases));
      const views = mapChangedFilesToViews([path]).map((view) => view.id);
      assert.deepEqual(sorted(views), sorted(expected.views));
    });
  }
});

describe('a capped screenshot block', () => {
  /** 1,200 published frames for a head: unrelated filler, then this PR's selected cases. */
  function cappedBody(headSha, { primaryCases = EXPECTED_CASE_IDS } = {}) {
    const ids = [
      ...realCaseIds(1200 - EXPECTED_CASE_IDS.length, { exclude: EXPECTED_CASE_IDS }),
      ...EXPECTED_CASE_IDS,
    ];
    const result = buildCappedScreenshotBlock({
      prNumber: PR,
      uploaded: uploadedFrames({ prNumber: PR, headSha, ids }),
      currentBody: 'Some description.',
      primaryCases,
      indexUrl: `https://cdn.example.test/pr-screenshots/${PR}/${headSha}/index.html`,
    });
    assert.ok(result.embedded < 1200, 'the fixture must actually be capped');
    return result.body;
  }

  it('passes for this head exactly as a full block does', async () => {
    const body = cappedBody(HEAD);
    assert.ok(embeddedCaseIds(body, PR).includes(EXPECTED_CASE_IDS[0]));
    const decision = await decide({ gh: makeGhFake({}), clock: makeGateClock({}), body });
    assert.equal(decision.exitCode, 0, decision.message);
  });

  it('fails a capped block whose embedded frames were drawn for another head', async () => {
    const body = cappedBody(PREVIOUS_HEAD);
    const gh = makeGhFake({ runs: [workflowRun({})], body });
    const decision = await decide({ gh, clock: makeGateClock({ start: 0, step: 1000 }), body });
    assertFailedWith(decision, GATE_CODES.NO_FRAMES_FOR_THIS_HEAD);
  });

  it('never reads a compact-list id as a frame: an image-less block fails', async () => {
    const unordered = cappedBody(HEAD, { primaryCases: [] });
    const list = unordered.slice(
      unordered.indexOf('**Only in the linked set**'),
      unordered.indexOf(BLOCK_END)
    );
    const listOnly = upsertScreenshotsBlock('Some description.', list.trimEnd());
    const listed = compactListGroups(listOnly).flatMap((group) => group.ids);
    assert.ok(
      EXPECTED_CASE_IDS.every((id) => listed.includes(id)),
      'the selected cases are only listed'
    );
    assert.deepEqual(embeddedCaseIds(listOnly, PR), []);
    const gh = makeGhFake({ runs: [workflowRun({})], body: listOnly });
    const decision = await decide({
      gh,
      clock: makeGateClock({ start: 0, step: 1000 }),
      body: listOnly,
    });
    assertFailedWith(decision, GATE_CODES.CAPTURE_PUBLISHED_NOTHING);
  });
});
