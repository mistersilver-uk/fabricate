/**
 * What a player reads about a failed d100 attempt on a task with no drop rows: the fail tier alone,
 * naming the Failure set the row sends or saying a failure awards nothing where the failure rule
 * can fail the attempt, and no section where nothing can visibly fail it.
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
  tmpPrefix: 'fabricate-task-detail-d100-failure-only-',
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

const DETAIL = 'FABRICATE.App.Gathering.Detail.';
const TASK = Object.freeze({ id: 'task-1', name: 'Vein', attemptable: true, blockedReasons: [] });
const SCRAP = Object.freeze({ id: 'r-scrap', name: 'Scrap', quantity: '×2' });
const TIER = '[data-gathering-outcomes="d100-failure"]';

const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

/** A d100 task with no drop rows, its row sending `failureYields` when given. */
async function mountDropless({ failureYields, ...breakdown }) {
  const task = failureYields ? { ...TASK, failureYields } : TASK;
  const services = { getGatheringDropBreakdown: async () => ({ drops: [], ...breakdown }) };
  const root = await harness.mount({ task, hasTasks: true, environmentId: 'env-1', services });
  await settle();
  return root;
}

describe('a d100 task with no drop rows', () => {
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

  it('still says what a failed attempt awards', async () => {
    const root = await mountDropless({ failureYields: [SCRAP] });
    const card = root.querySelector('[data-gathering-drops-state="failure-only"]');
    assert.equal(Boolean(card), true, 'the section is drawn for its fail tier');
    const tier = card.querySelector(TIER);
    assert.ok(tier.textContent.includes(localized(`${DETAIL}OutcomeFail`)), 'the fail tier');
    for (const part of ['Scrap', '×2']) assert.ok(tier.textContent.includes(part), part);
  });

  it('says a failure awards nothing where the failure rule can fail it', async () => {
    const root = await mountDropless({ failureRule: { rule: 'natural1' } });
    const tier = root.querySelector(TIER);
    assert.equal(Boolean(tier), true, 'the fail tier is drawn');
    assert.ok(tier.textContent.includes(localized(`${DETAIL}OutcomeEmpty`)));
  });

  it('draws nothing where nothing can fail it and nothing is awarded', async () => {
    const root = await mountDropless({ eventPolicy: 'successWithEvent' });
    assert.equal(Boolean(root.querySelector('[data-gathering-drops]')), false);
  });
});
