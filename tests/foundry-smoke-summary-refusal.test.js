import assert from 'node:assert/strict';
import test from 'node:test';

import {
  computeSmokeSignal,
  describeSmokeSummaryRefusal,
  explainSmokeSummaryRefusal,
  renderNote,
  SMOKE_ATTRIBUTION_STEPS,
  SMOKE_REFUSAL_CONDITIONS,
  SMOKE_SUMMARY_NOTES,
  TRANSIENT_TEARDOWN_SKIP_PREFIX,
} from '../scripts/lib/foundrySmokeSignal.js';

// Every field at its accepting value. Each fixture below patches ONLY the field it is about.
const ACCEPTING_SUMMARY = Object.freeze({
  passed: true,
  stepFailures: 0,
  consoleErrorCount: 0,
  degraded: false,
  rendererCrashed: false,
});

const refusalFor = (patch) => explainSmokeSummaryRefusal({ ...ACCEPTING_SUMMARY, ...patch });
const describeFor = (patch) => describeSmokeSummaryRefusal({ ...ACCEPTING_SUMMARY, ...patch });

const NOTES = SMOKE_SUMMARY_NOTES;

// The ids the message headed each condition block with, parsed back out. A structural read: one
// heading line per condition, whatever the prose beside it says.
const namedConditions = (message) =>
  message
    .split('\n')
    .map((line) => /^ {2}(\w+): /.exec(line))
    .filter(Boolean)
    .map((match) => match[1]);

const detailOf = (description, id) => description.details.find((detail) => detail.id === id);

// The gate's five-condition predicate, restated with its OWN `!==` comparisons so this file can
// compute the expected answer independently of the builder it is testing.
const CONDITION_TRIPPED = Object.freeze({
  passed: (summary) => summary.passed !== true,
  stepFailures: (summary) => summary.stepFailures !== 0,
  consoleErrorCount: (summary) => summary.consoleErrorCount !== 0,
  degraded: (summary) => summary.degraded !== false,
  rendererCrashed: (summary) => summary.rendererCrashed !== false,
});
const CONDITION_ORDER = Object.keys(CONDITION_TRIPPED);
const OFF_NOMINAL = Object.freeze({
  passed: false,
  stepFailures: 3,
  consoleErrorCount: 2,
  degraded: true,
  rendererCrashed: true,
});
// The second sweep: every condition ABSENT rather than present-and-off-nominal. It has to cover all
// five, not just the two counts, because the oracle above is itself under test here.
const ABSENT = Object.freeze(Object.fromEntries(CONDITION_ORDER.map((name) => [name, undefined])));
const trippedConditions = (summary) =>
  CONDITION_ORDER.filter((name) => CONDITION_TRIPPED[name](summary));

test('the condition and note id tables are frozen and agree with the predicate order', () => {
  assert.ok(Object.isFrozen(SMOKE_REFUSAL_CONDITIONS));
  assert.ok(Object.isFrozen(SMOKE_SUMMARY_NOTES));
  assert.ok(Object.isFrozen(SMOKE_ATTRIBUTION_STEPS));
  assert.deepEqual(Object.values(SMOKE_REFUSAL_CONDITIONS), CONDITION_ORDER);
  for (const [key, id] of Object.entries(SMOKE_SUMMARY_NOTES)) assert.equal(id, key);
});

// Never silent, never partial. "At least one condition" would permit a first-match-wins builder
// that names only the verdict on the real incident summary.
test('explainSmokeSummaryRefusal names every tripped condition, over all 31 combinations', () => {
  for (const offNominalValues of [OFF_NOMINAL, ABSENT]) {
    for (let mask = 1; mask < 32; mask++) {
      const patch = {};
      for (const [index, name] of CONDITION_ORDER.entries()) {
        if (mask & (1 << index)) patch[name] = offNominalValues[name];
      }
      const summary = { ...ACCEPTING_SUMMARY, ...patch };
      const expected = trippedConditions(summary);
      assert.ok(expected.length > 0, `mask ${mask} must trip the predicate`);
      const label = `mask ${mask} with ${JSON.stringify(patch)}`;
      assert.deepEqual(describeSmokeSummaryRefusal(summary).conditions, expected, label);
      assert.deepEqual(namedConditions(explainSmokeSummaryRefusal(summary)), expected, label);
    }
  }
});

test('describeSmokeSummaryRefusal reports each condition with the value it measured', () => {
  const measured = (patch, id) => detailOf(describeFor(patch), id).value;
  assert.equal(measured({ passed: false }, 'passed'), 'false');
  assert.equal(measured({ stepFailures: 4 }, 'stepFailures'), '4');
  assert.equal(measured({ consoleErrorCount: 12 }, 'consoleErrorCount'), '12');
  assert.equal(measured({ degraded: true }, 'degraded'), 'true');
  assert.equal(measured({ rendererCrashed: true }, 'rendererCrashed'), 'true');
  // The rendered heading line carries that same value, one line per condition.
  assert.match(refusalFor({ stepFailures: 4 }), /^ {2}stepFailures: 4 — /m);
});

// An absent scalar trips `!== 0` and must NOT be rendered as `0`: "stepFailures: 0" beside a
// refusal reads as a gate defect, and it is the shape a stale or truncated summary.json takes.
test('an absent or non-numeric signal is reported as unrecorded with the absent-signal note', () => {
  const unrecorded = (patch, id) => {
    const detail = detailOf(describeFor(patch), id);
    // `passed` keeps its own verdict note for an absent value (asserted below).
    if (id !== 'passed') {
      assert.equal(detail.noteId, NOTES.absentSignal, `${id} with ${JSON.stringify(patch)}`);
    }
    // The heading line carries the same value the structure does, never a zero.
    assert.ok(refusalFor(patch).includes(`  ${id}: ${detail.value} — `));
    assert.notEqual(detail.value, '0');
    return detail.value;
  };
  const sentinel = unrecorded({ stepFailures: undefined }, 'stepFailures');
  for (const value of [undefined, null, '3', NaN]) {
    assert.equal(unrecorded({ stepFailures: value }, 'stepFailures'), sentinel);
    assert.equal(unrecorded({ consoleErrorCount: value }, 'consoleErrorCount'), sentinel);
  }
  assert.equal(unrecorded({ passed: undefined }, 'passed'), sentinel);
  assert.equal(unrecorded({ degraded: 'yes' }, 'degraded'), sentinel);
  assert.equal(unrecorded({ rendererCrashed: 1 }, 'rendererCrashed'), sentinel);
});

// A `not recorded` VALUE next to a note describing what a RECORDED value means asserts as observed
// exactly what went unobserved.
const RECORDED_NOTE = Object.freeze({
  stepFailures: NOTES.stepFailuresRecorded,
  consoleErrorCount: NOTES.consoleErrorsRecorded,
  degraded: NOTES.degradedRecorded,
  rendererCrashed: NOTES.rendererCrashedRecorded,
});
test('an unrecorded signal never carries a recorded value note, and a recorded one never the absent note', () => {
  for (const [id, recordedNote] of Object.entries(RECORDED_NOTE)) {
    const absent = describeFor({ [id]: undefined });
    assert.equal(detailOf(absent, id).noteId, NOTES.absentSignal);
    assert.ok(!absent.notes.includes(recordedNote), `${id}: absent must not carry ${recordedNote}`);

    const recorded = describeFor({ [id]: OFF_NOMINAL[id] });
    assert.equal(detailOf(recorded, id).noteId, recordedNote);
    assert.ok(!recorded.notes.includes(NOTES.absentSignal));
  }
  // `passed` is deliberately NOT routed through the absent-signal note: an absent verdict is as
  // unsuccessful as a false one, so narrowing it would replace a precise statement with a weaker one.
  assert.equal(
    detailOf(describeFor({ passed: undefined }), 'passed').noteId,
    NOTES.verdictNotSuccessful
  );
  assert.equal(
    detailOf(describeFor({ passed: false }), 'passed').noteId,
    NOTES.verdictNotSuccessful
  );
});

test('explainSmokeSummaryRefusal quotes the failing steps and the un-waived console errors', () => {
  const consoleError = "pageerror: Cannot read properties of undefined (reading 'INTERFACE')";
  const patch = {
    stepFailures: 2,
    consoleErrorCount: 1,
    steps: [
      { step: 'screenshot-manager', passed: false, error: 'locator timeout' },
      { step: 'craft-item-phase', passed: true },
      { step: 'player-journal', passed: false },
    ],
    consoleErrors: [consoleError],
  };
  const description = describeFor(patch);
  assert.deepEqual(detailOf(description, 'stepFailures').evidence.quoted, [
    'screenshot-manager: locator timeout',
    'player-journal: failed',
  ]);
  assert.deepEqual(detailOf(description, 'consoleErrorCount').evidence.quoted, [consoleError]);

  const message = refusalFor(patch);
  assert.ok(message.includes(`    - ${consoleError}`));
  assert.ok(message.includes('    - screenshot-manager: locator timeout'));
  assert.ok(!message.includes('craft-item-phase'), 'a passing step is not evidence of a failure');
});

// `degraded` and `rendererCrashed` both fire on runs that PASSED and exited 0, so neither may
// describe the run as having failed — and each still needs something quotable, or a plain note
// that the summary recorded nothing for it.
test('degraded and rendererCrashed carry their own evidence', () => {
  const teardown = `${TRANSIENT_TEARDOWN_SKIP_PREFIX}target closed`;
  const degraded = detailOf(
    describeFor({
      degraded: true,
      steps: [
        // A SKIPPED step that is NOT a tolerated teardown.
        { step: 'license-check', passed: true, skipped: true },
        { step: 'craft-item-phase', passed: true },
        { step: 'player-journal', passed: true, skipped: true, error: teardown },
      ],
    }),
    'degraded'
  );
  assert.deepEqual(degraded.evidence.quoted, [`player-journal: ${teardown}`]);

  const crash = detailOf(describeFor({ rendererCrashed: true }), 'rendererCrashed');
  assert.equal(crash.evidence.noteId, NOTES.noPerStepRecord);
  assert.equal(crash.evidence.quoted, undefined);

  // A `degraded: true` summary whose steps array records no tolerated teardown says so.
  const empty = detailOf(describeFor({ degraded: true, steps: [] }), 'degraded');
  assert.equal(empty.evidence.noteId, NOTES.noToleratedTeardown);
});

// Neither flag fails a run BY ITSELF, and a refusal for one must not claim anything about the exit
// code; the notes for the two flags are the recorded-flag notes, not a failure statement.
test('the degraded and rendererCrashed notes are the flag notes even when the run also failed', () => {
  const alsoFailed = describeFor({
    passed: false,
    stepFailures: 2,
    degraded: true,
    rendererCrashed: true,
    steps: [
      { step: 'boot-and-join', passed: false, error: 'locator timeout' },
      { step: 'screenshot-manager', passed: false, error: 'assertion' },
      {
        step: 'player-journal',
        passed: true,
        skipped: true,
        error: `${TRANSIENT_TEARDOWN_SKIP_PREFIX}target closed`,
      },
    ],
  });
  assert.equal(detailOf(alsoFailed, 'degraded').noteId, NOTES.degradedRecorded);
  assert.equal(detailOf(alsoFailed, 'rendererCrashed').noteId, NOTES.rendererCrashedRecorded);
  assert.deepEqual(detailOf(alsoFailed, 'stepFailures').evidence.quoted, [
    'boot-and-join: locator timeout',
    'screenshot-manager: assertion',
  ]);
});

// An early phase abort writes `passed: false` with all four signals clean.
test('a bare passed:false is explained as an abort, and points at other conditions when present', () => {
  const bare = describeFor({ passed: false });
  assert.deepEqual(bare.conditions, ['passed']);
  assert.equal(detailOf(bare, 'passed').evidence.noteId, NOTES.verdictAbortedBeforeGates);
  assert.deepEqual(namedConditions(refusalFor({ passed: false })), ['passed']);

  const withOthers = describeFor({ passed: false, consoleErrorCount: 3 });
  assert.equal(detailOf(withOthers, 'passed').evidence.noteId, NOTES.verdictFollowsFromBelow);
});

test('explainSmokeSummaryRefusal caps each excerpt at five entries with a more-count tail', () => {
  const errorsOfLength = (count) =>
    Array.from({ length: count }, (_, index) => `console-error-${index + 1}`);
  const evidenceFor = (count) =>
    detailOf(
      describeFor({ consoleErrorCount: count, consoleErrors: errorsOfLength(count) }),
      'consoleErrorCount'
    ).evidence;

  const five = evidenceFor(5);
  assert.deepEqual(five.quoted, errorsOfLength(5));
  assert.equal(five.more, 0, 'exactly five entries needs no truncation tail');
  assert.ok(
    !refusalFor({ consoleErrorCount: 5, consoleErrors: errorsOfLength(5) }).includes('more)')
  );

  const six = evidenceFor(6);
  assert.deepEqual(six.quoted, errorsOfLength(5), 'the sixth entry is truncated away');
  assert.equal(six.more, 1);
  const message = refusalFor({ consoleErrorCount: 6, consoleErrors: errorsOfLength(6) });
  assert.ok(!message.includes('console-error-6'));
  assert.match(message, /^ {4}\(\+1 more\)$/m);
});

test('explainSmokeSummaryRefusal survives absent, null, and non-array evidence fields', () => {
  for (const value of [undefined, null, 'not an array', 42, {}]) {
    const summary = {
      ...ACCEPTING_SUMMARY,
      passed: false,
      stepFailures: 1,
      consoleErrorCount: 1,
      degraded: true,
      rendererCrashed: true,
      steps: value,
      consoleErrors: value,
      waivedConsoleErrors: value,
    };
    const description = describeSmokeSummaryRefusal(summary);
    assert.deepEqual(description.conditions, CONDITION_ORDER);
    assert.deepEqual(namedConditions(explainSmokeSummaryRefusal(summary)), CONDITION_ORDER);
    assert.equal(description.waivedCount, 0);
    assert.equal(detailOf(description, 'stepFailures').evidence.noteId, NOTES.noFailingStep);
    assert.equal(detailOf(description, 'consoleErrorCount').evidence.noteId, NOTES.noConsoleError);
  }
  // And the whole summary being absent is not a crash either.
  assert.equal(typeof explainSmokeSummaryRefusal(undefined), 'string');
  assert.equal(typeof explainSmokeSummaryRefusal(null), 'string');
  assert.deepEqual(describeSmokeSummaryRefusal(undefined).conditions, CONDITION_ORDER);
});

// `waivedConsoleErrors` is a `string[]`, not a count.
test('describeSmokeSummaryRefusal counts the suppressed console errors', () => {
  const waivedNote = (waivedConsoleErrors) => {
    const description = describeFor({ passed: false, waivedConsoleErrors });
    return {
      count: description.waivedCount,
      noted: description.notes.includes(NOTES.waivedSuppressed),
    };
  };
  assert.deepEqual(waivedNote(['favicon 404', 'pageerror: minimum resolution']), {
    count: 2,
    noted: true,
  });
  // ONE waived error still notes it: `waivedCount > 0` weakened to `> 1` goes silent at one.
  assert.deepEqual(waivedNote(['favicon 404']), { count: 1, noted: true });
  for (const none of [[], undefined, 'not an array']) {
    assert.deepEqual(waivedNote(none), { count: 0, noted: false });
  }
  // The rendered message carries the count, one waived line only when there is one.
  const suppression = /suppressed (\d+) waived console error/;
  assert.equal(
    suppression.exec(refusalFor({ passed: false, waivedConsoleErrors: ['a', 'b'] }))?.[1],
    '2'
  );
  assert.equal(suppression.exec(refusalFor({ passed: false })), null);
});

// The gate reads ONE summary and therefore cannot attribute what it read to a head.
test('every refusal states the merge-base attribution procedure', () => {
  const expectedSteps = [
    'mergeBase',
    'listTargets',
    'saveBranchResults',
    'switchToBase',
    'rerunScoped',
    'compare',
  ];
  assert.deepEqual(
    SMOKE_ATTRIBUTION_STEPS.map((step) => step.id),
    expectedSteps
  );

  for (const patch of [{ passed: false }, { stepFailures: 1 }, { rendererCrashed: true }]) {
    const description = describeFor(patch);
    assert.deepEqual(description.procedure, expectedSteps, 'every step, in order');
    // Rendered line order matches the structure: header, the commands in order, then the caveats.
    const message = refusalFor(patch);
    const lines = message.split('\n');
    const at = (text) => lines.indexOf(text.split('\n', 1)[0]);
    const commandAt = SMOKE_ATTRIBUTION_STEPS.map((step) => lines.indexOf(`    ${step.command}`));
    const header = at(renderNote(NOTES.attributionOneSummary, description));
    const absent = at(renderNote(NOTES.attributionAbsentLabel, description));
    const ambient = at(renderNote(NOTES.attributionAmbientNoise, description));
    assert.ok(header >= 0 && commandAt[0] > header, 'header precedes the commands');
    assert.deepEqual(
      commandAt,
      commandAt.map((_, index) => commandAt[0] + index),
      'commands are contiguous, in order'
    );
    assert.ok(absent > commandAt.at(-1) && ambient > absent, 'caveats follow the commands');

    // Each executable step is rendered, as one four-space-indented line, in order.
    const commandLines = lines.filter((line) =>
      SMOKE_ATTRIBUTION_STEPS.some((step) => line === `    ${step.command}`)
    );
    assert.deepEqual(
      commandLines,
      SMOKE_ATTRIBUTION_STEPS.map((step) => `    ${step.command}`)
    );
    // THE PROFILE TRAP. The summary this gate reads is written by the scoped `screenshots`
    // profile, never the default/full `test:foundry` profile.
    for (const step of SMOKE_ATTRIBUTION_STEPS) {
      assert.ok(!/npm run test:foundry(?!:screenshots)/.test(step.command), step.id);
    }
    assert.ok(
      SMOKE_ATTRIBUTION_STEPS.find((step) => step.id === 'rerunScoped').command.includes(
        '--target-labels='
      )
    );
    assert.ok(!/npm run test:foundry(?!:screenshots)/.test(message));
  }
});

// The structure is the source of every rendered block: nothing is rendered that it does not list.
test('every detail heading and every listed note is rendered, with no undefined text', () => {
  const patch = {
    passed: false,
    stepFailures: 1,
    consoleErrorCount: 1,
    degraded: true,
    rendererCrashed: true,
    steps: [{ step: 'boot', passed: false, error: 'x' }],
    consoleErrors: ['boom'],
    waivedConsoleErrors: ['w'],
  };
  for (const variant of [patch, { ...patch, stepFailures: undefined, steps: [] }, {}]) {
    const description = describeFor(variant);
    const message = refusalFor(variant);
    const lines = message.split('\n');
    for (const detail of description.details) {
      const prefix = `  ${detail.id}: ${detail.value} — `;
      const heading = lines.find((line) => line.startsWith(prefix));
      assert.ok(heading, `${detail.id} heading`);
      assert.ok(heading.slice(prefix.length).trim().length > 0, `${detail.id} has text`);
    }
    assert.ok(lines.every((line) => !line.includes('undefined')));
    for (const id of description.notes) {
      assert.ok(message.includes(renderNote(id, description)), `${id} is rendered`);
    }
  }
});

// A step `error` may carry a stack, so an evidence entry may be multi-line.
test('explainSmokeSummaryRefusal indents the continuation lines of a multi-line entry', () => {
  const entry = 'pageerror: boom\n  degraded: at Object.<anonymous> (foundry.js:1:1)';
  const patch = { consoleErrorCount: 1, consoleErrors: [entry] };
  const message = refusalFor(patch);
  assert.deepEqual(describeFor(patch).conditions, ['consoleErrorCount']);
  assert.deepEqual(namedConditions(message), ['consoleErrorCount']);
  const [first, ...rest] = entry.split('\n');
  assert.ok(message.split('\n').includes(`    - ${first}`));
  for (const line of rest)
    assert.ok(
      message.split('\n').includes(`      ${line}`),
      'continuation is indented under its entry'
    );
});

// The builder re-derives "which condition tripped" in a different file from the predicate that
// decides whether to refuse — two encodings of one truth, guarded by test rather than by structure.
test('explainSmokeSummaryRefusal quotes exactly the steps computeSmokeSignal counted', () => {
  const teardown = `${TRANSIENT_TEARDOWN_SKIP_PREFIX}target closed`;
  const results = {
    steps: [
      { step: 'boot', passed: true },
      { step: 'screenshot-manager', passed: false, error: 'locator timeout' },
      { step: 'craft-item-phase', passed: false, error: 'assertion' },
      { step: 'player-journal', passed: true, skipped: true, error: teardown },
    ],
    consoleErrors: ['boom'],
  };
  const signal = computeSmokeSignal(results);
  assert.deepEqual(signal, { stepFailures: 2, consoleErrorCount: 1, degraded: true });

  const description = describeSmokeSummaryRefusal({
    ...ACCEPTING_SUMMARY,
    ...signal,
    passed: false,
    ...results,
  });
  const failing = detailOf(description, 'stepFailures').evidence.quoted;
  assert.equal(failing.length, signal.stepFailures);
  assert.deepEqual(failing, ['screenshot-manager: locator timeout', 'craft-item-phase: assertion']);
  // The one tolerated-teardown quote `degraded` is entitled to.
  assert.deepEqual(detailOf(description, 'degraded').evidence.quoted, [
    `player-journal: ${teardown}`,
  ]);
});
