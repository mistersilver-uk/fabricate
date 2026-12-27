/**
 * Where a gathering task's result rows offer a currency, mounted: every result set, Simple's
 * Success and Failure sets, a Routed task's sets and a d100 task's Failure set, while the system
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
import { installKeyedI18n } from '../helpers/localizedCopy.js';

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
function mount(mode, resultGroups, { currencyEnabled = true, check = ON, dropRows = [] } = {}) {
  return harness.mount({
    task: { id: 'task-a', name: 'Gather', dropRows, resultGroups },
    activeTab: 'results',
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
});
