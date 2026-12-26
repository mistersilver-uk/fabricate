/**
 * What a player reads of a d100 drop row with a dice amount: the drop's quantity is its expression,
 * as the breakdown sends it, never the fixed count stored beside it; a fixed row keeps its count.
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
  tmpPrefix: 'fabricate-task-detail-dice-amount-',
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
const drop = (fields) => ({ name: 'Ore', quantity: 2, finalChance: 0.4, threshold: 61, ...fields });
const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

describe("a drop row's dice amount on the player's task detail", () => {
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

  it('shows the expression as the quantity, and a fixed row its count', async () => {
    const drops = [drop({ id: 'd-rolled', quantityFormula: '1d4 + 1' }), drop({ id: 'd-fixed' })];
    const services = { getGatheringDropBreakdown: async () => ({ drops }) };
    const root = await harness.mount({
      task: TASK,
      hasTasks: true,
      environmentId: 'env-1',
      services,
    });
    await settle();
    const quantity = (id) =>
      root.querySelector(`[data-yield-entry="${id}"] .fabricate-list-row-quantity`).textContent;
    const key = 'FABRICATE.App.Gathering.Detail.DropQuantity';
    assert.equal(quantity('d-rolled'), localized(key, { x: '1d4 + 1' }));
    assert.equal(quantity('d-fixed'), localized(key, { x: 2 }));
  });
});
