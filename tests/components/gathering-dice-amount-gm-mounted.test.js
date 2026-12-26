/**
 * A d100 drop row with a dice amount in the GM's task editor: the Results tab's count cell and the
 * selected drop's inspector draw its expression read-only, through the amount slot's static form,
 * where a fixed row keeps its count input.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, unmount } from 'svelte';

import { modifierEditorShell } from './manager-environments-mounted.js';
import {
  disposeManagerSuite,
  managerComponent,
  managerLocalizer,
} from './manager-mounted-shared.js';

const CELL = 'src/ui/svelte/apps/manager/gathering-task/GatheringTaskDropCell.svelte';
const INSPECTOR = 'src/ui/svelte/apps/manager/environment/GatheringTaskInspector.svelte';
const READONLY = '[data-recipe-currency-readonly-amount]';
const ROLLED = {
  id: 'drop-1',
  componentId: 'ore',
  dropRate: 40,
  quantity: 2,
  quantityFormula: '1d4 + 1',
};
const FIXED = { id: 'drop-1', componentId: 'ore', dropRate: 40, quantity: 2 };

let DropCell;
let Inspector;
let mounted;
let target;

function mountInto(Component, props) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.append(target);
  mounted = mount(Component, { target, context: managerLocalizer(), props });
  flushSync();
  return target;
}

const countCell = (row) =>
  mountInto(DropCell, {
    text: (key) => key,
    row,
    column: 'count',
    rankIndex: 0,
    rowCount: 1,
  });

const inspector = (selectedDrop) =>
  mountInto(Inspector, {
    ...modifierEditorShell('drop', []).props,
    editing: true,
    task: { id: 'task-1' },
    taskResolutionMode: 'd100',
    selectedDrop,
    gatheringDropRateValue: (drop) => drop.dropRate,
    gatheringDropCountValue: (drop) => drop.quantity,
    characterModifierSearchTerm: '',
  });

describe("a drop row's dice amount in the task editor", () => {
  before(async () => {
    DropCell = await managerComponent(CELL);
    Inspector = await managerComponent(INSPECTOR);
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
  });
  after(() => disposeManagerSuite());

  it('the count cell shows the expression, read-only', () => {
    const root = countCell(ROLLED);
    const cell = root.querySelector('[data-gathering-drop-amount]');
    assert.equal(cell.dataset.gatheringDropAmount, 'rolled');
    assert.equal(cell.querySelector(READONLY).textContent, '1d4 + 1');
    assert.equal(Boolean(cell.querySelector('input')), false, 'no count can be typed');
  });

  it('a fixed count cell keeps its input', () => {
    const cell = countCell(FIXED).querySelector('[data-gathering-drop-amount]');
    assert.equal(cell.dataset.gatheringDropAmount, 'fixed');
    assert.equal(cell.querySelector('input').value, '2');
    assert.equal(Boolean(cell.querySelector(READONLY)), false);
  });

  it("the inspector's count shows the expression, read-only, and a fixed one its input", () => {
    const rolled = inspector(ROLLED).querySelector('[data-gathering-drop-inspector-count]');
    assert.equal(rolled.querySelector(READONLY).textContent, '1d4 + 1');
    assert.equal(Boolean(rolled.querySelector('input')), false);
    unmount(mounted);
    target.remove();
    const fixed = inspector(FIXED).querySelector('[data-gathering-drop-inspector-count]');
    assert.equal(Boolean(fixed.querySelector(READONLY)), false);
    assert.equal(Boolean(fixed.querySelector('input')), true);
  });
});
