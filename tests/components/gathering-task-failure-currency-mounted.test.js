/**
 * A d100 task's Failure set holding a currency, mounted: it offers Component and Currency where a
 * drop rule offers a component alone; a currency row no attempt can pay warns under Failure and
 * lands on its row there; a fractional fixed amount blocks Save on Failure. Where nothing can fail,
 * the start gate still reads the set, so the warning stays under Drops and lands on the held
 * notice's Remove, and the notice says no attempt can start.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { taskResultSetErrors } from '../../src/ui/svelte/stores/adminGatheringResultValidation.js';
import { LADDER } from '../helpers/gatheringCurrencyWorld.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-failure-currency-');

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

const RESULTS = 'FABRICATE.Admin.Manager.Environment.Tasks.Results';
const NATURAL1 = { failureResultPolicy: 'perRecord', d100: { failureRule: 'natural1' } };
const NO_RULE = { failureResultPolicy: 'perRecord', d100: { failureRule: 'none' } };
const GOLD = { id: 'r-gold', kind: 'currency', unit: 'gp', quantity: 5 };
const DROP = { id: 'row', componentId: 'herb', quantity: 1, dropRate: 10 };
const failureSet = (results) => ({ id: 'fail', name: 'Failure', role: 'failure', results });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The editor on `tab` for a d100 task whose Failure set holds `results`. */
function mount({
  results = [],
  tab = 'failure',
  check = NATURAL1,
  currencyEnabled = true,
  units = LADDER,
  validation = null,
}) {
  return harness.mount({
    task: { id: 'task-a', name: 'Gather', dropRows: [DROP], resultGroups: [failureSet(results)] },
    activeTab: tab,
    studio: taskStudioOf({ mode: 'd100', currencyUnits: units, currencyEnabled }),
    gatheringCheck: check,
    managedItemOptions: [{ id: 'herb', name: 'Herb', img: '' }],
    ...(validation && { validation }),
    onTabChange: (activeTab) => harness.setProps({ activeTab }),
  });
}

/** The Validation row `id`, with the group it is listed under. */
function validationRow(root, id) {
  const row = root.querySelector(`:scope [data-gathering-task-validation-check="${id}"]`);
  return { row, group: row?.closest('[data-validation-group]') };
}

describe('a d100 task’s Failure set and currency', () => {
  it('offers Component and Currency, where a drop rule adds a component alone', async () => {
    const root = await mount({});
    const adder = root.querySelector(
      ':scope [data-gathering-task-results="d100-failure"] [data-recipe-add="result-item"]'
    );
    assert.equal(adder.getAttribute('aria-haspopup'), 'menu');
    adder.click();
    await settle();
    const entries = document.querySelectorAll(
      ':scope .manager-recipe-result-menu [role="menuitem"]'
    );
    assert.deepEqual(
      [...entries].map((entry) => entry.dataset.menuItem),
      ['result-component', 'result-currency']
    );
    document.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'Escape' }));
    await harness.setProps({ activeTab: 'results' });
    const drops = root.querySelector(':scope [data-gathering-add-drop="footer"]');
    assert.ok(drops !== null && !drops.hasAttribute('aria-haspopup'));
    assert.ok(root.querySelector(':scope [data-recipe-add="result-item"]') === null);
  });

  for (const [label, options] of [
    ['while currency is off', { currencyEnabled: false }],
    ['for a unit the world no longer has', { units: [] }],
  ]) {
    it(`warns under Failure ${label}, its View landing on the row there`, async () => {
      const root = await mount({ results: [GOLD], tab: 'validation', ...options });
      const { row, group } = validationRow(root, 'currency-1');
      assert.equal(group?.dataset.validationGroup, 'failure');
      row.querySelector('[data-gathering-task-validation-view]').click();
      await settle();
      await settle();
      const panel = root.querySelector(':scope [data-gathering-task-panel="failure"]');
      const item = panel?.querySelector('[data-recipe-result-item]');
      assert.ok(item?.contains(document.activeElement), 'focus is in the Failure set’s row');
    });
  }

  it('keeps the warning under Drops while nothing can fail, its View landing on Remove', async () => {
    const root = await mount({ results: [GOLD], tab: 'results', check: NO_RULE, units: [] });
    const notice = root.querySelector(':scope [data-gathering-held-failure="cannotFail"]');
    assert.equal(notice.dataset.gatheringHeldFailureBlocks, 'currencyUnitMissing');
    assert.ok(mentions(notice.textContent, `${RESULTS}.HeldFailureBlocks`));
    assert.ok(mentions(notice.textContent, `${RESULTS}.HeldFailureWhyUnitMissing`));
    assert.ok(mentions(notice.textContent, `${RESULTS}.HeldFailureResultsOne`));
    await harness.setProps({ activeTab: 'validation' });
    const { row, group } = validationRow(root, 'currency-1');
    assert.equal(group?.dataset.validationGroup, 'results');
    assert.ok(validationRow(root, 'failureHeldBlocks').row !== null);
    assert.ok(validationRow(root, 'failureUnread').row === null);
    row.querySelector('[data-gathering-task-validation-view]').click();
    await settle();
    await settle();
    assert.ok(
      document.activeElement?.matches('[data-gathering-held-failure] [data-notice-action]')
    );
  });

  it('calls held data merely unread while nothing in it stops an attempt', async () => {
    const root = await mount({ results: [GOLD], tab: 'results', check: NO_RULE });
    const notice = root.querySelector(':scope [data-gathering-held-failure="cannotFail"]');
    assert.ok(notice.dataset.gatheringHeldFailureBlocks === undefined);
    assert.ok(mentions(notice.textContent, `${RESULTS}.HeldFailureCannotFail`));
  });

  it('blocks Save on Failure for a fractional fixed amount', async () => {
    const results = [{ ...GOLD, quantity: 2.5 }];
    const errors = taskResultSetErrors('d100', [failureSet(results)], null, 'Task');
    assert.equal(errors.length, 1);
    const root = await mount({
      results,
      tab: 'validation',
      validation: { valid: false, errors, resultErrors: errors },
    });
    const { row, group } = validationRow(root, 'result-1');
    assert.ok(row !== null);
    assert.equal(group?.dataset.validationGroup, 'failure');
  });
});
