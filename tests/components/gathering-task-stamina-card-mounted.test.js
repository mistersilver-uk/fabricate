/**
 * The gathering task's Stamina cost card, mounted in the task editor: each modifier row's
 * Increase or Decrease switch, its Minimum and Maximum names, the caption saying what a character
 * pays, and where focus goes after Add modifier and Remove.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const ECONOMY = 'FABRICATE.Admin.Manager.Economy';
const LIBRARY = [
  { id: 'mod-a', label: 'Herbalism' },
  { id: 'mod-b', label: 'Prospecting' },
];
const row = (id, operator = '-') => ({ id, modifierId: 'mod-a', operator, min: null, max: null });

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-stamina-');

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

async function mountStamina(task) {
  const updates = [];
  let current = { id: 'task-1', name: 'Fell a Tree', dropRows: [], staminaCost: 3, ...task };
  const root = await harness.mount({
    task: current,
    activeTab: 'overview',
    resolutionMode: 'routed',
    staminaEnabled: true,
    characterModifierLibrary: LIBRARY,
    onUpdateTask: (patch) => {
      updates.push(patch);
      current = { ...current, ...patch };
      void harness.setProps({ task: current });
    },
  });
  const card = () => root.querySelector('[data-gathering-task-stamina]');
  const settle = () => harness.setProps({});
  return {
    root,
    updates,
    card,
    settle,
    rows: () =>
      [...card().querySelectorAll('[data-gathering-stamina-modifier]')].map(
        (node) => node.dataset.gatheringStaminaModifier
      ),
    summary: () => card().querySelector('[data-gathering-task-stamina-summary]').textContent.trim(),
    add: () => card().querySelector('[data-gathering-add-stamina-modifier]'),
    remove: (id) => card().querySelector(`[data-gathering-stamina-modifier-remove="${id}"]`),
    operator: (id, value) =>
      card()
        .querySelector(`[data-gathering-stamina-modifier="${id}"]`)
        .querySelector(`[data-gathering-stamina-modifier-operator="${value}"]`),
  };
}

describe('the stamina modifier row', () => {
  it('offers Increase before Decrease, and Increase writes the plus sign', async () => {
    const view = await mountStamina({ staminaCostModifiers: [row('r1')] });
    const segments = [
      ...view.card().querySelectorAll('[data-gathering-stamina-modifier-operator]'),
    ];
    assert.deepEqual(
      segments.map((segment) => [
        segment.dataset.gatheringStaminaModifierOperator,
        segment.textContent.trim(),
      ]),
      [
        ['+', localized(`${ECONOMY}.TaskStaminaIncrease`)],
        ['-', localized(`${ECONOMY}.TaskStaminaDecrease`)],
      ]
    );
    const increase = view.operator('r1', '+').querySelector('input');
    increase.checked = true;
    increase.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await view.settle();
    assert.deepEqual(view.updates.at(-1), { staminaCostModifiers: [row('r1', '+')] });
  });

  it('names its bounds Minimum and Maximum', async () => {
    const view = await mountStamina({ staminaCostModifiers: [row('r1')] });
    const rowNode = view.card().querySelector('[data-gathering-stamina-modifier="r1"]');
    const names = [...rowNode.querySelectorAll('input[aria-label]')].map((input) =>
      input.getAttribute('aria-label')
    );
    assert.deepEqual(names, [
      localized(`${ECONOMY}.TaskStaminaModifierMin`),
      localized(`${ECONOMY}.TaskStaminaModifierMax`),
    ]);
  });
});

describe('the stamina summary', () => {
  it('says what every character pays with no modifiers, and how modifiers resolve with some', async () => {
    const bare = await mountStamina({ staminaCostModifiers: [] });
    assert.equal(bare.summary(), rendered(`${ECONOMY}.TaskStaminaSummaryNone`, { count: 3 }));
    harness.remount();
    const some = await mountStamina({ staminaCostModifiers: [row('r1')] });
    assert.equal(some.summary(), localized(`${ECONOMY}.TaskStaminaSummary`));
  });
});

describe('focus in the stamina modifier list', () => {
  it('moves to the new row’s modifier select after Add modifier', async () => {
    const view = await mountStamina({ staminaCostModifiers: [row('r1')] });
    view.add().click();
    await view.settle();
    assert.equal(view.rows().length, 2);
    const selects = view.card().querySelectorAll('[data-gathering-stamina-modifier-select]');
    assert.ok(document.activeElement === selects[1], 'the added row’s select takes focus');
  });

  it('moves to the next row’s Remove, and to Add modifier after the last row', async () => {
    const view = await mountStamina({ staminaCostModifiers: [row('r1'), row('r2'), row('r3')] });
    view.remove('r2').click();
    await view.settle();
    assert.deepEqual(view.rows(), ['r1', 'r3']);
    assert.ok(document.activeElement === view.remove('r3'), 'the next row’s Remove');
    view.remove('r3').click();
    await view.settle();
    assert.ok(document.activeElement === view.add(), 'Add modifier after the last row');
  });
});
