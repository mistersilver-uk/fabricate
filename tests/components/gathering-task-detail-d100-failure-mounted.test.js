/**
 * What a player reads, before a d100 attempt, about a failed one: a fail tier below the drops that
 * names the Failure set the row sends, or says a failure awards nothing where the failure rule or
 * an event can fail the attempt, and no tier where nothing can visibly fail it.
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
  tmpPrefix: 'fabricate-task-detail-d100-failure-',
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
const DROP = Object.freeze({ id: 'drop-1', name: 'Ore', quantity: 1, finalChance: 0.5 });
const SCRAP = Object.freeze({ id: 'r-scrap', name: 'Scrap', quantity: '×2' });
const DICE = Object.freeze({ id: 'r-dust', name: 'Dust', quantity: '×1d4' });
const TIER = '[data-gathering-outcomes="d100-failure"]';

const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

async function mountDetail({ failureYields, ...breakdown }) {
  const task = failureYields ? { ...TASK, failureYields } : TASK;
  const services = { getGatheringDropBreakdown: async () => ({ drops: [DROP], ...breakdown }) };
  const root = await harness.mount({ task, hasTasks: true, environmentId: 'env-1', services });
  await settle();
  return root;
}

describe('a d100 task’s fail tier', () => {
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

  it('names each Failure set result and its amount, below the drops', async () => {
    const root = await mountDetail({ failureYields: [SCRAP, DICE] });
    const tier = root.querySelector(TIER);
    assert.ok(tier, 'the fail tier is drawn');
    const scale = root.querySelector(
      ':scope [data-gathering-drops-state="ready"] .fab-yield-scale'
    );
    const follows =
      scale?.compareDocumentPosition(tier) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING;
    assert.ok(Boolean(follows), 'after the drops');
    const text = tier.textContent;
    assert.ok(text.includes(localized(`${DETAIL}OutcomeFail`)), 'headed as the fail tier');
    for (const part of ['Scrap', '×2', 'Dust', '×1d4']) assert.ok(text.includes(part), part);
    assert.ok(!text.includes(localized(`${DETAIL}OutcomeEmpty`)), 'it awards something');
  });

  for (const [label, breakdown] of [
    ['a natural 1', { failureRule: { rule: 'natural1' } }],
    ['a threshold', { failureRule: { rule: 'threshold', below: 10 } }],
    ['an event that fails it', { eventPolicy: 'failureWithEvent' }],
  ]) {
    it(`says a failure awards nothing where ${label} can fail the attempt`, async () => {
      const tier = (await mountDetail(breakdown)).querySelector(TIER);
      assert.ok(tier, label);
      assert.ok(tier.textContent.includes(localized(`${DETAIL}OutcomeEmpty`)), label);
    });
  }

  it('draws no fail tier where nothing visible fails the attempt and nothing is awarded', async () => {
    const root = await mountDetail({ eventPolicy: 'successWithEvent' });
    assert.ok(root.querySelector('[data-gathering-drops-state="ready"]'), 'the drops are drawn');
    assert.equal(Boolean(root.querySelector(TIER)), false, 'no fail tier');
  });
});
