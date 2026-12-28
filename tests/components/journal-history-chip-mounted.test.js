/**
 * The Finished list's chip on a successful run says one word for its kind: Made for crafting,
 * Gathered for gathering and Recovered for salvage. A failed or cancelled run keeps its status.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const HISTORY = 'FABRICATE.App.Journal.History';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-journal-history-chip-',
  rawModules: [
    'src/canvas/travelMarkerMove.js',
    'src/config/flags.js',
    'src/systems/foundryCalendar.js',
    'src/systems/iterative/actionCategory.js',
    'src/systems/iterative/iterativeRefusals.js',
    'src/systems/iterative/sessionSupply.js',
    'src/systems/normalize/checkEvaluation.js',
    'src/systems/normalize/everySessionEffects.js',
    'src/systems/normalize/iterativeAdjustments.js',
    'src/systems/normalize/iterativeCheck.js',
    'src/systems/normalize/iterativeCircumstances.js',
    'src/systems/normalize/iterativeCounterRule.js',
    'src/systems/normalize/iterativeLibrary.js',
    'src/systems/normalize/iterativeRecord.js',
    'src/systems/normalize/iterativeSessionSupply.js',
    'src/systems/normalize/iterativeStartRules.js',
    'src/systems/normalize/workpieceStatuses.js',
    'src/systems/runLifecycleState.js',
    'src/ui/presenters/iterative/iterativeSupply.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/apps/journal/journalRunStatus.js',
    'src/ui/svelte/util/formatDuration.js',
    'src/ui/svelte/util/foundryBridge.js',
    'src/ui/svelte/util/foundryDialogs.js',
    'src/ui/svelte/util/foundryDocuments.js',
    'src/ui/svelte/util/foundryDragData.js',
    'src/ui/svelte/util/foundryEnrich.js',
    'src/ui/svelte/util/foundryHooks.js',
    'src/ui/svelte/util/foundryLocalize.js',
    'src/ui/svelte/util/foundryNotify.js',
    'src/ui/svelte/util/foundryTooltip.js',
    'src/ui/svelte/util/foundryUser.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/pickerOptionModel.js',
  ],
  compiledModules: [
    'src/ui/svelte/apps/journal/HistoryList.svelte',
    'src/ui/svelte/apps/journal/JournalListShell.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/LogList.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Pagination.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/Select.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/journal/HistoryList.svelte',
});

const finished = (runType, status = 'succeeded') => ({
  id: `${runType}-${status}`,
  key: `${runType}-${status}`,
  runType,
  status,
  derivedStatus: status,
  title: runType,
  img: null,
  completedAt: 10,
});

const chips = (target) =>
  [...target.querySelectorAll('.manager-chip[data-history-outcome]')].map((chip) =>
    chip.textContent.trim()
  );

describe('the Finished chip', () => {
  before(async () => {
    await harness.setup();
    installKeyedI18n();
  });
  after(() => harness.teardown());

  it('names what a successful run did by its kind, and keeps a failure its status', async () => {
    // Break: a constant "Made", and the gathering and salvage chips read Made.
    const runs = [
      finished('crafting'),
      finished('gathering'),
      finished('salvage'),
      finished('gathering', 'failed'),
    ];
    const target = await harness.mount({ runs, totalCount: runs.length, pageSize: 4 });
    const [made, gathered, recovered, failed] = chips(target);
    assert.deepEqual(
      [made, gathered, recovered],
      ['Made', 'Gathered', 'Recovered'].map((word) => localized(`${HISTORY}.${word}`))
    );
    assert.notEqual(failed, localized(`${HISTORY}.Gathered`));
  });
});
