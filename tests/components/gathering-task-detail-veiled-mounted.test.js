/**
 * A blind place's player reads a set a hidden choice left empty as its heading alone: a Routed tier
 * and a d100 fail tier say nothing, not "Awards nothing.", while an unveiled empty set still says
 * it awards nothing and a refused tier still says it needs setup.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import {
  GATHERING_DROPS_COMPILED_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-detail-veiled-',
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

const TASK = Object.freeze({ id: 'task-1', name: 'Vein', attemptable: true, blockedReasons: [] });
const EMPTY = '[data-outcome-empty]';
const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

const routed = (tiers) => ({ ...TASK, outcomes: { tiers }, check: { rolls: true } });
const HAUL = Object.freeze({ id: 'haul', name: 'Haul', band: '', fail: false, yields: [] });
const REFUSED = Object.freeze({ ...HAUL, id: 'shared', refused: true });

async function mount(task, breakdown = null) {
  const services = { getGatheringDropBreakdown: async () => breakdown ?? { drops: [] } };
  const root = await harness.mount({ task, hasTasks: true, environmentId: 'env-1', services });
  await settle();
  return root;
}

const count = (root, selector) => root.querySelectorAll(`:scope ${selector}`).length;

describe("a blind place's emptied sets", () => {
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

  it('draws a veiled Routed tier as its heading alone', async () => {
    const root = await mount({ ...routed([HAUL]), choicesVeiled: true });
    assert.equal(count(root, '[data-outcome-tier="haul"]'), 1, 'the tier is drawn');
    assert.equal(count(root, EMPTY), 0, 'with no empty sentence');
  });

  it('keeps "Awards nothing." where nothing is veiled, and "Needs setup" on a refused tier', async () => {
    assert.equal(count(await mount(routed([HAUL])), EMPTY), 1);
    harness.remount();
    const refused = await mount({ ...routed([REFUSED]), choicesVeiled: true });
    assert.equal(count(refused, EMPTY), 1);
  });

  it('draws a veiled d100 fail tier as its heading alone', async () => {
    const breakdown = { drops: [{ id: 'd', name: 'Ore', quantity: 1, finalChance: 0.5 }] };
    const failing = { ...breakdown, failureRule: { rule: 'natural1' } };
    const root = await mount({ ...TASK, choicesVeiled: true }, failing);
    assert.equal(count(root, '[data-gathering-outcomes="d100-failure"]'), 1, 'the fail tier');
    assert.equal(count(root, EMPTY), 0);
    harness.remount();
    const plain = await mount(TASK, failing);
    assert.equal(count(plain, EMPTY), 1, 'unveiled, it awards nothing');
  });
});
