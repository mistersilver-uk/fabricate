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
    'src/ui/svelte/apps/interactables/kindStatusCopy.js',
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

const KIND = { providerId: 'fixture', moduleName: 'Fixture Boards', label: 'Downtime boards' };
const ROWS = [
  extensionRow('ready', 'Guildhall board', { ...KIND, status: 'ready' }),
  extensionRow('missing', 'Old board', { ...KIND, status: 'missing' }),
  extensionRow('unread', 'Shy board', { ...KIND, status: 'unreadable' }),
  extensionRow('off', 'Quiet board', { ...KIND, label: 'Fixture Boards', status: 'kindOff' }),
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
      'Downtime boards',
      'Fixture Boards',
    ]);
    const data = { module: 'Fixture Boards', label: 'Downtime boards' };
    const chips = rows.slice(1).map((row) => {
      const chip = row.querySelector('[data-interactable-manager-chip-source]');
      const hidden = chip.querySelector('.visually-hidden')?.textContent.trim() ?? '';
      const shown = chip.textContent.replace(hidden, '').trim();
      return [chip.dataset.interactableManagerChipSource, shown, chip.title, hidden];
    });
    const copy = (hook, key) => [hook, manage(`Kind.${key}Chip`, {}), manage(`Kind.${key}`, data)];
    assert.deepEqual(chips, [
      [...copy('missing', 'EntryMissing'), manage('Kind.EntryMissing', data)],
      [...copy('unreadable', 'Unreadable'), manage('Kind.Unreadable', data)],
      [...copy('kind-off', 'NotActive'), manage('Kind.NotActive', data)],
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

  it('re-pulls its rows when a kind comes, goes or refreshes, and stops listening once closed', async () => {
    let rows = ROWS.slice(0, 1);
    let notify = null;
    let stops = 0;
    const root = await harness.mount({
      services: {
        listRows: () => rows,
        subscribeExtensionChanges: (listener) => {
          notify = listener;
          listener(); // The registry calls each listener at once.
          return () => {
            stops += 1;
          };
        },
      },
    });
    const before = root.querySelectorAll('.fab-im-row').length;
    rows = ROWS;
    notify();
    flushSync();
    const after = root.querySelectorAll('.fab-im-row').length;
    await harness.remount();
    assert.deepEqual([before, after, stops], [1, ROWS.length, 1]);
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
    assert.equal(
      root.querySelector('[data-interactable-manager-source]').title,
      'Mara the fence',
      'a long entry name ellipsises in the trigger, so the trigger carries it whole'
    );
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

  const promoteWith = (services) =>
    harness.mount({
      services: {
        listRows: () => [],
        listSystems: () => [{ id: 'sys', name: 'Smithing' }],
        listToolsForSystem: () => [],
        listRegions: () => [{ id: 'r9', name: 'Market square', hasInteractable: false }],
        listExtensionKinds: () => SECTIONS,
        ...services,
      },
    });
  const openPromote = (root) => {
    root.querySelector('[data-interactable-manager-promote-toggle]').click();
    flushSync();
  };

  it('says when a kind has nothing to place, or the scene has no region to place it on', async () => {
    const empty = [{ ...SECTIONS[0], groups: [] }];
    const root = await promoteWith({ listRegions: () => [], listExtensionKinds: () => empty });
    openPromote(root);
    root
      .querySelector('[data-interactable-manager-source-type-option="kind:fixture:board"]')
      .click();
    flushSync();
    assert.deepEqual(
      [
        selectOptionLabels(root, '[data-interactable-manager-source]'),
        root.querySelector('[data-interactable-manager-no-regions]')?.textContent.trim() ?? '',
      ],
      [[manage('PromoteNoEntries', { label: 'Downtime boards' })], manage('PromoteNoRegions', {})]
    );
  });

  it('never swaps in another source when the picked entry or its kind goes away', async () => {
    let kinds = SECTIONS;
    let notify = null;
    const requests = [];
    const root = await promoteWith({
      listExtensionKinds: () => kinds,
      listToolsForSystem: () => [{ id: 'anvil', name: 'Anvil' }],
      subscribeExtensionChanges: (listener) => {
        notify = listener;
        listener();
      },
      promote: async (request) => {
        requests.push(request);
      },
    });
    openPromote(root);
    const source = '[data-interactable-manager-source]';
    const refresh = (next) => {
      kinds = next;
      notify();
      flushSync();
    };
    const read = () => [
      root.querySelector(source).title,
      root.querySelector('[data-interactable-manager-promote-confirm]').disabled,
    ];
    chooseSelectOption(root, '[data-interactable-manager-region]', 'r9');
    root
      .querySelector('[data-interactable-manager-source-type-option="kind:fixture:board"]')
      .click();
    flushSync();
    const [boards, people] = SECTIONS[0].groups;
    const renamed = { ...boards, entries: [{ entryId: 'guild', name: 'Harbour board' }] };
    refresh([{ ...SECTIONS[0], groups: [renamed, people] }]);
    assert.deepEqual(read(), ['Harbour board', false], 'a rename keeps the pick');
    refresh([{ ...SECTIONS[0], groups: [people] }]);
    assert.deepEqual(read(), ['', true], 'a removed entry leaves nothing picked');
    assert.equal(
      root.querySelector(source).textContent.trim(),
      manage('PromoteSourcePlaceholder', {})
    );
    chooseSelectOption(root, source, 'mara');
    assert.deepEqual(read(), ['Mara the fence', false]);
    refresh([]);
    assert.deepEqual(read(), ['', true], 'a removed kind leaves nothing picked');
    root.querySelector('[data-interactable-manager-promote-confirm]').click();
    assert.equal(requests.length, 0);
    chooseSelectOption(root, source, 'anvil');
    assert.deepEqual(read(), ['Anvil', false], 'and a tool can be picked in its place');
  });

  it('keeps focus on the source type track through a change', async () => {
    const root = await promoteWith({});
    openPromote(root);
    const option = root.querySelector(
      '[data-interactable-manager-source-type-option="kind:fixture:board"]'
    );
    option.focus();
    option.click();
    flushSync();
    assert.equal(document.activeElement === option && option.isConnected, true);
  });

  for (const [name, kinds] of [
    [
      'a fourth source type',
      [SECTIONS[0], { ...SECTIONS[0], key: 'fixture:people', kind: 'people', label: 'People' }],
    ],
    ['a long kind label', [{ ...SECTIONS[0], label: 'Downtime boards and notices' }]],
  ]) {
    it(`offers the source type as a select past ${name}, and keeps focus on it`, async () => {
      const root = await promoteWith({ listExtensionKinds: () => kinds });
      openPromote(root);
      const trigger = '[data-interactable-manager-source-type]';
      const value = `kind:${kinds.at(-1).key}`;
      assert.deepEqual(
        [
          root.querySelector('[data-interactable-manager-source-type-option]') === null,
          selectOptionLabels(root, trigger).at(-1),
        ],
        [true, kinds.at(-1).label]
      );
      chooseSelectOption(root, trigger, value);
      flushSync();
      // The popover hands focus back to its trigger after the next tick.
      await new Promise((done) => setTimeout(done, 0));
      const control = root.querySelector(trigger);
      assert.deepEqual(
        [
          document.activeElement === control,
          selectOptionLabels(root, '[data-interactable-manager-source]')[0],
        ],
        [true, 'Guildhall board']
      );
    });
  }
});
