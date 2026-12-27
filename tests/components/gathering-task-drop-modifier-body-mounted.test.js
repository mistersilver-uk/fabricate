/**
 * A d100 drop rule opened in place to its chance modifiers: opening selects it, its body draws the
 * shared modifier panel with writers bound to that rule, one rule opens at a time, and a selection
 * that moves elsewhere closes it. Without an editor the rows open nothing.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createDropModifierEditor } from '../../src/ui/svelte/apps/manager/gathering-task/dropModifierEditor.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-drop-modifier-body-');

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

const COMPONENTS = Object.freeze([{ id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' }]);
const drop = (id) => ({ id, componentId: 'cmp-ash', quantity: 1, dropRate: 40 });
const BIOMES = [
  { id: 'forest', label: 'Forest' },
  { id: 'cave', label: 'Cave' },
];

/** The shell's modifier handlers as the editor reads them, logging each drop writer's call. */
function fakeModifiers(calls) {
  const log =
    (name) =>
    (...args) => {
      calls.push([name, ...args]);
    };
  return {
    characterModifierSearchSuggestions: [],
    characterModifierSearchTerm: '',
    gatheringConditionAvailableOptions: (row, kind) => (kind === 'biome' ? BIOMES : []),
    gatheringConditionModifierRows: () => [],
    rowCharacterModifiers: () => [],
    characterModifierIconForRef: () => '',
    characterModifierIsCustomized: () => false,
    characterModifierLabelForRef: () => '',
    characterModifierLibraryEntry: () => null,
    characterModifierOperatorClass: () => '',
    gatheringDropModifierPickerSelection: (kind) => (kind === 'biome' ? 'cave' : ''),
    setGatheringDropModifierPickerSelection: log('pick'),
    addGatheringDropModifier: log('add'),
  };
}

async function mountRows(dropRows, { selectedDropId = '', editor = true } = {}) {
  const calls = [];
  const gathering = {
    gatheringConditionLabel: (kind, id) => id,
    gatheringModifierCardHint: () => '',
    gatheringModifierCardTitle: (kind) => kind,
    gatheringModifierKindIcon: () => '',
  };
  const modifiers = fakeModifiers(calls);
  const root = await harness.mount({
    task: { id: 'task-ash', name: 'Sift', dropRows, resultGroups: [] },
    activeTab: 'results',
    resolutionMode: 'd100',
    selectedDropId,
    managedItemOptions: COMPONENTS,
    dropModifierEditor: editor ? createDropModifierEditor({ modifiers, gathering }) : null,
    onSelectDrop: (id) => {
      calls.push(['select', id]);
    },
  });
  return { root, calls };
}

const rowOf = (root, id) => root.querySelector(`[data-gathering-task-drop-id="${id}"]`);
const disclose = (root, id) => root.querySelector(`[data-sortable-disclosure="${id}"]`).click();
const settle = () => new Promise((done) => setTimeout(done, 0));

describe('a d100 drop rule opened to its chance modifiers', () => {
  it('selects the rule it opens and draws the shared panel in that rule alone', async () => {
    const { root, calls } = await mountRows([drop('a'), drop('b')], { selectedDropId: 'a' });
    assert.equal(rowOf(root, 'b').classList.contains('is-expanded'), false, 'rules open closed');
    disclose(root, 'b');
    await settle();
    assert.deepEqual(calls, [['select', 'b']]);
    await harness.setProps({ selectedDropId: 'b' });
    const body = rowOf(root, 'b').querySelector('[data-gathering-drop-modifier-body="b"]');
    assert.ok(body.closest('[hidden]') === null, 'its body shows');
    assert.ok(body.querySelector('[data-gathering-drop-condition-modifiers="biome"]'));
    assert.ok(body.querySelector('[data-gathering-drop-character-modifiers]'));
    assert.ok(
      rowOf(root, 'a').querySelector('[data-gathering-drop-modifier-body]').closest('[hidden]')
    );
  });

  it('writes a modifier added in a rule’s body to that rule', async () => {
    const { root, calls } = await mountRows([drop('a'), drop('b')], { selectedDropId: 'b' });
    disclose(root, 'b');
    await settle();
    rowOf(root, 'b')
      .querySelector(
        ':scope [data-gathering-drop-condition-modifier-picker="biome"] .fabricate-icon-button'
      )
      .click();
    assert.deepEqual(calls.at(-1), ['add', 'b', 'biome', 'cave']);
  });

  it('closes the opened rule when the selection moves to another, as an added rule takes it', async () => {
    const { root } = await mountRows([drop('a'), drop('b')], { selectedDropId: 'a' });
    disclose(root, 'a');
    await settle();
    assert.ok(rowOf(root, 'a').classList.contains('is-expanded'));
    await harness.setProps({ selectedDropId: 'b' });
    assert.equal(rowOf(root, 'a').classList.contains('is-expanded'), false);
    assert.equal(rowOf(root, 'b').classList.contains('is-expanded'), false);
  });

  it('opens nothing without the editor', async () => {
    const { root } = await mountRows([drop('a')], { editor: false });
    assert.ok(root.querySelector('[data-sortable-disclosure]') === null);
    assert.ok(root.querySelector('[data-gathering-drop-modifier-body]') === null);
  });
});
