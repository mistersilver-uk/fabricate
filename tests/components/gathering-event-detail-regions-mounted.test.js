/**
 * The player's event inspector draws no group for an event's realm regions: a region id names
 * nothing a player can read, so an event that keeps `regions` draws the same groups as one without.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { SHIPPED, importClosure } from '../helpers/publishedComponentGate.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const componentPath = 'src/ui/svelte/apps/gathering/GatheringEventDetail.svelte';
const closure = [
  ...new Set([...importClosure(componentPath, SHIPPED), ...FOUNDRY_BRIDGE_RAW_MODULES]),
];
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-event-regions-',
  rawModules: closure.filter((path) => path.endsWith('.js') && !path.endsWith('.svelte.js')),
  runeModules: closure.filter((path) => path.endsWith('.svelte.js')),
  compiledModules: closure.filter((path) => path.endsWith('.svelte')),
  componentPath,
});

const EVENT = Object.freeze({
  id: 'squall',
  name: 'Squall',
  dangerTags: ['hazardous'],
  chance: 0.2,
});

describe("the player's event inspector and an event's regions", () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  const groups = async (event) => {
    await harness.mount({ event, hasEvents: true });
    const drawn = harness.target.querySelectorAll('[data-gathering-event-match]');
    return [...drawn].map((group) => group.getAttribute('data-gathering-event-match'));
  };

  it('draws no region group for an event that keeps regions', async () => {
    const without = await groups(EVENT);
    harness.remount();
    const withRegions = await groups({ ...EVENT, regions: ['north'] });
    assert.deepEqual(withRegions, without);
    assert.equal(harness.target.innerHTML.includes('north'), false, 'the region id is not drawn');
  });
});
