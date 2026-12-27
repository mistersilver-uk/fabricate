/**
 * A currency result, end to end: added in the mounted Simple task editor's Success set, saved
 * through the admin store the manager saves with, and credited to the gatherer by the engine
 * from the saved set. A system that takes no part in currency offers no Currency kind.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import {
  attempt,
  currencyWorld,
  goldOf,
  LADDER,
  restoreCurrencyWorld,
} from '../helpers/gatheringCurrencyWorld.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { click, type } from '../helpers/pickerRowFixtures.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-currency-save-award-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => {
  restoreCurrencyWorld();
  return harness.remount();
});

const CHECK = { enabled: true, failureResultPolicy: 'perRecord', simple: { rollFormula: '1d20' } };
const SYSTEM = makeSystem({
  id: 'sys-simple',
  features: { gathering: true },
  components: [{ id: 'herb', name: 'Herb' }],
  gatheringCraftingCheck: CHECK,
});
SYSTEM.requirements = { currency: { enabled: true } };
const STORED_TASK = Object.freeze({
  id: 'task-a',
  name: 'Gather',
  enabled: true,
  dropRows: [],
  resultGroups: [{ id: 'win', name: 'Success', results: [] }],
});
const ADDER = '[data-recipe-set-role="success"] [data-recipe-add="result-item"]';
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The Simple editor under a system whose currency is `currencyEnabled`, recording its writes. */
async function mountSimple(currencyEnabled) {
  const patches = [];
  let task = structuredClone(STORED_TASK);
  const root = await harness.mount({
    task,
    activeTab: 'results',
    studio: taskStudioOf({ mode: 'simple', currencyUnits: LADDER, currencyEnabled }),
    gatheringCheck: CHECK,
    managedItemOptions: [{ id: 'herb', name: 'Herb', img: '' }],
    onUpdateTask: (patch) => {
      patches.push(patch);
      task = { ...task, ...patch };
      void harness.setProps({ task });
    },
  });
  return { root, patches };
}

/** The menu entries the Success set's adder opens. */
async function adderEntries(root) {
  root.querySelector(`:scope ${ADDER}`).click();
  await settle();
  return [...document.querySelectorAll(':scope .manager-recipe-result-menu [role="menuitem"]')];
}

describe('a currency result added in the editor, saved, then gathered', () => {
  it('is credited to the gatherer at the amount edited and saved', async () => {
    const { root, patches } = await mountSimple(true);
    const entries = await adderEntries(root);
    entries.find((entry) => entry.dataset.menuItem === 'result-currency').click();
    await settle();
    await settle();
    const row = root.querySelector(
      ':scope [data-recipe-set-role="success"] [data-recipe-result-item]'
    );
    await type(row.querySelector('[data-recipe-option-search]'), 'Gol');
    await click(document.querySelector('[data-recipe-option-suggestion="gp"]'));
    await settle();
    const amount = root.querySelector(
      ':scope [data-recipe-set-role="success"] [data-recipe-currency-amount]'
    );
    await type(amount, '3');
    amount.dispatchEvent(new globalThis.window.Event('blur'));
    await settle();
    const [success] = patches.at(-1).resultGroups;
    assert.deepEqual(
      success.results.map(({ kind, unit, quantity }) => ({ kind, unit, quantity })),
      [{ kind: 'currency', unit: 'gp', quantity: 3 }],
      'one currency row naming the unit, at the amount typed'
    );

    const settings = {
      lastManagedCraftingSystem: SYSTEM.id,
      gatheringConfig: {
        systems: {
          [SYSTEM.id]: { resolutionMode: 'simple', tasks: [structuredClone(STORED_TASK)] },
        },
      },
    };
    const services = createServices(SYSTEM, [], [], {
      settings,
      systemWrites: [],
      isGM: () => true,
    });
    const store = createAdminStore(services);
    const saved = await store.updateGatheringLibraryTask(SYSTEM.id, 'task-a', patches.at(-1));
    assert.ok(saved, 'Save lands');
    const [stored] = settings.gatheringConfig.systems[SYSTEM.id].tasks;
    assert.deepEqual(
      stored.resultGroups[0].results.map(({ kind, unit, quantity }) => [kind, unit, quantity]),
      [['currency', 'gp', 3]],
      'the saved set holds the currency'
    );

    const economy = currencyWorld();
    economy.task.resultGroups = structuredClone(stored.resultGroups);
    const { run } = await attempt(economy);
    assert.equal(run?.status, 'succeeded', JSON.stringify(run));
    assert.equal(goldOf(economy.world.actor), 8, 'the 3 gold saved is credited, once');
  });

  it('offers no Currency kind while the system takes no part in currency', async () => {
    const { root } = await mountSimple(false);
    assert.ok(
      !root.querySelector(`:scope ${ADDER}[aria-haspopup="menu"]`),
      'the adder picks a component, as before'
    );
  });
});
