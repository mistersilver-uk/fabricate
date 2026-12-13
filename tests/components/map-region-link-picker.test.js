import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness, SEARCHABLE_POPOVER_RAW_MODULES } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const REGIONS = [
  { id: 'r1', name: 'Verdant', enabled: true },
  { id: 'r2', name: 'Ashen', enabled: false }
];

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-map-link-picker-',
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
    'src/ui/svelte/apps/manager/MapRegionLinkPicker.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/MapRegionLinkPicker.svelte'
});

const noneLabel = rendered('FABRICATE.Admin.Manager.Travel.MapLinks.None');
const disabledSuffix = rendered('FABRICATE.Admin.Manager.Travel.MapLinks.DisabledSuffix');
const staleLabel = rendered('FABRICATE.Admin.Manager.Travel.MapLinks.Stale');
const isNone = (option) => option.textContent.trim() === noneLabel;

const mountPicker = (props) =>
  harness.mount({ value: '', regions: REGIONS, disabled: false, onChoose: () => {}, ...props });

function openOptions() {
  harness.target.querySelector('.manager-map-link-trigger').click();
  flushSync();
  return Array.from(harness.target.querySelectorAll('.manager-travel-option'));
}

describe('MapRegionLinkPicker mounted behavior', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    return harness.teardown();
  });

  it('shows the linked region name on the trigger, or "Not linked" when unset', async () => {
    await mountPicker({ value: 'r1' });
    assert.equal(harness.target.querySelector('.manager-map-link-trigger').textContent.trim(), REGIONS[0].name);
    harness.remount();

    await mountPicker({ value: '' });
    assert.equal(harness.target.querySelector('.manager-map-link-trigger').textContent.trim(), noneLabel);
    harness.remount();
  });

  it('names a value that matches no region with the stale label', async () => {
    await mountPicker({ value: 'r-gone' });
    assert.equal(harness.target.querySelector('.manager-map-link-trigger').textContent.trim(), staleLabel);
    harness.remount();
  });

  it('lists a leading "Not linked" option followed by the system regions', async () => {
    await mountPicker({ value: '' });
    const labels = openOptions().map(option => option.textContent.replace(/\s+/g, ' ').trim());
    assert.equal(labels[0], noneLabel);
    assert.equal(labels[1], REGIONS[0].name);
    assert.equal(labels[2], `${REGIONS[1].name} ${disabledSuffix}`, 'a disabled region carries the suffix');
    harness.remount();
  });

  it('invokes onChoose with the chosen region id, and null for "Not linked"', async () => {
    const calls = [];
    await mountPicker({ value: '', onChoose: (id) => calls.push(id) });
    let options = openOptions();
    options.find(option => option.textContent.trim() === REGIONS[0].name).click();
    flushSync();
    assert.deepEqual(calls, ['r1']);

    options = openOptions();
    options.find(isNone).click();
    flushSync();
    assert.deepEqual(calls, ['r1', null]);
    harness.remount();
  });
});
