/**
 * A d100 drop rule's empty component search lists every component in catalogue order once it is
 * focused, and the Drops tab draws no component browser beside the rules.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createDropModifierEditor } from '../../src/ui/svelte/apps/manager/gathering-task/dropModifierEditor.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-drop-list-on-focus-');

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
  { id: 'cmp-tonic', name: 'Tonic', img: 'icons/tonic.webp' },
  { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
  { id: 'cmp-ore', name: 'Ore', img: 'icons/ore.webp' },
]);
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

async function mountRule() {
  const gathering = {
    gatheringConditionLabel: (kind, id) => id,
    gatheringModifierCardHint: () => '',
    gatheringModifierCardTitle: (kind) => kind,
    gatheringModifierKindIcon: () => '',
  };
  const updates = [];
  const root = await harness.mount({
    task: {
      id: 'task-ash',
      name: 'Sift',
      dropRows: [{ id: 'new', componentId: '', quantity: 1, dropRate: 25 }],
      resultGroups: [],
    },
    activeTab: 'results',
    studio: taskStudioOf({ mode: 'd100' }),
    selectedDropId: 'new',
    managedItemOptions: COMPONENTS,
    dropModifierEditor: createDropModifierEditor({ modifiers: noModifiers(), gathering }),
    onUpdateDrop: (...args) => {
      updates.push(['drop', ...args]);
    },
    onUpdateTask: (...args) => {
      updates.push(['task', ...args]);
    },
  });
  return { root, updates };
}

describe('a d100 drop rule’s component search', () => {
  it('lists every component in catalogue order on focus, and Enter alone picks none', async () => {
    const { root, updates } = await mountRule();
    const input = root.querySelector(
      ':scope [data-gathering-task-drop-id="new"] input[data-recipe-option-search]'
    );
    input.focus();
    await settle();
    const listed = [...root.ownerDocument.querySelectorAll('[data-recipe-option-suggestion]')];
    assert.deepEqual(
      listed.map((node) => node.getAttribute('data-recipe-option-suggestion')),
      ['cmp-tonic', 'cmp-ash', 'cmp-ore']
    );
    input.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await settle();
    assert.deepEqual(updates, []);
    const row = root.querySelector(':scope [data-gathering-task-drop-id="new"]');
    assert.ok(row.querySelector('[data-recipe-option-chosen]') === null);
  });

  it('draws no component browser on the Drops tab', async () => {
    const { root } = await mountRule();
    const panel = root.querySelector('[data-gathering-task-panel="results"]');
    assert.ok(panel !== null);
    assert.ok(panel.querySelector('[data-gathering-task-component-browser]') === null);
    assert.ok(panel.querySelector('[data-gathering-component-card]') === null);
  });
});
