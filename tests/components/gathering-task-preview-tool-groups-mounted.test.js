/**
 * The task editor's player preview over any-one-of Tool groups, mounted: one switch per Tool, a
 * group member's line naming its group, a stale member with no switch, and the row blocked only
 * once every member of a group is out of reach.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  GATHERING_TASK_PLAYER_PREVIEW_COMPILED_MODULES,
  GATHERING_TASK_PLAYER_PREVIEW_RAW_MODULES,
} from '../helpers/gatheringTaskPlayerPreviewModules.js';
import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const PREVIEW = 'src/ui/svelte/apps/manager/gathering-task/GatheringTaskPlayerPreview.svelte';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-preview-tool-groups-',
  rawModules: GATHERING_TASK_PLAYER_PREVIEW_RAW_MODULES,
  compiledModules: [...GATHERING_TASK_PLAYER_PREVIEW_COMPILED_MODULES, PREVIEW],
  componentPath: PREVIEW,
});

const LIBRARY = [
  { id: 'pick', label: 'Pickaxe', componentId: 'ore' },
  { id: 'shovel', label: 'Shovel', componentId: 'ore' },
  { id: 'lamp', label: 'Lamp', componentId: 'ore' },
];
const draft = (toolIds, toolAlternatives) => ({
  id: 't1',
  name: 'Dig',
  enabled: true,
  biomes: [],
  dropRows: [{ id: 'd1', componentId: 'ore', dropRate: 50 }],
  resultGroups: [],
  toolIds,
  toolAlternatives,
});
let restoreI18n;

async function mountPreview(task, { library = LIBRARY } = {}) {
  const root = await harness.mount({
    studio: {
      editing: task,
      mode: 'd100',
      staminaOn: false,
      environments: [],
      systemId: 's1',
      conditionSettings: null,
      system: { id: 's1' },
      rules: null,
      nodeEconomy: null,
      tools: library,
      components: [{ id: 'ore', name: 'Ore' }],
    },
    environmentImage: () => '',
    environmentName: (entry) => entry.name,
  });
  return root.querySelector('[data-gathering-task-player-preview]');
}
const settle = () => new Promise((done) => setTimeout(done, 0));
const blocked = (preview) =>
  preview.querySelector(':scope [data-gathering-task-preview-row] [data-task-id]').dataset.blocked;
const entry = (preview, id) => preview.querySelector(`[data-gathering-task-preview-tool="${id}"]`);
const flip = async (preview, id) => {
  entry(preview, id).querySelector('button').click();
  await settle();
};

describe('the player preview over any-one-of Tool groups', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('draws each Tool once in the editor’s order, a group member naming its alternatives', async () => {
    const preview = await mountPreview(
      draft(['lamp', 'pick'], [{ id: 'g', toolIds: ['pick', 'shovel'] }])
    );
    const ids = [...preview.querySelectorAll('[data-gathering-task-preview-tool]')].map(
      (node) => node.dataset.gatheringTaskPreviewTool
    );
    assert.deepEqual(ids, ['pick', 'shovel', 'lamp'], 'groups first, then singles');
    const or = 'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OrTools';
    assert.ok(mentions(entry(preview, 'shovel').textContent, or));
    assert.ok(!mentions(entry(preview, 'lamp').textContent, or), 'a single stands alone');
    assert.ok(!mentions(entry(preview, 'pick').textContent, or), 'required alone, it is no option');
  });

  it('names a pair member’s partner beside the alternatives, never it alone', async () => {
    const pair = { id: 'g', toolIds: ['lamp'], allOf: [{ id: 'p', toolIds: ['pick', 'shovel'] }] };
    const preview = await mountPreview(draft([], [pair]));
    const withOr = 'FABRICATE.Admin.Manager.Environment.Tasks.Preview.WithToolsOr';
    assert.ok(mentions(entry(preview, 'pick').textContent, withOr));
    assert.ok(entry(preview, 'pick').textContent.includes('Shovel'), 'its partner is named');
    assert.ok(
      mentions(
        entry(preview, 'lamp').textContent,
        'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OrTools'
      )
    );
  });

  it('blocks only once every member of a group is switched off', async () => {
    const preview = await mountPreview(draft(['lamp'], [{ id: 'g', toolIds: ['pick', 'shovel'] }]));
    await flip(preview, 'pick');
    assert.equal(blocked(preview), 'false', 'the shovel still meets the group');
    await flip(preview, 'shovel');
    assert.equal(blocked(preview), 'true', 'no member is owned');
  });

  it('draws a stale member muted with no switch, and still lets its group pass', async () => {
    const preview = await mountPreview(draft([], [{ id: 'g', toolIds: ['gone', 'shovel'] }]));
    assert.equal(entry(preview, 'gone').dataset.gatheringTaskPreviewToolUnavailable, 'deleted');
    assert.ok(entry(preview, 'gone').querySelector('button') === null, 'a lost Tool has no switch');
    assert.equal(blocked(preview), 'false');
    const missing = 'FABRICATE.Admin.Manager.Recipe.MissingTool';
    assert.ok(
      mentions(entry(preview, 'gone').textContent, missing),
      'named as the editor names it'
    );
  });

  it('lets a group pass while one member is on beside a switched-off one', async () => {
    const preview = await mountPreview(draft([], [{ id: 'g', toolIds: ['saw', 'shovel'] }]), {
      library: [...LIBRARY, { id: 'saw', label: 'Saw', enabled: false }],
    });
    assert.ok(entry(preview, 'saw').querySelector('button') === null, 'it is off for everyone');
    assert.equal(blocked(preview), 'false');
  });
});
