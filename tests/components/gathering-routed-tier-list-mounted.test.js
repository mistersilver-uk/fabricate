/**
 * The Results tab's outcome list, mounted, against the shared Routed table: each outcome of the
 * active list states what the router says of it, and the set it is assigned to carries it.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { gatheringRoutedTiers } from '../../src/systems/gatheringRoutedGroups.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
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
      const tiers = gatheringRoutedTiers(check);
      const root = await harness.mount({
        task: routedCaseTask(entry),
        activeTab: 'results',
        resolutionMode: 'routed',
        routedOutcomeTiers: tiers,
        gatheringCheck: check,
      });

      const row = root.querySelector(
        `:scope [data-gathering-routed-tier-list] [data-routing-overview-row="${entry.tier.id}"]`
      );
      assert.ok(row !== null, 'every outcome of the active list is listed');
      assert.equal(
        root.querySelectorAll(
          ':scope [data-gathering-routed-tier-list] [data-routing-overview-row]'
        ).length,
        tiers.length,
        'one row for each outcome'
      );
      assert.equal(row.dataset.routingOverviewBlocked ?? null, stateOf(entry), 'the row says why');
      const stated = row.querySelector(':scope [data-routing-overview-value]');
      assert.equal(stated !== null, stateOf(entry) === null, 'a routed row states its target');
      const awards = entry.route.matched.length === 1 && offeredFor(entry);
      if (stated) assert.equal(stated.classList.contains('is-muted'), !awards, 'awards nothing');
      if (!offeredFor(entry)) return;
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

  async function mountTwoSets({
    tiers = TIERS,
    resultGroups = [set('set-a', ['tier-steady']), set('set-b', [])],
    gatheringCheck = null,
  } = {}) {
    let task = { id: 'task-routed', name: 'Forage', dropRows: [], resultGroups };
    let writes = 0;
    const root = await harness.mount({
      task,
      activeTab: 'results',
      resolutionMode: 'routed',
      routedOutcomeTiers: tiers,
      gatheringCheck,
      onUpdateTask: (patch) => {
        writes += 1;
        task = { ...task, ...patch };
      },
    });
    const sync = async () => {
      await harness.setProps({ task });
      await settle();
    };
    const card = (id) => root.querySelector(`[data-recipe-result-set-id="${id}"]`);
    return { root, card, sync, task: () => task, writes: () => writes };
  }
  const openAssign = async (view, setId) => {
    view.card(setId).querySelector('[data-route-sources-assign]').click();
    await settle();
    return options();
  };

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
    assert.equal(view.writes(), 1, 'the move off the old set is one write');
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

  const BARREN = { id: 'tier-barren', name: 'Barren', success: false };
  const checkOf = (policy) => ({
    enabled: true,
    failureResultPolicy: policy,
    routed: {
      type: 'relative',
      relativeOutcomes: [
        { ...TIERS[0], dc: 0 },
        { ...TIERS[1], dc: 5 },
        { ...BARREN, dc: -10 },
      ],
    },
  });

  it('offers a failing outcome only while results on failure are on', async () => {
    const tiers = [TIERS[0], TIERS[1], BARREN];
    const off = await mountTwoSets({ tiers, gatheringCheck: checkOf('never') });
    const offered = (await openAssign(off, 'set-b')).map((option) => option.textContent);
    assert.ok(
      offered.every((label) => !label.includes('Barren')),
      offered.join(', ')
    );
    const row = off.root.querySelector('[data-routing-overview-row="tier-barren"]');
    assert.ok(row.querySelector(':scope [data-routing-overview-value].is-muted'), 'awards nothing');
    harness.remount();
    const on = await mountTwoSets({ tiers, gatheringCheck: checkOf('perRecord') });
    const shown = (await openAssign(on, 'set-b')).map((option) => option.textContent);
    assert.ok(
      shown.some((label) => label.includes('Barren')),
      shown.join(', ')
    );
  });

  it("reads each relative outcome's DC from the task's base DC, the lowest or below", async () => {
    const view = await mountTwoSets({
      tiers: [TIERS[0], TIERS[1], BARREN],
      gatheringCheck: checkOf('perRecord'),
    });
    const summary = (id) =>
      view.root.querySelector(
        `[data-routing-overview-row="${id}"] .fabricate-routing-overview-summary`
      )?.textContent;
    assert.equal(summary('tier-steady'), 'DC 15');
    assert.equal(summary('tier-rich'), 'DC 20 (+5)');
    const orBelow = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.BandOrBelow';
    assert.equal(summary('tier-barren'), rendered(orBelow, { band: 'DC 5 (−10)' }));
  });

  it('names an unnamed outcome’s chip and an unnamed set, and hints the other sets on a shared one', async () => {
    const view = await mountTwoSets({
      resultGroups: [set('set-a', ['tier-steady', 'tier-nameless']), set('set-b', ['tier-steady'])],
    });
    const nameless = view.card('set-a').querySelector('[data-route-sources-chip="tier-nameless"]');
    const unnamed = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedOutcome';
    assert.ok(mentions(nameless.textContent, unnamed), nameless.textContent);
    const name = view.card('set-a').querySelector('[data-recipe-result-set-field="name"]');
    const unnamedSet = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedSet';
    assert.equal(name.getAttribute('placeholder'), rendered(unnamedSet, { n: 1 }), 'Result set 1');
    const shared = view.card('set-a').querySelector('[data-route-sources-chip="tier-steady"]');
    const hint = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SharedChip';
    assert.ok(mentions(shared.textContent, hint), shared.textContent);
  });

  it('states a held Failure set in a notice, never as a set, kept on edits until removed', async () => {
    const R = 'FABRICATE.Admin.Manager.Environment.Tasks.Results';
    const result = (id) => ({ id, componentId: 'herb', quantity: 1 });
    for (const [results, form] of [
      [[], 'HeldFailureNone'],
      [[result('r1')], 'HeldFailureOne'],
      [[result('r1'), result('r2')], 'HeldFailureMany'],
    ]) {
      const held = await mountTwoSets({
        resultGroups: [
          set('set-a', ['tier-steady']),
          { ...set('set-fail', []), role: 'failure', results },
        ],
      });
      const notice = held.root.querySelector('[data-gathering-held-failure="routed"]');
      assert.ok(mentions(notice.textContent, `${R}.${form}`), notice.textContent);
      harness.remount();
    }
    const failure = { id: 'set-fail', name: 'Failure', role: 'failure', results: [] };
    const view = await mountTwoSets({
      resultGroups: [set('set-a', ['tier-steady']), failure, set('set-b', [])],
    });
    const notice = view.root.querySelector('[data-gathering-held-failure="routed"]');
    assert.ok(mentions(notice.textContent, `${R}.HeldFailureTitle`), 'titled');
    assert.ok(
      !view.root.querySelector('[data-recipe-result-set-id="set-fail"]'),
      'never drawn as a set'
    );
    await openAssign(view, 'set-b');
    view.root.ownerDocument
      .querySelector(':scope .fabricate-route-sources-popover [role="option"]')
      .click();
    await view.sync();
    assert.deepEqual(
      view.task().resultGroups.map((group) => group.id),
      ['set-a', 'set-fail', 'set-b'],
      'an edit to the sets keeps the Failure set where it stood'
    );
    notice.querySelector(':scope [data-notice-action]').click();
    await view.sync();
    assert.deepEqual(
      view.task().resultGroups.map((group) => group.id),
      ['set-a', 'set-b'],
      'Remove takes it away'
    );
  });
});
