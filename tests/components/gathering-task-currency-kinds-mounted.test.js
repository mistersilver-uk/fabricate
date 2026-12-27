/**
 * Where a gathering task's result rows offer a currency, mounted: every result set, Simple's
 * Success and Failure sets, its several sets and its sets with the check off, a Routed task's sets
 * and a d100 task's Failure set, while the system
 * takes part in currency; never a Progressive step. An authored currency row the system no longer
 * offers stays drawn, inert, as a recipe's does.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { gatheringRoutedTiers } from '../../src/systems/gatheringRoutedGroups.js';
import { routedSystemCheck } from '../helpers/gathering.js';
import { LADDER } from '../helpers/gatheringCurrencyWorld.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-currency-kinds-');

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

const ROUTED = {
  enabled: true,
  ...routedSystemCheck({ tierName: 'Iron', failureTierName: 'Bust' }),
};
const ON = { enabled: true, failureResultPolicy: 'perRecord', simple: { rollFormula: '1d20' } };
const FAILURE = { id: 'fail', name: 'Failure', role: 'failure', results: [] };
const GOLD = { id: 'r-gold', kind: 'currency', unit: 'gp', quantity: 5 };
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The editor's Results tab for a task in `mode` holding `resultGroups`. */
function mount(
  mode,
  resultGroups,
  { currencyEnabled = true, check = ON, dropRows = [], tab = 'results' } = {}
) {
  return harness.mount({
    task: { id: 'task-a', name: 'Gather', dropRows, resultGroups },
    activeTab: tab,
    studio: taskStudioOf({
      mode,
      currencyUnits: LADDER,
      currencyEnabled,
      routedTiers: gatheringRoutedTiers(ROUTED),
    }),
    gatheringCheck: check,
    managedItemOptions: [{ id: 'herb', name: 'Herb', img: '' }],
  });
}

/** The kinds the adder in `scope` offers, opening its menu; `['component']` for a picker. */
async function offered(root, scope) {
  const adder = root.querySelector(`:scope ${scope} [data-recipe-add="result-item"]`);
  if (adder.getAttribute('aria-haspopup') !== 'menu') return ['component'];
  adder.click();
  await settle();
  const entries = document.querySelectorAll(':scope .manager-recipe-result-menu [role="menuitem"]');
  const kinds = [...entries].map((entry) => entry.dataset.menuItem.replace('result-', ''));
  document.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'Escape' }));
  await settle();
  return kinds;
}

describe('a gathering result set’s rows', () => {
  it('offer a currency in Simple’s Success and Failure sets', async () => {
    const root = await mount('simple', [{ id: 'win', name: '', results: [] }, FAILURE]);
    for (const role of ['success', 'failure']) {
      const scope = `[data-recipe-set-role="${role}"]`;
      assert.deepEqual(await offered(root, scope), ['component', 'currency'], role);
    }
  });

  it('offer a currency in each of the several success sets an older Simple task holds', async () => {
    const sets = ['a', 'b'].map((id) => ({ id, name: id, results: [] }));
    const root = await mount('simple', sets);
    for (const id of ['a', 'b']) {
      const scope = `[data-gathering-task-results="simple"] [data-recipe-result-set-id="${id}"]`;
      assert.deepEqual(await offered(root, scope), ['component', 'currency'], id);
    }
  });

  it('offer a currency in a Simple task’s sets while its check is off', async () => {
    const root = await mount('simple', [{ id: 'win', name: '', results: [] }], {
      check: { ...ON, enabled: false },
    });
    const scope = '[data-gathering-task-results="straight"]';
    assert.deepEqual(await offered(root, scope), ['component', 'currency']);
  });

  it('move focus to the new row’s subject search once a kind is chosen', async () => {
    let task = {
      id: 'task-a',
      name: 'Gather',
      dropRows: [],
      resultGroups: [{ id: 'win', name: '', results: [] }],
    };
    const root = await harness.mount({
      task,
      activeTab: 'results',
      studio: taskStudioOf({ mode: 'simple', currencyUnits: LADDER, currencyEnabled: true }),
      gatheringCheck: ON,
      managedItemOptions: [{ id: 'herb', name: 'Herb', img: '' }],
      onUpdateTask: (patch) => {
        task = { ...task, ...patch };
        void harness.setProps({ task });
      },
    });
    const scope = '[data-recipe-set-role="success"]';
    for (const kind of ['currency', 'component']) {
      root.querySelector(`:scope ${scope} [data-recipe-add="result-item"]`).click();
      await settle();
      document.querySelector(`:scope [data-menu-item="result-${kind}"]`).click();
      await settle();
      await settle();
      const search = document.activeElement;
      assert.ok(search?.matches('[data-recipe-option-search]'), `${kind}: ${search?.outerHTML}`);
      const rows = [...root.querySelectorAll(`:scope ${scope} [data-recipe-result-item]`)];
      assert.ok(rows.at(-1).contains(search), `${kind}: focus is in the row just added`);
    }
  });

  it('offer a currency in a Routed task’s sets', async () => {
    const root = await mount('routed', [{ id: 'a', name: '', checkOutcomeIds: [], results: [] }], {
      check: ROUTED,
    });
    assert.deepEqual(await offered(root, '[data-recipe-result-set-id="a"]'), [
      'component',
      'currency',
    ]);
  });

  it('offer a currency in a d100 task’s Failure set', async () => {
    const root = await mount('d100', [FAILURE], {
      dropRows: [{ id: 'row', componentId: 'herb', quantity: 1, dropRate: 10 }],
      check: { ...ON, d100: { failureRule: 'natural1' } },
      tab: 'failure',
    });
    const scope = '[data-gathering-task-results="d100-failure"]';
    assert.deepEqual(await offered(root, scope), ['component', 'currency']);
  });

  it('offer a component alone on a Progressive step', async () => {
    const root = await mount('progressive', [{ id: 'win', name: '', results: [] }], {
      check: { ...ON, progressive: { rollFormula: '1d20' } },
    });
    assert.deepEqual(await offered(root, '[data-gathering-task-results="progressive"]'), [
      'component',
    ]);
  });

  it('offer a component alone, and keep an authored currency row, while currency is off', async () => {
    const root = await mount('simple', [{ id: 'win', name: '', results: [GOLD] }], {
      currencyEnabled: false,
    });
    const scope = '[data-recipe-set-role="success"]';
    assert.deepEqual(await offered(root, scope), ['component']);
    assert.equal(
      root.querySelectorAll(`:scope ${scope} [data-recipe-result-item]`).length,
      1,
      'the stored currency row is still drawn'
    );
  });

  it('warns, with gathering’s own hint, on a held currency row while currency is off, and its View lands on the row', async () => {
    const root = await harness.mount({
      task: {
        id: 'task-a',
        name: 'Gather',
        dropRows: [],
        resultGroups: [{ id: 'win', name: '', results: [GOLD] }],
      },
      activeTab: 'validation',
      studio: taskStudioOf({ mode: 'simple', currencyUnits: LADDER, currencyEnabled: false }),
      gatheringCheck: ON,
      managedItemOptions: [{ id: 'herb', name: 'Herb', img: '' }],
      onTabChange: (activeTab) => harness.setProps({ activeTab }),
    });
    const check = root.querySelector(':scope [data-gathering-task-validation-check="currency-1"]');
    assert.ok(check, 'the currency row warns');
    check.querySelector('[data-gathering-task-validation-view]').click();
    await settle();
    await settle();
    const row = root.querySelector(
      ':scope [data-recipe-result-item]:has([data-recipe-currency-readonly])'
    );
    assert.ok(row, 'the Results tab is open on the held row');
    assert.ok(row.contains(document.activeElement), 'focus is in the currency row');
    assert.equal(
      row.querySelector('[data-recipe-currency-disabled]').getAttribute('title'),
      localized('FABRICATE.Admin.Manager.Environment.Tasks.Results.CurrencyOffHint')
    );
  });
});
