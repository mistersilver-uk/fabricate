/**
 * The gathering task editor's player preview, mounted: the player's own row drawn inert and said
 * once in its own words, the node stepper and owned-tool switches as its only controls, which reset
 * with the task and write nothing, each mode's note from its key, and the environments it is in.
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
  dropRows: [
    { id: 'd1', componentId: 'hide', dropRate: 90 },
    { id: 'd2', componentId: 'hide', dropRate: 40 },
  ],
  resultGroups: [{ id: 'g1', name: 'Success', results: [] }],
  nodes: { max: 4, current: 4 },
  toolIds: ['bow'],
  ...extra,
});
let restoreI18n;
// The studio's every write; the preview must never call one.
const STUDIO_WRITES = ['select', 'create', 'edit', 'duplicate', 'remove', 'toggle'];
let writes = [];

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
    ...Object.fromEntries(
      STUDIO_WRITES.map((name) => [
        name,
        (...args) => {
          writes.push(name, args);
        },
      ])
    ),
    openModeSettings: () => {
      writes.push('openModeSettings');
    },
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
const toolSwitch = (preview, id) =>
  preview.querySelector(`:scope [data-gathering-task-preview-tool="${id}"] button`);
const nodeCount = (preview) =>
  preview.querySelector('[data-gathering-node-count]').textContent.trim();
const nodeInput = (preview) =>
  preview.querySelector(':scope [data-gathering-task-preview-nodes] input');
async function typeNodes(preview, value) {
  const input = nodeInput(preview);
  input.value = String(value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}
const library = [
  { id: 'bow', label: 'Bow', componentId: 'hide' },
  { id: 'net', label: 'Net', componentId: 'hide' },
];

describe('gathering task player preview, mounted', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => {
    writes = [];
    harness.remount();
  });

  it("draws the player's row inert, with only the stepper and the tool switches focusable", async () => {
    const { preview } = await mountPreview(draft());
    const wrapper = preview.querySelector('[data-gathering-task-preview-row]');
    assert.ok(!wrapper.hasAttribute('role'), 'no empty list role');
    assert.equal(wrapper.getAttribute('aria-hidden'), 'true');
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

  it("says the hidden row once, in the row's own spoken name, never as a live region", async () => {
    const { preview } = await mountPreview(draft());
    const spoken = preview.querySelector('[data-gathering-task-preview-spoken]');
    const summary = () => row(preview).querySelector('.gathering-task-summary');
    assert.ok(spoken.classList.contains('visually-hidden'));
    assert.ok(!spoken.closest('[aria-hidden="true"], [aria-live], [role="status"]'));
    assert.equal(spoken.textContent.trim(), summary().getAttribute('aria-label'));
    toolSwitch(preview, 'bow').click();
    await settle();
    assert.ok(mentions(spoken.textContent, 'FABRICATE.App.Gathering.Detail.Blocked'));
    assert.equal(spoken.textContent.trim(), summary().getAttribute('aria-label'));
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

  it('blocks while any one of two tools is off, and only clears once both are back', async () => {
    const { preview } = await mountPreview(draft({ toolIds: ['bow', 'net'] }), { tools: library });
    toolSwitch(preview, 'net').click();
    await settle();
    assert.equal(row(preview).dataset.blocked, 'true');
    toolSwitch(preview, 'bow').click();
    toolSwitch(preview, 'net').click();
    await settle();
    assert.equal(row(preview).dataset.blocked, 'true', 'the bow is still off');
    toolSwitch(preview, 'bow').click();
    await settle();
    assert.equal(row(preview).dataset.blocked, 'false');
  });

  it('draws a deleted or switched-off library tool with no switch, blocking the row', async () => {
    const tools = [library[0], { ...library[1], enabled: false }];
    for (const [toolIds, id, state] of [
      [['bow', 'gone'], 'gone', 'deleted'],
      [['bow', 'net'], 'net', 'disabled'],
    ]) {
      harness.remount();
      const { preview } = await mountPreview(draft({ toolIds }), { tools });
      const entry = preview.querySelector(`[data-gathering-task-preview-tool="${id}"]`);
      assert.equal(entry.dataset.gatheringTaskPreviewToolUnavailable, state);
      assert.ok(!entry.querySelector('button'), `a ${state} tool has no switch`);
      assert.ok(toolSwitch(preview, 'bow'), 'an owned tool keeps its switch');
      assert.equal(row(preview).dataset.blocked, 'true');
    }
    harness.remount();
    const { preview } = await mountPreview(draft({ toolIds: ['gone'] }), { tools });
    const gone = preview.querySelector('[data-gathering-task-preview-tool="gone"]');
    assert.ok(mentions(gone.textContent, 'FABRICATE.Admin.Manager.Recipe.MissingTool'));
  });

  it('starts each task afresh, so A to B to A reads every switch on and the full pool', async () => {
    const two = { toolIds: ['bow', 'net'] };
    const { preview, studio } = await mountPreview(draft(two), { tools: library });
    await typeNodes(preview, 1);
    toolSwitch(preview, 'bow').click();
    await settle();
    assert.equal(nodeCount(preview), '1/4');
    assert.equal(row(preview).dataset.blocked, 'true');
    for (const id of ['t2', 't1']) {
      await harness.setProps({ studio: { ...studio, editing: draft({ ...two, id }) } });
      assert.equal(row(preview).dataset.taskId, id);
      assert.equal(row(preview).dataset.blocked, 'false', `${id} reads fresh`);
      assert.equal(nodeCount(preview), '4/4');
      assert.equal(toolSwitch(preview, 'bow').getAttribute('aria-checked'), 'true');
    }
  });

  it('turns a tool removed and required again back on', async () => {
    const { preview, studio } = await mountPreview(draft({ toolIds: ['bow', 'net'] }), {
      tools: library,
    });
    toolSwitch(preview, 'net').click();
    await settle();
    for (const toolIds of [['bow'], ['bow', 'net']]) {
      await harness.setProps({ studio: { ...studio, editing: draft({ toolIds }) } });
    }
    assert.equal(toolSwitch(preview, 'net').getAttribute('aria-checked'), 'true');
    assert.equal(row(preview).dataset.blocked, 'false');
  });

  it('keeps a typed count within the pool, and within a pool the draft then shrinks', async () => {
    const { preview, studio } = await mountPreview(draft());
    await typeNodes(preview, 99);
    assert.equal(nodeCount(preview), '4/4');
    await typeNodes(preview, -3);
    assert.equal(nodeCount(preview), '0/4');
    await typeNodes(preview, 3);
    await harness.setProps({ studio: { ...studio, editing: draft({ nodes: { max: 2 } }) } });
    assert.equal(nodeCount(preview), '2/2');
  });

  it('writes nothing on mount, on a step, a typed count or a switch', async () => {
    const task = draft({ toolIds: ['bow', 'net'] });
    const before = structuredClone(task);
    const { preview } = await mountPreview(task, { tools: library });
    preview.querySelector(':scope [data-gathering-task-preview-nodes] button').click();
    await typeNodes(preview, 2);
    toolSwitch(preview, 'net').click();
    toolSwitch(preview, 'bow').click();
    await settle();
    assert.deepEqual(writes, []);
    assert.deepEqual(task, before);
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
    const count = () => nodeCount(preview);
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

  /** A system whose Routed check has relative tiers over a DC, which reads a biome's DC shift. */
  const relativeSystem = (routed = {}) => ({
    id: 's1',
    gatheringCraftingCheck: {
      routed: { type: 'relative', rollFormula: '1d20', dc: 15, ...routed },
    },
  });

  it('draws each mode note from its key', async () => {
    const cases = [
      ['d100', {}, `${KEY}.D100`],
      ['d100', { editing: draft({ dropRows: draft().dropRows.slice(1) }) }, `${KEY}.D100One`],
      ['d100', { editing: draft({ dropRows: [] }) }, `${KEY}.D100None`],
      ['simple', { system: { id: 's1' } }, `${KEY}.SimpleNoRoll`],
      ['routed', { system: { id: 's1' } }, `${KEY}.RoutedRelative`],
      ['routed', { system: relativeSystem() }, `${KEY}.RoutedRelativeBiomes`],
      ['routed', { system: relativeSystem({ dcScope: 'system' }) }, `${KEY}.RoutedRelative`],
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
      const biomes = `${KEY}.RoutedRelativeBiomes`;
      if (key !== biomes) assert.ok(!mentions(note.textContent, biomes), `${mode}: no biome shift`);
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
