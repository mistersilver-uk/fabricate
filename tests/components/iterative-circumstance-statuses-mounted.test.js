// Mounted coverage for the Workpiece's circumstance banner beneath its statuses row:
// each banner state over a library with statuses, drawn by `RunDetail` from the lab's real runs,
// the unworked states titled on the well with no chip and the ended step still showing its row.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { iterativeFocusTarget } from '../../src/ui/presenters/iterative/iterativeFocusTarget.js';
import {
  WORKPIECE_NOW,
  installWorkpieceEnv,
  workpieceModel,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-circumstance-statuses-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

/** A journal with no notice, press or pick, so only the run's own state is drawn. */
const journal = {
  busyRunKey: '',
  busyRunId: '',
  commandError: null,
  iterative: {
    pressed: null,
    settled: null,
    noticeFor: () => null,
    isOtherWindow: () => false,
    focusTarget: iterativeFocusTarget,
    materialPicks: () => ({}),
  },
};

const K = (key) => `FABRICATE.App.Journal.Iterative.${key}`;
const REST_LABEL = 'Tempering';
const REST_OVER = localized('FABRICATE.App.Journal.Status.restOver', { label: REST_LABEL });
/** Each case's banner state, the lab world it is drawn over, and the title it reads. */
const CASES = [
  ['working', 'statuses', ''],
  ['ended', 'statuses', localized(K('Card.Ended'))],
  ['resting', 'restingStatuses', localized(K('Card.Resting'), { label: REST_LABEL, when: '' })],
  ['due', 'restingStatuses', REST_OVER],
];

const mountState = (state, iterative) =>
  harness.mount({
    run: workpieceModel(`iterative-circumstance-${state}`, { iterative }),
    journal,
    services: { getWorldTimeComponents: () => null },
    now: WORKPIECE_NOW,
  });

describe('The circumstance banner beneath the statuses row', () => {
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

  for (const [state, iterative, title] of CASES) {
    it(`draws the ${state} banner straight after the statuses row`, async () => {
      const root = await mountState(state, iterative);
      const row = root.querySelector(':scope [data-iterative-step-card] [data-iterative-statuses]');
      assert.ok(Boolean(row), 'the statuses row is drawn');
      assert.ok(row.hasAttribute('data-iterative-statuses-empty'), 'none active');
      assert.equal(
        row.textContent.trim(),
        `${localized(K('Statuses.Kicker'))} ${localized(K('Statuses.None'))}`
      );
      const banner = row.nextElementSibling;
      assert.ok(banner.matches('.fab-well'), 'the banner follows the row');
      assert.equal(banner.getAttribute('data-iterative-circumstance-state'), state);
      assert.equal(
        banner.getAttribute('aria-label'),
        localized(K('Circumstance.Kicker')),
        'named still'
      );
      const line = banner.querySelector('.fab-well-title');
      if (!title) {
        assert.ok(!line, 'a worked step takes no title');
        assert.ok(
          Boolean(banner.querySelector(':scope > .fab-well-label .fab-kicker')),
          'its kicker'
        );
        assert.ok(Boolean(banner.querySelector('.manager-chip.has-tint')), 'its tinted chip');
        return;
      }
      assert.equal(line.textContent, title);
      assert.equal(banner.getAttribute('aria-describedby'), line.id, 'the title describes it');
      assert.equal(banner.firstElementChild, line, 'the title heads the well');
      assert.ok(!banner.querySelector('.manager-chip, .fab-kicker'), 'no chip and no kicker');
    });
  }
});
