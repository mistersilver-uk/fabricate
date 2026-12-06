// Mounted coverage for a closed iterative run's history: the lab's real
// `workpiece` runs driven to their step end by the lab's own resolver, built by the real
// `RunJournalBuilder` and drawn by `RunDetail`, with the verdict a press froze handed in.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { archiveRunTerms } from '../../src/systems/iterative/iterativeStepState.js';
import { iterativeStepEndVerdict } from '../../src/ui/presenters/iterative/iterativeVerdict.js';
import {
  WORKPIECE_GM,
  WORKPIECE_NOW,
  installWorkpieceEnv,
  workpieceListing,
  workpieceModel,
  workpieceRuns,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  HIDDEN_COUNTER,
  ITERATIVE_SCENARIOS,
  applyAttempt,
} from '../view-lab/world/labIterativeRuns.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-workpiece-record-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

/** The builder's and the verdict's localizer: the keyed stand-in, read when it is called. */
const keyed = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

const JOURNAL = 'FABRICATE.App.Journal';
const ITERATIVE = `${JOURNAL}.Iterative`;
const VERDICT = `${ITERATIVE}.Verdict`;
const verdictText = (name, data = {}) => localized(`${VERDICT}.${name}`, data);
const SPEARHEAD = 'Spearhead';
const SLAG = 'Slag';
const HEAT = 'Heat';
const STEP_ONE = 'Step 1';
const DRAW_EDGE = 'Draw out the edge';
const ROUGH_BLADE = 'Rough out the blade';
const INTEGRITY = 'Integrity';
const SHAPE = 'Shape';

const HIT = Object.freeze({ success: true, outcomeId: 'success', value: 14 });

/**
 * A state's run before and after one press of `actionId` ends its step: the active model the
 * press was drawn from, the closed model the reload lists, and the verdict the store freezes.
 */
function ended(state, actionId, options = {}) {
  const runs = workpieceRuns(state);
  const runId = ITERATIVE_SCENARIOS[state].runId;
  const listed = () =>
    workpieceListing({
      active: Object.values(runs.active),
      history: runs.history,
      localize: keyed,
      ...options,
    });
  const pressed = listed().activeRuns.find((entry) => entry.id === runId);
  const reply = applyAttempt({
    container: runs,
    run: runs.active[runId],
    actionId,
    attemptId: 'iw-record-press',
    check: HIT,
    now: WORKPIECE_NOW,
  });
  const closed = listed().history.find((entry) => entry.id === runId);
  const counters = closed.iterative.counters.map(({ counterId, label, value }) => ({
    counterId,
    label,
    value,
  }));
  const verdict = iterativeStepEndVerdict(
    pressed.iterative,
    { stepEnd: reply.iterative.stepEnd, counters },
    keyed
  );
  return { closed, verdict, pressed, stepEnd: reply.iterative.stepEnd, counters };
}

/** A journal that left `run` selected after the press that ended it, or `transient: false`. */
function journalFor(run, { verdict = null, transient = true } = {}) {
  const asked = [];
  return {
    asked,
    busyRunKey: '',
    busyRunId: '',
    commandError: null,
    commandResult: transient ? { runKey: run.key } : null,
    iterative: {
      noticeFor: () => null,
      verdictFor: (target) => {
        asked.push(target.id);
        return verdict;
      },
    },
  };
}

const mount = (run, journal = journalFor(run, { transient: false })) =>
  harness.mount({ run, journal, services: { getWorldTimeComponents: () => null } });
const query = (root, selector) => root.querySelector(selector);
const all = (root, selector) => [...root.querySelectorAll(selector)];
const before_ = (a, b) => Boolean(a.compareDocumentPosition(b) & 4);

/** What the closed record never draws: the step browser, action cards and the route strip. */
function assertNoLiveParts(root) {
  for (const selector of [
    '[data-stage-nav]',
    '[data-iterative-action]',
    '[data-outcome-ladder]',
    '[data-workpiece]',
  ])
    assert.ok(!query(root, selector), `${selector} is not drawn on a record`);
}

describe('A closed iterative record', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    installWorkpieceEnv();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('states the frozen verdict and its yields on the entry the ending press left selected', async () => {
    const { closed, verdict } = ended('iterative-finished', 'fitHilt');
    const journal = journalFor(closed, { verdict });
    const root = await mount(closed, journal);
    const notice = query(root, '[data-journal-verdict]');
    assert.equal(notice.getAttribute('data-journal-verdict'), 'succeeded');
    assert.equal(notice.getAttribute('data-notice-tone'), 'success');
    assert.ok(
      notice.textContent.includes(verdictText('SucceededSet', { set: SPEARHEAD, step: STEP_ONE }))
    );
    assert.ok(notice.textContent.includes(verdictText('Finished')));
    assert.ok(Boolean(query(notice, '.fa-flag-checkered')), 'the verdict keeps its glyph');
    const yields = all(notice, '[data-list-row]');
    assert.equal(yields.length, 1, 'the set it gives is one dense row');
    assert.ok(yields[0].textContent.includes(SPEARHEAD));
    assert.ok(
      yields[0].textContent.includes(localized(`${JOURNAL}.Quantity`, { n: 1 })),
      'the row states its quantity'
    );
    assert.match(query(yields[0], 'img').getAttribute('src'), /\S/, 'and draws its art');
    assert.ok(
      Boolean(query(notice, '.fab-notice-evidence')),
      'the yields sit in the evidence band'
    );
    assert.deepEqual(journal.asked, [closed.id]);
    // The verdict's yields own the produced rows, so Crafted is not drawn a second time.
    assert.ok(!query(root, '[data-history-items="produced"]'), 'Crafted is not drawn twice');
    assert.ok(!query(root, '[data-history-items="transient-produced"]'), 'not in the banner');
  });

  it('states a failed step with its set, and its bar full and in danger', async () => {
    const { closed, verdict } = ended('iterative-failed', 'hammer');
    const root = await mount(closed, journalFor(closed, { verdict }));
    const notice = query(root, '[data-journal-verdict]');
    assert.equal(notice.getAttribute('data-notice-tone'), 'danger');
    assert.ok(
      notice.textContent.includes(verdictText('FailedSet', { set: SLAG, step: DRAW_EDGE }))
    );
    assert.ok(
      notice.textContent.includes(
        verdictText('FailedBefore', { counter: INTEGRITY, goal: SHAPE, n: 100, value: 0 })
      )
    );
    assert.ok(notice.textContent.includes(verdictText('Leaves', { set: SLAG })));
    assert.equal(all(notice, '[data-list-row]').length, 1);
    const bars = all(root, '[data-iterative-record] [role="progressbar"]');
    assert.equal(bars.length, 2, 'one inert bar per step');
    assert.equal(bars[1].getAttribute('aria-valuenow'), '100', 'the failed bar is drawn full');
    assert.ok(
      bars[1].getAttribute('aria-valuetext') ===
        localized('FABRICATE.Common.StageBars.Failed.Several', { percent: 100, index: 2, count: 2 })
    );
    assert.equal(
      all(root, '[data-iterative-record] [data-stage-bars-state="danger"]').length,
      1,
      'only the failed step is in danger'
    );
    assertNoLiveParts(root);
  });

  it('names the counter a failure rule broke when the step has no goal to compare it with', async () => {
    const { pressed, stepEnd, counters } = ended('iterative-failed', 'hammer');
    const withGoal = iterativeStepEndVerdict(pressed.iterative, { stepEnd, counters }, keyed);
    assert.ok(
      withGoal.detail.includes(
        verdictText('FailedBefore', { counter: INTEGRITY, goal: SHAPE, n: 100, value: 0 })
      )
    );
    const bare = { ...pressed.iterative, goal: null };
    const { detail } = iterativeStepEndVerdict(bare, { stepEnd, counters }, keyed);
    assert.ok(detail.includes(verdictText('FailedReached', { counter: INTEGRITY, value: 0 })));
    assert.ok(!mentions(detail, `${VERDICT}.FailedBefore`));
  });

  it('states a failed step that leaves nothing with no yield rows', async () => {
    const { closed, verdict } = ended('iterative-failed-nothing', 'hammer');
    const root = await mount(closed, journalFor(closed, { verdict }));
    const notice = query(root, '[data-journal-verdict]');
    assert.ok(notice.textContent.includes(verdictText('Failed', { step: ROUGH_BLADE })));
    assert.ok(notice.textContent.includes(verdictText('LeavesNothing')));
    assert.ok(!query(notice, '[data-list-row]'), 'nothing is produced, so no yield is listed');
    assert.ok(!query(notice, '.fab-notice-evidence'), 'no empty evidence band');
  });

  it('reads the shipped verdict text on a later open, with no rule text', async () => {
    const { closed, verdict } = ended('iterative-failed', 'hammer');
    const root = await mount(closed, journalFor(closed, { verdict, transient: false }));
    const notice = query(root, '[data-journal-verdict]');
    assert.ok(mentions(notice.textContent, `${JOURNAL}.Verdict.failed`));
    assert.ok(!mentions(root.textContent, `${VERDICT}.FailedBefore`), 'no rule text');
    assert.ok(!query(notice, '[data-list-row]'), 'the frozen yields went with the verdict');
  });

  it('falls back to the shipped banner when no verdict was frozen', async () => {
    const { closed } = ended('iterative-failed', 'hammer');
    const root = await mount(closed, journalFor(closed, { verdict: null }));
    assert.ok(
      mentions(query(root, '[data-journal-verdict]').textContent, `${JOURNAL}.Verdict.failed`)
    );
  });

  it('adds the final counters, the sessions and the bars after the receipts, before This run', async () => {
    const run = workpieceModel('iterative-record', { localize: keyed });
    const root = await mount(run);
    assert.ok(!query(root, '[data-journal-verdict]'), 'a reopened success states no verdict');
    assert.ok(
      Boolean(query(root, '[data-history-items="produced"]')),
      'a reopened record keeps Crafted'
    );
    const order = [
      '[data-iterative-record] [data-iterative-counter]',
      '[data-iterative-record] [data-iterative-sessions]',
      '[data-iterative-record] [data-run-progress]',
      '[data-journal-this-run]',
      '[data-journal-guidance]',
    ].map((selector) => {
      const element = query(root, selector);
      assert.ok(Boolean(element), `${selector} is drawn`);
      return element;
    });
    for (const [index, element] of order.slice(1).entries())
      assert.ok(before_(order[index], element), `${index} precedes ${index + 1}`);
    const receipts = query(root, '[data-history-items]');
    assert.ok(before_(receipts, order[0]), 'the receipts come first');
    assert.deepEqual(
      all(root, '[data-iterative-counter]').map((element) => element.dataset.iterativeCounter),
      ['shape', 'finish', 'integrity', 'heat']
    );
    assert.ok(!query(root, '[data-iterative-record] .fab-meter'), 'a record draws no meter');
    assert.equal(
      query(root, '[data-iterative-sessions]').getAttribute('data-iterative-rows'),
      String(run.iterative.attempts.length)
    );
    assert.ok(
      query(root, '[data-player-detail-header]').textContent.includes(
        localized(`${ITERATIVE}.Meta.SessionsOne`, { count: 1 })
      )
    );
    assertNoLiveParts(root);
  });

  it('reads a landed attempt in a closed record as No check, beside a rolled one', async () => {
    const LANDED = { success: true, outcomeId: 'success', value: null, landed: true };
    const landed = (run) => {
      const log = run.steps[0].iterative.log;
      log[0].check = LANDED;
    };
    const run = workpieceModel('iterative-history', { mutate: landed, localize: keyed });
    const root = await mount(run);
    const checks = all(root, '[data-iterative-record] [data-iterative-session-check]');
    assert.ok(checks.length > 0, 'the record draws its sessions');
    assert.ok(checks.some((chip) => chip.dataset.iterativeSessionCheck === 'none'));
    assert.doesNotMatch(query(root, '[data-iterative-sessions]').textContent, /null/);
    harness.remount();
    const rolled = await mount(workpieceModel('iterative-history', { localize: keyed }));
    assert.ok(Boolean(query(rolled, '[data-iterative-session-check="checked"]')));
  });

  it('keeps a hidden counter from a player and marks it for the GM', async () => {
    const { closed: player, verdict } = ended('iterative-failed', 'hammer');
    const sentinels = [HIDDEN_COUNTER.label, HIDDEN_COUNTER.id, String(HIDDEN_COUNTER.value)];
    const root = await mount(player);
    const record = query(root, '[data-iterative-record]');
    for (const sentinel of sentinels)
      assert.ok(!root.outerHTML.includes(sentinel), `${sentinel} stays hidden on a later open`);
    assert.ok(record.textContent.includes(localized(`${ITERATIVE}.Meta.HiddenOne`, { count: 1 })));
    await harness.remount();
    const frozenRoot = await mount(player, journalFor(player, { verdict }));
    assert.ok(
      Boolean(query(frozenRoot, '[data-journal-verdict] [data-list-row]')),
      'verdict drawn'
    );
    for (const sentinel of sentinels)
      assert.ok(
        !frozenRoot.outerHTML.includes(sentinel),
        `${sentinel} stays hidden in the verdict`
      );
    await harness.remount();
    const gm = ended('iterative-failed', 'hammer', { viewer: WORKPIECE_GM }).closed;
    const gmRoot = await mount(gm);
    const hidden = query(gmRoot, `[data-iterative-counter="${HIDDEN_COUNTER.id}"]`);
    assert.ok(Boolean(hidden), 'the GM sees the hidden counter');
    assert.ok(mentions(hidden.textContent, `${ITERATIVE}.Counter.Hidden`));
    const gmRecord = query(gmRoot, '[data-iterative-record]').textContent;
    assert.ok(!mentions(gmRecord, `${ITERATIVE}.Meta.HiddenOne`));
    assert.ok(!mentions(gmRecord, `${ITERATIVE}.Meta.HiddenMany`));
  });

  it('draws no sessions table for a record with no attempts', async () => {
    const run = workpieceModel('iterative-record', {
      mutate: (target) => {
        target.status = 'cancelled';
        target.steps[0].iterative.log = [];
        target.steps[0].iterative.compacted = null;
      },
    });
    assert.equal(run.iterative.attempts.length, 0, 'the fixture lists no attempt');
    const root = await mount(run);
    assert.ok(Boolean(query(root, '[data-iterative-record]')), 'the record is drawn');
    assert.ok(!query(root, '[data-iterative-sessions]'), 'no empty table invites a first action');
  });

  it('draws neither the frozen verdict nor the record on a GM-closed or recovery run', async () => {
    const { closed, verdict } = ended('iterative-failed', 'hammer');
    const withRecovery = (status, extra = {}) => ({
      ...closed,
      recoveryEvidence: { status, required: false, effects: [], ...extra },
    });
    for (const run of [
      withRecovery('gmClosed'),
      withRecovery('recoveryRequired', { required: true }),
    ]) {
      const root = await mount(run, journalFor(run, { verdict }));
      assert.ok(!query(root, '[data-journal-verdict]'), `${run.recoveryEvidence.status} verdict`);
      assert.ok(!query(root, '[data-iterative-record]'), `${run.recoveryEvidence.status} record`);
      await harness.remount();
    }
  });

  it('draws a hidden caption with no visible counter, and no grid without either', async () => {
    const run = workpieceModel('iterative-record', { localize: keyed });
    const HIDDEN_CAPTION = 'caption supplied by the test';
    const withHidden = (hidden) => ({
      ...run,
      iterative: { ...run.iterative, counters: [], meta: { ...run.iterative.meta, hidden } },
    });
    const record = query(await mount(withHidden(HIDDEN_CAPTION)), '[data-iterative-record]');
    assert.ok(record.textContent.includes(HIDDEN_CAPTION));
    assert.equal(all(record, '[data-iterative-counter]').length, 0);
    await harness.remount();
    const bare = await mount(withHidden(''));
    assert.ok(!query(bare, '.counter-section-grid'), 'no counters and no caption draw no section');
  });

  it('draws the table for a log compacted to nothing, saying how many are not listed', async () => {
    const run = workpieceModel('iterative-record', { localize: keyed });
    const cut = { ...run, iterative: { ...run.iterative, attempts: [], compactedCount: 3 } };
    const table = query(await mount(cut), '[data-iterative-sessions]');
    assert.ok(Boolean(table), 'a compacted-only log still draws its table');
    assert.ok(table.textContent.includes(localized(`${ITERATIVE}.Attempts.EarlierMany`, { n: 3 })));
  });

  it('returns the table to its first page on another run', async () => {
    const run = workpieceModel('iterative-record', { localize: keyed });
    const attempts = Array.from({ length: 8 }, (_, index) => ({
      ...run.iterative.attempts[0],
      attempt: index + 1,
      sessionNumber: index + 1,
    }));
    const long = { ...run, iterative: { ...run.iterative, attempts } };
    const root = await mount(long);
    const rows = () => all(root, '[data-iterative-sessions] tbody tr');
    assert.equal(rows().length, 5, 'five a page');
    query(root, '[data-iterative-sessions] [data-pagination-next]').click();
    await new Promise((done) => setTimeout(done, 0));
    assert.equal(rows().length, 3, 'the second page');
    const other = { ...long, key: 'another-run' };
    await harness.setProps({ run: other, journal: journalFor(other, { transient: false }) });
    await new Promise((done) => setTimeout(done, 0));
    assert.equal(rows().length, 5, 'another run starts on its first page');
  });

  it('names the counters and the bars', async () => {
    const record = query(
      await mount(workpieceModel('iterative-record', { localize: keyed })),
      '[data-iterative-record]'
    );
    assert.ok(mentions(record.textContent, `${ITERATIVE}.Workpiece.Kicker`));
    assert.ok(
      mentions(query(record, '[data-run-progress]').textContent, `${JOURNAL}.Progress.Label`)
    );
  });

  it('draws no statuses row, and marks the THEN session from the archive’s labels alone', async () => {
    const run = workpieceModel('iterative-statuses-then', {
      iterative: 'statuses',
      mutate: (target) => {
        target.status = 'cancelled';
        archiveRunTerms(target);
      },
      localize: keyed,
    });
    assert.equal(run.iterative.statuses, null);
    const [stoked] = run.iterative.attempts;
    assert.deepEqual(
      stoked.everySessionChips.map((chip) => [chip.label, chip.title]),
      [
        [localized(`${ITERATIVE}.Chip.Subtract`, { counter: HEAT, amount: 3 }), ''],
        [localized(`${ITERATIVE}.Chip.Subtract`, { counter: INTEGRITY, amount: 2 }), ''],
      ],
      'a record reads no every-session description'
    );
    const root = await mount(run);
    assert.ok(Boolean(query(root, '[data-iterative-record]')), 'the record is drawn');
    assert.ok(!query(root, '[data-iterative-statuses]'), 'with no statuses row');
    assert.equal(all(root, '[data-iterative-sessions] [data-iterative-session-then]').length, 1);
  });

  it('draws the focus bar of a cancelled mid-step record empty', async () => {
    const base = workpieceModel('iterative-record', { localize: keyed });
    const stages = base.iterative.progress.stages.map((stage, index) =>
      index === base.iterative.focusStepIndex ? { ...stage, status: 'inProgress' } : stage
    );
    const run = {
      ...base,
      status: 'cancelled',
      derivedStatus: 'cancelled',
      iterative: { ...base.iterative, progress: { ...base.iterative.progress, stages } },
    };
    const bars = all(await mount(run), '[data-iterative-record] [role="progressbar"]');
    assert.equal(bars[run.iterative.focusStepIndex].getAttribute('aria-valuenow'), '0');
  });
});
