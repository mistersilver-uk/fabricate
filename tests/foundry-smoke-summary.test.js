import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseAllowedConsoleErrorPatterns,
  appendAllowedConsoleErrorPatterns,
  isConsoleErrorWaived,
  classifyCapturedError,
  computeSmokeSignal,
  evaluateSmokeOutcome,
  formatFailedStep,
  isTransientPageTeardown,
  shouldTolerateSmokeTeardown,
  TRANSIENT_TEARDOWN_SKIP_PREFIX,
} from '../scripts/lib/foundrySmokeSignal.js';
import { attachConsoleCapture } from '../scripts/foundry-smoke/pageOps/pageLifecycle.mjs';
import { D0_SKIPPABLE_SECTIONS } from '../scripts/lib/screenshotCaptureMap.js';
import {
  SMOKE_SOURCE,
  SMOKE_SOURCE_FILES,
  SMOKE_SOURCE_SEGMENTS,
} from './helpers/interactablesSmokeLocators.js';

// A stand-in for "some pattern supplied as an in-source default", built here.
const OBJECTS_READ_WAIVER = /reading 'OBJECTS'/;

/** One smoke module's own text, so an ordered pin cannot be satisfied across a module boundary. */
function smokeModule(fileSuffix) {
  const at = SMOKE_SOURCE_FILES.findIndex((file) => file.endsWith(fileSuffix));
  assert.ok(at >= 0, `no smoke module ends with ${fileSuffix}`);
  return SMOKE_SOURCE_SEGMENTS[at];
}

// ── The split smoke signal ────────────────────────────────────────────────

test('computeSmokeSignal reports stepFailures and consoleErrorCount', () => {
  const signal = computeSmokeSignal({
    steps: [
      { step: 'a', passed: true },
      { step: 'b', passed: false, error: 'boom' },
      { step: 'c', passed: false },
    ],
    consoleErrors: ['x', 'y'],
  });
  assert.equal(signal.stepFailures, 2);
  assert.equal(signal.consoleErrorCount, 2);
});

test('a failing step with zero console errors is distinguishable from the inverse', () => {
  const failedStepOnly = computeSmokeSignal({
    steps: [{ step: 'a', passed: false, error: 'boom' }],
    consoleErrors: [],
  });
  assert.deepEqual(failedStepOnly, { stepFailures: 1, consoleErrorCount: 0, degraded: false });

  const consoleErrorOnly = computeSmokeSignal({
    steps: [{ step: 'a', passed: true }],
    consoleErrors: ['a runtime error'],
  });
  assert.deepEqual(consoleErrorOnly, { stepFailures: 0, consoleErrorCount: 1, degraded: false });

  // The two states are numerically distinct — a gate can tell them apart.
  assert.notDeepEqual(failedStepOnly, consoleErrorOnly);
});

test('computeSmokeSignal populates from partial results (an early phase abort)', () => {
  // An early abort leaves `steps` short but `consoleErrors` already captured.
  // The finally block still computes both from whatever is present.
  const signal = computeSmokeSignal({
    steps: [{ step: 'navigate-setup', passed: true }],
    consoleErrors: ['early failure captured before the run aborted'],
  });
  assert.equal(signal.stepFailures, 0);
  assert.equal(signal.consoleErrorCount, 1);

  // Robust even when fields are entirely absent (never throws, never undefined).
  assert.deepEqual(computeSmokeSignal({}), { stepFailures: 0, consoleErrorCount: 0, degraded: false });
});

// ── The appendable waiver ─────────────────────────────────────────────────

test('parseAllowedConsoleErrorPatterns splits CSV, drops blanks, compiles regexes', () => {
  assert.deepEqual(parseAllowedConsoleErrorPatterns(''), []);
  assert.deepEqual(parseAllowedConsoleErrorPatterns(undefined), []);

  const patterns = parseAllowedConsoleErrorPatterns('benign-widget, ,another benign');
  assert.equal(patterns.length, 2);
  assert.ok(patterns[0] instanceof RegExp);
  assert.ok(patterns[0].test('a BENIGN-WIDGET error')); // case-insensitive
  assert.ok(patterns[1].test('another benign thing'));
});

test('parseAllowedConsoleErrorPatterns fails fast on a malformed pattern, naming the bad entry', () => {
  // A raw `new RegExp` SyntaxError at harness startup does not name the offending
  // source; the helper wraps it so the bad entry is obvious in CI.
  assert.throws(
    () => parseAllowedConsoleErrorPatterns('good one, bad(paren'),
    (err) => {
      assert.ok(err.message.includes('bad(paren'), 'the bad entry is named');
      return true;
    }
  );
});

test('--allowed-console-error-patterns APPENDS to the in-source defaults, never replaces them', () => {
  const combined = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'my-benign-pattern');

  // The appended pattern is honoured...
  assert.ok(isConsoleErrorWaived('saw my-benign-pattern in the log', combined));
  // ...AND the supplied default STILL applies with the flag set, which is the property this file
  // pins.
  assert.ok(isConsoleErrorWaived("Cannot read properties of undefined (reading 'OBJECTS')", combined));

  // Defaults come first, then the CSV patterns; nothing is dropped.
  assert.equal(combined.length, 2);
  assert.equal(combined[0], OBJECTS_READ_WAIVER);
});

test('an unrelated error is still gating even with a waiver pattern set', () => {
  const combined = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'my-benign-pattern');
  assert.equal(isConsoleErrorWaived('a real Fabricate regression', combined), false);
});

test('a pageerror is waivable by a matching pattern and NOT by a non-matching one', () => {
  // The pageerror handler tests err.message against the same pattern set, so a
  // matching appended pattern waives it — the deliberate existing capability.
  const waived = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'benign lifecycle glitch');
  assert.ok(isConsoleErrorWaived('benign lifecycle glitch during teardown', waived));

  // A non-matching pattern does not waive it.
  const nonMatching = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'some other thing');
  assert.equal(isConsoleErrorWaived('benign lifecycle glitch during teardown', nonMatching), false);

  // And a supplied default keeps waiving with no CLI patterns at all, so an empty CSV narrows
  // nothing.
  const defaultsOnly = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], '');
  assert.ok(isConsoleErrorWaived("Cannot read properties of undefined (reading 'OBJECTS')", defaultsOnly));
});

// ── Throw order: steps first, and no input waives a step failure ──────────

test('the step-failure throw precedes the console-error throw', () => {
  const outcome = evaluateSmokeOutcome({
    steps: [{ step: 'craft-item-phase', passed: false, error: 'craft failed' }],
    consoleErrors: ['a runtime console error too'],
  });
  assert.equal(outcome.throws, true);
  assert.equal(outcome.reason, 'steps'); // steps win over console errors
});

test('a console error throws only once steps are clean', () => {
  const outcome = evaluateSmokeOutcome({
    steps: [{ step: 'a', passed: true }],
    consoleErrors: ['a runtime console error'],
  });
  assert.equal(outcome.throws, true);
  assert.equal(outcome.reason, 'console-errors');
});

test('the console-error throw hands back a copy, so the catch cannot append to what is persisted', () => {
  // The runner's path: `results.errors = outcome.errors`, the catch pushes the thrown
  // message onto `results.errors`, and cleanup persists the captured array and counts it.
  const consoleErrors = ['pageerror: a', 'pageerror: b', 'pageerror: c'];
  const steps = [{ step: 'a', passed: true }];
  const outcome = evaluateSmokeOutcome({ steps, consoleErrors });
  assert.equal(outcome.reason, 'console-errors');
  assert.deepEqual(outcome.errors, consoleErrors);

  const results = { steps, errors: outcome.errors };
  results.errors.push(outcome.message);
  results.consoleErrors = consoleErrors;

  assert.deepEqual(consoleErrors, ['pageerror: a', 'pageerror: b', 'pageerror: c']);
  assert.equal(computeSmokeSignal(results).consoleErrorCount, 3);
  assert.deepEqual(results.errors, [...consoleErrors, '3 runtime console error(s) captured.']);
});

test('no input waives a step failure — an all-waived console list still throws on the step', () => {
  // Model the full pipeline: the waiver removed every console error (consoleErrors is empty because
  // all matched a pattern), yet a step failed.
  const patterns = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'everything is benign');
  const capturedButAllWaived = ['everything is benign here', "reading 'OBJECTS'"];
  const gatingConsoleErrors = capturedButAllWaived.filter((text) => !isConsoleErrorWaived(text, patterns));
  assert.deepEqual(gatingConsoleErrors, []); // all waived → nothing gates on console

  const outcome = evaluateSmokeOutcome({
    steps: [{ step: 'create-crafting-system', passed: false, error: 'boom' }],
    consoleErrors: gatingConsoleErrors,
  });
  assert.equal(outcome.throws, true);
  assert.equal(outcome.reason, 'steps');
});

test('a clean run with all console errors waived does not throw', () => {
  const patterns = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'benign');
  const captured = ['a benign thing', "reading 'OBJECTS'"];
  const gating = captured.filter((text) => !isConsoleErrorWaived(text, patterns));
  const outcome = evaluateSmokeOutcome({
    steps: [{ step: 'a', passed: true }],
    consoleErrors: gating,
  });
  assert.equal(outcome.throws, false);
});

// ── The shared capture-routing seam (both handlers go through it) ─────────

test('classifyCapturedError routes a matching error to waived and a non-matching one to gating', () => {
  const patterns = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'benign lifecycle glitch');

  // The Foundry canvas-artefact default and an appended pattern both waive.
  assert.deepEqual(classifyCapturedError("reading 'OBJECTS' blew up", patterns), { waived: true });
  assert.deepEqual(classifyCapturedError('benign lifecycle glitch here', patterns), { waived: true });

  // A real regression is gating.
  assert.deepEqual(classifyCapturedError('a real Fabricate regression', patterns), { waived: false });
});

test('classifyCapturedError routes identically regardless of console-vs-pageerror origin', () => {
  // Both handlers feed the SAME classifier, so a pageerror message and a console
  // error text with the same content route the same way — pageerror stays waivable.
  const patterns = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'shared benign');
  const text = 'shared benign teardown noise';
  assert.equal(classifyCapturedError(text, patterns).waived, true);

  const nonMatching = appendAllowedConsoleErrorPatterns([OBJECTS_READ_WAIVER], 'something else');
  assert.equal(classifyCapturedError(text, nonMatching).waived, false);
});

// Behaviour contract: both capture handlers route through the shared classifier and reach the
// GATING list only on the not-waived branch. `attachConsoleCapture` takes its three sinks as an
// argument, so it is driven here against a fake page rather than read as source text.
test('attachConsoleCapture routes a waived line, a gating line and a pageerror to the right sink', () => {
  const handlers = new Map();
  const page = { on: (event, handler) => handlers.set(event, handler) };
  const consoleErrors = [];
  const waivedConsoleErrors = [];
  const consoleLog = [];
  attachConsoleCapture(page, [/benign/i], { consoleErrors, waivedConsoleErrors, consoleLog });

  const consoleMessage = (type, text, url = '') => ({
    type: () => type,
    text: () => text,
    location: () => ({ url }),
  });

  handlers.get('console')(consoleMessage('error', 'a benign teardown noise'));
  handlers.get('console')(consoleMessage('error', 'a real failure', 'https://example/x.js'));
  handlers.get('console')(consoleMessage('log', 'just chatter'));
  handlers.get('pageerror')({ message: 'a benign pageerror', stack: 'at somewhere' });
  handlers.get('pageerror')({ message: 'a real pageerror' });

  assert.deepEqual(waivedConsoleErrors, [
    'a benign teardown noise',
    'pageerror: a benign pageerror',
  ]);
  assert.deepEqual(consoleErrors, [
    'a real failure (https://example/x.js)',
    'pageerror: a real pageerror',
  ]);
  // The stack is diagnostic only: widening what the gate matches its waivers against would change
  // which runs fail.
  assert.ok(consoleLog.includes('[pageerror-stack] at somewhere'));
  assert.equal(consoleErrors.some((entry) => entry.includes('at somewhere')), false);
  assert.ok(consoleLog.includes('[log] just chatter'));
});

test('attachConsoleCapture logs failed responses and requests without gating on them', () => {
  const handlers = new Map();
  const page = { on: (event, handler) => handlers.set(event, handler) };
  const consoleErrors = [];
  const consoleLog = [];
  attachConsoleCapture(page, [], { consoleErrors, waivedConsoleErrors: [], consoleLog });

  handlers.get('response')({ status: () => 404, url: () => 'https://example/missing.png' });
  handlers.get('response')({ status: () => 200, url: () => 'https://example/ok.png' });
  handlers.get('requestfailed')({ failure: () => ({ errorText: 'net::ERR' }), url: () => 'https://example/dead' });

  assert.deepEqual(consoleLog, [
    '[response 404] https://example/missing.png',
    '[requestfailed net::ERR] https://example/dead',
  ]);
  assert.deepEqual(consoleErrors, []);
});

// ── Source contract: the signal is written inside runSmokeCleanup ─────────
// The runner-side half of this contract — that runSmokeCleanup is called from the runner's own
// `finally` — is pinned separately by tests/foundry-smoke-scenarios.test.js.

test('runSmokeCleanup assigns stepFailures/consoleErrorCount after the cleanup phase, before summary.json', () => {
  const source = smokeModule('cleanup.mjs');

  // NOTE: this is an INTENTIONAL literal coupling to cleanup.mjs's spelling (`results.consoleErrors =
  // consoleErrors;`, `endPhase();`, the summary path).

  // Anchor on the unique post-cleanup-phase assignment the split signal sits beside.
  const endPhaseAt = source.indexOf('endPhase();');
  assert.ok(endPhaseAt > 0, 'expected endPhase() to close the cleanup phase');
  const anchor = source.indexOf('results.consoleErrors = consoleErrors;', endPhaseAt);
  assert.ok(anchor > endPhaseAt, 'results.consoleErrors must be assigned after the cleanup phase closes');

  const summaryWrite = source.indexOf("join(resultsDir, 'summary.json')", anchor);
  assert.ok(summaryWrite > anchor, 'summary.json write must follow the anchor');

  const stepFailuresAssign = source.indexOf('results.stepFailures =', anchor);
  const consoleErrorCountAssign = source.indexOf('results.consoleErrorCount =', anchor);

  // Both assignments exist, sit AFTER results.consoleErrors, and BEFORE summary.json is written —
  // i.e. in the same post-cleanup segment of runSmokeCleanup.
  assert.ok(stepFailuresAssign > anchor, 'results.stepFailures must be assigned after results.consoleErrors');
  assert.ok(
    consoleErrorCountAssign > anchor,
    'results.consoleErrorCount must be assigned after results.consoleErrors'
  );
  assert.ok(stepFailuresAssign < summaryWrite, 'results.stepFailures must be written before summary.json');
  assert.ok(consoleErrorCountAssign < summaryWrite, 'results.consoleErrorCount must be written before summary.json');

  // And they are computed with computeSmokeSignal, the same helper this suite tests.
  assert.match(source, /computeSmokeSignal\(results\)/);
});

test('the runner evaluates its terminal gate via evaluateSmokeOutcome, not an inline re-implementation', () => {
  // The terminal throw at the end of the runner's try goes through evaluateSmokeOutcome
  // (steps-first ordering, no input waives a step) — a runner-side concern, not cleanup.mjs's. Its
  // console-error branch takes the outcome's copy, never the array cleanup.mjs persists.
  const source = smokeModule('foundry-test-run.mjs');
  assert.match(
    source,
    /evaluateSmokeOutcome\(\{ steps: results\.steps, consoleErrors \}\);\s*if \(outcome\.reason === 'console-errors'\) \{\s*results\.errors = outcome\.errors;/
  );
});

test('isTransientPageTeardown recognises browser/page teardown, not real failures', () => {
  // The exact message the beta run hit (the floating rejection that flipped exit 1).
  assert.equal(
    isTransientPageTeardown('locator.click: Target page, context or browser has been closed'),
    true
  );
  for (const teardown of [
    'Target closed',
    'Session closed. Most likely the page has been closed.',
    'Page crashed',
    'Browser has been disconnected',
  ]) {
    assert.equal(isTransientPageTeardown(teardown), true, teardown);
  }
  // Real product / assertion failures must NOT be treated as transient teardown.
  for (const real of [
    'Manager rendered no table rows',
    'expected 3 recipes but found 0',
    'locator resolved to hidden element',
    '',
    null,
    undefined,
  ]) {
    assert.equal(isTransientPageTeardown(real), false, String(real));
  }
});

test('the harness guards the process against a late teardown rejection and exits deterministically', async () => {
  const source = SMOKE_SOURCE;
  // A process-level unhandledRejection guard routes through the tested predicate,
  // swallowing teardown-shaped rejections and failing fast on anything else.
  assert.match(source, /process\.on\('unhandledRejection'/);
  assert.match(source, /isTransientPageTeardown\(message\)/);
  // browser.close() on a crashed browser is swallowed in the finally (never re-thrown),
  // so it cannot abort the run before summary.json is written.
  assert.ok(!/\bthrow\b/.test(source.match(/try \{\s*await browser\.close\(\);\s*\} catch \((\w+)\) \{\s*process\.stderr\.write\(([\s\S]*?)\n\s*\}/)?.[2] ?? 'throw'));
  // The final exit keys on the harness's own verdict, immediately.
  assert.match(source, /process\.exit\(results\.passed \? 0 : 1\)/);
});

test('source: Manager readiness resolves the explicit or registered owner of the unique connected DOM', async () => {
  const source = SMOKE_SOURCE;
  const start = source.indexOf('async function waitForManagerApplicationRendered(page)');
  const endAnchor = 'export async function setManagerWindowSize(';
  const end = source.indexOf(endAnchor, start);
  assert.ok(start > 0 && end > start, 'expected to bound the Manager readiness helper');
  const body = source.slice(start, end);

  assert.match(body, /resolveRegisteredManager = \(selector\)/);
  assert.match(body, /document\.querySelectorAll\(selector\)/);
  assert.match(body, /page\.evaluate\(resolveRegisteredManager, outerSelector\)/);
  assert.match(body, /renderedOuters\.length !== 1 \|\| renderedManagers\.length !== 1/);
  assert.match(body, /explicitApp = globalThis\.__fabricateSmokeManagerApp/);
  assert.match(body, /new Set\(\[explicitApp, \.\.\.registeredApps\]\.filter\(Boolean\)\)/);
  assert.match(body, /ownsRenderedManager/);
  assert.match(
    body,
    /liveMatches = applicationCandidates\.filter\(\(candidate\) => candidate\.liveMatch\)/
  );
  assert.match(body, /causeMessage = error instanceof Error[^;]*;[\s\S]*?new Error\(\s*`[^`]*\$\{causeMessage\}[^`]*`[\s\S]*?\{ cause: error \}/);
});

test('source: responsive evidence viewports narrowly waive Foundry minimum-resolution warnings', async () => {
  const waiverLiteral = SMOKE_SOURCE.match(/^\s*\/([^\n]*1280px by 720px[^\n]*)\/i,$/m);
  assert.ok(waiverLiteral, 'expected the dimension-specific waiver pattern literal');
  const waiver = new RegExp(waiverLiteral[1], 'i');
  const warning = (size) => `Foundry Virtual Tabletop requires a screen resolution of 1366px by 768px or greater. Your display has a resolution of ${size}.`;
  for (const size of ['1280px by 720px', '1280px by 520px', '900px by 700px', '680px by 700px']) {
    assert.equal(waiver.test(warning(size)), true, size);
  }
  // The waiver stays dimension-specific: an unexpected low-resolution run must still
  // fail the smoke, so a catch-all pattern would defeat its purpose.
  assert.equal(waiver.test(warning('800px by 600px')), false);
});

test('source: smoke-world cleanup removes stale chat cards before stale documents', async () => {
  const source = SMOKE_SOURCE;
  const messageCleanup = source.indexOf('const staleMessages = game.messages?.contents ?? []');
  const actorCleanup = source.indexOf('const staleActors = game.actors.contents.filter(', messageCleanup);
  assert.ok(messageCleanup > 0, 'expected stale smoke chat cleanup');
  assert.ok(actorCleanup > messageCleanup, 'chat cards must be removed before their source documents');
  assert.match(
    source.slice(messageCleanup, actorCleanup),
    /ChatMessage\.deleteDocuments\(staleMessages\.map\(\(message\) => message\.id\)\)/
  );
});

// Transient D0 renderer-teardown tolerance. Walk order: the motivating essence-edit interaction
// is the `manager-essence-edit-first-state` capture, which runs before the D0 milestone, the
// iterative section's last capture.

test('shouldTolerateSmokeTeardown: truth table (teardown class AND required captures complete)', () => {
  const teardown = 'locator.click: Target page, context or browser has been closed';

  // Teardown class present but captures NOT complete → do not tolerate (pre-milestone).
  assert.equal(
    shouldTolerateSmokeTeardown({ message: teardown, pageClosed: false, requiredCapturesComplete: false }),
    false
  );
  assert.equal(
    shouldTolerateSmokeTeardown({ message: 'unrelated', pageClosed: true, requiredCapturesComplete: false }),
    false
  );

  // Teardown class present AND captures complete → tolerate (post-milestone).
  assert.equal(
    shouldTolerateSmokeTeardown({ message: teardown, pageClosed: false, requiredCapturesComplete: true }),
    true
  );
  assert.equal(
    shouldTolerateSmokeTeardown({ message: 'unrelated', pageClosed: true, requiredCapturesComplete: true }),
    true
  );

  // A REAL (non-teardown) failure with captures complete is NEVER tolerated —
  // the predicate is not just `return requiredCapturesComplete`. Kills that mutant.
  assert.equal(
    shouldTolerateSmokeTeardown({
      message: 'Manager rendered no rows',
      pageClosed: false,
      requiredCapturesComplete: true,
    }),
    false
  );
});

test('computeSmokeSignal.degraded is true only for a tolerated-teardown skip record', () => {
  const degraded = computeSmokeSignal({
    steps: [
      { step: 'navigate-setup', passed: true },
      {
        step: 'screenshot-manager',
        passed: true,
        skipped: true,
        error: TRANSIENT_TEARDOWN_SKIP_PREFIX + 'Target page, context or browser has been closed',
      },
    ],
    consoleErrors: [],
  });
  assert.equal(degraded.degraded, true);

  // A skip for any OTHER reason (not the tolerated-teardown prefix) is NOT degraded.
  const notDegraded = computeSmokeSignal({
    steps: [
      { step: 'navigate-setup', passed: true },
      { step: 'cleanup', passed: true, skipped: true, error: 'profile skip' },
    ],
    consoleErrors: [],
  });
  assert.equal(notDegraded.degraded, false);

  // A clean run with no skips is not degraded.
  assert.equal(computeSmokeSignal({ steps: [{ step: 'a', passed: true }] }).degraded, false);
});

test('evaluateSmokeOutcome names the console-error count in the steps-first message', () => {
  // Steps still win the reason, but a nonzero console-error count is APPENDED so a masked
  // console-error total is visible behind a step failure. Kills the mutant that removes the append.
  const outcome = evaluateSmokeOutcome({
    steps: [{ step: 'craft-item-phase', passed: false, error: 'craft failed' }],
    consoleErrors: ['a runtime console error', 'and another'],
  });
  assert.equal(outcome.throws, true);
  assert.equal(outcome.reason, 'steps');
  assert.equal(outcome.stepFailures, 1);
  assert.equal(outcome.consoleErrorCount, 2, 'the console-error count is carried, not only worded');
  assert.ok(outcome.message.includes(String(outcome.consoleErrorCount)));
  assert.ok(outcome.message.startsWith(`${outcome.stepFailures} `), 'leads with the count');

  // With zero console errors the note is absent (no bare "(+0 ...)" noise).
  const noNote = evaluateSmokeOutcome({
    steps: [{ step: 'craft-item-phase', passed: false, error: 'craft failed' }],
    consoleErrors: [],
  });
  assert.equal(noNote.reason, 'steps');
  assert.ok(
    outcome.message.startsWith(noNote.message) && outcome.message.length > noNote.message.length,
    'the console-error note is appended to the steps message, and only when there are errors'
  );
});

test('a tolerated D0 skip step does NOT waive a coincident console error — console-error gate still fails', () => {
  // The tolerance touches only the STEP outcome; a tolerated teardown becomes
  // passed:true/skipped:true and drops out of failedSteps, so control reaches the independent
  // console-error gate.
  const outcome = evaluateSmokeOutcome({
    steps: [
      { step: 'navigate-setup', passed: true },
      {
        step: 'screenshot-manager',
        passed: true,
        skipped: true,
        error: TRANSIENT_TEARDOWN_SKIP_PREFIX + 'Target page, context or browser has been closed',
      },
    ],
    consoleErrors: ['a real Fabricate regression'],
  });
  assert.equal(outcome.throws, true);
  assert.equal(outcome.reason, 'console-errors');
});

// ── Source contracts: the harness wiring (region-bounded literal couplings) ──

test('source: the D0 screenshot-manager catch tolerates WITHOUT rethrowing', async () => {
  const source = SMOKE_SOURCE;

  // Bound the catch region between its enclosing `catch` and the D0 `finally`. The span holds
  // no `throw err;`.
  const failPush = source.indexOf("step: 'screenshot-manager', passed: false, error: error.message");
  assert.ok(failPush > 0, 'expected the D0 screenshot-manager hard-failure push');
  const finallyClose = source.indexOf('} finally {', failPush);
  assert.ok(finallyClose > failPush, 'expected the D0 finally after the hard-failure push');
  const catchOpen = source.lastIndexOf('} catch (error) {', failPush);
  assert.ok(catchOpen > 0 && catchOpen < failPush, 'expected the enclosing D0 catch');
  const catchRegion = source.slice(catchOpen, finallyClose);

  // The tolerate branch lives in this span and it does NOT rethrow.
  assert.match(catchRegion, /ctx\.shared\.d0TeardownTolerated = true/);
  assert.ok(!/\bthrow\b/.test(catchRegion), 'the D0 catch must not rethrow (would double-record in Phase C)');

  // The tolerate decision routes through the shared predicate — assert against the
  // whole catch (the condition precedes the hard-failure push, so it is upstream
  // of the bounded no-throw span above).
  const catchStart = source.lastIndexOf('} catch (error) {', failPush);
  assert.ok(catchStart > 0 && catchStart < failPush, 'expected the enclosing D0 catch');
  assert.match(source.slice(catchStart, finallyClose), /shouldTolerateSmokeTeardown\(\{/);
});

test('source: d0RequiredCapturesComplete flips true AFTER the last capture, BEFORE the screenshot-manager pass push (not hoisted)', async () => {
  const assign = 'ctx.shared.d0RequiredCapturesComplete = true';
  // The last D0 section's last label, which the walk captures last.
  const lastLabel = D0_SKIPPABLE_SECTIONS.at(-1).labels.at(-1);
  assert.equal(lastLabel, 'manager-crafting-settings-iterative-switch-out');
  const section = smokeModule('d0-iterative.mjs');
  const screenshotAnchor = section.indexOf(`screenshot(page, '${lastLabel}')`);
  assert.ok(screenshotAnchor > 0, `expected the ${lastLabel} milestone capture`);
  // Pin against hoisting: the section's ONLY `= true` assignment follows its last capture.
  assert.ok(section.indexOf(assign) > screenshotAnchor, 'milestone flag must be set AFTER the last capture');
  assert.equal(section.indexOf(assign), section.lastIndexOf(assign), 'the section sets the flag once');

  // No other section sets it; the spine's own scoped assignment follows its children.
  const spine = smokeModule('d0-spine.mjs');
  for (const [index, file] of SMOKE_SOURCE_FILES.entries()) {
    if (/d0-(?:iterative|spine)\.mjs$/.test(file)) continue;
    assert.ok(!SMOKE_SOURCE_SEGMENTS[index].includes(assign), `${file} sets the D0 milestone`);
  }
  const children = spine.indexOf('await runChildren();');
  assert.ok(spine.indexOf(assign) > children, 'the spine marks the milestone only after its children');
  // The success push {step:'screenshot-manager', passed:true} follows every section.
  assert.ok(
    spine.indexOf("step: 'screenshot-manager', passed: true }") > children,
    'milestone flag must be set BEFORE the screenshot-manager pass push'
  );
  // And it is initialised false on the shared channel to begin with.
  assert.match(SMOKE_SOURCE, /d0RequiredCapturesComplete: false,/);
});

test('runSmokeCleanup assigns results.degraded and results.rendererCrashed after the cleanup phase, before summary.json', () => {
  const source = smokeModule('cleanup.mjs');

  const endPhaseAt = source.indexOf('endPhase();');
  assert.ok(endPhaseAt > 0, 'expected endPhase() to close the cleanup phase');
  const anchor = source.indexOf('results.consoleErrors = consoleErrors;', endPhaseAt);
  assert.ok(anchor > endPhaseAt, 'expected the post-cleanup-phase consoleErrors anchor');
  const summaryWrite = source.indexOf("join(resultsDir, 'summary.json')", anchor);
  assert.ok(summaryWrite > anchor, 'summary.json write must follow the anchor');

  const degradedAssign = source.indexOf('results.degraded =', anchor);
  const rendererAssign = source.indexOf('results.rendererCrashed = Boolean(', anchor);

  assert.ok(degradedAssign > anchor, 'results.degraded must be assigned after results.consoleErrors');
  assert.ok(rendererAssign > anchor, 'results.rendererCrashed must be assigned after results.consoleErrors');
  assert.ok(degradedAssign < summaryWrite, 'results.degraded must be written before summary.json');
  assert.ok(rendererAssign < summaryWrite, 'results.rendererCrashed must be written before summary.json');

  // degraded is computed via the same helper this suite tests.
  assert.match(source, /const \{ stepFailures, consoleErrorCount, degraded \} = computeSmokeSignal\(results\)/);
});

test('a causation-bearing renderer-crash listener feeds results.rendererCrashed', () => {
  // The listener that sets results.rendererCrashed = true lives in the runner's try, before its
  // finally calls runSmokeCleanup — a runner-side concern, not cleanup.mjs's.
  const source = smokeModule('foundry-test-run.mjs');
  assert.match(source, /page\.on\('crash'/);
});

test('source: the Phase E craft-failure screenshot is wrapped, and the Phase E guard keys on d0TeardownTolerated', async () => {
  const source = SMOKE_SOURCE;

  // (a) A gone-page failure screenshot cannot throw out of the Phase E catch into
  // the Phase C catch and revive the deleted create-crafting-system record.
  assert.match(
    source,
    /try \{\s*await screenshot\(page, 'craft-failure'\);\s*\} catch/,
    'the craft-failure screenshot must be wrapped in try/catch (mirroring journal-failure)'
  );

  // (b) The Phase E entry guard keys on d0TeardownTolerated, not page.isClosed() alone —
  // a 'browser has been disconnected'-class teardown leaves page.isClosed() false.
  assert.match(source, /if \(page\.isClosed\?\.\(\) \|\| ctx\.shared\.d0TeardownTolerated\)/);
  // When skipping, craft-item-phase is recorded skipped (not silently dropped).
  assert.match(source, /step: 'craft-item-phase', passed: true, skipped: true/);
});

test('source: both teardown-skip writer sites reference the exported TRANSIENT_TEARDOWN_SKIP_PREFIX symbol, no re-inlined literal', async () => {
  const source = SMOKE_SOURCE;

  // Both writer sites (D0 skip + Journal skip) stamp the error via the symbol.
  const symbolWrites = source.match(/error: TRANSIENT_TEARDOWN_SKIP_PREFIX \+ /g) ?? [];
  assert.equal(symbolWrites.length, 2, 'both skip writers must reference the exported prefix symbol');

  // The literal string must NOT be re-inlined anywhere in the harness — that would
  // defeat the drift protection (change the constant and that writer stops marking degraded).
  assert.ok(
    !source.includes('transient page teardown (skipped): '),
    'the prefix literal must live only in foundrySmokeSignal.js, not re-inlined in the harness'
  );
});

// ── The refusal diagnostic ────────────────────────────────────────────────

// `evaluateSmokeOutcome`'s excerpt format is pinned: dropping the step name, dropping the error,
// changing the `|| 'failed'` fallback and changing the `'; '` join must each fail this suite.
test('evaluateSmokeOutcome excerpts each failed step by name and error, with the counts', () => {
  const single = evaluateSmokeOutcome({ steps: [{ step: 'alpha', passed: false, error: 'boom' }] });
  assert.equal(single.stepFailures, 1);
  assert.equal(single.consoleErrorCount, 0);
  assert.ok(single.message.startsWith(`${single.stepFailures} `), 'leads with the count');
  assert.ok(['alpha', 'boom'].every((text) => single.message.includes(text)));

  // (b) the fallback, which no other test exercises: a step with no error still reads as failed.
  const bare = evaluateSmokeOutcome({ steps: [{ step: 'alpha', passed: false }] });
  assert.ok(bare.message.includes(formatFailedStep({ step: 'alpha', passed: false })));

  // (c) two failed steps are both excerpted, in order, with the count of two.
  const double = evaluateSmokeOutcome({
    steps: [
      { step: 'alpha', passed: false, error: 'boom' },
      { step: 'beta', passed: false, error: 'bang' },
    ],
  });
  assert.equal(double.stepFailures, 2);
  for (const text of ['alpha', 'boom', 'beta', 'bang']) {
    assert.ok(double.message.includes(text), `the excerpt includes ${text}`);
  }
  assert.ok(double.message.startsWith(`${double.stepFailures} `), 'leads with the count');
  // Structure, not wording: names and errors appear in order, joined by one separator fewer
  // than the number of failures.
  const positions = ['alpha', 'boom', 'beta', 'bang'].map((text) => double.message.indexOf(text));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'in test-supplied order');
  assert.equal(double.message.split('; ').length - 1, double.stepFailures - 1);
  for (const step of [{ step: 'alpha', error: 'boom' }, { step: 'beta', error: 'bang' }]) {
    assert.ok(double.message.includes(formatFailedStep(step)));
  }

  const withConsole = evaluateSmokeOutcome({
    steps: [{ step: 'alpha', passed: false, error: 'boom' }],
    consoleErrors: ['x', 'y'],
  });
  assert.equal(withConsole.consoleErrorCount, 2);
  assert.ok(withConsole.message.startsWith(single.message));
});

test('evaluateSmokeOutcome with only console errors carries no step failures and the count', () => {
  const consoleErrors = ['one', 'two', 'three'];
  const outcome = evaluateSmokeOutcome({ steps: [{ step: 'ok', passed: true }], consoleErrors });
  assert.equal(outcome.throws, true);
  assert.equal(outcome.stepFailures, 0);
  assert.equal(outcome.consoleErrorCount, consoleErrors.length);
  assert.ok(outcome.message.startsWith(`${outcome.consoleErrorCount} `), 'leads with the count');
});

// The harness's step record is `{ step, passed, error, skipped }`.
test('formatFailedStep reads the `step` key and falls back to `failed`', () => {
  assert.equal(formatFailedStep({ step: 'screenshot-manager', passed: false, error: 'boom' }), 'screenshot-manager: boom');
  assert.equal(formatFailedStep({ step: 'screenshot-manager', passed: false }), 'screenshot-manager: failed');
  assert.equal(formatFailedStep({}), 'undefined: failed');
});

test('source: the run verdict that feeds summary.passed is set on both the success and the catch path', async () => {
  const source = SMOKE_SOURCE;

  // `passed` is the one evidence condition `computeSmokeSignal` does NOT return, so the drift
  // guard above cannot cover it. Anchor it here instead: both assignment sites must survive.
  assert.match(source, /results\.passed = true;/);
  assert.match(source, /results\.passed = false;/);
});
