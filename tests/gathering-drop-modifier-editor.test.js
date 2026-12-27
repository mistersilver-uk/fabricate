/**
 * The readers and writers a d100 drop rule's body hands the shared modifier panel: each writer
 * bound to its rule's id ahead of the panel's arguments, the search term read and written through
 * to the shell, and every reader reading the shell at call time.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDropModifierEditor } from '../src/ui/svelte/apps/manager/gathering-task/dropModifierEditor.js';

const WRITERS = Object.freeze([
  ['onAddConditionModifier', 'addGatheringDropModifier', ['biome', 'cave']],
  ['onUpdateConditionModifier', 'updateGatheringDropModifier', ['biome', 'm1', { value: 2 }]],
  ['onConditionModifierKeydown', 'onGatheringDropModifierKeydown', ['biome', { id: 'm1' }, 'key']],
  ['onDeleteConditionModifier', 'deleteGatheringDropModifier', ['biome', 'm1']],
  ['onPickCharacterModifier', 'pickCharacterModifierForRow', ['mod-1']],
  ['onUpdateCharacterModifier', 'onUpdateDropCharacterModifier', ['ref-1', { min: 1 }]],
  ['onDeleteCharacterModifier', 'onDeleteDropCharacterModifier', ['ref-1']],
  [
    'onSetCharacterModifierOverride',
    'setCharacterModifierOverrideEnabled',
    [{ id: 'r' }, true, {}],
  ],
]);

function shell() {
  const calls = [];
  const modifiers = { characterModifierSearchTerm: '', characterModifierSearchSuggestions: ['s'] };
  for (const [, handler] of WRITERS) {
    modifiers[handler] = (...args) => {
      calls.push([handler, ...args]);
    };
  }
  modifiers.gatheringDropModifierPickerSelection = (kind) => `picked-${kind}`;
  const gathering = { gatheringConditionLabel: (kind, id) => `${kind}:${id}` };
  return { calls, modifiers, gathering };
}

describe('a drop rule’s modifier editor', () => {
  it('binds each of the eight writers to the rule it is made for', () => {
    const { calls, modifiers, gathering } = shell();
    const writers = createDropModifierEditor({ modifiers, gathering }).forRow('drop-7');
    for (const [prop, handler, args] of WRITERS) {
      writers[prop](...args);
      assert.deepEqual(calls.at(-1), [handler, 'drop-7', ...args], prop);
    }
    const byName = (a, b) => a.localeCompare(b);
    assert.deepEqual(Object.keys(writers).sort(byName), WRITERS.map(([prop]) => prop).sort(byName));
  });

  it('reads and writes the shell’s search term, suggestions and library through', () => {
    const { modifiers, gathering } = shell();
    let library = ['a'];
    const editor = createDropModifierEditor({ modifiers, gathering, library: () => library });
    editor.searchTerm = 'herb';
    assert.equal(modifiers.characterModifierSearchTerm, 'herb');
    modifiers.characterModifierSearchSuggestions = ['t'];
    library = ['b'];
    assert.deepEqual([editor.suggestions, editor.characterModifierLibrary], [['t'], ['b']]);
  });

  it('reads the shell’s readers at call time', () => {
    const { modifiers, gathering } = shell();
    const { readers } = createDropModifierEditor({ modifiers, gathering });
    assert.equal(readers.modifierPickerSelection('biome'), 'picked-biome');
    gathering.gatheringConditionLabel = (kind, id) => `now ${id}`;
    assert.equal(readers.gatheringConditionLabel('biome', 'cave'), 'now cave');
  });

  it('reads each condition kind’s own picker selection', () => {
    const { modifiers, gathering } = shell();
    const { readers } = createDropModifierEditor({ modifiers, gathering });
    for (const kind of ['biome', 'weather', 'timeOfDay']) {
      assert.equal(readers.modifierPickerSelection(kind), `picked-${kind}`, kind);
    }
  });
});
