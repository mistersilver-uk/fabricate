/** The player's "What you might find" section, mounted: the award hint names each reward mode. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  GATHERING_DROPS_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const DROPS = 'src/ui/svelte/apps/gathering/GatheringTaskDrops.svelte';
const DETAIL = 'FABRICATE.App.Gathering.Detail';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-drops-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES, 'src/ui/svelte/util/gatheringFormat.js'],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Notice.svelte',
    ...GATHERING_DROPS_COMPILED_MODULES,
  ],
  componentPath: DROPS,
});

const breakdown = (awardMode) => ({
  awardMode,
  awardLimit: 3,
  eventPolicy: null,
  drops: [{ id: 'd-ore', name: 'Ore', quantity: 1, finalChance: 0.3, threshold: 71 }],
});

const HINTS = {
  highestRankedDrop: [`${DETAIL}.AwardModeHighest`],
  allDrops: [`${DETAIL}.AwardModeAll`],
  limitedDrops: [`${DETAIL}.AwardModeLimited`, { x: 3 }],
  rarestDrop: [`${DETAIL}.AwardModeRarest`],
  limitedRarestDrops: [`${DETAIL}.AwardModeLimitedRarest`, { x: 3 }],
};

describe('GatheringTaskDrops award hint', () => {
  let restore;
  before(async () => {
    await harness.setup();
    restore = installKeyedI18n();
  });
  after(() => {
    restore?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  for (const [awardMode, [key, data]] of Object.entries(HINTS)) {
    it(`names how finds are awarded under ${awardMode}`, async () => {
      const root = await harness.mount({ breakdown: breakdown(awardMode) });
      const hints = [...root.querySelectorAll(':scope [data-gathering-drops-hints] li')];
      assert.deepEqual(
        hints.map((hint) => hint.textContent.trim()),
        [localized(key, data)]
      );
    });
  }

  it('shows no award hint for an unknown mode', async () => {
    const root = await harness.mount({ breakdown: breakdown('junk') });
    assert.ok(!root.querySelector('[data-gathering-drops-hints]'), 'no hint list at all');
  });
});
