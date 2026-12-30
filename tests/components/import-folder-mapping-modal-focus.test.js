import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import {
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-import-mapping-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/model/matchFolderVocabulary.js',
    'src/utils/categoryIcons.js',
    'src/utils/recipeCategories.js',
    'src/utils/categoryNormalization.js',
    'src/utils/scalars.js',
    'src/systems/categoryTree.js',
    'src/ui/svelte/apps/manager/categoryViewOptions.js',
    'src/ui/model/categoryTreeOptions.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/util/modalFocus.js',
    'src/ui/svelte/actions/scrim.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json'
  ],
  compiledModules: [
    'src/ui/svelte/components/Well.svelte',
    // The app's one select and its whole compiled closure, spread rather than copied.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/components/Modal.svelte',
    'src/ui/svelte/apps/manager/InlineVocabularyAdd.svelte',
    // Each row's tags are the set picker's token run.
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Avatar.svelte',
    'src/ui/svelte/components/SetPicker.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Field.svelte',
    // The manager's labelled push-button. Skip, New, the footer pair and InlineVocabularyAdd`s Add
    // all render it.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/apps/manager/ImportFolderMappingModal.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/ImportFolderMappingModal.svelte'
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('ImportFolderMappingModal (mounted)', () => {
  it('has the match-by-name checkbox with a visible input and sibling box', async () => {
    const root = await harness.mount({
      open: true,
      folders: [],
      componentCategories: [],
      itemTags: [],
      onAddCategory: async () => true,
      onCommit: () => {},
      onClose: () => {}
    });

    // The modal renders in a portal, so we need to look in the document body
    const matchLabel = document.querySelector('[data-import-mapping-match]');
    assert.ok(matchLabel, 'match-by-name label should exist');

    const input = matchLabel.querySelector('.fab-selection-input');
    assert.ok(input, 'SelectionCheckbox input should exist');

    const checkBox = input.nextElementSibling;
    assert.ok(
      checkBox?.classList.contains('fab-selection-check'),
      'visible box must be the input\'s immediate next sibling for the focus ring rule to apply'
    );
  });

  it('compiles focus-visible rule for the match-by-name checkbox', async () => {
    await harness.mount({
      open: true,
      folders: [],
      componentCategories: [],
      itemTags: [],
      onAddCategory: async () => true,
      onCommit: () => {},
      onClose: () => {}
    });

    // The focus-visible rule is compiled into the component's scoped styles.
    let ruleFound = false;
    for (const sheet of document.styleSheets) {
      try {
        for (const rule of sheet.cssRules || []) {
          if (
            rule.selectorText &&
            rule.selectorText.includes('.fab-selection-input:focus-visible') &&
            rule.selectorText.includes('.fab-selection-check')
          ) {
            ruleFound = true;
            // Verify the rule contains outline styling
            assert.ok(
              rule.style.outline || rule.style.outlineWidth,
              'focus-visible rule should have outline property'
            );
            assert.ok(
              rule.style.outlineOffset || rule.style.cssText.includes('outline-offset'),
              'focus-visible rule should have outline-offset property'
            );
            break;
          }
        }
      } catch (e) {
        // Cross-origin stylesheets may throw; ignore them
      }
      if (ruleFound) break;
    }

    assert.ok(ruleFound, 'focus-visible CSS rule should be compiled for the match-by-name checkbox');
  });
});
