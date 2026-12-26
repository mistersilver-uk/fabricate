/**
 * Checks › Gathering's On failure tab mounted in `ChecksView`, for the suites that read it: the
 * harness, and `mountOnFailure`, which stages each emitted failure cost back as the route model does.
 */
import { resolve } from 'node:path';

import { flushSync, tick } from 'svelte';

import { gatheringActivation } from '../../src/ui/svelte/apps/manager/checks/gatheringCheckActivation.js';

import { CHECK_EDITOR_COMPILED_MODULES, CHECK_EDITOR_RAW_MODULES } from './checksHarnessModules.js';
import { createMountedComponentHarness } from './svelte-component-harness.js';

/** The ChecksView harness the On failure suites mount, under its own temp prefix. */
export function onFailureHarness(tmpPrefix) {
  return createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix,
    rawModules: [
      ...CHECK_EDITOR_RAW_MODULES,
      'src/ui/svelte/actions/dragDrop.js',
      'src/ui/svelte/util/dropUtils.js',
      'src/ui/model/macroReference.js',
    ],
    compiledModules: [
      ...CHECK_EDITOR_COMPILED_MODULES,
      'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte',
      'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
    ],
    componentPath: 'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
  });
}

const check = {
  rollFormula: '1d20',
  dc: 15,
  thresholdMode: 'meet',
  checkBreakage: { triggers: [] },
};
const routed = { ...check, type: 'relative', relativeOutcomes: [] };
export const COSTS = Object.freeze({ failureStamina: 'full', failureDepletesNode: true });

export async function settle() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    flushSync();
    await tick();
  }
}

/**
 * `harness`'s On failure in `mode`, its failure costs staged as the route model stages them: each emitted value
 * is recorded in `staged` and drawn back. `opened` records each settings tab asked for.
 */
export async function mountOnFailure(
  harness,
  mode,
  { costs = COSTS, limits, policy = 'perRecord' } = {}
) {
  const staged = [];
  const opened = [];
  const props = {
    activity: 'gathering',
    features: { salvage: true, gathering: true },
    gatheringResolutionMode: mode,
    gatheringCheckRouted: routed,
    gatheringCheckProgressive: { ...check, awardMode: 'equal' },
    gatheringFailureResultPolicy: policy,
    gatheringCheck: {
      drafts: { simple: check, failureCosts: costs },
      update: { failureCosts: write },
      limits,
    },
    activation: { gathering: gatheringActivation({ mode, active: true, fromSystem: true }) },
    onOpenGatheringSettings: (tab) => {
      opened.push(tab);
    },
  };
  async function write(next) {
    staged.push(next);
    props.gatheringCheck = {
      ...props.gatheringCheck,
      drafts: { simple: check, failureCosts: next },
    };
    await harness.setProps({ gatheringCheck: props.gatheringCheck });
  }
  const root = await harness.mount(props);
  root.querySelector('[data-checks-section-button="on-failure"]').click();
  await settle();
  return { root, staged, opened };
}
