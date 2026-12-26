/**
 * The player inspector's row for an any-one-of Tool group: named for its members, with a line
 * that says which one an attempt would use, which is broken, or that none is held.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-requirements-any-of-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...STATUS_TONE_RAW_MODULES,
  ],
  compiledModules: [
    ...PLAYER_APP_COMPILED_MODULES,
    'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
});

const DETAIL = 'FABRICATE.App.Gathering.Detail.';
const NAME = 'Pickaxe or Shovel';
const taskWith = (tool) => ({
  id: 'task-dig',
  attemptable: true,
  blockedReasons: [],
  tools: [tool],
});
const group = (state, chosenName) => ({
  id: 'alternatives:dig',
  name: NAME,
  img: '',
  state,
  required: true,
  anyOf: true,
  chosenName,
});

async function rowOf(tool) {
  const root = await harness.mount({ task: taskWith(tool) });
  const row = root.querySelector('[data-gathering-tool]');
  return { row, meta: row.querySelector('.fabricate-list-row-meta').textContent.trim() };
}

describe('GatheringTaskRequirements for an any-one-of Tool group', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('names the member an attempt would use', async () => {
    const { row, meta } = await rowOf(group('present', 'Shovel'));
    assert.ok(row.textContent.includes(NAME), 'the row is named for every member');
    assert.ok(row.hasAttribute('data-tool-any-of'));
    assert.equal(meta, localized(`${DETAIL}AnyOfToolHint.present`, { name: 'Shovel' }));
  });

  it('names the broken member when only a broken one is held', async () => {
    const { meta } = await rowOf(group('damaged', 'Pickaxe'));
    assert.equal(meta, localized(`${DETAIL}AnyOfToolHint.damaged`, { name: 'Pickaxe' }));
  });

  it('says none is held', async () => {
    const { meta } = await rowOf(group('missing', null));
    assert.equal(meta, localized(`${DETAIL}AnyOfToolHint.missing`));
  });

  it('says a reference no item can meet is unavailable, never what to acquire', async () => {
    for (const tool of [
      { ...group('missing', null), blocked: true },
      { id: 'tool-gone', name: 'tool-gone', state: 'missing', blocked: true },
    ]) {
      const { meta } = await rowOf(tool);
      assert.equal(meta, localized(`${DETAIL}ToolHint.unavailable`));
    }
  });

  it('keeps a single Tool’s own line', async () => {
    const { row, meta } = await rowOf({ id: 'tool-pick', name: 'Pickaxe', state: 'present' });
    assert.ok(!row.hasAttribute('data-tool-any-of'));
    assert.equal(meta, localized(`${DETAIL}ToolHint.present`));
  });
});
