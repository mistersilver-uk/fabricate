/**
 * `DataTable`'s `pagerShowPage`: only the literal `true` hands its own `Pagination` the compact
 * pager's "Page 1 of 2" label, which the compact pager otherwise keeps hidden. A table that
 * states none draws as before. Limit: happy-dom lays out nothing, so whether the label fits a
 * narrow bar is `Pagination`'s own rendered suite's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const DATA_TABLE = 'src/ui/svelte/components/DataTable.svelte';
const CELLS = 'src/ui/svelte/util/dataTableCells.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-data-table-show-page-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/utils/scalars.js',
    CELLS,
  ],
  compiledModules: [
    'src/ui/svelte/components/IconButton.svelte',
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    ...PAGINATION_COMPILED_MODULES,
    DATA_TABLE,
  ],
  componentPath: DATA_TABLE,
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const base = (extra = {}) => ({
  columns: [{ key: 'name', label: 'Name', rowHeader: true }],
  rows: Array.from({ length: 5 }, (_, index) => ({ id: `r${index}`, name: `Row ${index}` })),
  rowKey: 'id',
  heading: 'Rows',
  count: 5,
  perPage: 2,
  ...extra,
});

/** The pager's page label, hidden or not. */
const pageLabel = (root) =>
  root.querySelector(':scope .fabricate-pagination [data-pagination-page]');
const shown = (root) => !pageLabel(root)?.classList.contains('manager-pagination-hidden');

describe('DataTable pagerShowPage', () => {
  it('draws the compact pager’s page label when the literal true is passed', async () => {
    const root = await harness.mount(base({ pagerDensity: 'compact', pagerShowPage: true }));
    assert.ok(pageLabel(root), 'the label is in the pager');
    assert.ok(shown(root), 'and drawn');
  });

  it('keeps the compact label hidden without it', async () => {
    const root = await harness.mount(base({ pagerDensity: 'compact' }));
    assert.ok(pageLabel(root));
    assert.ok(!shown(root));
  });

  it('counts nothing but the literal true', async () => {
    for (const pagerShowPage of ['true', 1, 'yes', {}, [true], false, null, undefined]) {
      const root = await harness.mount(base({ pagerDensity: 'compact', pagerShowPage }));
      assert.ok(!shown(root), String(pagerShowPage));
      harness.remount();
    }
  });

  it('changes nothing in the default density, which always draws the label', async () => {
    const withIt = await harness.mount(base({ pagerShowPage: true }));
    assert.ok(shown(withIt));
    harness.remount();
    const without = await harness.mount(base());
    assert.ok(shown(without));
  });

  it('follows an update that adds or drops it', async () => {
    const root = await harness.mount(base({ pagerDensity: 'compact' }));
    assert.ok(!shown(root));
    await harness.setProps({ pagerShowPage: true });
    assert.ok(shown(root));
    await harness.setProps({ pagerShowPage: false });
    assert.ok(!shown(root));
  });
});
