/** The system Tool Rules toolbar across a crafting-system switch. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, it } from 'node:test';

import { describeBrowserListState } from '../helpers/browserListStateCases.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  TOOL_TREE_COMPILED_MODULES,
  TOOL_TREE_RAW_MODULES,
  WORLD_TOOL_SCOPE_RAW_MODULES,
} from '../helpers/toolMountModules.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tools-browser-',
  componentPath: 'src/ui/svelte/apps/manager/ToolsBrowserView.svelte',
  rawModules: [
    ...TOOL_TREE_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...WORLD_TOOL_SCOPE_RAW_MODULES,
    'src/ui/model/browserPagination.js',
  ],
  runeModules: ['src/ui/svelte/apps/manager/browserListState.svelte.js'],
  compiledModules: [
    ...TOOL_TREE_COMPILED_MODULES,
    ...SELECT_COMPILED_MODULES,
    ...PAGINATION_COMPILED_MODULES,
    'src/ui/svelte/components/FilterBar.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/apps/manager/ToolsBrowserView.svelte',
  ],
});

before(async () => {
  await harness.setup();
});
after(() => {
  harness.teardown();
});
afterEach(() => {
  harness.remount();
});

describeBrowserListState({
  label: 'ToolsBrowserView',
  harness,
  systemProp: 'systemId',
  props: ({ rowCount, selectedSystemId, browserState }) => ({
    systemId: selectedSystemId,
    tools: Array.from({ length: rowCount }, (_, index) => ({
      id: `tool-${index + 1}`,
      label: `Tool ${index + 1}`,
      enabled: true,
      componentId: 'c1',
      requirement: null,
      breakage: { mode: 'limitedUses', maxUses: null },
      onBreak: { mode: 'destroy' },
    })),
    managedItemOptions: [{ id: 'c1', name: 'Iron Ore' }],
    browserState,
  }),
  // Tool rules are per system: the search, cohort and page name the old system's list.
  resetAxes: {
    searchTerm: ['pick', ''],
    membershipFilter: ['all', 'in'],
    pageIndex: [1, 0],
  },
  // The sort is a preference, and the page size with it.
  preservedAxes: { sortKey: 'state', sortDirection: 'desc', pageSize: 2 },
  clampsPage: true,
});

it('draws the breakage source as the shared segmented control and writes inherit as null', async () => {
  const writes = [];
  const root = await harness.mount({
    tools: [],
    breakageSource: 'system',
    breakageAuthority: 'toolSpecific',
    onSetBreakageAuthority: (authority) => {
      writes.push(authority);
    },
  });
  const track = root.querySelector(':scope [data-manager-tools-authority] .manager-segmented');
  assert.equal(track?.getAttribute('role'), 'radiogroup', 'the track is the shared radiogroup');
  const radios = [
    ...track.querySelectorAll(':scope [data-tool-authority-segment] input[type="radio"]'),
  ];
  assert.equal(radios.length, 3, 'inherit, tool-specific and check-driven');
  assert.ok(radios.every((radio) => radio.name === 'tool-breakage-authority'));
  track.querySelector(':scope [data-tool-authority-segment="checkDriven"] input').click();
  track.querySelector(':scope [data-tool-authority-segment="inherit"] input').click();
  assert.deepEqual(writes, ['checkDriven', null]);
});
