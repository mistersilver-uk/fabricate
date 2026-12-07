// Mounted coverage for RunDetail: recording a GM outcome for a native run whose result is uncertain.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { reconcileRetainedClaim } from '../../src/ui/svelte/apps/journal/runRecovery.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import {
  CLAIM,
  dialogParagraphs,
  PLAYER,
  nativeRun,
  factValue,
  press,
  text,
  withDialog,
} from '../helpers/runDetailFixtures.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const KEY = 'FABRICATE.App.Journal.';
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-run-detail-reconciliation-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

function services() {
  return { journal: { busyRunId: '', execute() {} }, getWorldTimeComponents: () => null };
}

describe('RunDetail Native Reconciliation', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  function gmServices(answer = { success: true }) {
    const calls = [];
    const bag = {
      ...services(),
      notify: (message) => {
        calls.push(['notify', message]);
      },
      reconcileUncertainJournalRun: (options) => {
        calls.push(['reconcile', options]);
        return Promise.resolve(answer);
      },
    };
    bag.journal.load = (quiet) => {
      calls.push(['load', quiet]);
    };
    return { bag, calls };
  }

  async function recordOutcome(target) {
    const control = target.querySelector('[data-journal-native-outcome]');
    assert.ok(Boolean(control), 'the active GM is offered Record outcome…');
    control.click();
    await new Promise((settle) => setTimeout(settle, 0));
    await new Promise((settle) => setTimeout(settle, 0));
  }

  it('records the chosen disposition once, then notifies and re-reads the Journal', async () => {
    const { bag, calls } = gmServices();
    await withDialog(press('reconciled'), async (dialogs) => {
      const target = await harness.mount({
        run: nativeRun(),
        now: 200,
        services: bag,
        journal: bag.journal,
      });
      const control = target.querySelector(
        ':scope [data-journal-recovery-evidence] [data-journal-native-outcome]'
      );
      assert.equal(
        text(control),
        localized(`${KEY}NativeRecovery.Action`) + localized(`${KEY}NativeRecovery.ActionHint`)
      );
      await recordOutcome(target);
      assert.equal(dialogs.length, 1);
      assert.deepEqual(
        dialogs[0].buttons.map((button) => button.action),
        ['reconciled', 'abandoned', 'cancel']
      );
      assert.equal(dialogs[0].buttons.find((button) => button.default)?.action, 'cancel');
      assert.equal(dialogs[0].window.title, localized(`${KEY}NativeRecovery.Title`));
      assert.deepEqual(
        dialogs[0].buttons.map((button) => button.label),
        ['Reconciled', 'Abandoned', 'Cancel'].map((key) => localized(`${KEY}NativeRecovery.${key}`))
      );
      assert.deepEqual(
        dialogParagraphs(dialogs[0]),
        ['Detail', 'Inspect', 'Effect'].map((key) => localized(`${KEY}NativeRecovery.${key}`))
      );
      assert.deepEqual(calls, [
        [
          'reconcile',
          {
            actorUuid: 'Actor.native',
            runType: 'salvage',
            runId: 'salvage-native',
            disposition: 'reconciled',
          },
        ],
        [
          'notify',
          localized(`${KEY}NativeRecovery.Closed`, {
            disposition: localized(`${KEY}Recovery.Disposition.reconciled`),
          }),
        ],
        ['load', true],
      ]);
    });
  });

  it('notifies a refusal by its localized reason and re-reads the Journal', async () => {
    const { bag, calls } = gmServices({ success: false, reason: 'run-not-uncertain' });
    await withDialog(press('abandoned'), async () => {
      const target = await harness.mount({
        run: nativeRun(),
        now: 200,
        services: bag,
        journal: bag.journal,
      });
      await recordOutcome(target);
      assert.equal(calls[0][1].disposition, 'abandoned');
      assert.deepEqual(calls.slice(1), [
        ['notify', localized(`${KEY}Reason.RunNotUncertain`)],
        ['load', true],
      ]);
    });
  });

  for (const [label, respond] of [
    [
      'Enter, which presses the default',
      (options) => options.buttons.find((button) => button.default)?.callback?.(),
    ],
    ['Cancel', press('cancel')],
    ['closing the window', (options) => options.close?.()],
  ]) {
    it(`records nothing on ${label}`, async () => {
      const { bag, calls } = gmServices();
      await withDialog(respond, async (dialogs) => {
        const target = await harness.mount({
          run: nativeRun(),
          now: 200,
          services: bag,
          journal: bag.journal,
        });
        await recordOutcome(target);
        assert.equal(dialogs.length, 1);
        assert.deepEqual(calls, []);
        assert.ok(!target.querySelector('[data-journal-native-outcome]').hasAttribute('aria-busy'));
      });
    });
  }

  it('opens one dialog for a double click and shows the control busy while recording', async () => {
    let answer = null;
    let release = null;
    const { bag, calls } = gmServices();
    bag.reconcileUncertainJournalRun = (options) => {
      calls.push(['reconcile', options]);
      return new Promise((settle) => (release = () => settle({ success: true })));
    };
    await withDialog(
      (options) => (answer = options),
      async (dialogs) => {
        const target = await harness.mount({
          run: nativeRun(),
          now: 200,
          services: bag,
          journal: bag.journal,
        });
        const control = target.querySelector('[data-journal-native-outcome]');
        control.click();
        control.click();
        await new Promise((settle) => setTimeout(settle, 0));
        assert.equal(dialogs.length, 1, 'the second click opens no second dialog');
        press('reconciled')(answer);
        await new Promise((settle) => setTimeout(settle, 0));
        assert.equal(control.getAttribute('aria-busy'), 'true');
        assert.ok(text(control).startsWith(localized(`${KEY}Actions.Working`)));
        assert.ok(!mentions(text(control), `${KEY}NativeRecovery.Action`));
        control.click();
        release();
        await new Promise((settle) => setTimeout(settle, 0));
        await new Promise((settle) => setTimeout(settle, 0));
        assert.equal(dialogs.length, 1);
        assert.equal(calls.filter(([kind]) => kind === 'reconcile').length, 1);
        assert.ok(!control.hasAttribute('aria-busy'));
      }
    );
  });

  it('offers no control to a player or to a GM who is not the active GM', async () => {
    for (const run of [
      nativeRun({ activeGM: false, viewer: PLAYER }),
      nativeRun({ activeGM: false }),
    ]) {
      const target = await harness.mount({ run, now: 200, services: services() });
      assert.ok(
        Boolean(target.querySelector('[data-journal-recovery-evidence]')),
        'the receipts still show'
      );
      assert.ok(!target.querySelector('[data-journal-native-outcome]'), 'but no control');
      harness.remount();
    }
  });

  it('keeps Release claim… in the notice and Record outcome… at the receipts foot', async () => {
    const target = await harness.mount({
      run: nativeRun({ claim: CLAIM }),
      now: 200,
      services: services(),
    });
    const notice = target.querySelector(':scope [data-journal-recovery] [data-notice-action]');
    assert.equal(text(notice), localized(`${KEY}Recovery.Action`));
    const evidence = target.querySelector('[data-journal-recovery-evidence]');
    assert.ok(Boolean(evidence.querySelector('[data-journal-native-outcome]')));
    assert.ok(!evidence.querySelector('[data-notice-action]'));
  });

  it('renders a closed history entry with its uncertain receipts, who closed it and the note', async () => {
    const closed = {
      disposition: 'abandoned',
      userId: 'gm-1',
      userName: 'Morgan',
      note: 'Counted the scrap',
    };
    const run = nativeRun({ closed });
    assert.equal(run.recoveryEvidence.status, 'gmClosed');
    const target = await harness.mount({ run, now: 200, services: services() });
    const history = target.querySelector('[data-journal-history-detail]');
    const evidence = history.querySelector('[data-journal-recovery-evidence]');
    assert.ok(Boolean(evidence), 'the receipts render on the history face');
    const awards = evidence.querySelector('[data-effect-phase="applying"]');
    assert.match(awards.textContent, /Scrap/, 'the uncertain award keeps its receipt');
    assert.ok(mentions(awards.textContent, `${KEY}Notice.Effect`));
    assert.ok(
      !history.querySelector('[data-history-items="produced"]'),
      'never listed as recovered'
    );
    assert.ok(!target.querySelector('[data-journal-recovery]'), 'and no recovery notice');
    assert.ok(!target.querySelector('[data-journal-native-outcome]'));
    assert.equal(
      factValue(evidence, localized(`${KEY}NativeRecovery.ClosedBy`)),
      `${closed.userName} · ${localized(`${KEY}Recovery.Disposition.abandoned`)}`
    );
    assert.equal(factValue(evidence, localized(`${KEY}NativeRecovery.GmNote`)), closed.note);
    assert.equal(
      text(target.querySelector('[data-journal-guidance]')),
      localized(`${KEY}History.ClosedGmReconciled`, { count: 0 })
    );
  });

  it('offers Record outcome only when the authority flag is exactly true', async () => {
    const run = nativeRun();
    for (const actions of [
      undefined,
      { reconcileUncertain: 'yes' },
      { reconcileUncertain: false },
    ]) {
      const target = await harness.mount({
        run: { ...run, actions },
        now: 200,
        services: services(),
      });
      assert.ok(Boolean(target.querySelector('[data-journal-recovery-evidence]')));
      assert.ok(!target.querySelector('[data-journal-native-outcome]'), String(actions));
      harness.remount();
    }
  });

  for (const [label, disposition, answer, expected] of [
    [
      'the abandoned disposition',
      'abandoned',
      { success: true },
      localized(`${KEY}NativeRecovery.Closed`, {
        disposition: localized(`${KEY}Recovery.Disposition.abandoned`),
      }),
    ],
    [
      'a refusal that names no reason',
      'reconciled',
      { success: false },
      localized(`${KEY}NativeRecovery.CloseFailed`),
    ],
  ])
    it(`notifies ${label} and re-reads the Journal`, async () => {
      const { bag, calls } = gmServices(answer);
      await withDialog(press(disposition), async () => {
        const target = await harness.mount({
          run: nativeRun(),
          now: 200,
          services: bag,
          journal: bag.journal,
        });
        await recordOutcome(target);
        assert.equal(calls[0][1].disposition, disposition);
        assert.deepEqual(calls.slice(1), [
          ['notify', expected],
          ['load', true],
        ]);
      });
    });

  it('refuses to release a claim with a disposition the authority does not honour', async () => {
    const calls = [];
    const services = {
      reconcileJournalRunAuthority: (options) => {
        calls.push(options);
      },
    };
    const outcome = await reconcileRetainedClaim({
      claim: CLAIM,
      disposition: 'bogus',
      services,
      localize: (key) => game.i18n.localize(key),
    });
    assert.deepEqual(outcome, {
      success: false,
      message: localized(`${KEY}Recovery.InvalidDisposition`),
    });
    assert.deepEqual(calls, []);
  });

  it('names no disposition for a closed entry whose disposition is unknown', async () => {
    const closed = { disposition: 'abandoned', userId: 'gm-1', userName: 'Morgan', note: null };
    const run = nativeRun({ closed });
    const target = await harness.mount({
      run: { ...run, gmReconciliation: { ...run.gmReconciliation, disposition: 'bogus' } },
      now: 200,
      services: services(),
    });
    const evidence = target.querySelector('[data-journal-recovery-evidence]');
    assert.equal(
      factValue(evidence, localized(`${KEY}NativeRecovery.ClosedBy`)),
      `${closed.userName} ·`
    );
  });

  it('names an unknown closer as a GM and omits an absent note', async () => {
    const run = nativeRun({
      closed: { disposition: 'reconciled', userId: 'gm-1', userName: null },
    });
    const target = await harness.mount({ run, now: 200, services: services() });
    const evidence = target.querySelector('[data-journal-recovery-evidence]');
    assert.equal(
      factValue(evidence, localized(`${KEY}NativeRecovery.ClosedBy`)),
      `${localized(`${KEY}NativeRecovery.ClosedByUnknown`)} · ${localized(`${KEY}Recovery.Disposition.reconciled`)}`
    );
    assert.equal(factValue(evidence, localized(`${KEY}NativeRecovery.GmNote`)), undefined);
  });
});
