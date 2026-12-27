/**
 * A d100 drop rule's Duplicate names its rule whole when the component's name holds `$`
 * replacement patterns, which a string replacement would expand.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createDropModifierEditor } from '../../src/ui/svelte/apps/manager/gathering-task/dropModifierEditor.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-drop-dollar-name-');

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

const NAME = "Gold $& $` $'";
const COMPONENTS = Object.freeze([{ id: 'cmp-gold', name: NAME, img: 'icons/gold.webp' }]);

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

describe('a drop rule named with replacement patterns', () => {
  it('keeps the name whole in its Duplicate', async () => {
    const gathering = {
      gatheringConditionLabel: (kind, id) => id,
      gatheringModifierCardHint: () => '',
      gatheringModifierCardTitle: (kind) => kind,
      gatheringModifierKindIcon: () => '',
    };
    const dropRows = [{ id: 'a', componentId: 'cmp-gold', quantity: 1, dropRate: 40 }];
    const root = await harness.mount({
      task: { id: 'task-gold', name: 'Pan', dropRows, resultGroups: [] },
      activeTab: 'results',
      studio: taskStudioOf({ mode: 'd100' }),
      selectedDropId: 'a',
      managedItemOptions: COMPONENTS,
      dropModifierEditor: createDropModifierEditor({ modifiers: noModifiers(), gathering }),
    });
    const duplicate = root.querySelector('[data-gathering-duplicate-drop="a"]');
    const ruleName = rendered('FABRICATE.Admin.Manager.Environment.Tasks.DropRows.RuleName', {
      index: '1',
    }).replace('{name}', () => NAME);
    const expected = rendered(
      'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.DuplicateNamed',
      {}
    ).replace('{name}', () => ruleName);
    assert.equal(duplicate.getAttribute('aria-label'), expected);
  });
});
