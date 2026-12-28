/**
 * A choice group in a gathering result set, mounted in the task editor: a bare row offers `or…`
 * in Simple's Success and Failure sets, a Routed task's sets and a d100 task's Failure set, never
 * on a Progressive step; `or…` turns the row into a group the player picks from, written whole; a
 * stored group draws crafting's box, offering no `and`; each set that may hold one says how under
 * the card's lead; and the Validation tab lists the one rule's refusal of an all-of alternative.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { gatheringRoutedTiers } from '../../src/systems/gatheringRoutedGroups.js';
import { taskResultSetErrors } from '../../src/ui/svelte/stores/adminGatheringResultValidation.js';
import { routedSystemCheck } from '../helpers/gathering.js';
import { LADDER } from '../helpers/gatheringCurrencyWorld.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-result-choice-');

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
// Simple with its check off: the one set a pass awards, drawn as the check-off card.
const OFF = { ...ON, enabled: false };
const HERB = (id) => ({ id, componentId: 'herb', quantity: 1 });
const FAILURE = { id: 'fail', name: 'Failure', role: 'failure', results: [HERB('f1')] };
const GROUP = {
  id: 'g1',
  alternatives: [HERB('a1'), { id: 'a2', componentId: 'ash', quantity: 2 }],
};
const OR = '.manager-recipe-or-trigger';
const CHOICE_HINT = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.ChoiceHint';
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The editor for a task in `mode` holding `resultGroups` on `tab`; `patches` holds its writes. */
async function mount(mode, resultGroups, { check = ON, dropRows = [], tab = 'results' } = {}) {
  const patches = [];
  let task = { id: 'task-a', name: 'Gather', dropRows, resultGroups };
  const root = await harness.mount({
    task,
    activeTab: tab,
    studio: taskStudioOf({
      mode,
      currencyUnits: LADDER,
      currencyEnabled: true,
      routedTiers: gatheringRoutedTiers(ROUTED),
    }),
    gatheringCheck: check,
    managedItemOptions: [
      { id: 'herb', name: 'Herb', img: '' },
      { id: 'ash', name: 'Ash', img: '' },
    ],
    onUpdateTask: (patch) => {
      patches.push(patch);
      task = { ...task, ...patch };
      void harness.setProps({ task });
    },
  });
  return { root, patches };
}

/** Whether every bare row in `scope` draws `or…`, and how many bare rows there are. */
function bareRows(root, scope) {
  const rows = [...root.querySelectorAll(`:scope ${scope} [data-recipe-result-item]`)];
  return { count: rows.length, offered: rows.every((row) => row.querySelector(OR) !== null) };
}

const D100 = {
  dropRows: [{ id: 'row', componentId: 'herb', quantity: 1, dropRate: 10 }],
  check: { ...ON, d100: { failureRule: 'natural1' } },
  tab: 'failure',
};

describe('a gathering result set’s choice', () => {
  it('is offered by or… on every bare row of Simple’s Success and Failure sets', async () => {
    const { root } = await mount('simple', [
      { id: 'win', name: '', results: [HERB('r1')] },
      FAILURE,
    ]);
    for (const role of ['success', 'failure']) {
      assert.deepEqual(bareRows(root, `[data-recipe-set-role="${role}"]`), {
        count: 1,
        offered: true,
      });
    }
  });

  it('is offered by or… on a Simple task’s set with its check off', async () => {
    const { root } = await mount('simple', [{ id: 'win', name: '', results: [HERB('r1')] }], {
      check: OFF,
    });
    assert.deepEqual(bareRows(root, '[data-gathering-task-results="straight"]'), {
      count: 1,
      offered: true,
    });
  });

  it('is offered on a Routed task’s sets and a d100 task’s Failure set', async () => {
    const routed = await mount(
      'routed',
      [{ id: 'a', name: '', checkOutcomeIds: [], results: [HERB('r1')] }],
      { check: ROUTED }
    );
    assert.deepEqual(bareRows(routed.root, '[data-recipe-result-set-id="a"]'), {
      count: 1,
      offered: true,
    });
    harness.remount();
    const d100 = await mount('d100', [FAILURE], D100);
    assert.deepEqual(bareRows(d100.root, '[data-gathering-task-results="d100-failure"]'), {
      count: 1,
      offered: true,
    });
  });

  it('is never offered on a Progressive step', async () => {
    const { root } = await mount('progressive', [{ id: 'win', name: '', results: [HERB('r1')] }], {
      check: { ...ON, progressive: { rollFormula: '1d20' } },
    });
    const steps = root.querySelectorAll(
      ':scope [data-gathering-task-award-steps] [data-recipe-result-row]'
    );
    assert.equal(steps.length, 1, 'the step is drawn');
    assert.equal(root.querySelectorAll(`:scope [role="tabpanel"] ${OR}`).length, 0);
  });

  it('turns the row into a group the player picks from, its first alternative the row', async () => {
    const { root, patches } = await mount('simple', [
      { id: 'win', name: '', results: [HERB('r1')] },
    ]);
    root.querySelector(`:scope [data-recipe-set-role="success"] ${OR}`).click();
    await settle();
    document
      .querySelector(':scope .manager-recipe-or-menu [data-menu-item="alternative-component"]')
      .click();
    await settle();
    const [written] = patches.at(-1).resultGroups[0].results;
    const members = root.querySelectorAll(
      ':scope [data-recipe-set-role="success"] [data-recipe-result-member]'
    );
    const focused = document.activeElement;
    assert.equal(members.length, 2);
    assert.equal(members[1].contains(focused), true, 'focus is in the new alternative');
    assert.equal(focused?.matches('[data-recipe-option-search]'), true, 'on its name field');
    assert.equal(written.id, 'r1', 'the group keeps the row’s id');
    assert.equal(written.alternatives.length, 2);
    assert.equal(written.alternatives[0].componentId, 'herb');
    assert.equal(written.chooser ?? 'playerChooses', 'playerChooses');
    assert.equal(
      root.querySelectorAll(':scope [data-recipe-set-role="success"] .fabricate-choice-group')
        .length,
      1,
      'the set now draws the box'
    );
  });

  it('draws a stored group as crafting’s box, whose members offer no and', async () => {
    const { root } = await mount('simple', [{ id: 'win', name: '', results: [GROUP] }]);
    const box = root.querySelector(
      ':scope [data-recipe-set-role="success"] .fabricate-choice-group'
    );
    assert.ok(box, 'the box is drawn');
    assert.equal(box.querySelectorAll(':scope [data-recipe-result-member]').length, 2);
    assert.equal(box.querySelectorAll(`:scope ${OR}`).length, 0, 'no and, no or… inside the box');
  });

  it('says under the lead how a result becomes a choice, where the set may hold one', async () => {
    const lead = (root, scope) =>
      root.querySelector(`:scope ${scope}`).textContent.includes(localized(CHOICE_HINT));
    const simple = await mount('simple', [{ id: 'win', name: '', results: [] }]);
    assert.equal(lead(simple.root, '[data-gathering-task-results="simple"]'), true);
    harness.remount();
    const checkOff = await mount('simple', [{ id: 'win', name: '', results: [] }], { check: OFF });
    assert.equal(lead(checkOff.root, '[data-gathering-task-results="straight"]'), true);
    harness.remount();
    const routed = await mount(
      'routed',
      [{ id: 'a', name: '', checkOutcomeIds: [], results: [] }],
      {
        check: ROUTED,
      }
    );
    assert.equal(lead(routed.root, '[data-gathering-task-results]'), true);
    harness.remount();
    const d100 = await mount('d100', [FAILURE], D100);
    assert.equal(lead(d100.root, '[data-gathering-task-results="d100-failure"]'), true);
    harness.remount();
    const progressive = await mount(
      'progressive',
      [{ id: 'win', name: '', results: [HERB('r1')] }],
      {
        check: { ...ON, progressive: { rollFormula: '1d20' } },
      }
    );
    assert.equal(
      progressive.root
        .querySelector(':scope [role="tabpanel"]')
        .textContent.includes(localized(CHOICE_HINT)),
      false
    );
  });
});

describe('a gathering choice’s refusals', () => {
  it('are the one rule’s, listed on Validation as Save reads them', async () => {
    const allOf = {
      id: 'g1',
      alternatives: [HERB('a1'), { id: 'b1', allOf: [HERB('p1'), HERB('p2')] }],
    };
    const groups = [{ id: 'win', name: '', results: [allOf] }];
    const errors = taskResultSetErrors('simple', groups, {}, 'Gather');
    assert.ok(errors.length > 0, 'the rule refuses an all-of alternative');
    const root = await harness.mount({
      task: { id: 'task-a', name: 'Gather', dropRows: [], resultGroups: groups },
      activeTab: 'validation',
      studio: taskStudioOf({ mode: 'simple' }),
      gatheringCheck: ON,
      managedItemOptions: [{ id: 'herb', name: 'Herb', img: '' }],
      validation: { valid: false, errors, resultErrors: errors },
    });
    const rows = [
      ...root.querySelectorAll(':scope [data-gathering-task-validation-check^="result-"]'),
    ];
    assert.equal(rows.length, errors.length);
    assert.deepEqual(
      errors.map((message) => rows.some((row) => row.textContent.includes(message))),
      errors.map(() => true)
    );
  });
});
