/**
 * The `check-screenshots` gate when its own workflow reports the concluded producer's result
 * through `--capture-result`, instead of awaiting the producer run.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CAPTURE_GATE_JOB, producerConclusion } from '../scripts/lib/captureProducerConclusion.js';
import { COLLECT_ERROR_CODES, GATE_CODES } from '../scripts/lib/screenshotEvidenceMatching.js';

import {
  CAPTURE_WORKFLOW,
  HEAD,
  HUMAN_PASTED_BODY,
  NEXT_HEAD,
  PR,
  PREVIOUS_HEAD,
  REPO,
  assertAnnotated,
  assertFailedWith,
  bodyWithBlock,
  cliInputs,
  decide,
  runCheck,
  runsQueries,
} from './helpers/screenshot-gate-decision.js';
import {
  captureConsole,
  gateCheckArgv,
  makeGateClock,
  makeGhFake,
  workflowRun,
} from './helpers/screenshot-gate-fakes.js';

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

describe('the check command adapter given a reported producer result', () => {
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

describe('an awaited producer run is diagnosed from its stages, not its gate job', () => {
  const job = (name, conclusion) => ({ name, conclusion });
  const stages = (overrides = {}) =>
    ['select', 'warm-foundry', 'render (1)', 'verify-chrome', 'capture'].map((name) =>
      job(name, overrides[name] ?? 'success')
    );

  /** An awaited decision on a concluded run whose jobs ended as given. */
  function decideAwaited({ conclusion, jobs, body = '' }) {
    const gh = makeGhFake({ runs: [workflowRun({ conclusion })], jobs, body, headOid: HEAD });
    return decide({ gh, clock: makeGateClock({ step: 1000 }), awaitCapture: true, body });
  }

  it('reads the producer conclusion from every job but the gate', () => {
    for (const [jobs, expected] of [
      [[...stages(), job(CAPTURE_GATE_JOB, 'failure')], 'success'],
      [[...stages({ 'warm-foundry': 'skipped' }), job(CAPTURE_GATE_JOB, 'cancelled')], 'success'],
      [stages({ 'render (1)': 'failure', capture: 'skipped' }), 'failure'],
      [stages({ 'verify-chrome': 'timed_out', capture: 'skipped' }), 'failure'],
      [stages({ 'render (1)': 'cancelled', capture: 'skipped' }), 'cancelled'],
      [stages({ select: 'failure', 'render (1)': 'cancelled' }), 'failure'],
    ]) {
      assert.equal(producerConclusion(jobs), expected, JSON.stringify(jobs));
    }
  });

  it('decides a run red only from its gate job on what it published', async () => {
    const jobs = [...stages(), job(CAPTURE_GATE_JOB, 'failure')];
    const nothing = await decideAwaited({ conclusion: 'failure', jobs });
    assertFailedWith(nothing, GATE_CODES.CAPTURE_PUBLISHED_NOTHING);
    assert.equal(nothing.runConclusion, 'success');

    const published = await decideAwaited({ conclusion: 'failure', jobs, body: bodyWithBlock() });
    assert.equal(published.exitCode, 0, published.message);
  });

  it('still blames a failed or cancelled stage, and the run when its jobs cannot be read', async () => {
    const failed = await decideAwaited({
      conclusion: 'failure',
      jobs: [
        ...stages({ 'render (1)': 'failure', capture: 'skipped' }),
        job(CAPTURE_GATE_JOB, 'failure'),
      ],
    });
    assertFailedWith(failed, GATE_CODES.CAPTURE_RUN_FAILED);
    const cancelled = await decideAwaited({
      conclusion: 'cancelled',
      jobs: stages({ capture: 'cancelled' }),
    });
    assertFailedWith(cancelled, GATE_CODES.CAPTURE_CANCELLED);
    const unreadable = await captureConsole(async () => {
      assertFailedWith(
        await decideAwaited({ conclusion: 'failure' }),
        GATE_CODES.CAPTURE_RUN_FAILED
      );
    });
    assert.ok(unreadable.warn.some((line) => line.startsWith('::warning::')));
  });
});
