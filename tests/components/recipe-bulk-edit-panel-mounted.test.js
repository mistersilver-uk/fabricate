// ratchet-exempt(file-size): the tree-aware category act and the helper modules join this suite's own mount lists
/** The recipe browser's BULK EDIT panel. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { categoryTreeView } from '../../src/systems/categoryTree.js';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createRecipeBulkDraft } from '../../src/ui/model/recipeBulkEditModel.js';
import { assertWell } from '../helpers/containerLevels.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  managerText,
  recipeHas,
  recipeMentions,
  recipeText,
  withKeyedI18n,
} from '../helpers/recipeEditCopy.js';
import {
  chooseSelectOption,
  openSelectPanel,
  selectOptionLabels,
  selectTriggerText,
} from '../helpers/select-control.js';
import {
  createMountedComponentHarness,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

import {
  addButton,
  BOOKS,
  FULL_IMPACT,
  bookTrigger,
  chooseSegment,
  focusHolder,
  MEMBERSHIP,
  pickBook,
  pickCard,
  press,
  removeButton,
  settleFocus,
  stageBook,
  stagedIds,
  stagedList,
  stagedRow,
  stagedState,
  TIERS,
} from './recipe-bulk-edit-panel-support.js';


const repoRoot = resolve(import.meta.dirname, '../..');

const panel = withKeyedI18n(createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-bulk-panel-',
  rawModules: [
    // The book axis is a `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    // `BulkDeleteCard`'s shared focus/announce ordering rule.
    'src/ui/svelte/util/announceAfterFocus.js',
    'src/utils/recipeCategories.js',
    // The one implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
    // The pure staging model and its shared selection leaf. Both are STATIC imports of the
    // component under test, and the shared harness's closure validator throws loudly on an
    // omission — the hand-rolled suites are the ones that hang instead.
    'src/ui/model/recipeBulkEditModel.js',
    'src/utils/bulkSelectionModel.js',
    // The tier labels the single-recipe editor shares, which name a DC, a Target or an adjustment.
    'src/ui/svelte/apps/manager/recipe/recipeOverviewSelectOptions.js',
    'src/utils/categoryIcons.js',
    'src/systems/categoryTree.js',
    'src/ui/svelte/apps/manager/categoryViewOptions.js',
    'src/ui/model/categoryTreeOptions.js',
    'src/utils/checkAdjustmentFormat.js',
    // …and a count tier by its successes needed, the default's from the pool.
    'src/systems/normalize/checkEvaluation.js',
    'src/utils/fillPlaceholders.js',
    'src/utils/scalars.js'
  ],
  compiledModules: [
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    // The shared bulk-edit chrome: this panel renders its header, hero.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/apps/manager/BulkEditPanelShell.svelte',
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/apps/manager/BulkEditSection.svelte',
    'src/ui/svelte/apps/manager/BulkEditSelect.svelte',
    // The shared set-delete card and the armed control inside it. Both are
    // STATIC imports of the panel, so the closure validator throws on an omission.
    'src/ui/svelte/apps/manager/BulkDeleteCard.svelte',
    'src/ui/svelte/components/ArmedDangerButton.svelte',
    'src/ui/svelte/apps/manager/recipes/RecipeBulkEditPanel.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/recipes/RecipeBulkEditPanel.svelte'
}));

const OPEN_AXIS = { available: true, reason: null };
const PRIMER = BOOKS[0].resolvedName;
const MANUAL = BOOKS[1].resolvedName;
const dcLabel = (tier) => recipeText('CheckTierDc', { dc: String(tier.dc) });
const bulk = (name, data = {}) => recipeText(`BulkEdit.${name}`, data);
const bulkMentions = (output, name) => recipeMentions(output, `BulkEdit.${name}`);
const bulkHas = (output, name, data) => recipeHas(output, `BulkEdit.${name}`, data);
const UNCHANGED_LABEL = managerText('BulkEdit.CategoryUnchanged');
const holds = (count, total) => bulk('BookHoldsSome', { count, total });
const bookMeta = (kind, held) => bulk('BookMeta', { kind: bulk(kind), holds: held });
// The row's label, then its hint; the hint is a bare token that fills no slot.
const HINT_JOIN = / ⟦FABRICATE\.Admin\.Manager\.Recipe\.BulkEdit\.(?:Count\.)?CheckTier(?:Unchanged|Default)Hint\w*⟧$/;
const withoutHint = (text) => text.replace(HINT_JOIN, '');
// A DC is named by the DC tier label, the Default DC row, or either DC hint.
const namesDc = (text) =>
  /\bDC\b/.test(text) ||
  recipeMentions(text, 'CheckTierDefault') ||
  bulkMentions(text, 'CheckTierDefaultHint');

/** Mount the panel the way the manager root drives it: the caller owns the draft. */
async function mountPanel(props = {}) {
  const state = { draft: props.draft || createRecipeBulkDraft(), applies: 0, clears: 0 };
  const root = await panel.mount({
    count: 3,
    categoryOptions: ['general', 'Ammunition'],
    checkTierAxis: OPEN_AXIS,
    checkTierOptions: TIERS,
    books: BOOKS,
    bookMembership: MEMBERSHIP,
    ...props,
    draft: state.draft,
    onDraftChange: async (next) => {
      state.draft = next;
      await panel.setProps({ draft: next });
    },
    onApply: () => { state.applies += 1; },
    onClearSelection: () => { state.clears += 1; }
  });
  return { root, state };
}

const applyButton = (root) => root.querySelector('[data-recipe-bulk-apply]');
const TIER_HOOK = '[data-recipe-bulk-check-tier]';
const tierSelect = (root) => root.querySelector(TIER_HOOK);
/** The value the shared control stamps on the empty-string sentinel's row. */
const UNCHANGED_OPTION_ID = '__unchanged__';
/** The value the trigger currently shows, which is a LABEL now rather than an option value. */
const tierLabel = (root) => selectTriggerText(root, TIER_HOOK);

/** Chooses `value` (the sentinel's is `''`) on the `<Select>` carrying the `data-*` `hook`. */
function chooseOption(root, hook, value) {
  chooseSelectOption(root, hook, value === '' ? UNCHANGED_OPTION_ID : value);
}

before(async () => {
  await panel.setup();
});
after(() => {
  panel.teardown();
});
afterEach(() => {
  panel.remount();
});

describe('RecipeBulkEditPanel category picker', () => {
  it('offers assignable categories in tree order and stages a child by its stored name', async () => {
    const { root, state } = await mountPanel({
      recipeCategoryView: categoryTreeView(['Forging', 'Blades', 'Hidden', 'Seam'], {
        parents: { blades: 'forging', seam: 'hidden' },
        disabled: ['hidden']
      })
    });
    const hook = '[data-recipe-bulk-category]';
    const offered = [...openSelectPanel(root, hook).querySelectorAll('[data-popover-option]')];
    assert.deepEqual(
      offered.map((option) => option.getAttribute('data-popover-option')),
      [UNCHANGED_OPTION_ID, 'general', 'Forging', 'Blades']
    );
    offered.at(-1).click();
    flushSync();
    assert.equal(state.draft.category, 'Blades');
  });
});

describe('RecipeBulkEditPanel book picker', () => {
  it('offers the whole AUTHORED vocabulary, not the books the selection is already in', async () => {
    const { root } = await mountPanel();
    bookTrigger(root).click();
    flushSync();

    assert.deepEqual(
      [...root.querySelectorAll('[data-popover-option]')].map((option) =>
        option.getAttribute('data-popover-option')
      ),
      ['book-alchemy', 'book-forge'],
      'a vocabulary built from books the selected recipes are already in would drop the '
        + 'Forge Manual, which holds none of them — and it is the commonest Add target there is'
    );
  });

  // The prototype's results list stays EMPTY until the GM types.
  it('lists every book with an empty query rather than waiting to be typed at', async () => {
    const { root } = await mountPanel();
    bookTrigger(root).click();
    flushSync();

    const search = root.querySelector('.manager-travel-popover-search input');
    assert.equal(search.value, '', 'precondition: nothing has been typed');
    assert.equal(root.querySelectorAll('[data-popover-option]').length, 2);
  });

  // THE BASIS-AWARE COUNT. Every fixture book carries an EMPTY `recipeIds`.
  // legacy-basis system projects — so these numbers exist only in the membership map the
  // root derives from the projected ROWS. A panel that counted from `book.recipeIds` would
  // render "holds none of the 3 selected" here and, below, disable Remove.
  it('states each book membership from the basis-aware map, never from book.recipeIds', async () => {
    const { root } = await mountPanel();
    bookTrigger(root).click();
    flushSync();

    const metaOf = (id) =>
      root.querySelector(`[data-popover-option="${id}"] .manager-travel-option-meta`).textContent;

    assert.equal(metaOf('book-alchemy'), bookMeta('BookKindBook', holds(2, 3)));
    assert.equal(metaOf('book-forge'), bookMeta('BookKindScroll', bulk('BookHoldsNone', { total: 3 })));
    assert.ok(
      BOOKS.every((book) => book.recipeIds.length === 0),
      'the fixture really is legacy-basis: no definition knows its own membership'
    );
  });

  it('names both extremes as whole sentences rather than "holds 0 of 3"', async () => {
    const { root } = await mountPanel({
      count: 3,
      bookMembership: new Map([['book-alchemy', 3]])
    });
    bookTrigger(root).click();
    flushSync();

    assert.ok(
      bulkHas(
        root.querySelector('[data-popover-option="book-alchemy"]').textContent,
        'BookHoldsAll',
        { total: 3 }
      )
    );
    assert.ok(
      bulkHas(
        root.querySelector('[data-popover-option="book-forge"]').textContent,
        'BookHoldsNone',
        { total: 3 }
      )
    );
  });

  it('labels every option from the projection resolvedName, never the raw definition id', async () => {
    const { root } = await mountPanel();
    bookTrigger(root).click();
    flushSync();

    for (const [id, name] of [['book-alchemy', PRIMER], ['book-forge', MANUAL]]) {
      const option = root.querySelector(`[data-popover-option="${id}"]`);
      assert.equal(
        option.querySelector('.manager-travel-option-name').textContent,
        name,
        `${id} renders its resolved name, not its id`
      );
      assert.ok(
        !option.textContent.includes(id),
        `${id}: a raw definition id must never reach a GM-visible string`
      );
    }
  });

  // A book whose projection somehow carries no resolved name still gets SOMETHING.
  it('falls back to the id only when no resolvable name exists at all', async () => {
    const { root } = await mountPanel({ books: [{ id: 'sm-book' }] });
    bookTrigger(root).click();
    flushSync();
    assert.equal(
      root.querySelector('[data-popover-option="sm-book"] .manager-travel-option-name').textContent,
      'sm-book'
    );
  });

  it('says the system defines no books rather than rendering an empty picker', async () => {
    const { root } = await mountPanel({ books: [] });
    assert.ok(Boolean(root.querySelector('[data-recipe-bulk-books-empty]')));
    assert.ok(!bookTrigger(root), 'and renders no trigger at all');
  });
});

describe('RecipeBulkEditPanel book pick card', () => {
  it('replaces the trigger with a card naming the book and its membership', async () => {
    const { root } = await mountPanel();
    pickBook(root, 'book-alchemy');

    const card = pickCard(root);
    assert.ok(Boolean(card), 'picking a book opens the composer');
    assert.equal(card.getAttribute('data-recipe-bulk-book-pick'), 'book-alchemy');
    assertWell(card, 'the picked book', { tone: 'accent' });
    assert.ok(card.textContent.includes(PRIMER));
    assert.ok(card.textContent.includes(bookMeta('BookKindBook', holds(2, 3))));
    assert.ok(!bookTrigger(root), 'the search and the composer are two steps of one gesture');
  });

  // THE CORRECTED LABELS. The prototype names the whole SELECTION on both buttons while
  // deriving their disabled state from the missing/present counts, so `Add 3` can sit
  // enabled over a book only one recipe is missing.
  it('labels Add and Remove with the count each will actually affect', async () => {
    const { root } = await mountPanel();
    pickBook(root, 'book-alchemy');

    assert.ok(
      bulkHas(addButton(root).textContent, 'BookAdd', { count: 1 }),
      '3 selected, 2 already held — 1 to add'
    );
    assert.ok(bulkHas(removeButton(root).textContent, 'BookRemove', { count: 2 }));
    assert.ok(
      !bulkHas(pickCard(root).textContent, 'BookAdd', { count: 3 }) &&
        !bulkHas(pickCard(root).textContent, 'BookRemove', { count: 3 }),
      'never the selection size, which is not the number either button writes'
    );
  });

  it('disables the action whose count is zero, and only that one', async () => {
    const { root } = await mountPanel();

    pickBook(root, 'book-forge');
    assert.equal(addButton(root).disabled, false, 'the Manual holds none of the three');
    assert.equal(removeButton(root).disabled, true, 'so there is nothing to remove');
    assert.equal(
      removeButton(root).textContent.trim(),
      bulk('BookOpRemove'),
      'and the count is dropped rather than rendered as "Remove 0"'
    );
  });

  // The failure this whole membership prop exists to prevent, stated as its own case.
  it('leaves Remove LIVE for a legacy-basis book whose own recipeIds is empty', async () => {
    const { root } = await mountPanel();
    pickBook(root, 'book-alchemy');

    assert.equal(
      removeButton(root).disabled,
      false,
      'counting from the definition would report "holds none" and kill this control'
    );
  });

  it('names both actions accessibly, opening with the visible label', async () => {
    const { root } = await mountPanel();
    pickBook(root, 'book-alchemy');

    assert.equal(addButton(root).tagName, 'BUTTON', 'a span could not be reached by keyboard');
    assert.equal(addButton(root).getAttribute('type'), 'button');
    assert.equal(
      addButton(root).getAttribute('aria-label'),
      bulk('BookAddAction', { count: 1, book: PRIMER }),
      'WCAG 2.5.3: the name opens with the label a speech-input user can read'
    );
    assert.equal(
      removeButton(root).getAttribute('aria-label'),
      bulk('BookRemoveAction', { count: 2, book: PRIMER })
    );
    assert.ok(
      !addButton(root).hasAttribute('aria-pressed'),
      'these are one-shot actions; the staged list is what reports and undoes the result'
    );
  });

  it('explains a disabled action rather than leaving it unnamed', async () => {
    const { root } = await mountPanel();
    pickBook(root, 'book-forge');
    assert.equal(
      removeButton(root).getAttribute('aria-label'),
      bulk('BookRemoveNone', { book: MANUAL })
    );
  });

  it('returns to the trigger when the pick is cleared, staging nothing', async () => {
    const { root, state } = await mountPanel();
    pickBook(root, 'book-alchemy');

    root.querySelector('[data-recipe-bulk-book-clear-pick]').click();
    flushSync();

    assert.ok(!pickCard(root));
    assert.ok(Boolean(bookTrigger(root)));
    assert.deepEqual(state.draft.bookAdd, [], 'picking is not staging');
    assert.deepEqual(state.draft.bookRemove, []);
  });
});

describe('RecipeBulkEditPanel staged book list', () => {
  // THE ACCUMULATION. One book on screen is a property of the CONTROL; the staged set grows.
  it('accumulates across books, and the pick clears so the next one costs one gesture', async () => {
    const { root, state } = await mountPanel();

    stageBook(root, 'book-alchemy', 'add');
    assert.ok(!pickCard(root), 'the staged row is the confirmation, so the composer stands down');
    assert.ok(Boolean(bookTrigger(root)), 'and the trigger is already back for the next book');
    assert.deepEqual(state.draft.bookAdd, ['book-alchemy']);

    stageBook(root, 'book-forge', 'add');

    assert.deepEqual(
      state.draft.bookAdd,
      ['book-alchemy', 'book-forge'],
      'the second pick ADDS to the staged set rather than replacing it'
    );
    assert.deepEqual(stagedIds(root), ['book-alchemy', 'book-forge']);
  });

  // The view-lab frame asserts an `add` state and a `remove` state as SIBLINGS.
  it('holds a mixed add/remove draft, one row each', async () => {
    const { root, state } = await mountPanel();

    stageBook(root, 'book-alchemy', 'remove');
    stageBook(root, 'book-forge', 'add');

    assert.equal(stagedState(root, 'book-alchemy'), 'remove');
    assert.equal(stagedState(root, 'book-forge'), 'add');
    assert.deepEqual(state.draft.bookAdd, ['book-forge']);
    assert.deepEqual(state.draft.bookRemove, ['book-alchemy']);
    assert.equal(
      stagedList(root).children.length,
      2,
      'both rows are siblings of one list, which is what makes the mixed frame capturable'
    );
  });

  it('names the operation, the book and the number of recipes it will affect', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'add');

    const row = stagedRow(root, 'book-alchemy');
    assert.ok(row.textContent.includes(bulk('BookOpAdd')));
    assert.ok(row.textContent.includes(PRIMER));
    assert.ok(row.textContent.includes(bulk('BookStagedRecipesOne')), '3 selected, 2 already held');
    assert.ok(!bulkMentions(row.textContent, 'BookStagedRecipes'), 'never the plural at one');
  });

  // "no change" is not reachable from the pick card.
  it('says "no change" for a staged op the selection has since emptied of work', async () => {
    const { root } = await mountPanel({
      draft: { ...createRecipeBulkDraft(), bookRemove: ['book-alchemy'] },
      bookMembership: new Map()
    });

    assert.equal(stagedState(root, 'book-alchemy'), 'remove');
    assert.ok(stagedRow(root, 'book-alchemy').textContent.includes(bulk('BookStagedNoChange')));
    assert.ok(
      !bulkMentions(stagedRow(root, 'book-alchemy').textContent, 'BookStagedRecipes'),
      'a quantity where the honest statement is that there is nothing to do'
    );
  });

  it('keeps a staged book visible, as missing, once it is deleted from the system', async () => {
    const { root, state } = await mountPanel();
    stageBook(root, 'book-alchemy', 'remove');
    stageBook(root, 'book-forge', 'add');

    await panel.setProps({ books: BOOKS.filter((book) => book.id !== 'book-forge') });

    // Rows sort by displayed name, and the missing book's name is its own copy.
    const named = { 'book-alchemy': PRIMER, 'book-forge': bulk('BookMissing') };
    assert.deepEqual(
      stagedIds(root),
      Object.keys(named).sort((left, right) => named[left].localeCompare(named[right])),
      'no staged id loses its row'
    );
    const row = stagedRow(root, 'book-forge');
    assert.ok(row.textContent.includes(bulk('BookMissing')));
    assert.ok(!row.textContent.includes('book-forge'), 'a raw definition id never reaches the GM');
    const nameStyle = (id) =>
      globalThis.getComputedStyle(stagedRow(root, id).querySelector('.fab-bulk-book-staged-name'));
    assert.equal(nameStyle('book-forge').whiteSpace, 'normal', 'the long copy wraps, not ellipsised');
    assert.equal(nameStyle('book-forge').fontStyle, 'italic');
    assert.equal(nameStyle('book-alchemy').whiteSpace, 'nowrap', 'a real book keeps its one line');
    assert.ok(row.hasAttribute('data-bulk-book-missing'), 'the row is marked as a missing book');
    assert.ok(row.classList.contains('is-missing'), 'and claims neither the add nor remove tone');
    assert.ok(!stagedRow(root, 'book-alchemy').hasAttribute('data-bulk-book-missing'));
    const op = stagedRow(root, 'book-alchemy').querySelector('.fab-bulk-book-staged-op');
    assert.ok(Boolean(op.querySelector(':scope > i.fa-minus')), 'the removal keeps its glyph');
    assert.ok(Boolean(op.querySelector(':scope > .fab-kicker.is-size-9')), 'its word is a kicker');
    assert.ok(
      row.textContent.includes(bulk('BookStagedNoChange')),
      'and it says nothing will be written for it'
    );
    assert.equal(applyButton(root).disabled, false, 'Apply is armed, and every change is on screen');

    root.querySelector('[data-recipe-bulk-book-unstage="book-forge"]').click();
    flushSync();
    assert.deepEqual(state.draft.bookAdd, [], 'the GM can still unstage the missing book');
    assert.deepEqual(stagedIds(root), ['book-alchemy']);
  });

  it('keeps focus inside the panel after unstaging the last row with no books left', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'add');
    await panel.setProps({ books: [] });
    assert.ok(!bookTrigger(root), 'the control: with no books there is no trigger to fall back to');

    press(root.querySelector('[data-recipe-bulk-book-unstage="book-alchemy"]'));
    await settleFocus();

    assert.ok(!stagedList(root), 'the last row is gone');
    assert.ok(
      Boolean(document.activeElement?.closest?.('[data-recipe-bulk-panel]')),
      `focus stays in the panel rather than on ${focusHolder()}`
    );
  });

  it('orders two missing rows by id so the list is deterministic', async () => {
    const { root } = await mountPanel({
      draft: { ...createRecipeBulkDraft(), bookAdd: ['gone-b', 'gone-a'] },
      books: []
    });

    assert.deepEqual(stagedIds(root), ['gone-a', 'gone-b']);
  });

  it('keeps every staged row visible when the last book is deleted from the system', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'add');

    await panel.setProps({ books: [] });

    assert.deepEqual(stagedIds(root), ['book-alchemy']);
    assert.ok(stagedRow(root, 'book-alchemy').textContent.includes(bulk('BookMissing')));
  });

  it('unstages one book without disturbing the others', async () => {
    const { root, state } = await mountPanel();
    stageBook(root, 'book-alchemy', 'remove');
    stageBook(root, 'book-forge', 'add');

    const unstage = root.querySelector('[data-recipe-bulk-book-unstage="book-alchemy"]');
    assert.equal(
      unstage.getAttribute('aria-label'),
      bulk('BookUnstage', { book: PRIMER })
    );
    unstage.click();
    flushSync();

    assert.deepEqual(stagedIds(root), ['book-forge']);
    assert.deepEqual(state.draft.bookRemove, []);
    assert.deepEqual(state.draft.bookAdd, ['book-forge'], 'the other staged book is untouched');
  });

  it('re-picking a staged book reports the op already staged for it', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'remove');

    bookTrigger(root).click();
    flushSync();
    assert.ok(
      root.querySelector('[data-popover-option="book-alchemy"]').textContent.includes(bulk('BookOpRemove')),
      're-picking must be a deliberate revision, not a blind overwrite'
    );
  });

  it('renders no list at all until something is staged, and reports the tally once it is', async () => {
    const { root } = await mountPanel();

    assert.ok(!stagedList(root));
    assert.ok(bulkMentions(root.textContent, 'BooksHint'));

    stageBook(root, 'book-alchemy', 'add');
    assert.ok(bulkMentions(root.textContent, 'BooksStagedHintOne'));
    assert.ok(!bulkMentions(root.textContent, 'BooksStagedHint'));

    stageBook(root, 'book-forge', 'add');
    assert.ok(bulkHas(root.textContent, 'BooksStagedHint', { count: 2 }));
    assert.ok(!bulkMentions(root.textContent, 'BooksStagedHintOne'));
  });
});

/** KEYBOARD FOCUS ACROSS THE DESTRUCTIVE RE-RENDERS. */
describe('RecipeBulkEditPanel keyboard focus', () => {
  it('lands on the pick card action after choosing, rather than on document.body', async () => {
    const { root } = await mountPanel();
    pickBook(root, 'book-alchemy');
    await settleFocus();

    assert.equal(
      focusHolder(),
      'add',
      "the popover's own restore correctly declines here — its trigger went with the "
        + 'choice — so the panel has to land focus itself'
    );
  });

  it('skips the action its own count has deadened', async () => {
    const { root } = await mountPanel({ bookMembership: new Map([['book-alchemy', 3]]) });
    pickBook(root, 'book-alchemy');
    await settleFocus();

    assert.equal(addButton(root).disabled, true, 'all three selected recipes already hold it');
    assert.equal(focusHolder(), 'remove', 'focus never parks on an inert control');
  });

  it('follows a staged book to its own undo control', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'add');
    await settleFocus();

    assert.equal(
      focusHolder(),
      'unstage book-alchemy',
      'the staged row is where the gesture landed, and its unstage control is the undo'
    );
  });

  it('returns to the trigger when the pick is cleared', async () => {
    const { root } = await mountPanel();
    pickBook(root, 'book-alchemy');
    press(root.querySelector('[data-recipe-bulk-book-clear-pick]'));
    await settleFocus();

    assert.equal(focusHolder(), 'trigger');
  });

  it('steps to the next staged row when one is unstaged', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'remove');
    stageBook(root, 'book-forge', 'add');

    // Sorted by name, so the Primer is above the Manual and the Manual is what takes its
    // place. Read BEFORE the mutation, because afterwards the row and its position are gone.
    press(root.querySelector('[data-recipe-bulk-book-unstage="book-alchemy"]'));
    await settleFocus();

    assert.equal(focusHolder(), 'unstage book-forge');
  });

  it('steps to the row ABOVE when the last staged row is unstaged', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'remove');
    stageBook(root, 'book-forge', 'add');

    press(root.querySelector('[data-recipe-bulk-book-unstage="book-forge"]'));
    await settleFocus();

    assert.equal(focusHolder(), 'unstage book-alchemy', 'there is no next row to step to');
  });

  it('returns to the trigger when unstaging empties the list', async () => {
    const { root } = await mountPanel();
    stageBook(root, 'book-alchemy', 'add');

    press(root.querySelector('[data-recipe-bulk-book-unstage="book-alchemy"]'));
    await settleFocus();

    assert.ok(!stagedList(root), 'precondition: the list itself is gone');
    assert.equal(focusHolder(), 'trigger');
  });
});

describe('RecipeBulkEditPanel apply enablement', () => {
  it('is inert with nothing staged and live the moment any axis is staged', async () => {
    const { root, state } = await mountPanel();

    assert.equal(
      applyButton(root).disabled,
      true,
      'a no-op Apply would report success and write nothing'
    );
    assert.ok(
      bulkHas(applyButton(root).textContent, 'Apply', { count: 3 }),
      'and names the blast radius'
    );

    chooseSegment(root, 'status', 'disable');

    assert.equal(state.draft.status, 'disable');
    assert.equal(applyButton(root).disabled, false, 'Disable is a real edit, not a falsy one');

    applyButton(root).click();
    flushSync();
    assert.equal(state.applies, 1);
  });

  it('is live for a REMOVAL-ONLY book draft', async () => {
    const { root } = await mountPanel();

    // ONE gesture: pick the book, press Remove. Never resting on `add`.
    stageBook(root, 'book-alchemy', 'remove');

    assert.equal(stagedState(root, 'book-alchemy'), 'remove');
    assert.equal(
      applyButton(root).disabled,
      false,
      'a removal-only edit is a real edit the book axis stages on its own'
    );
  });

  it('names one recipe in the singular', async () => {
    const { root } = await mountPanel({ count: 1 });
    assert.ok(bulkMentions(applyButton(root).textContent, 'ApplyOne'));
    assert.ok(!bulkMentions(applyButton(root).textContent, 'Apply'));
    const heading = root.querySelector('[data-recipe-bulk-count]').textContent;
    assert.ok(bulkMentions(heading, 'SelectedHeadingOne'));
    assert.ok(!bulkMentions(heading, 'SelectedHeading'), 'never the plural heading at one');
  });

  it('clears the selection without applying anything', async () => {
    const { root, state } = await mountPanel();
    root.querySelector('[data-recipe-bulk-clear]').click();
    flushSync();
    assert.equal(state.clears, 1);
    assert.equal(state.applies, 0);
  });
});

describe('RecipeBulkEditPanel blocked-enable forecast', () => {
  it('warns ONLY under a staged Enable, and names both numbers', async () => {
    const { root } = await mountPanel({ blockedCount: 2 });

    assert.ok(
      !root.querySelector('[data-recipe-bulk-blocked-warning]'),
      'an unstaged status transitions nothing, so nothing can be refused'
    );

    // A staged DISABLE with a non-zero count is the case that proves the `enable` term is
    // load-bearing rather than redundant: nothing is being switched ON, so no hazard.
    chooseSegment(root, 'status', 'disable');
    assert.ok(
      !root.querySelector('[data-recipe-bulk-blocked-warning]'),
      'Disable can refuse nothing — the activation gate fires only on a transition to on'
    );

    chooseSegment(root, 'status', 'enable');
    const warning = root.querySelector('[data-recipe-bulk-blocked-warning]');
    assert.ok(Boolean(warning), 'a staged Enable over blocked rows is exactly the hazard');
    assert.ok(
      bulkHas(warning.textContent, 'BlockedWarning', { count: 2, total: 3 }),
      'both the blocked count and the selection size, and "At least" — it is a lower bound'
    );
    // A bound with no authority behind it is a shrug. The write reports the real figure
    // (`AppliedBlocked`), so the strip says where the exact number comes from.
    assert.ok(
      // Trimmed: the shared strip wraps its sentence in a body element so a
      // title can sit above it, which puts the template's own whitespace after the text node.
      warning.textContent
        .trim()
        .endsWith(bulk('BlockedWarning', { count: 2, total: 3 })),
      'the hedge names the post-apply report as the authority, making it a promise'
    );
  });

  it('stays silent when the count is zero, however the status is staged', async () => {
    const { root } = await mountPanel({ blockedCount: 0 });
    chooseSegment(root, 'status', 'enable');
    assert.ok(!root.querySelector('[data-recipe-bulk-blocked-warning]'));
  });

  it('uses the singular twin rather than "At least 1 of 1"', async () => {
    const { root } = await mountPanel({ count: 1, blockedCount: 1 });
    chooseSegment(root, 'status', 'enable');
    const warning = root.querySelector('[data-recipe-bulk-blocked-warning]');
    assert.ok(warning.textContent.trim().startsWith(bulk('BlockedWarningOne')));
    assert.ok(
      !bulkMentions(warning.textContent, 'BlockedWarning'),
      'the plural string is unreachable at one'
    );
  });

  // "At least 3 of 3" is degenerate: the lower bound equals the maximum.
  it('drops the bound entirely when every selected recipe is blocked', async () => {
    const { root } = await mountPanel({ count: 3, blockedCount: 3 });
    chooseSegment(root, 'status', 'enable');
    const warning = root.querySelector('[data-recipe-bulk-blocked-warning]');

    assert.equal(
      warning.textContent.trim(),
      bulk('BlockedWarningAll', { count: 3 })
    );
    assert.ok(
      !bulkMentions(warning.textContent, 'BlockedWarning'),
      'a bound at its maximum is not a bound, and never the degenerate "n of n" form'
    );
  });
});

describe('RecipeBulkEditPanel check-tier axis', () => {
  it('round-trips the three distinct instructions without collapsing two of them', async () => {
    const { root, state } = await mountPanel();

    // The trigger states a label, not a value. The control is a `<Select>` whose
    // trigger renders the chosen option's label, so what a GM reads is `Leave unchanged` where
    // a native `<select>`'s `.value` read `''`. The staged VALUE is asserted on the draft
    // beside it, which is the fact this case is actually about.
    assert.equal(tierLabel(root), UNCHANGED_LABEL, 'a fresh draft leaves the axis unstaged');
    assert.equal(state.draft.checkTierStaged, false);

    chooseOption(root, TIER_HOOK, '__default__');
    assert.equal(state.draft.checkTierStaged, true, 'Default DC is a REAL instruction');
    assert.equal(state.draft.checkTierId, null);
    assert.equal(tierLabel(root), recipeText('CheckTierDefault'), 'and the control shows it');
    assert.equal(applyButton(root).disabled, false);

    chooseOption(root, TIER_HOOK, 'tier-easy');
    assert.equal(state.draft.checkTierId, 'tier-easy');
    assert.equal(tierLabel(root), `${TIERS[0].name} (${dcLabel(TIERS[0])})`);

    chooseOption(root, TIER_HOOK, '');
    assert.equal(state.draft.checkTierStaged, false, 'back to leave-alone, not to Default DC');
    assert.equal(applyButton(root).disabled, true);
  });

  it('renders a tier as {name} (DC {dc}), falling back to Unnamed tier', async () => {
    const { root } = await mountPanel();
    // Read off the OPEN panel's rows, and with each row's HINT stripped.
    assert.deepEqual(selectOptionLabels(root, TIER_HOOK).map(withoutHint), [
      UNCHANGED_LABEL,
      recipeText('CheckTierDefault'),
      `${TIERS[0].name} (${dcLabel(TIERS[0])})`,
      `${recipeText('CheckTierUnnamed')} (${dcLabel(TIERS[1])})`
    ]);
  });

  it('names a roll-under Target and a character-value adjustment instead of a DC', async () => {
    const evaluation = (direction, source = 'fixed', adjustmentKind = 'add') => ({
      product: 'sum',
      direction,
      target: { source, expression: '@skills.smith.value', adjustmentKind },
    });
    const tiers = [
      { id: 'tier-easy', name: 'Easy', dc: 8, adjustment: 1 },
      { id: 'tier-hard', name: 'Hard', dc: 18, adjustment: 0.5 }
    ];
    const cases = [
      [
        evaluation('under'),
        [
          recipeText('CheckTierDefaultTarget'),
          `${tiers[0].name} (${recipeText('CheckTierTarget', { dc: 8 })})`,
          `${tiers[1].name} (${recipeText('CheckTierTarget', { dc: 18 })})`
        ],
        'CheckTierDefaultHintTarget',
        'CheckTierHintTarget'
      ],
      [
        evaluation('under', 'attribute', 'multiply'),
        [recipeText('CheckTierDefaultAdjustment'), `${tiers[0].name} (×1)`, `${tiers[1].name} (×½)`],
        'CheckTierDefaultHintAdjustment',
        'CheckTierHintAdjustment'
      ]
    ];
    for (const [checkEvaluation, labels, defaultHint, subhint] of cases) {
      panel.remount();
      const { root } = await mountPanel({ checkEvaluation, checkTierOptions: tiers });
      const rows = selectOptionLabels(root, TIER_HOOK);
      assert.deepEqual(rows.slice(1).map(withoutHint), labels);
      assert.ok(
        rows[1].endsWith(bulk(defaultHint)),
        'the Default row hint names what it clears to'
      );
      assert.ok(!rows.some(namesDc), 'no row says DC');
      const hints = [...root.querySelectorAll('.fab-bulk-edit-subhint')].map((node) => node.textContent);
      assert.ok(
        hints.some((text) => text.startsWith(bulk(subhint))),
        'the section hint names the same unit'
      );
    }
  });

  it('words the dynamic and no-tier callouts for a Target or an adjustment, keeping DC roll-high (T6)', async () => {
    const evaluation = (direction, source = 'fixed') => ({
      product: 'sum',
      direction,
      target: { source, expression: '@skills.smith.value', adjustmentKind: 'add' },
    });
    const callout = async (reason, checkEvaluation) => {
      panel.remount();
      const { root } = await mountPanel({
        checkEvaluation,
        checkTierAxis: { available: false, reason },
      });
      return root.querySelector('[data-recipe-bulk-check-tier-unavailable]').textContent.trim();
    };
    assert.equal(await callout('dynamic', null), bulk('CheckTierDynamic'));
    assert.equal(await callout('noTiers', null), bulk('CheckTierNoTiers'));
    for (const checkEvaluation of [evaluation('under'), evaluation('over', 'attribute')]) {
      assert.equal(await callout('dynamic', checkEvaluation), bulk('CheckTierDynamicTarget'));
    }
    assert.equal(await callout('noTiers', evaluation('under')), bulk('CheckTierNoTiersTarget'));
    assert.equal(
      await callout('noTiers', evaluation('under', 'attribute')),
      bulk('CheckTierNoTiersAdjustment')
    );
    for (const [reason, dcKey] of [['dynamic', 'CheckTierDynamic'], ['noTiers', 'CheckTierNoTiers']]) {
      assert.ok(!bulkMentions(await callout(reason, evaluation('under')), dcKey), reason);
    }
  });

  it('names a count tier by its successes needed, and stages it when chosen', async () => {
    const checkEvaluation = { product: 'count', direction: 'under', pool: { required: 2 } };
    const tiers = [
      { id: 'tier-easy', name: 'Easy', dc: 8, successes: 1 },
      { id: 'tier-hard', name: 'Hard', dc: 18, successes: null },
    ];
    const { root, state } = await mountPanel({ checkEvaluation, checkTierOptions: tiers });
    const rows = selectOptionLabels(root, TIER_HOOK);
    assert.deepEqual(rows.slice(1).map(withoutHint), [
      recipeText('Count.CheckTier', { name: recipeText('Count.CheckTierDefault'), count: 2 }),
      recipeText('Count.CheckTierOne', { name: tiers[0].name }),
      recipeText('Count.CheckTier', { name: tiers[1].name, count: '—' }),
    ]);
    assert.ok(
      rows[1].endsWith(bulk('Count.CheckTierDefaultHint')),
      'the Default row clears to the count'
    );
    assert.ok(!rows.some(namesDc), 'no row says DC');
    const hints = [...root.querySelectorAll('.fab-bulk-edit-subhint')].map((node) => node.textContent);
    assert.ok(hints.some((text) => text.startsWith(bulk('Count.CheckTierHint'))));
    chooseOption(root, TIER_HOOK, 'tier-easy');
    assert.equal(state.draft.checkTierId, 'tier-easy');
    assert.equal(tierLabel(root), recipeText('Count.CheckTierOne', { name: tiers[0].name }));
    panel.remount();
    const unavailable = await mountPanel({ checkEvaluation, checkTierAxis: { available: false, reason: 'dynamic' } });
    assert.ok(
      bulkMentions(
        unavailable.root.querySelector('[data-recipe-bulk-check-tier-unavailable]').textContent,
        'Count.CheckTierDynamic'
      )
    );
  });

  it('groups the two instructions above the authored tiers, and hints each of them', async () => {
    // The one list in this panel that is not a flat vocabulary. `Leave unchanged`
    // and `Default DC` are INSTRUCTIONS and the rest are the system's authored tiers, so the
    // list takes the design's grouped shape rather than running all four together and leaving a
    // GM to infer which two are verbs. First-appearance order is what puts the instructions on
    // top with no second prop to say so.
    const { root } = await mountPanel();
    const panel = openSelectPanel(root, TIER_HOOK);

    const headings = [...panel.querySelectorAll('.manager-travel-popover-group-label')].map(
      (heading) => heading.textContent.trim()
    );
    assert.deepEqual(
      headings,
      [bulk('CheckTierGroupInstructions'), bulk('CheckTierGroupTiers')],
      'two localized headings, instructions first — the group VALUE is the heading TEXT, which ' +
        'is why nothing may key off `data-popover-group`'
    );

    const buckets = [...panel.querySelectorAll('[data-popover-group]')].map((bucket) =>
      [...bucket.querySelectorAll('[role="option"]')].map((row) =>
        row.getAttribute('data-popover-option')
      )
    );
    assert.deepEqual(
      buckets,
      [['__unchanged__', '__default__'], ['tier-easy', 'tier-unnamed']],
      'the two instructions are one bucket and the authored tiers the other'
    );

    const hints = [...panel.querySelectorAll('[role="option"]')].map(
      (row) => row.querySelector('.fabricate-select-hint')?.textContent?.trim() ?? ''
    );
    assert.deepEqual(
      hints,
      [
        bulk('CheckTierUnchangedHint'),
        bulk('CheckTierDefaultHint'),
        '',
        '',
      ],
      'each INSTRUCTION carries its own second line, and a tier carries none — a tier says ' +
        'what it is in its own label'
    );

    assert.ok(
      panel.className.split(/\s+/).includes('fabricate-select-popover-ticked'),
      'and the tick column is KEPT here, against the category axis beside it, because the ' +
        'trigger`s label alone cannot tell an instruction from a tier'
    );
  });

  // One case per `describeRecipeCheckTierAxis` reason. The panel STATES which case it is
  // rather than hiding the axis, and it must never render a picker beside that statement.
  for (const [reason, copyKey] of [
    ['progressive', 'CheckTierProgressive'],
    ['dynamic', 'CheckTierDynamic'],
    ['fixed', 'CheckTierFixed'],
    ['noCheck', 'CheckTierNoCheck'],
    ['unrecognisedMode', 'CheckTierUnrecognisedMode'],
    ['noTiers', 'CheckTierNoTiers']
  ]) {
    it(`states the ${reason} case in place of the control`, async () => {
      const { root } = await mountPanel({
        checkTierAxis: { available: false, reason },
        checkTierOptions: []
      });

      const callout = root.querySelector('[data-recipe-bulk-check-tier-unavailable]');
      assert.ok(Boolean(callout), 'a hidden axis reads as a missing feature');
      assert.equal(callout.getAttribute('data-recipe-bulk-check-tier-unavailable'), reason);
      assert.ok(bulkMentions(callout.textContent, copyKey), 'each reason has its OWN message');
      assert.ok(!tierSelect(root), 'and no picker sits beside the statement');
      assert.ok(
        !bulkMentions(root.textContent, 'CheckTierHint'),
        'the sub-hint lives INSIDE the available branch — outside it, it would contradict '
          + 'the Callout one line below'
      );
    });
  }

  it('states the sub-hint when the axis IS available', async () => {
    const { root } = await mountPanel();
    assert.ok(bulkMentions(root.textContent, 'CheckTierHint'));
    assert.ok(!root.querySelector('[data-recipe-bulk-check-tier-unavailable]'));
  });
});

describe('RecipeBulkEditPanel in-flight apply', () => {
  it('goes inert rather than double-writing', async () => {
    const { root } = await mountPanel({
      applying: true,
      draft: { ...createRecipeBulkDraft(), status: 'enable', bookAdd: ['book-alchemy'] }
    });

    assert.equal(root.querySelector('[data-recipe-bulk-category]').disabled, true);
    assert.equal(tierSelect(root).disabled, true);
    assert.equal(bookTrigger(root).disabled, true, 'the picker cannot be opened mid-apply');
    for (const axis of ['status', 'lock']) {
      const radios = [...root.querySelectorAll(`[data-recipe-bulk-${axis}-option] input`)];
      assert.equal(radios.length, 3, `the ${axis} axis renders its three segments`);
      assert.ok(
        radios.every((radio) => radio.disabled),
        `a dimmed-but-live ${axis} segment would still stage an edit mid-apply`
      );
    }
    assert.ok(
      root.querySelector('[data-recipe-bulk-book-unstage="book-alchemy"]').disabled,
      'and a staged book cannot be unstaged out from under an in-flight write'
    );
    assert.equal(
      applyButton(root).disabled,
      true,
      'and Apply is inert even though the draft has changes'
    );
  });
});

describe('RecipeBulkEditPanel in-flight delete', () => {
  it('goes inert while the set delete is running, as it does for an apply', async () => {
    const { root } = await mountPanel({
      deleteImpact: {
        deletable: 3,
        deletableIds: ['r1', 'r2', 'r3'],
        recipeItemsAffected: 0,
        recipeItemIds: [],
        learnersAffected: 0,
        learnerIds: []
      },
      draft: { ...createRecipeBulkDraft(), status: 'enable', bookAdd: ['book-alchemy'] },
      onArmDelete: () => {},
      onDelete: () => {}
    });
    await panel.setProps({ deleteArmed: true });
    await panel.setProps({ deleting: true, deleteArmed: false });

    assert.equal(root.querySelector('[data-recipe-bulk-category]').disabled, true);
    assert.equal(tierSelect(root).disabled, true);
    assert.equal(bookTrigger(root).disabled, true, 'the picker cannot be opened mid-delete');
    for (const axis of ['status', 'lock']) {
      assert.ok(
        [...root.querySelectorAll(`[data-recipe-bulk-${axis}-option] input`)].every(
          (radio) => radio.disabled
        ),
        `a live ${axis} segment would stage an edit while the set delete is still confirming`
      );
    }
    assert.equal(
      applyButton(root).disabled,
      true,
      'and Apply is inert even though the draft has changes'
    );
  });
});

/*
 * ── THE SET DELETE ──────────────────────────────────────────────────
 * The card itself is `BulkDeleteCard`, and its behaviours — the zero-row gate, the subject
 * row's exemption, the description association, the live region, the busy face — are proved
 * ONCE in `bulk-delete-card-mounted.test.js`. What is proved here is this panel's WIRING to
 * it, which is the half that can silently drift per studio: the hook names, the row KEYS, the
 * three sentences the impact prop turns into, and which ids the confirm hands back.
 */
const deleteCard = (root) => root.querySelector('[data-recipe-bulk-delete-card]');
const deleteButton = (root) => deleteCard(root).querySelector('.fabricate-button.is-danger');
const impactRow = (root, key) => root.querySelector(`[data-recipe-bulk-impact-row="${key}"]`);

describe('RecipeBulkEditPanel set delete', () => {
  it("renders the card in the shell's dock, with this studio's hook names", async () => {
    const { root } = await mountPanel({ deleteImpact: FULL_IMPACT });

    assert.ok(Boolean(deleteCard(root)), 'the panel renders no delete card at all');
    assert.ok(
      Boolean(root.querySelector('[data-recipe-bulk-impact]')),
      'the impact list keeps the `data-recipe-bulk-*` convention every other hook in this panel uses'
    );
    assert.ok(Boolean(root.querySelector('[data-recipe-bulk-delete-announce]')));
    // The card rides the dock under Apply, so both sit at the foot.
    const dock = root.querySelector(':scope [data-recipe-bulk-panel] .fab-bulk-edit-dock');
    assert.ok(Boolean(dock), 'the shell renders no dock, so "in the dock" would be unfalsifiable');
    const [first, second] = dock.querySelectorAll(
      '[data-recipe-bulk-apply], [data-recipe-bulk-delete-card]'
    );
    assert.ok(Boolean(first?.matches('[data-recipe-bulk-apply]')), 'Apply leads the dock');
    assert.ok(second === deleteCard(root), 'and the delete card follows it inside the dock');
  });

  it('turns the impact prop into three sentences, keyed for the suites that query them', async () => {
    const { root } = await mountPanel({ deleteImpact: FULL_IMPACT });

    assert.ok(bulkHas(impactRow(root, 'recipes').textContent, 'ImpactRecipes', { count: 3 }));
    assert.ok(bulkHas(impactRow(root, 'items').textContent, 'ImpactItems', { count: 2 }));
    assert.ok(bulkHas(impactRow(root, 'learners').textContent, 'ImpactLearners', { count: 4 }));
  });

  it('always states the permanence, which is a PROPERTY and has no count to gate it on', async () => {
    // It is also what stops the card degrading to a bare heading and an arm when both
    // consequence rows are zero-gated away — the state the next test reaches.
    const { root } = await mountPanel({ deleteImpact: FULL_IMPACT });
    assert.ok(bulkMentions(deleteCard(root).textContent, 'DeleteStandingHint'));
  });

  it('omits a consequence row at zero while the subject row and the hint stay', async () => {
    const { root } = await mountPanel({
      deleteImpact: { ...FULL_IMPACT, deletable: 1, recipeItemsAffected: 0, learnersAffected: 0 }
    });

    assert.ok(bulkMentions(impactRow(root, 'recipes').textContent, 'ImpactRecipesOne'));
    assert.ok(!bulkMentions(impactRow(root, 'recipes').textContent, 'ImpactRecipes'));
    assert.ok(!impactRow(root, 'items'), '"0 books & scrolls will lose them." is noise');
    assert.ok(!impactRow(root, 'learners'), 'and so is "0 characters will forget them"');
    assert.ok(bulkMentions(deleteCard(root).textContent, 'DeleteStandingHint'));
  });

  // Each of the three picks its `…One` key at exactly one and the plural key otherwise; the
  // delete label and its accessible name are separate keys, so each is pinned on its own.
  for (const [size, one] of [[1, true], [2, false]]) {
    it(`picks the ${one ? 'singular' : 'plural'} keys at ${size} for the delete label, name and impact rows`, async () => {
      const { root } = await mountPanel({
        deleteImpact: {
          ...FULL_IMPACT,
          deletable: size,
          recipeItemsAffected: size,
          learnersAffected: size
        }
      });
      const data = { count: size };
      const picked = (shown, name) =>
        one
          ? bulkMentions(shown, `${name}One`) && !bulkMentions(shown, name)
          : bulkHas(shown, name, data) && !bulkMentions(shown, `${name}One`);

      assert.ok(picked(deleteButton(root).textContent, 'Delete'), 'delete label');
      assert.ok(picked(deleteButton(root).getAttribute('aria-label'), 'DeleteAria'), 'aria label');
      assert.ok(picked(impactRow(root, 'recipes').textContent, 'ImpactRecipes'), 'recipes row');
      assert.ok(picked(impactRow(root, 'items').textContent, 'ImpactItems'), 'items row');
      assert.ok(picked(impactRow(root, 'learners').textContent, 'ImpactLearners'), 'learners row');
    });
  }

  it('tells the three counts apart: the label and name read the recipe count, each row its own', async () => {
    const { root } = await mountPanel({ deleteImpact: FULL_IMPACT });
    const count = (name, data) => bulk(name, data);

    assert.ok(deleteButton(root).textContent.includes(count('Delete', { count: 3 })));
    assert.equal(deleteButton(root).getAttribute('aria-label'), count('DeleteAria', { count: 3 }));
    await panel.setProps({ deleteArmed: true });
    assert.equal(
      deleteButton(root).getAttribute('aria-label'),
      bulk('DeleteConfirmAria', { count: 3, items: 2, learners: 4 }),
      'the armed name carries each count in its own slot'
    );
  });

  it('gates each consequence row on its own count', async () => {
    for (const [items, learners] of [[0, 4], [2, 0]]) {
      panel.remount();
      const { root } = await mountPanel({
        deleteImpact: { ...FULL_IMPACT, recipeItemsAffected: items, learnersAffected: learners }
      });
      assert.equal(Boolean(impactRow(root, 'items')), items > 0, `items row at ${items}`);
      assert.equal(Boolean(impactRow(root, 'learners')), learners > 0, `learners row at ${learners}`);
      assert.ok(Boolean(impactRow(root, 'recipes')), 'the subject row always stays');
    }
  });

  it('hands the confirm the RESOLVED ids, not the selection', async () => {
    // A stale selected id names no recipe, `RecipeManager.deleteRecipe` throws for one.
    const deleted = [];
    const { root } = await mountPanel({
      deleteImpact: { ...FULL_IMPACT, deletable: 2, deletableIds: ['r1', 'r3'] },
      onArmDelete: () => {},
      onDelete: (ids) => deleted.push([...ids])
    });

    await panel.setProps({ deleteArmed: true });
    deleteButton(root).click();
    flushSync();
    assert.deepEqual(deleted, [['r1', 'r3']]);
  });

  it('is inert when nothing resolves, and while a staged apply is in flight', async () => {
    const { root } = await mountPanel({
      deleteImpact: { ...FULL_IMPACT, deletable: 0, deletableIds: [] }
    });
    assert.equal(deleteButton(root).disabled, true, 'a fully stale selection deletes nothing');

    await panel.setProps({ deleteImpact: FULL_IMPACT, applying: true });
    assert.equal(
      deleteButton(root).disabled,
      true,
      'a staged apply and a delete must not race each other'
    );
  });

  it('renders the busy face from the caller\'s own flag, not from the arm', async () => {
    // `deleting` is the owner's in-flight flag, and an owner that clears its arm on confirm
    // passes `deleteArmed: false` beside it, so a busy face read off the arm would show
    // "Delete 3 recipes" for the whole write. The face is `aria-disabled` rather than
    // `disabled`, so focus survives it; see `bulk-delete-busy-focus.test.js`, measured in Chromium.
    const { root } = await mountPanel({ deleteImpact: FULL_IMPACT });
    await panel.setProps({ deleting: true, deleteArmed: false });

    assert.ok(deleteButton(root).textContent.includes(managerText('BulkEdit.Deleting')));
    assert.equal(deleteButton(root).disabled, false);
    assert.equal(deleteButton(root).getAttribute('aria-disabled'), 'true');
  });
});
