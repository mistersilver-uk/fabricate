/**
 * The gathering task editor's player preview, mounted: the player's own row drawn inert, the node
 * stepper and owned-tool switches as its only controls, each mode's note from its key, and the
 * environments the draft is available in.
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
const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Preview';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-player-preview-',
  rawModules: GATHERING_TASK_PLAYER_PREVIEW_RAW_MODULES,
  compiledModules: [...GATHERING_TASK_PLAYER_PREVIEW_COMPILED_MODULES, PREVIEW],
  componentPath: PREVIEW,
});

const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
const environment = (id, biomes) => ({
  id,
  name: `Env ${id}`,
  craftingSystemId: 's1',
  enabled: true,
  biomes,
});
const draft = (extra = {}) => ({
  id: 't1',
  name: 'Hunt',
  enabled: true,
  biomes: ['forest'],
  dropRows: [{ id: 'd1', componentId: 'hide', dropRate: 90 }],
  resultGroups: [{ id: 'g1', name: 'Success', results: [] }],
  nodes: { max: 4, current: 4 },
  toolIds: ['bow'],
  ...extra,
});
let restoreI18n;

/** Mount the preview over a studio reading `task`; the studio's fields can be replaced. */
async function mountPreview(task, studioProps = {}) {
  const studio = {
    editing: task,
    mode: 'd100',
    staminaOn: true,
    environments: [environment('e1', ['forest']), environment('e2', ['moor'])],
    systemId: 's1',
    conditionSettings: null,
    system: { id: 's1' },
    rules: null,
    nodeEconomy: { enabled: true, defaults: null },
    tools: [{ id: 'bow', label: 'Bow', componentId: 'hide' }],
    components: [{ id: 'hide', name: 'Hide' }],
    ...studioProps,
  };
  const root = await harness.mount({
    studio,
    environmentImage: (entry) => `${entry.id}.webp`,
    environmentName: (entry) => entry.name,
  });
  return { root, studio, preview: root.querySelector('[data-gathering-task-player-preview]') };
}
const settle = () => new Promise((done) => setTimeout(done, 0));
const row = (preview) =>
  preview.querySelector(':scope [data-gathering-task-preview-row] [data-task-id]');

describe('gathering task player preview, mounted', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it("draws the player's row inert, with only the stepper and the tool switches focusable", async () => {
    const { preview } = await mountPreview(draft());
    const wrapper = preview.querySelector('[data-gathering-task-preview-row]');
    assert.equal(wrapper.getAttribute('role'), 'list');
    assert.ok(wrapper.inert, 'the player row is inert');
    assert.equal(row(preview).dataset.taskId, 't1');
    const reachable = [...preview.querySelectorAll(FOCUSABLE)].filter(
      (element) => !element.closest('[inert]')
    );
    const owners = reachable.map((element) =>
      element.closest('[data-gathering-task-preview-tool]')
        ? 'tool'
        : element.closest('[data-gathering-task-preview-nodes]')
          ? 'nodes'
          : 'other'
    );
    assert.ok(owners.includes('tool') && owners.includes('nodes'));
    assert.deepEqual(
      owners.filter((owner) => owner === 'other'),
      []
    );
  });

  it('blocks the row while a required tool is switched off, and clears it when switched back', async () => {
    const { preview } = await mountPreview(draft());
    assert.equal(row(preview).dataset.blocked, 'false');
    const toggle = preview.querySelector(':scope [data-gathering-task-preview-tool="bow"] button');
    toggle.click();
    await settle();
    assert.equal(row(preview).dataset.blocked, 'true');
    assert.equal(toggle.getAttribute('aria-checked'), 'false');
    toggle.click();
    await settle();
    assert.equal(row(preview).dataset.blocked, 'false');
  });

  it('draws no owned tools without a required tool, and no stepper without a pool', async () => {
    const { preview } = await mountPreview(draft({ toolIds: [], nodes: null }));
    assert.ok(!preview.querySelector('[data-gathering-task-preview-tools]'));
    assert.ok(!preview.querySelector('[data-gathering-task-preview-nodes]'));
    assert.ok(!preview.querySelector('[data-gathering-node-count]'));
  });

  it("steps the preview's node count into the row, never into the draft", async () => {
    const task = draft();
    const { preview } = await mountPreview(task);
    const count = () => preview.querySelector('[data-gathering-node-count]').textContent.trim();
    assert.equal(count(), '4/4');
    const nodes = preview.querySelector('[data-gathering-task-preview-nodes]');
    const down = nodes.querySelector('button');
    for (let step = 0; step < 4; step += 1) {
      down.click();
      await settle();
    }
    assert.equal(count(), '0/4');
    assert.equal(row(preview).dataset.blocked, 'true');
    assert.deepEqual(task.nodes, { max: 4, current: 4 });
  });

  it('draws each mode note from its key', async () => {
    const cases = [
      ['d100', {}, `${KEY}.D100`],
      ['d100', { editing: draft({ dropRows: [] }) }, `${KEY}.D100None`],
      ['simple', { system: { id: 's1' } }, `${KEY}.SimpleNoRoll`],
      ['routed', { system: { id: 's1' } }, `${KEY}.RoutedRelative`],
      [
        'routed',
        { system: { id: 's1', gatheringCraftingCheck: { routed: { type: 'fixed' } } } },
        'FABRICATE.Admin.Manager.Checks.Crafting.TypeFixedDesc',
      ],
      ['progressive', {}, `${KEY}.Progressive`],
    ];
    for (const [mode, props, key] of cases) {
      harness.remount();
      const { preview } = await mountPreview(draft(), { mode, ...props });
      const note = preview.querySelector('[data-gathering-task-preview-note]');
      assert.equal(note.dataset.gatheringTaskPreviewNote, mode);
      assert.ok(mentions(note.textContent, key), `${mode} reads ${key}`);
    }
  });

  it("lists the environments the draft is available in, following the draft's biomes", async () => {
    const { preview, studio } = await mountPreview(draft());
    const listed = () =>
      [...preview.querySelectorAll('[data-gathering-task-environment]')].map(
        (entry) => entry.dataset.gatheringTaskEnvironment
      );
    assert.deepEqual(listed(), ['e1']);
    await harness.setProps({ studio: { ...studio, editing: draft({ biomes: ['moor'] }) } });
    assert.deepEqual(listed(), ['e2']);
  });
});
