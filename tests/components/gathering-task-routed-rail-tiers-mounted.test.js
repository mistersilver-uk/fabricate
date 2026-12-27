/**
 * The Routed Results rail's "What each outcome yields": under the player row and before the roll,
 * the tiers the player's inspector draws, read from the projected row itself, each with its band;
 * an outcome the engine refuses reads as the player's does, with one warning caption naming it.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { playerPreviewTask } from '../../src/ui/svelte/apps/manager/gathering-task/gatheringTaskPlayerPreviewModel.js';
import {
  GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  GATHERING_TASK_RESULTS_RAIL_PATH,
  GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
} from '../helpers/gatheringTaskResultsRailModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-routed-rail-tiers-',
  rawModules: GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
  compiledModules: GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  componentPath: GATHERING_TASK_RESULTS_RAIL_PATH,
});

const PREVIEW = 'FABRICATE.Admin.Manager.Environment.Tasks.Preview.';
const TIERS = [
  { id: 'tier-poor', name: 'Poor', success: false, dc: -5 },
  { id: 'tier-steady', name: 'Steady', success: true, dc: 0 },
  { id: 'tier-rich', name: 'Rich', success: true, dc: 5 },
];
const SYSTEM = {
  id: 's1',
  gatheringCraftingCheck: {
    enabled: true,
    failureResultPolicy: 'perRecord',
    routed: { rollFormula: '1d20', dc: 15, relativeOutcomes: TIERS },
  },
};
const COMPONENTS = [
  { id: 'cmp-oak', name: 'Oak Log', img: '' },
  { id: 'cmp-bark', name: 'Bark', img: '' },
];
const result = (id, componentId) => ({ id, componentId, quantity: 1 });
const draft = () => ({
  id: 't1',
  name: 'Fell a Tree',
  enabled: true,
  resultGroups: [
    {
      id: 'g1',
      name: 'Timber',
      checkOutcomeIds: ['tier-steady'],
      results: [result('r1', 'cmp-oak')],
    },
    {
      id: 'g2',
      name: 'Scraps',
      checkOutcomeIds: ['tier-poor'],
      results: [result('r2', 'cmp-bark')],
    },
  ],
});

function studioFor(mode = 'routed', system = SYSTEM) {
  return {
    editing: draft(),
    mode,
    system,
    staminaOn: false,
    nodeEconomy: null,
    components: COMPONENTS,
    currencyUnits: [],
    trySandbox: async () => null,
  };
}

/** The projected row the rail reads, built as the rail builds it. */
const projected = (studio) =>
  playerPreviewTask({
    task: studio.editing,
    mode: studio.mode,
    system: studio.system,
    components: studio.components,
    currencyUnits: [],
    localize: localized,
  });

const tiersOf = (target) =>
  [...target.querySelectorAll(':scope [data-gathering-task-rail-tiers] [data-outcome-tier]')].map(
    (tier) => ({
      id: tier.dataset.outcomeTier,
      band: tier.querySelector(':scope [data-outcome-band]')?.textContent.trim() ?? '',
      yields: [...tier.querySelectorAll(':scope [data-outcome-yield] .fab-outcome-yield-name')].map(
        (name) => name.textContent.trim()
      ),
      empty: tier.querySelector(':scope [data-outcome-empty]')?.textContent.trim() ?? null,
    })
  );

describe("the Routed Results rail's outcome tiers", () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it("draws the projected row's own tiers, in its order, with each band and yield", async () => {
    const studio = studioFor();
    const target = await harness.mount({ studio, actors: [] });
    const row = projected(studio);
    assert.deepEqual(
      tiersOf(target),
      row.outcomes.tiers.map((tier) => ({
        id: tier.id,
        band: tier.band,
        yields: tier.yields.map((item) => item.name),
        empty:
          tier.yields.length > 0
            ? null
            : localized('FABRICATE.App.Gathering.Detail.OutcomeNeedsSetup'),
      }))
    );
    assert.deepEqual(
      tiersOf(target).map(({ id }) => id),
      ['tier-poor', 'tier-steady', 'tier-rich']
    );
    assert.deepEqual(tiersOf(target)[0].yields, ['Bark'], 'a failure the policy allows yields');
    const heading = target.querySelector(':scope [data-gathering-task-rail-tiers] > p');
    assert.equal(heading.textContent.trim(), localized(`${PREVIEW}OutcomesHeading`));
  });

  it('names each refused outcome in one warning caption', async () => {
    const target = await harness.mount({ studio: studioFor(), actors: [] });
    const caption = target.querySelector(':scope [data-gathering-task-rail-tiers-refused]');
    assert.ok(caption, 'the warning caption');
    assert.equal(
      caption.textContent.trim(),
      localized(`${PREVIEW}OutcomesRefused`, { names: 'Rich' })
    );
  });

  it('draws nothing for a failing outcome while results on failure are off', async () => {
    const never = structuredClone(SYSTEM);
    never.gatheringCraftingCheck.failureResultPolicy = 'never';
    const target = await harness.mount({ studio: studioFor('routed', never), actors: [] });
    const poor = tiersOf(target).find(({ id }) => id === 'tier-poor');
    assert.deepEqual(poor.yields, []);
    assert.equal(poor.empty, localized('FABRICATE.App.Gathering.Detail.OutcomeEmpty'));
  });

  it('sits inside the player card, before the roll', async () => {
    const target = await harness.mount({ studio: studioFor(), actors: [] });
    const tiers = target.querySelector(':scope [data-gathering-task-rail-tiers]');
    const card = target.querySelector(':scope [data-gathering-task-preview-card]');
    assert.ok(card.contains(tiers), 'inside "How players see it"');
    const roll = target.querySelector(':scope [data-gathering-task-try-roll]');
    assert.ok(tiers.compareDocumentPosition(roll) & Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('draws no tiers in another mode', async () => {
    const target = await harness.mount({ studio: studioFor('progressive'), actors: [] });
    assert.ok(target.querySelector(':scope [data-gathering-task-rail-tiers]') === null, 'no tiers');
  });
});
