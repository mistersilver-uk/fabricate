/**
 * A d100 drop rule's names: its search finds a component by one of its tags, its Duplicate names
 * the rule it copies, and a move announces the rule by its plain name, not the position the move
 * changes.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createDropModifierEditor } from '../../src/ui/svelte/apps/manager/gathering-task/dropModifierEditor.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-drop-rule-names-');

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

const COMPONENTS = Object.freeze([
  { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
  { id: 'cmp-tonic', name: 'Tonic', img: 'icons/tonic.webp' },
]);
// The system's `componentTagOptions`, which the drop rules' search reads.
const TAG_OPTIONS = Object.freeze([
  { id: 'cmp-ash', tags: ['cinder'] },
  { id: 'cmp-tonic', tags: ['potion'] },
]);
const drop = (id, componentId = 'cmp-ash') => ({ id, componentId, quantity: 1, dropRate: 40 });
const RULE_NAME = 'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.RuleName';
const settle = () => new Promise((done) => setTimeout(done, 0));

function noModifiers() {
  const none = () => [];
  return {
    characterModifierSearchSuggestions: [],
    characterModifierSearchTerm: '',
    gatheringConditionAvailableOptions: none,
    gatheringConditionModifierRows: none,
    rowCharacterModifiers: none,
    gatheringDropModifierPickerSelection: () => '',
  };
}

async function mountRows(dropRows, on = {}) {
  const calls = [];
  const gathering = {
    gatheringConditionLabel: (kind, id) => id,
    gatheringModifierCardHint: () => '',
    gatheringModifierCardTitle: (kind) => kind,
    gatheringModifierKindIcon: () => '',
  };
  const root = await harness.mount({
    task: { id: 'task-ash', name: 'Sift', dropRows, resultGroups: [] },
    activeTab: 'results',
    studio: taskStudioOf({ mode: 'd100', system: { componentTagOptions: TAG_OPTIONS } }),
    selectedDropId: dropRows[0]?.id ?? '',
    managedItemOptions: COMPONENTS,
    dropModifierEditor: createDropModifierEditor({ modifiers: noModifiers(), gathering }),
    onUpdateTask: (patch) => {
      calls.push(['update', patch]);
    },
    ...on,
  });
  return { root, calls };
}

const rowOf = (root, id) => root.querySelector(`[data-gathering-task-drop-id="${id}"]`);

describe('a d100 drop rule’s names', () => {
  it('finds a component for a new rule by one of its tags', async () => {
    const { root } = await mountRows([{ id: 'new', componentId: '', quantity: 1, dropRate: 25 }]);
    const input = rowOf(root, 'new').querySelector('input[data-recipe-option-search]');
    input.focus();
    input.value = 'potion';
    input.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    const found = [...root.ownerDocument.querySelectorAll('[data-recipe-option-suggestion]')];
    assert.deepEqual(
      found.map((node) => node.getAttribute('data-recipe-option-suggestion')),
      ['cmp-tonic']
    );
  });

  it('names the rule its Duplicate copies', async () => {
    const { root } = await mountRows([drop('a'), drop('b', 'cmp-tonic')]);
    const duplicate = rowOf(root, 'b').querySelector('[data-gathering-duplicate-drop="b"]');
    assert.equal(
      duplicate.getAttribute('aria-label'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.DropRows.DuplicateNamed', {
        name: rendered(RULE_NAME, { index: '2', name: 'Tonic' }),
      })
    );
  });

  it('announces a moved rule by its plain name', async () => {
    const rows = [drop('a'), drop('b', 'cmp-tonic')];
    const { root, calls } = await mountRows(rows);
    rowOf(root, 'a').querySelector('[data-sortable-move="down"]').click();
    await settle();
    const [, patch] = calls.at(-1);
    await harness.setProps({
      task: { id: 'task-ash', name: 'Sift', dropRows: patch.dropRows, resultGroups: [] },
    });
    await settle();
    const status = root.querySelector('[data-sortable-list-status]').textContent;
    assert.ok(status.includes('Ash'), status);
    assert.ok(!status.includes(RULE_NAME), `the position-bearing name is not spoken: ${status}`);
  });
});
