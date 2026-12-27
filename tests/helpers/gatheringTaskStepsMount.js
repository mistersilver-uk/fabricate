/**
 * The inspector a Progressive gathering task's award steps are mounted in, shared by the suites
 * that drive them: its harness options, a three-step task, order services that log each write
 * beside each start, and the queries the suites read the steps through.
 */
import { resolve } from 'node:path';

import { flushSync } from 'svelte';

import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  GATHERING_DROPS_COMPILED_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
} from './svelte-component-harness.js';

/** `createMountedComponentHarness`'s options, less `tmpPrefix`, for `GatheringTaskDetail`. */
export const TASK_STEPS_HARNESS = Object.freeze({
  repoRoot: resolve(import.meta.dirname, '../..'),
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

export const KEY = 'gathering:sys-1:task-1';

export const step = (id, difficulty, threshold, extra = {}) => ({
  id,
  componentId: `c-${id}`,
  name: `Name ${id}`,
  img: '',
  difficulty,
  threshold,
  ...extra,
});

export const progressive = (overrides = {}) => ({
  orderId: 'sys-1:task-1',
  awardMode: 'equal',
  allowReorder: true,
  steps: [step('a', 2, 2), step('b', 3, 5), step('c', 4, 9)],
  ...overrides,
});

export const task = (overrides = {}) => ({
  id: 'task-1',
  name: 'Ridge Moss',
  attemptable: true,
  blockedReasons: [],
  resolutionMode: 'progressive',
  progressive: progressive(),
  ...overrides,
});

export const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

/** Order services whose `log` records each write and, from `mountDetail`, each start. */
export function servicesWith({ stored = {}, refuse = false } = {}) {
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

/**
 * Mount the inspector. Its `onAttempt` stands in for the view's: it lands a Progressive start's
 * `order` and records what the start would send, or nothing when that answers null.
 */
export async function mountDetail(harness, { props = {}, services = servicesWith() } = {}) {
  const attempts = [];
  const onAttempt = async ({ order, ...pressed }) => {
    const sent = order ? await order() : {};
    if (!sent) return;
    services.log.push(['attempt', { ...pressed, ...sent }]);
    attempts.push({ ...pressed, ...sent });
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

export const rows = (root) => [...root.querySelectorAll(':scope [data-progressive-stage]')];
export const ids = (root) => rows(root).map((row) => row.dataset.progressiveStage);
export const thresholds = (root) =>
  rows(root).map(
    (row) =>
      row.querySelector(':scope [data-progressive-stage-threshold]')?.dataset
        .progressiveStageThreshold ?? null
  );
export const control = (root, id, selector) =>
  root.querySelector(`:scope [data-progressive-stage="${id}"] ${selector}`);
export const moveDown = (root, id) => control(root, id, '[data-sortable-move="down"]').click();
export const attempt = (root) => root.querySelector(':scope [data-gathering-attempt]').click();
