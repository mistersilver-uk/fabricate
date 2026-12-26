/**
 * The Journal's record of a failed d100 attempt that awarded its task's Failure set, from a real
 * attempt: the award is listed under "From the Failure set", never as awards the record could not
 * assign to a drop row, and the drop rows still show that none of them was awarded.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from '../helpers/real-gathering-attempt.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const HISTORY = 'FABRICATE.App.Journal.History';
const ITEMS = ['herb', 'scrap'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: null })])
);

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-run-detail-d100-failure-set-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

/** The listed record of one real d100 attempt on `face`; a natural 1 fails it. */
async function recordAt(face) {
  const fixture = gatheringFixture({
    components: ITEMS.map((id) => ({ id, name: id, img: null, registeredItemUuid: uuidOf(id) })),
    dropRows: [{ id: 'row-herb', componentId: 'herb', quantity: 1, dropRate: 50, enabled: true }],
    resultGroups: [
      {
        id: 'set-failure',
        name: 'Scraps',
        role: 'failure',
        results: [{ id: 'r-scrap', componentId: 'scrap', quantity: 2 }],
      },
    ],
  });
  fixture.system.gatheringCraftingCheck = {
    enabled: true,
    d100: { failureRule: 'natural1' },
    failureResultPolicy: 'perRecord',
  };
  const result = await runRealGatheringAttempt({ ...fixture, sources: SOURCES, rolls: [face] });
  assert.equal(result.error, null, JSON.stringify(result.error));
  return {
    status: result.record.status,
    run: result.project({ projectionViewer: { isGM: true } }),
  };
}

const services = { journal: { busyRunId: '', execute() {} }, getWorldTimeComponents: () => null };
const mount = (run) => harness.mount({ run, services, journal: services.journal });
const lists = (target) =>
  [...target.querySelectorAll('[data-history-items="produced"]')].map((list) => list.textContent);

describe('a failed d100 record that awarded its Failure set', () => {
  before(async () => {
    await harness.setup();
    installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('lists the award under the Failure set, never as an unassigned award', async () => {
    const { status, run } = await recordAt(1);
    assert.equal(status, 'failed');
    const target = await mount(run);
    assert.equal(Boolean(target.querySelector('[data-yield-scale]')), true, 'the drop rows show');
    assert.equal(Boolean(target.querySelector('[data-history-unattributed]')), false);
    const [produced, ...more] = lists(target);
    assert.equal(more.length, 0, 'the award is listed once');
    assert.ok(produced.includes(localized(`${HISTORY}.FromFailureSet`)));
    assert.ok(produced.includes('scrap'), 'the Failure set award');
  });

  it('keeps a successful attempt’s awards against its drop rows', async () => {
    const { status, run } = await recordAt(80);
    assert.equal(status, 'succeeded');
    const target = await mount(run);
    assert.equal(
      lists(target).some((list) => list.includes(localized(`${HISTORY}.FromFailureSet`))),
      false
    );
  });
});
