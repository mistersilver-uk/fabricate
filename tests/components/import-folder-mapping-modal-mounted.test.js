import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { categoryTreeView } from '../../src/systems/categoryTree.js';
import { assertWell } from '../helpers/containerLevels.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { settle } from '../helpers/listboxKeyboardDriver.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { assertTrapsFocus } from '../helpers/modalTrapContract.js';
import { pressPointer } from '../helpers/pointerPress.js';
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  openSelectPanel,
  selectOptionLabels,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import {
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';


const mappingCopy = (key, data = {}) =>
  rendered(`FABRICATE.Admin.Items.ImportMapping.${key}`, data);
const generalLabel = rendered('FABRICATE.Common.General');

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-import-mapping-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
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
    // InlineVocabularyAdd imports IconPicker statically.
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/model/matchFolderVocabulary.js',
    'src/utils/categoryIcons.js',
    'src/utils/recipeCategories.js',
    'src/utils/categoryNormalization.js',
    'src/utils/scalars.js',
    'src/systems/categoryTree.js',
    'src/ui/svelte/apps/manager/categoryViewOptions.js',
    'src/ui/model/categoryTreeOptions.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Well.svelte',
    // The app's one select and its whole compiled closure, spread rather than copied.
    ...SELECT_COMPILED_MODULES,
    // The manager's one chip. A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    // The shared no-state primitive. A `.svelte` the tree renders but
    // the harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    // The manager's one selection control. The match-by-name toggle renders
    // through it, not as a raw checkbox wearing Foundry's control chrome.
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    // Each row's tags are the set picker's token run.
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Avatar.svelte',
    'src/ui/svelte/components/SetPicker.svelte',
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/apps/manager/InlineVocabularyAdd.svelte',
    // The shared modal chrome: portal, centring, title/subtitle.
    'src/ui/svelte/components/Modal.svelte',
    'src/ui/svelte/components/Field.svelte',
    // The manager's labelled push-button. Skip, New, the footer pair and InlineVocabularyAdd`s Add
    // all render it.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/apps/manager/ImportFolderMappingModal.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/ImportFolderMappingModal.svelte',
});

const FOLDERS = [
  { folderId: 'f1', folderName: 'Reagent', itemCount: 3, itemUuids: ['Item.a', 'Item.b', 'Item.c'] },
  { folderId: 'f2', folderName: 'Widgets', itemCount: 2, itemUuids: ['Item.d', 'Item.e'] },
];
const SOLO = { folderId: 'solo', folderName: 'Solo', itemCount: 1, itemUuids: ['Item.z'] };
const VOCAB = { componentCategories: ['Reagent', 'Metal'], itemTags: ['herb', 'rare'] };

function dialog() {
  return document.querySelector('[data-import-mapping]');
}
function rows() {
  return [...document.querySelectorAll('.manager-import-mapping-row')];
}
function commitButton() {
  return document.querySelector('[data-import-mapping-commit]');
}

/**
 * @param {number} index The folder row's index.
 * @returns {string} A selector for that row's category trigger.
 */
function categoryTrigger(index) {
  return `.manager-import-mapping-row:nth-of-type(${index + 1}) [data-import-mapping-category]`;
}

/**
 * @param {HTMLElement} root The harness mount target.
 * @param {number} index The folder row's index.
 * @returns {string} The label that row's category control currently shows.
 */
function categoryTriggerText(root, index) {
  return selectTriggerText(root, categoryTrigger(index));
}

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  return harness.teardown();
});
afterEach(() => harness.remount());

describe('ImportFolderMappingModal (mounted)', () => {
  it('renders nothing when closed', async () => {
    await harness.mount({ open: false, folders: FOLDERS, ...VOCAB });
    assert.equal(dialog(), null);
  });

  it('renders one row per detected folder with a tabular-nums item count', async () => {
    await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    assert.ok(dialog(), 'expected the dialog to be portaled');
    assert.equal(rows().length, 2);
    for (const row of rows()) assertWell(row, 'a folder row');
    const counts = [...document.querySelectorAll('[data-import-mapping-count]')].map((n) =>
      n.textContent.trim()
    );
    assert.deepEqual(counts, [
      mappingCopy('ItemCount', { count: FOLDERS[0].itemCount }),
      mappingCopy('ItemCount', { count: FOLDERS[1].itemCount }),
    ]);
    const badge = document.querySelector('[data-import-mapping-count]');
    assert.equal(badge.style.fontVariantNumeric, 'tabular-nums');
  });

  it('match-by-name (ON by default) pre-fills the category of a name-matched folder only', async () => {
    const root = await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    // The trigger's rendered value, not an element `.value`. The control is a
    // `<button>` drawing the app's own option list, so what the GM reads is the label rather
    // than the value — and the unassigned row reads "General", which is what its empty-string
    // value means at this call site.
    assert.equal(categoryTriggerText(root, 0), VOCAB.componentCategories[0], 'Reagent folder pre-filled by name');
    assert.equal(categoryTriggerText(root, 1), generalLabel, 'Widgets folder matches nothing');
  });

  it('names every category control by the caption its wrapper used to name it by', async () => {
    // FIRST COVERAGE OF THE NAME AT THIS SITE, and it is what the demotion can silently break.
    const root = await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    for (const index of [0, 1]) {
      assert.equal(assertSelectHasResolvedName(root, categoryTrigger(index)), mappingCopy('Category'));
    }
    const ids = [0, 1].map((index) =>
      root.querySelector(categoryTrigger(index)).getAttribute('aria-labelledby')
    );
    assert.ok(
      ids[0] !== ids[1],
      'and the two rows point at DIFFERENT captions: one id per component would name every ' +
        'row in the list the same way'
    );
  });

  it('offers the General bucket under the empty-string sentinel handle', async () => {
    // THE SENTINEL. `Select` stamps `data-popover-option="__unchanged__"` on any row whose value
    // is the empty string, because `SearchablePopover` omits the attribute entirely for a falsy
    // `dataId` — so General, the row a driver most needs to click, would otherwise be the one row
    // with no handle at all. Pinned here because the literal is a hand-maintained mirror.
    const root = await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    assert.deepEqual(selectOptionValues(root, categoryTrigger(0)), [
      '__unchanged__',
      ...VOCAB.componentCategories,
    ]);
    assert.deepEqual(selectOptionLabels(root, categoryTrigger(0)), [generalLabel, ...VOCAB.componentCategories]);
  });

  it('assigns a category by clicking its row, and the trigger states the choice', async () => {
    const root = await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    chooseSelectOption(root, categoryTrigger(1), VOCAB.componentCategories[1]);
    assert.equal(categoryTriggerText(root, 1), VOCAB.componentCategories[1]);
  });

  it('pre-fills only an assignable category and commits a picked child by its stored name', async () => {
    let committed = null;
    const root = await harness.mount({
      open: true,
      folders: FOLDERS,
      componentCategories: ['Reagent', 'Metal', 'Widgets'],
      componentCategoryView: categoryTreeView(['Reagent', 'Metal', 'Widgets'], {
        parents: { widgets: 'metal' },
        disabled: ['reagent']
      }),
      onCommit: (decisions) => {
        committed = decisions;
      }
    });
    assert.equal(categoryTriggerText(root, 0), generalLabel, 'a switched-off name is not pre-filled');
    assert.notEqual(categoryTriggerText(root, 1), generalLabel, 'an assignable child is');
    chooseSelectOption(root, categoryTrigger(0), 'Widgets');
    rows()[1].querySelector('[data-import-mapping-skip]').click();
    flushSync();
    commitButton().click();
    assert.equal(committed[0].category, 'Widgets');
  });

  it('renders the singular item form for a one-item folder', async () => {
    await harness.mount({
      open: true,
      folders: [SOLO],
      ...VOCAB,
    });
    assert.equal(document.querySelector('[data-import-mapping-count]').textContent.trim(), mappingCopy('ItemCountSingular', { count: SOLO.itemCount }));
    assert.equal(commitButton().textContent.trim(), mappingCopy('CommitSingular', { count: SOLO.itemCount }));
  });

  it('turning match-by-name OFF clears the pre-filled assignment', async () => {
    const root = await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    const toggle = document.querySelector('[data-import-mapping-match] input');
    toggle.checked = false;
    toggle.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    flushSync();
    assert.equal(categoryTriggerText(root, 0), generalLabel, 'pre-fill cleared with match-by-name off');
  });

  it('the commit button reflects the live import count and skipping a folder lowers it', async () => {
    await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    assert.equal(commitButton().textContent.trim(), mappingCopy('Commit', { count: FOLDERS[0].itemCount + FOLDERS[1].itemCount }));
    // Skip the second folder → its items leave the count.
    const skip = rows()[1].querySelector('[data-import-mapping-skip]');
    assert.equal(skip.textContent.trim(), mappingCopy('Skip'), 'an included folder offers Skip');
    skip.click();
    flushSync();
    assert.equal(commitButton().textContent.trim(), mappingCopy('Commit', { count: FOLDERS[0].itemCount }));
    assert.equal(
      rows()[1].querySelector('[data-import-mapping-skip]').textContent.trim(),
      mappingCopy('Unskip'),
      'a skipped folder offers Include'
    );
    assert.ok(rows()[1].classList.contains('is-skipped'));
  });

  it('commits only non-skipped folders, carrying their category and tags', async () => {
    let committed = null;
    await harness.mount({
      open: true,
      folders: FOLDERS,
      ...VOCAB,
      onCommit: (decisions) => {
        committed = decisions;
      },
    });
    // Skip Widgets; commit with Reagent's match-by-name category intact.
    rows()[1].querySelector('[data-import-mapping-skip]').click();
    flushSync();
    commitButton().click();
    assert.equal(committed.length, 1);
    assert.equal(committed[0].folderId, 'f1');
    assert.equal(committed[0].category, 'Reagent');
    assert.deepEqual(committed[0].itemUuids, ['Item.a', 'Item.b', 'Item.c']);
    assert.deepEqual(committed[0].addTags, []);
  });

  it('disables commit when every folder is skipped (nothing to import)', async () => {
    await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    for (const row of rows()) row.querySelector('[data-import-mapping-skip]').click();
    flushSync();
    assert.equal(commitButton().disabled, true);
  });

  // The close control belongs to the shared Modal chrome.
  it('calls onClose from the shared modal close button', async () => {
    let closed = 0;
    await harness.mount({ open: true, folders: FOLDERS, ...VOCAB, onClose: () => (closed += 1) });
    document.querySelector('[data-manager-modal-close]').click();
    assert.equal(closed, 1);
  });

  // The smoke harness pins `[data-import-mapping]` on the dialog ROOT; the root is now
  // rendered by Modal, so the hook survives only via its `dialogProps` prop.
  it('keeps the mapping automation hook on the shared modal root', async () => {
    await harness.mount({ open: true, folders: FOLDERS, ...VOCAB });
    const root = dialog();
    assert.ok(root, 'expected the dialog root');
    assert.ok(root.hasAttribute('data-manager-modal'), 'renders through the shared chrome');
    // Modal draws one frame, the library's banded Modal.
    assert.ok(root.querySelector('.manager-modal-body > [data-import-mapping-match]'), 'in a padded body');
    const close = document.querySelector('[data-manager-modal-close]');
    assert.ok(close.classList.contains('is-size-26'), 'with the banded frame’s 26px close');
    const paint = getComputedStyle(close);
    assert.equal(paint.borderRadius, '7px', 'on the radius ladder’s 26-32px corner');
    assert.equal(paint.backgroundColor, 'transparent', 'unfilled');
    assert.equal(paint.fontSize, '11px', 'with an 11px glyph');
    assert.equal(root.getAttribute('role'), 'dialog');
  });

  it('traps focus: in on open at match-by-name, Tab wraps, Escape closes, focus returns', async () => {
    await assertTrapsFocus({
      open: (onClose) => harness.mount({ open: true, folders: FOLDERS, ...VOCAB, onClose }),
      close: () => harness.setProps({ open: false }),
      dialog: '[data-import-mapping]',
      landing: '[data-import-mapping-match] input',
      last: '[data-import-mapping-commit]',
    });
  });
});

describe('Escape in the mapping modal', () => {
  const escapeEvent = () =>
    new document.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

  it('closes once from the match-by-name checkbox and reaches no window listener', async () => {
    const closes = [];
    await harness.mount({ open: true, folders: FOLDERS, ...VOCAB, onClose: () => {
        closes.push(true);
      },
    });
    const heard = [];
    const onWindowKey = (event) => {
      heard.push(event.key);
    };
    document.defaultView.addEventListener('keydown', onWindowKey);
    const event = escapeEvent();
    try {
      document.querySelector('[data-import-mapping-match] input').dispatchEvent(event);
    } finally {
      document.defaultView.removeEventListener('keydown', onWindowKey);
    }
    assert.deepEqual(closes, [true], 'the modal is dismissed once');
    assert.equal(event.defaultPrevented, true);
    assert.deepEqual(heard, [], 'and Foundry’s window-level keybinding never hears the key');
  });

  it('closes an open category list and leaves the modal open', async () => {
    const closes = [];
    const root = await harness.mount({
      open: true,
      folders: FOLDERS,
      ...VOCAB,
      onClose: () => {
        closes.push(true);
      },
    });
    openSelectPanel(root, categoryTrigger(0));
    const trigger = root.querySelector(categoryTrigger(0));
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    trigger.dispatchEvent(escapeEvent());
    flushSync();
    assert.equal(trigger.getAttribute('aria-expanded'), 'false', 'the list closed');
    assert.deepEqual(closes, [], 'and the modal stayed open');
    assert.ok(dialog(), 'the dialog is still drawn');
  });
});

describe('a panel the mapping modal opens counts as inside it', () => {
  const press = (node) => pressPointer(node);
  const escapeOn = (node) =>
    node.dispatchEvent(
      new document.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );

  async function mountCounting() {
    const closes = [];
    const root = await harness.mount({
      open: true,
      folders: FOLDERS,
      ...VOCAB,
      onClose: () => {
        closes.push(true);
      },
    });
    return { root, closes };
  }

  it('chooses a category on a press on its option, and the modal stays', async () => {
    const { root, closes } = await mountCounting();
    const panel = openSelectPanel(root, categoryTrigger(1));
    const row = panel.querySelector('[data-popover-option="Metal"]');
    assert.ok(!dialog().contains(panel), 'the list is drawn outside the dialog');
    const { MouseEvent } = document.defaultView;
    const fire = (type) => row.dispatchEvent(new MouseEvent(type, { bubbles: true, detail: 1 }));
    fire('mousedown');
    flushSync();
    assert.ok(row.isConnected, 'the list is still open after the press goes down');
    fire('mouseup');
    fire('click');
    flushSync();
    assert.equal(categoryTriggerText(root, 1), 'Metal');
    assert.deepEqual(closes, [], 'onClose is not called');
    assert.ok(dialog(), 'the dialog is still drawn');
  });

  it('keeps the modal through a press on a tag row and an Escape in the tag query field', async () => {
    const { closes } = await mountCounting();
    const trigger = rows()[0].querySelector('[data-import-mapping-add-tag]');
    trigger.click();
    await settle();
    const panel = document.querySelector('.fabricate-set-picker-popover');
    assert.ok(!dialog().contains(panel), 'the tag panel is drawn outside the dialog');
    press(panel.querySelector('[role="option"]'));
    flushSync();
    assert.ok(panel.isConnected, 'the press leaves the tag panel open');
    escapeOn(panel.querySelector('input'));
    await settle();
    assert.ok(!document.querySelector('.fabricate-set-picker-popover'), 'the Escape closed the panel');
    assert.deepEqual(closes, [], 'onClose is not called');
    assert.ok(dialog(), 'the dialog is still drawn');
    assert.ok(document.activeElement === trigger, 'focus is back on the Add tag trigger');
  });

  it('still calls onClose once for a press on the page', async () => {
    const { closes } = await mountCounting();
    press(document.body);
    assert.deepEqual(closes, [true]);
  });
});

describe('ImportFolderMappingModal: tags through the set picker', () => {
  const tokens = (index) =>
    [...rows()[index].querySelectorAll('[data-set-picker-token]')].map((token) =>
      token.getAttribute('data-set-picker-token')
    );
  const panel = () => document.querySelector('.fabricate-set-picker-popover');

  async function openTags(index) {
    rows()[index].querySelector('[data-import-mapping-add-tag]').click();
    await settle();
    assert.ok(Boolean(panel()), 'Add tag opens the picker');
  }

  async function choose(label) {
    panel().querySelector(`[role="option"][title="${label}"]`).click();
    await settle();
  }

  async function apply() {
    panel().querySelector('[data-set-picker-apply]').click();
    await settle();
  }

  async function mountCommitting() {
    const result = { decisions: null };
    await harness.mount({
      open: true,
      folders: [FOLDERS[1]],
      ...VOCAB,
      onCommit: (decisions) => {
        result.decisions = decisions;
      },
    });
    return result;
  }

  it('adds two tags on Apply, and Commit carries them as addTags', async () => {
    const result = await mountCommitting();
    await openTags(0);
    await choose('#herb');
    await choose('#rare');
    await apply();
    assert.deepEqual(tokens(0), ['herb', 'rare'], 'each applied tag draws its token');
    commitButton().click();
    assert.deepEqual(result.decisions[0].addTags, ['herb', 'rare']);
  });

  it('removes a tag by choosing its token’s option again and applying', async () => {
    const result = await mountCommitting();
    await openTags(0);
    await choose('#herb');
    await choose('#rare');
    await apply();
    await openTags(0);
    await choose('#herb');
    await apply();
    assert.deepEqual(tokens(0), ['rare'], 'the removed tag’s token is gone');
    commitButton().click();
    assert.deepEqual(result.decisions[0].addTags, ['rare']);
  });

  it('discards a choice that was never applied', async () => {
    const result = await mountCommitting();
    await openTags(0);
    await choose('#herb');
    commitButton().click();
    assert.deepEqual(tokens(0), [], 'nothing was applied');
    assert.deepEqual(result.decisions[0].addTags, []);
  });
});

describe('Tab and Escape on the mapping modal’s pickers', () => {
  const press = (node, key, shiftKey = false) => {
    const event = new document.defaultView.KeyboardEvent('keydown', {
      key,
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    node.dispatchEvent(event);
    return event;
  };
  const panel = () => document.querySelector('.fabricate-set-picker-popover');

  async function mountWithTags() {
    const result = { closes: 0 };
    const root = await harness.mount({
      open: true,
      folders: [FOLDERS[1]],
      ...VOCAB,
      onClose: () => {
        result.closes += 1;
      },
    });
    const addTag = rows()[0].querySelector('[data-import-mapping-add-tag]');
    addTag.click();
    await settle();
    assert.ok(Boolean(panel()), 'Add tag opens the picker');
    return { root, result, addTag };
  }

  it('closes the tag panel on Shift+Tab in its query field, onto Add tag, with the modal open', async () => {
    const { result, addTag } = await mountWithTags();
    const event = press(panel().querySelector('input'), 'Tab', true);
    await settle();
    assert.equal(event.defaultPrevented, true);
    assert.ok(!panel(), 'the panel is closed');
    assert.ok(document.activeElement === addTag, 'focus is on Add tag');
    assert.equal(result.closes, 0, 'onClose is not called');
    assert.ok(dialog(), 'the dialog is still drawn');
  });

  it('closes the tag panel on Tab from Clear all, its last enabled stop', async () => {
    const { result, addTag } = await mountWithTags();
    panel().querySelector('[role="option"][title="#herb"]').click();
    await settle();
    panel().querySelector('[data-set-picker-clear]').click();
    await settle();
    assert.equal(panel().querySelector('[data-set-picker-apply]').disabled, true);
    const clear = panel().querySelector('[data-set-picker-clear]');
    clear.focus();
    const event = press(clear, 'Tab');
    assert.ok(document.activeElement === addTag, 'focus is on Add tag before the browser moves on');
    await settle();
    assert.equal(event.defaultPrevented, false);
    assert.ok(!panel(), 'the panel is closed');
    assert.equal(result.closes, 0, 'onClose is not called');
  });

  it('closes the modal once on Escape on a closed category select’s trigger', async () => {
    const { root, result } = await mountWithTags();
    press(panel().querySelector('input'), 'Escape');
    await settle();
    const trigger = root.querySelector(categoryTrigger(0));
    assert.equal(trigger.getAttribute('aria-expanded'), 'false', 'the list is closed');
    trigger.focus();
    press(trigger, 'Escape');
    flushSync();
    assert.equal(result.closes, 1, 'Fabricate’s own dialog hears the Escape before the trigger');
  });
});
