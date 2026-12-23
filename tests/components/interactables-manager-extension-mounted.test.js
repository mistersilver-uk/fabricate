/**
 * Manage Interactables with a companion's kind, mounted through the real root: an Extension
 * Interactable row reads its kind, says when the kind is off or the entry is gone, names every
 * action after the row, and the promote card offers the kind's entries as a source of its own.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  chooseSelectOption,
  openSelectPanel,
  selectOptionLabels,
} from '../helpers/select-control.js';
import {
  createMountedComponentHarness,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';

const ROOT_PATH = 'src/ui/svelte/apps/interactables/InteractablesManagerRoot.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-interactables-extension-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/systemDisambiguation.js',
    'src/ui/svelte/apps/interactables/promoteKindSources.js',
  ],
  runeModules: TYPEAHEAD_RUNE_MODULES,
  compiledModules: [
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/apps/interactables/InteractableRowChips.svelte',
    ROOT_PATH,
  ],
  componentPath: ROOT_PATH,
  rootClass: 'fabricate-app',
});

const manage = (key, data) => rendered(`FABRICATE.Canvas.Manage.${key}`, data);

function extensionRow(behaviorId, name, kind) {
  return {
    ref: { sceneId: 's1', regionId: 'r1', behaviorId },
    name,
    interactableType: 'extension',
    kind,
    sourceLabel: name,
    sourceResolved: true,
    sourceConfigured: true,
    sourceId: 'guild',
    state: { enabled: true, locked: false, consumed: false },
    markerStatus: 'tile',
  };
}

const KIND = { providerId: 'fixture', label: 'Downtime boards' };
const ROWS = [
  extensionRow('ready', 'Guildhall board', { ...KIND, status: 'ready' }),
  extensionRow('missing', 'Old board', { ...KIND, status: 'missing' }),
  extensionRow('off', 'Quiet board', { ...KIND, label: 'fixture', status: 'kindOff' }),
];

const SECTIONS = [
  {
    key: 'fixture:board',
    providerId: 'fixture',
    kind: 'board',
    label: 'Downtime boards',
    groups: [
      { name: 'Boards', entries: [{ entryId: 'guild', name: 'Guildhall board' }] },
      { name: 'People', entries: [{ entryId: 'mara', name: 'Mara the fence' }] },
    ],
  },
];

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  return harness.teardown();
});
afterEach(() => harness.remount());

describe('Manage Interactables with a companion kind', () => {
  it("reads each row's kind, and says when the kind is off or its entry is gone", async () => {
    const root = await harness.mount({ services: { listRows: () => ROWS } });
    const rows = [...root.querySelectorAll('.fab-im-row')];
    const read = (selector) =>
      rows.map((row) => row.querySelector(selector)?.textContent.trim() ?? '');
    assert.deepEqual(read('[data-interactable-manager-chip-type]'), [
      'Downtime boards',
      'Downtime boards',
      'fixture',
    ]);
    assert.deepEqual(read('[data-interactable-manager-chip-source]'), [
      'Guildhall board',
      manage('EntryMissing', { label: 'Downtime boards' }),
      manage('KindNotActive', { providerId: 'fixture' }),
    ]);
  });

  it('names every action button after its row', async () => {
    const root = await harness.mount({ services: { listRows: () => ROWS.slice(0, 1) } });
    const label = (hook) =>
      root.querySelector(`[data-interactable-manager-${hook}]`).getAttribute('aria-label');
    assert.deepEqual(
      [label('open-config'), label('jump'), label('delete')],
      [
        manage('OpenConfigFor', { name: 'Guildhall board' }),
        manage('JumpToRegionFor', { name: 'Guildhall board' }),
        manage('DeleteFor', { name: 'Guildhall board' }),
      ]
    );
  });

  it("promotes a drawn region to a kind's entry, with no system or name to give", async () => {
    const requests = [];
    const root = await harness.mount({
      services: {
        listRows: () => [],
        listSystems: () => [{ id: 'sys', name: 'Smithing' }],
        listToolsForSystem: () => [{ id: 'anvil', name: 'Anvil' }],
        listRegions: () => [{ id: 'r9', name: 'Market square', hasInteractable: false }],
        listExtensionKinds: () => SECTIONS,
        promote: async (request) => {
          requests.push(request);
          return true;
        },
      },
    });
    root.querySelector('[data-interactable-manager-promote-toggle]').click();
    flushSync();
    const option = root.querySelector(
      '[data-interactable-manager-source-type-option="kind:fixture:board"]'
    );
    assert.equal(option?.closest('label')?.textContent.trim() ?? '', 'Downtime boards');
    option.click();
    flushSync();
    const present = (hook) => root.querySelector(`[data-interactable-manager-${hook}]`) !== null;
    assert.deepEqual([present('system'), present('name')], [false, false]);
    assert.deepEqual(selectOptionLabels(root, '[data-interactable-manager-source]'), [
      'Guildhall board',
      'Mara the fence',
    ]);
    const panel = openSelectPanel(root, '[data-interactable-manager-source]');
    assert.equal(
      panel.textContent.replaceAll(/\s+/g, ' ').trim(),
      'Boards Guildhall board People Mara the fence',
      "the entries sit under their kind's groups"
    );
    chooseSelectOption(root, '[data-interactable-manager-source]', 'mara');
    chooseSelectOption(root, '[data-interactable-manager-region]', 'r9');
    root.querySelector('[data-interactable-manager-promote-confirm]').click();
    await Promise.resolve();
    assert.equal(
      JSON.stringify(requests.map(({ regionId, source }) => ({ regionId, source }))),
      JSON.stringify([
        {
          regionId: 'r9',
          source: {
            interactableType: 'extension',
            extension: { providerId: 'fixture', kind: 'board', entryId: 'mara' },
          },
        },
      ])
    );
  });
});
