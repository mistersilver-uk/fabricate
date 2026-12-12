import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness, SEARCHABLE_POPOVER_RAW_MODULES } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const SCENE_REGIONS = [
  { sceneRegionUuid: 'Scene.s1.Region.a', name: 'Northwood', color: '#1a9c4f', linkedRegionId: 'r1' },
  { sceneRegionUuid: 'Scene.s1.Region.b', name: 'Southmoor', color: '#883322', linkedRegionId: '' }
];

const REGIONS = [
  { id: 'r1', name: 'Verdant', enabled: true },
  { id: 'r2', name: 'Ashen', enabled: false }
];

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-map-links-tab-',
  rawModules: [...SEARCHABLE_POPOVER_RAW_MODULES, 'src/ui/svelte/apps/manager/recordPickerOptions.js'],
  compiledModules: [
    // The manager's one chip. A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    // The shared no-state primitive. A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/apps/manager/MapRegionLinkPicker.svelte',
    'src/ui/svelte/apps/manager/GatheringMapLinksTab.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/GatheringMapLinksTab.svelte'
});

const linkCopy = (key) => rendered(`FABRICATE.Admin.Manager.Travel.MapLinks.${key}`);

const mountTab = (props) =>
  harness.mount({
    sceneRegions: [], sceneUuid: '', selectedRegionUuid: '', regions: REGIONS,
    saving: false, onSelect: () => {}, onSetLink: () => {}, ...props
  });

const rows = () => harness.target.querySelectorAll('.manager-map-link-row');

// Every state sits on the shared browse body, the inset every Manager browse pane uses.
const assertInBrowseBody = (selector) => {
  const inBody = harness.target.querySelector(`[data-travel-panel="map"] > .manager-table-scroll ${selector}`);
  assert.ok(Boolean(inBody), `${selector} sits inside the panel's .manager-table-scroll`);
};

describe('GatheringMapLinksTab mounted behavior', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    return harness.teardown();
  });

  it('shows the no-scene empty state when no scene is active', async () => {
    await mountTab({ sceneUuid: '', sceneRegions: [] });
    assert.equal(rows().length, 0);
    const empty = harness.target.querySelector('[data-travel-map-links-empty]');
    assert.ok(empty);
    assert.equal(empty.textContent.trim(), linkCopy('NoScene'));
    assertInBrowseBody('[data-travel-map-links-empty]');
    harness.remount();
  });

  it('shows the no-regions empty state when the active scene has no regions', async () => {
    await mountTab({ sceneUuid: 'Scene.s1', sceneRegions: [] });
    assert.equal(rows().length, 0);
    const empty = harness.target.querySelector('[data-travel-map-links-empty]');
    assert.ok(empty);
    assert.equal(empty.textContent.trim(), linkCopy('NoRegions'));
    assertInBrowseBody('[data-travel-map-links-empty]');
    harness.remount();
  });

  it('renders one selectable row per scene region with its colour swatch, name and a link picker', async () => {
    await mountTab({ sceneUuid: 'Scene.s1', sceneRegions: SCENE_REGIONS, selectedRegionUuid: 'Scene.s1.Region.a' });
    assert.equal(rows().length, 2);
    const first = rows()[0];
    assert.equal(first.querySelector('.manager-map-link-name').textContent.trim(), SCENE_REGIONS[0].name);
    assert.ok(first.querySelector('.manager-map-link-swatch').getAttribute('style').includes(SCENE_REGIONS[0].color));
    assert.equal(first.dataset.managerMapRegionUuid, 'Scene.s1.Region.a');
    assertInBrowseBody('.manager-map-link-list .manager-map-link-row');
    // Each row carries its own link picker.
    assert.equal(first.querySelector('.manager-map-link-picker-cell .manager-map-link-trigger').textContent.trim(), REGIONS[0].name);
    assert.equal(rows()[1].querySelector('.manager-map-link-picker-cell .manager-map-link-trigger').textContent.trim(), linkCopy('None'));
    harness.remount();
  });

  it('invokes onSetLink with the row’s scene-region uuid and the chosen region id', async () => {
    const calls = [];
    await mountTab({
      sceneUuid: 'Scene.s1',
      sceneRegions: SCENE_REGIONS,
      selectedRegionUuid: 'Scene.s1.Region.a',
      onSetLink: (sceneRegionUuid, regionId) => calls.push([sceneRegionUuid, regionId])
    });
    // Open the second (unlinked) row's picker and choose "Verdant".
    rows()[1].querySelector('.manager-map-link-trigger').click();
    flushSync();
    await tick();
    flushSync();
    // The options live in the PORTALED panel.
    const option = Array.from(harness.target.querySelectorAll('.manager-travel-option'))
      .find(node => node.textContent.trim() === REGIONS[0].name);
    assert.ok(option, 'the Verdant option should be present');
    option.click();
    flushSync();
    assert.deepEqual(calls, [['Scene.s1.Region.b', 'r1']]);
    harness.remount();
  });

  it('reflects the selected region via is-selected and aria-pressed', async () => {
    await mountTab({ sceneUuid: 'Scene.s1', sceneRegions: SCENE_REGIONS, selectedRegionUuid: 'Scene.s1.Region.b' });
    assert.equal(rows()[0].classList.contains('is-selected'), false);
    assert.equal(rows()[1].classList.contains('is-selected'), true);
    assert.equal(rows()[1].querySelector('.manager-map-link-header').getAttribute('aria-pressed'), 'true');
    harness.remount();
  });

  it('invokes onSelect with the scene-region uuid on click and Enter', async () => {
    const calls = [];
    await mountTab({
      sceneUuid: 'Scene.s1',
      sceneRegions: SCENE_REGIONS,
      selectedRegionUuid: 'Scene.s1.Region.a',
      onSelect: (uuid) => calls.push(uuid)
    });
    rows()[1].querySelector('.manager-map-link-header').click();
    flushSync();
    const header0 = rows()[0].querySelector('.manager-map-link-header');
    header0.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    assert.deepEqual(calls, ['Scene.s1.Region.b', 'Scene.s1.Region.a']);
    harness.remount();
  });
});
