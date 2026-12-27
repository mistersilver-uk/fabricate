/**
 * The Results tab's tier list, mounted, against the shared Routed table: each tier the editor
 * offers a set for counts the success sets the router says it names.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { gatheringRoutedTiers } from '../../src/systems/gatheringRoutedGroups.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import {
  offeredFor,
  ROUTED_ROUTE_CASES,
  routedCaseSystem,
  routedCaseTask,
} from '../helpers/routedRouteFixtures.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-routed-tier-list-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

describe("the Results tab's tier list", () => {
  for (const entry of ROUTED_ROUTE_CASES) {
    it(entry.name, async () => {
      const check = routedCaseSystem(entry).gatheringCraftingCheck;
      const tiers = gatheringRoutedTiers(check, { offered: true });
      const root = await harness.mount({
        task: routedCaseTask(entry),
        activeTab: 'results',
        resolutionMode: 'routed',
        routedOutcomeTiers: tiers,
      });

      const drawn = root.querySelector(
        `:scope [data-gathering-routed-tier-status="${entry.tier.id}"]`
      );
      const shown = offeredFor(entry);
      assert.equal(drawn !== null, shown, 'a tier is listed while a set is offered for it');
      assert.equal(
        root.querySelectorAll('[data-gathering-routed-tier-status]').length,
        tiers.length,
        'one row for each offered tier'
      );
      if (!shown) return;
      assert.equal(drawn.dataset.matchCount, String(entry.route.matched.length));
      assert.equal(
        drawn.querySelector('.manager-gathering-routed-tier-name').textContent.trim(),
        entry.tier.name.trim() || entry.tier.id,
        'a tier with no name shows its id'
      );
    });
  }
});
