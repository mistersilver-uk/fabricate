/**
 * The task library with tasks a mode conversion switched off, mounted: the notice and its action,
 * the "Switched off" status filter and its fallback, and the chip beside a marked task's name.
 * Also the library's other filters, over tasks each filter splits.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createGatheringTasksBrowserState } from '../../src/ui/model/managerBrowserViewState.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const VIEW = 'src/ui/svelte/apps/manager/GatheringTasksBrowserView.svelte';
const NS = 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.';
const components = [
  'src/ui/svelte/components/ActionMenu.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/ChipFrame.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/FilterBar.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/components/Pagination.svelte',
  'src/ui/svelte/components/SearchField.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverFooterOffer.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/Select.svelte',
  'src/ui/svelte/components/SelectOptionLevel.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
];

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-tasks-switched-off-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/gatheringImageDefaults.js',
    'src/systems/gatheringTaskModes.js',
    'src/ui/model/browserPagination.js',
    'src/ui/model/managerBrowserViewState.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/apps/manager/gathering-settings/gatheringModeChangeWarning.js',
    'src/ui/svelte/apps/manager/gathering-task/gatheringSwitchOffCopy.js',
    'src/ui/svelte/apps/manager/gatheringModeOptions.js',
    'src/ui/svelte/util/actionMenuLayout.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/gatheringFormat.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/localizeOr.js',
    'src/ui/svelte/util/localizeOrWith.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/utils/fillPlaceholders.js',
    'src/utils/localizeWithFallback.js',
  ],
  runeModules: ['src/ui/svelte/apps/manager/browserListState.svelte.js'],
  compiledModules: [
    ...components,
    'src/ui/svelte/apps/manager/gathering-task/GatheringTaskStatusCell.svelte',
    VIEW,
  ],
  componentPath: VIEW,
});

const marker = { mode: 'routed', reason: 'otherMode' };
const TASKS = [
  { id: 'plain', name: 'Forage', enabled: true },
  { id: 'off', name: 'Snare', enabled: false },
  { id: 'marked', name: 'Cut Icecap', enabled: false, modeSwitchOff: marker },
];
let restoreI18n;

const CONDITIONS = { weather: { current: 'rain' }, timeOfDay: { current: 'day' } };
const FILTERED = [
  { id: 'any', name: 'Forage', biomes: ['forest'], enabled: true },
  { id: 'now', name: 'Net Eels', biomes: ['marsh'], weather: ['rain'], enabled: true },
  { id: 'later', name: 'Snare', description: 'By moonlight', timeOfDay: ['night'], enabled: false },
];
const FILTER_CASES = [
  [{ statusFilter: 'active' }, ['any', 'now']],
  [{ statusFilter: 'disabled' }, ['later']],
  [{ biomeFilter: 'marsh' }, ['now']],
  [{ biomeFilter: 'tundra' }, []],
  [{ availabilityFilter: 'any' }, ['any']],
  [{ availabilityFilter: 'current' }, ['now']],
  [{ availabilityFilter: 'mismatch' }, ['later']],
  [{ searchTerm: 'EELS' }, ['now']],
  [{ searchTerm: 'moonlight' }, ['later']],
  [{ searchTerm: 'sna', statusFilter: 'active' }, []],
];

/** Mount the library over `tasks`, whose marked tasks wait under a stored mode unless `stored` is false. */
async function mountLibrary(tasks, { stored = true, ...props } = {}) {
  const toggles = [];
  const switchOffOf = (task) =>
    stored && task.modeSwitchOff
      ? { marker: task.modeSwitchOff, mode: 'd100', ready: false }
      : null;
  const root = await harness.mount({
    tasks,
    selectedSystemId: 's1',
    gatheringConfig: { systems: { s1: {} } },
    switchOffOf,
    taskStudio: {
      systemId: 's1',
      toggle: (...args) => {
        toggles.push(args);
      },
    },
    ...props,
  });
  const ids = () =>
    [...root.querySelectorAll('[data-gathering-task-id]')].map(
      (row) => row.dataset.gatheringTaskId
    );
  return { root, ids, toggles };
}

describe('task library with switched-off tasks, mounted', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('counts the marked tasks and filters to them from the notice', async () => {
    const { root, ids } = await mountLibrary(TASKS);
    const notice = root.querySelector('[data-gathering-tasks-switched-off-notice]');
    assert.ok(notice.textContent.includes(localized(`${NS}NoticeOne`)));
    const action = notice.querySelector('[data-notice-action]');
    assert.equal(action.textContent.trim(), localized(`${NS}ShowIt`));
    assert.deepEqual(ids(), ['plain', 'off', 'marked']);
    action.click();
    flushSync();
    assert.deepEqual(ids(), ['marked']);
  });

  it('puts the chip beside a marked name only, and holds its switch', async () => {
    const { root, toggles } = await mountLibrary(TASKS);
    const chips = [...root.querySelectorAll('[data-gathering-task-switched-off]')];
    assert.deepEqual(
      chips.map((chip) => chip.closest('[data-gathering-task-id]').dataset.gatheringTaskId),
      ['marked']
    );
    assert.ok(
      chips[0].closest('.fabricate-list-row-badges'),
      'the row badges beside the name hold it'
    );
    const row = root.querySelector('[data-gathering-task-id="marked"]');
    row.querySelector(':scope [data-gathering-task-switch-waiting]').click();
    assert.deepEqual(toggles, [], 'a press on an unavailable switch does nothing');
  });

  it('falls back to every task once no switched-off task is left', async () => {
    const many = [...TASKS, { ...TASKS[2], id: 'marked-2' }];
    const first = await mountLibrary(many);
    assert.ok(
      first.root.textContent.includes(rendered(`${NS}NoticeMany`, { count: 2 })),
      'the many form'
    );
    const notice = first.root.querySelector('[data-gathering-tasks-switched-off-notice]');
    notice.querySelector(':scope [data-notice-action]').click();
    flushSync();
    assert.deepEqual(first.ids(), ['marked', 'marked-2']);
    await harness.setProps({ tasks: TASKS.slice(0, 2) });
    flushSync();
    assert.deepEqual(first.ids(), ['plain', 'off'], 'the filter reads "All" again');
  });

  for (const [filter, expected] of FILTER_CASES) {
    it(`lists only what ${JSON.stringify(filter)} matches`, async () => {
      const { ids } = await mountLibrary(FILTERED, {
        gatheringConfig: { systems: { s1: { conditions: CONDITIONS } } },
        browserState: { ...createGatheringTasksBrowserState(), systemId: 's1', ...filter },
      });
      assert.deepEqual(ids(), expected);
    });
  }

  it('creates the first task in the selected system', async () => {
    const created = [];
    const { root } = await mountLibrary([], {
      taskStudio: {
        systemId: 's1',
        create: (...args) => {
          created.push(args);
        },
      },
    });
    root.querySelector(':scope .manager-table-scroll button').click();
    assert.deepEqual(created, [['s1']]);
  });

  it('presses the selected task and names a tag from the system it belongs to', async () => {
    const biome = { id: 'forest', label: 'Old Forest' };
    const { root } = await mountLibrary(FILTERED, {
      selectedTaskId: 'any',
      gatheringConfig: { systems: { s1: { vocabularies: { biomes: { values: [biome] } } } } },
    });
    const pressed = [...root.querySelectorAll('.fabricate-list-row-open[aria-pressed="true"]')];
    assert.deepEqual(
      pressed.map((button) => button.closest('[data-gathering-task-id]').dataset.gatheringTaskId),
      ['any']
    );
    const tag = root.querySelector('[data-gathering-task-tag="biome"]');
    assert.equal(tag.textContent.trim(), biome.label);
  });

  it('shows nothing new without a stored mode', async () => {
    const { root } = await mountLibrary(TASKS, { stored: false });
    assert.ok(
      root.querySelector('[data-gathering-tasks-switched-off-notice]') === null,
      'no notice'
    );
    assert.ok(root.querySelector('[data-gathering-task-switched-off]') === null, 'no chip');
    assert.ok(root.querySelector('[data-gathering-task-switch-waiting]') === null, 'no hold');
  });
});
