/**
 * A choice group in the Journal's live yield preview: in gathering's scale and crafting's tiers one
 * row drawn by the group's glyph, never an empty picture, naming its members with no amount; in a
 * crafting stage's direct output its caption over one row per member, as the card lists a choice
 * among its inputs, and a group of one member one row under the glyph, neither with an amount.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { GROUP_GLYPH } from '../../src/ui/presenters/resultOutputRows.js';
import { makeCraftingRun } from '../helpers/journal-fixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harnessOf = (name) =>
  createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix: `fabricate-journal-yield-preview-group-${name}-`,
    rawModules: [...RUN_DETAIL_RAW_MODULES],
    compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
    componentPath: `src/ui/svelte/apps/journal/${name}.svelte`,
  });

const GROUP = Object.freeze({
  id: 'cg',
  kind: 'group',
  name: 'Any one of',
  icon: GROUP_GLYPH,
  detail: 'Herb · Ash',
  members: [{ name: 'Herb' }, { name: 'Ash' }],
});
const glyphs = (row) => [...row.querySelectorAll('i')].map((node) => node.className).join(' ');

for (const [name, mount, rowOf] of [
  [
    'GatheringYieldPreview',
    (harness) =>
      harness.mount({
        run: { id: 'run-1', activityKind: 'gathering' },
        gatheringYield: { mode: 'simple', entries: [{ ...GROUP, chance: 40 }], roll: null },
      }),
    (root) => root.querySelector('[data-yield-entry="cg"]'),
  ],
  [
    'CraftingYieldPreview',
    (harness) =>
      harness.mount({
        craftingYield: {
          presentation: 'tiers',
          tiers: [{ id: 'pass', name: 'Pass', yields: [GROUP] }],
        },
      }),
    (root) => root.querySelector('.fab-outcome-yield'),
  ],
]) {
  describe(`a choice group in the Journal's ${name}`, () => {
    const harness = harnessOf(name);
    before(async () => {
      await harness.setup();
      installKeyedI18n();
    });
    afterEach(() => harness.remount());
    after(() => harness.teardown());

    it("draws one row by the group's glyph, naming its members and no amount", async () => {
      const root = await mount(harness);
      const row = rowOf(root);
      assert.equal(row?.textContent.includes(GROUP.detail), true, 'the members are named');
      assert.equal(glyphs(row).includes('fa-layer-group'), true, "the group's glyph");
      assert.equal(row.querySelectorAll('img').length, 0, 'no picture slot');
      const notRecorded = localized('FABRICATE.App.Journal.History.NotRecorded');
      assert.equal(row.textContent.includes(notRecorded), false, 'never an unrecorded amount');
      assert.equal(
        /\d/.test(row.textContent.replaceAll('40', '')),
        false,
        'no amount, only its chance'
      );
    });
  });
}

describe("a choice group in a crafting stage's direct output", () => {
  const harness = harnessOf('RunDetail');
  const NOT_RECORDED = 'FABRICATE.App.Journal.History.NotRecorded';
  before(async () => {
    await harness.setup();
    installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  const mountWith = (group) => {
    const craftingYield = { source: 'preview', stageIndex: 0, presentation: 'entries' };
    const run = makeCraftingRun({ craftingYield: { ...craftingYield, entries: [group] } });
    return harness.mount({ run, now: 2000, journal: { busyRunId: '', execute() {} } });
  };
  const produced = (root) => root.querySelector('[data-stage-io="produced"]');

  it('lists its caption over one row per member, with no amount', async () => {
    const region = produced(await mountWith(GROUP));
    const group = region.querySelector('[data-stage-io-group="cg"]');
    assert.equal(group?.textContent.includes(GROUP.name), true, 'its caption');
    const names = [...group.querySelectorAll('.fabricate-list-row-name')].map((node) =>
      node.textContent.trim()
    );
    assert.deepEqual(names, ['Herb', 'Ash']);
    assert.equal(region.textContent.includes(localized(NOT_RECORDED)), false);
    assert.equal(/\d/.test(group.textContent), false, 'no amount');
  });

  it("draws a group of one member as one row under the group's glyph, with no amount", async () => {
    const single = { ...GROUP, detail: 'Herb', members: [{ name: 'Herb' }] };
    const row = produced(await mountWith(single)).querySelector('.fabricate-list-row');
    assert.equal(glyphs(row).includes('fa-layer-group'), true);
    assert.equal(row.textContent.includes(localized(NOT_RECORDED)), false);
  });
});
