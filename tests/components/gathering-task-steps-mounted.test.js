/**
 * A clear Progressive task's award steps in the player's task inspector: drawn in the viewer's
 * stored order, re-ordered with the arrows, each step's total worked out again after a move, no
 * grip or arrows where the task forbids re-ordering, and Attempt sending the order the list draws
 * once its pending write has landed, never the stored setting.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  GATHERING_DROPS_COMPILED_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-steps-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...STATUS_TONE_RAW_MODULES,
    'src/gatheringImageDefaults.js',
    'src/ui/svelte/util/rollPromptOrigin.js',
    'src/ui/svelte/util/formatDuration.js',
    'src/ui/svelte/util/gatheringFormat.js',
    'src/ui/svelte/apps/gathering/gatheringBlockedReasons.js',
    'src/ui/svelte/util/dropRateTier.js',
    'src/systems/foundryCalendar.js',
    'src/ui/svelte/util/overlayHost.js',
  ],
  compiledModules: [
    ...PLAYER_APP_COMPILED_MODULES,
    ...GATHERING_DROPS_COMPILED_MODULES,
    'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
    'src/ui/svelte/apps/gathering/ChanceBar.svelte',
    'src/ui/svelte/components/BandedBar.svelte',
    'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte',
});

const KEY = 'gathering:sys-1:task-1';
const step = (id, difficulty, threshold) => ({
  id,
  componentId: `c-${id}`,
  name: `Name ${id}`,
  img: '',
  difficulty,
  threshold,
});
const progressive = (overrides = {}) => ({
  orderId: 'sys-1:task-1',
  awardMode: 'equal',
  allowReorder: true,
  steps: [step('a', 2, 2), step('b', 3, 5), step('c', 4, 9)],
  ...overrides,
});
const task = (overrides = {}) => ({
  id: 'task-1',
  name: 'Ridge Moss',
  attemptable: true,
  blockedReasons: [],
  resolutionMode: 'progressive',
  progressive: progressive(),
  ...overrides,
});

const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

function servicesWith({ stored = {}, refuse = false } = {}) {
  const log = [];
  return {
    log,
    getProgressiveResultOrder: () => stored,
    setProgressiveResultOrder: async (key, ids) => {
      log.push(['write', key, [...ids]]);
      if (refuse) throw new Error('refused');
    },
    progressiveOrderRevertMessage: () => 'reverted',
  };
}

async function mountDetail({ props = {}, services = servicesWith() } = {}) {
  const attempts = [];
  const onAttempt = (args) => {
    services.log.push(['attempt', args]);
    attempts.push(args);
  };
  const root = await harness.mount({
    task: task(),
    hasTasks: true,
    environmentId: 'env-1',
    services,
    onAttempt,
    ...props,
  });
  await settle();
  return { root, attempts, services };
}

const rows = (root) => [...root.querySelectorAll(':scope [data-progressive-stage]')];
const ids = (root) => rows(root).map((row) => row.dataset.progressiveStage);
const thresholds = (root) =>
  rows(root).map(
    (row) =>
      row.querySelector(':scope [data-progressive-stage-threshold]')?.dataset
        .progressiveStageThreshold ?? null
  );
const moveDown = (root, id) =>
  root.querySelector(`:scope [data-progressive-stage="${id}"] [data-sortable-move="down"]`).click();
const attempt = (root) => root.querySelector(':scope [data-gathering-attempt]').click();

describe('GatheringTaskDetail award steps', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
    globalThis.game.user = { isGM: false };
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('draws each step with its DC and total, in authored order, with grips and arrows', async () => {
    const { root } = await mountDetail();
    assert.ok(Boolean(root.querySelector(':scope [data-gathering-award-steps]')), 'the section');
    assert.deepEqual(ids(root), ['a', 'b', 'c']);
    assert.deepEqual(thresholds(root), ['2', '5', '9']);
    const dcs = rows(root).map(
      (row) =>
        row.querySelector(':scope [data-progressive-stage-difficulty]')?.dataset
          .progressiveStageDifficulty
    );
    assert.deepEqual(dcs, ['2', '3', '4']);
    const reached = rows(root)[1].querySelector(':scope [data-progressive-stage-threshold]');
    assert.equal(
      reached.textContent.trim(),
      localized('FABRICATE.App.Crafting.Detail.StageThreshold'),
      'the threshold reads in the inline words, not the stacked short ones'
    );
    assert.equal(root.querySelectorAll(':scope [data-sortable-grip]').length, 3, 'a grip each');
    assert.equal(root.querySelectorAll(':scope [data-sortable-move]').length, 6, 'two arrows each');
    assert.ok(!root.querySelector(':scope [data-progressive-stage-fixed-note]'), 'no fixed note');
  });

  it('draws the steps in the viewer’s stored order, totals worked out for that order', async () => {
    const services = servicesWith({ stored: { [KEY]: ['c', 'a'] } });
    const { root } = await mountDetail({ services });
    assert.deepEqual(ids(root), ['c', 'a', 'b']);
    assert.deepEqual(thresholds(root), ['4', '6', '9']);
  });

  it('moves a step with an arrow, works the totals out again and speaks the move', async () => {
    const { root } = await mountDetail();
    moveDown(root, 'a');
    await settle();
    assert.deepEqual(ids(root), ['b', 'a', 'c']);
    assert.deepEqual(thresholds(root), ['3', '5', '9']);
    const status = root.querySelector(':scope [data-sortable-list-status]');
    assert.ok(status.textContent.trim().length > 0, 'the live region speaks the move');
  });

  it('sends the order the list draws once its pending write lands, not the stored setting', async () => {
    const services = servicesWith({ stored: { [KEY]: ['c', 'b', 'a'] } });
    const { root, attempts } = await mountDetail({ services });
    moveDown(root, 'c');
    await settle();
    attempt(root);
    await settle();
    await settle();
    assert.deepEqual(attempts, [
      { environmentId: 'env-1', taskId: 'task-1', resultOrder: ['b', 'c', 'a'] },
    ]);
    const kinds = services.log.map(([kind]) => kind);
    assert.deepEqual(kinds, ['write', 'attempt'], 'the write lands before the start');
    assert.deepEqual(services.log[0].slice(1), [KEY, ['b', 'c', 'a']]);
  });

  it('starts nothing when the pending write is refused', async () => {
    const services = servicesWith({ refuse: true });
    const { root, attempts } = await mountDetail({ services });
    moveDown(root, 'a');
    await settle();
    attempt(root);
    await settle();
    await settle();
    assert.equal(attempts.length, 0, 'no start');
    assert.deepEqual(ids(root), ['a', 'b', 'c'], 'the list reverts');
  });

  it('draws no grip and no arrows where the task forbids re-ordering, and sends no order', async () => {
    const services = servicesWith({ stored: { [KEY]: ['c', 'b', 'a'] } });
    const forbidden = task({ progressive: progressive({ allowReorder: false }) });
    const { root, attempts } = await mountDetail({ props: { task: forbidden }, services });
    assert.deepEqual(ids(root), ['a', 'b', 'c'], 'the authored order, whatever is stored');
    assert.ok(!root.querySelector(':scope [data-sortable-grip]'), 'no grip');
    assert.ok(!root.querySelector(':scope [data-sortable-move]'), 'no arrows');
    assert.ok(Boolean(root.querySelector(':scope [data-progressive-stage-fixed-note]')), 'note');
    attempt(root);
    await settle();
    assert.deepEqual(attempts, [{ environmentId: 'env-1', taskId: 'task-1' }]);
  });

  it('draws no DC and no total for a step without a usable DC', async () => {
    const steps = [step('a', 2, 2), step('b', null, null), step('c', 4, 6)];
    const { root } = await mountDetail({
      props: { task: task({ progressive: progressive({ steps }) }) },
    });
    const middle = rows(root)[1];
    assert.ok(!middle.querySelector(':scope [data-progressive-stage-difficulty]'), 'no DC');
    assert.ok(!middle.querySelector(':scope [data-progressive-stage-threshold]'), 'no total');
  });

  it('draws no award steps for a task that carries none', async () => {
    const { root, attempts } = await mountDetail({
      props: { task: task({ progressive: undefined }) },
    });
    assert.ok(!root.querySelector(':scope [data-gathering-award-steps]'), 'no section');
    attempt(root);
    await settle();
    assert.deepEqual(attempts, [{ environmentId: 'env-1', taskId: 'task-1' }]);
  });
});
