/**
 * The Results tab's outcome list, mounted, against the shared Routed table: each outcome the
 * editor offers states what the router says of it, and the set it is assigned to carries it.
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

      const row = root.querySelector(
        `:scope [data-gathering-routed-tier-list] [data-routing-overview-row="${entry.tier.id}"]`
      );
      const shown = offeredFor(entry);
      assert.equal(row !== null, shown, 'a tier is listed while a set is offered for it');
      assert.equal(
        root.querySelectorAll(
          ':scope [data-gathering-routed-tier-list] [data-routing-overview-row]'
        ).length,
        tiers.length,
        'one row for each offered tier'
      );
      if (!shown) return;
      assert.equal(row.dataset.routingOverviewBlocked ?? null, stateOf(entry), 'the row says why');
      // The set an outcome is assigned to carries it as a chip, and Assign never offers it unnamed.
      for (const setId of entry.route.groups) {
        const card = root.querySelector(`[data-recipe-result-set-id="${setId}"]`);
        const chip = card?.querySelector(`[data-route-sources-chip="${entry.tier.id}"]`);
        assert.ok(chip !== null && !chip.hasAttribute('data-route-sources-struck'), setId);
      }
    });
  }
});

/** The overview's blocked reason the router's answer reads as, or null for a source row. */
function stateOf({ tier, route }) {
  if (route.code === 'ROUTED_TIER_AMBIGUOUS') return 'shared';
  if (!tier.name.trim()) return 'unnamed';
  if (route.code === 'ROUTED_TIER_UNROUTED') return 'unassigned';
  return null;
}

describe('Assign on a Routed task’s result set', () => {
  const TIERS = [
    { id: 'tier-steady', name: 'Steady', success: true },
    { id: 'tier-rich', name: 'Rich', success: true },
    { id: 'tier-nameless', name: '', success: true },
  ];
  const set = (id, checkOutcomeIds) => ({ id, name: '', checkOutcomeIds, results: [] });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const options = () => [
    ...document.querySelectorAll('.fabricate-route-sources-popover [role="option"]'),
  ];

  async function mountTwoSets() {
    let task = {
      id: 'task-routed',
      name: 'Forage',
      dropRows: [],
      resultGroups: [set('set-a', ['tier-steady']), set('set-b', [])],
    };
    const root = await harness.mount({
      task,
      activeTab: 'results',
      resolutionMode: 'routed',
      routedOutcomeTiers: TIERS,
      onUpdateTask: (patch) => {
        task = { ...task, ...patch };
      },
    });
    const sync = async () => {
      await harness.setProps({ task });
      await settle();
    };
    const card = (id) => root.querySelector(`[data-recipe-result-set-id="${id}"]`);
    return { root, card, sync, task: () => task };
  }

  it('moves an outcome from its old set, offers no nameless one, and returns focus to Assign', async () => {
    const view = await mountTwoSets();
    const assign = view.card('set-b').querySelector('[data-route-sources-assign]');
    assign.focus();
    assign.click();
    await settle();
    assert.equal(options().length, 2, 'Steady and Rich are offered; the nameless outcome is not');
    const steady = options().find((option) => option.textContent.includes('Steady'));
    assert.ok(steady !== undefined, 'the outcome on another set is offered');
    steady.click();
    await view.sync();
    assert.deepEqual(
      view.task().resultGroups.map((group) => group.checkOutcomeIds),
      [[], ['tier-steady']],
      'one outcome belongs to one set'
    );
    assert.ok(view.card('set-b').querySelector('[data-route-sources-chip="tier-steady"]'));
    assert.ok(!view.card('set-a').querySelector('[data-route-sources-chip="tier-steady"]'));
    const search = document.activeElement;
    assert.ok(search?.matches('[role="combobox"]'), 'the list stays open with focus in its search');
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    const focused = document.activeElement;
    assert.ok(
      focused?.matches('[data-route-sources-assign]') &&
        focused.closest('[data-recipe-result-set-id]')?.dataset.recipeResultSetId === 'set-b',
      'Escape returns focus to the Assign it was chosen from'
    );
  });

  it('removes an outcome with its chip’s ×, and focus falls back to that set’s Assign', async () => {
    const view = await mountTwoSets();
    view
      .card('set-a')
      .querySelector(':scope [data-route-sources-chip="tier-steady"] [data-chip-remove]')
      .click();
    await view.sync();
    assert.deepEqual(view.task().resultGroups[0].checkOutcomeIds, []);
    const row = view.root.querySelector('[data-routing-overview-row="tier-steady"]');
    assert.equal(
      row?.dataset.routingOverviewBlocked,
      'unassigned',
      'the outcome is now unassigned'
    );
    const focused = document.activeElement;
    assert.ok(
      focused?.matches('[data-route-sources-assign]') &&
        focused.closest('[data-recipe-result-set-id]')?.dataset.recipeResultSetId === 'set-a',
      'focus lands on the same set’s Assign'
    );
  });
});
