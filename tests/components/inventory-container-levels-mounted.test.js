import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = {
  repoRoot,
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/craftingArtResolution.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
  ],
  rootClass: 'fabricate fabricate-app',
};
const C = 'src/ui/svelte/components/';
const INV = 'src/ui/svelte/apps/inventory/';
const ROW = `${INV}bulk/InventoryBulkRow.svelte`;
const SECTION = `${INV}bulk/InventoryBulkSection.svelte`;
const TOOLS = `${INV}detail/salvage/SalvageToolRequirements.svelte`;

function harnessFor(componentPath, extra) {
  return createMountedComponentHarness({
    ...BASE,
    tmpPrefix: 'fabricate-inventory-levels-',
    compiledModules: [`${C}Medallion.svelte`, ...extra, componentPath],
    componentPath,
  });
}

function suite(title, componentPath, extra, run) {
  describe(title, () => {
    const harness = harnessFor(componentPath, extra);
    before(harness.setup);
    after(harness.teardown);
    afterEach(harness.remount);
    run(harness);
  });
}

suite('InventoryBulkRow container level', ROW, [`${C}Well.svelte`, `${C}Kicker.svelte`], (h) => {
  it('draws its box through the shared well, with the row layout inside it', async () => {
    const root = await h.mount({ name: 'Iron', attrs: { 'data-probe': 'x' } });
    const item = root.querySelector('li[data-probe]');
    assert.ok(Boolean(item), 'the hook stays on the list item');
    const well = item.querySelector('.fab-well');
    assert.ok(Boolean(well), 'the item holds a well');
    assert.ok(Boolean(well.querySelector('.inventory-detail-row-name')), 'row inside');
    assert.ok(well.querySelectorAll('.fab-well').length === 0, 'no well nests in a well');
  });
});

suite('InventoryBulkSection eyebrow', SECTION, [`${C}Kicker.svelte`], (h) => {
  it('draws its eyebrow as a kicker in a row wrapper', async () => {
    const root = await h.mount({ title: 'Queue' });
    const row = root.querySelector('[data-inventory-bulk-section-title]');
    assert.ok(Boolean(row), 'the eyebrow row renders');
    assert.ok(Boolean(row.querySelector('.fab-kicker.is-size-9')), 'the eyebrow is a kicker');
  });
});

suite(
  'SalvageToolRequirements container levels',
  TOOLS,
  [`${C}Well.svelte`, `${C}Kicker.svelte`, `${C}Chip.svelte`],
  (h) => {
    it('keeps the named heading around a kicker and draws each row in a well', async () => {
      const root = await h.mount({
        toolStates: [{ componentId: 'a', name: 'Hammer', available: true }],
      });
      const heading = root.querySelector('h4#salvage-tools-title');
      assert.ok(Boolean(heading), 'the heading keeps its level and id');
      assert.ok(Boolean(heading.querySelector('.fab-kicker')), 'the eyebrow is a kicker');
      const row = root.querySelector('[data-inventory-salvage-tool="a"]');
      assert.ok(Boolean(row.querySelector('.fab-well')), 'the row is a well');
      assert.equal(row.getAttribute('data-io-satisfied'), 'true');
    });
  }
);
