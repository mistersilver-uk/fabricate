/**
 * The system Component Rules list's bulk edit panel, built to the reference and the
 * world panel's anatomy.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { categoryTreeView } from '../../src/systems/categoryTree.js';
import { createComponentBulkDraft } from '../../src/ui/model/componentBulkEditModel.js';
import {
  BULK,
  COUNT,
  GEN,
  PANEL_COMPILED_MODULES,
  PANEL_PATH,
  PANEL_RAW_MODULES,
  SYSTEM,
  applyButton,
  carried,
  categoryRow,
  click,
  essenceInput,
  essenceRow,
  footApply,
  impactOf,
  inset,
  mountPanel as mountPanelWith,
  range,
  rangeOf,
  removeButton,
  tagRow,
  tagState,
  type,
} from '../helpers/componentBulkPanelFixtures.js';
import { assertWell } from '../helpers/containerLevels.js';
import { installKeyedI18n, localized, localizedIn, mentions, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
let restoreI18n;

const panel = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-bulk-panel-',
  rawModules: PANEL_RAW_MODULES,
  compiledModules: PANEL_COMPILED_MODULES,
  componentPath: PANEL_PATH,
});

const mountPanel = (props = {}) => mountPanelWith(panel, props);

before(async () => {
  await panel.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  panel.teardown();
});
afterEach(() => {
  panel.remount();
});

describe('ComponentBulkEditPanel anatomy', () => {
  it('draws the reference’s head, hero and three inline insets, and none of the shipped departures', async () => {
    const { root } = await mountPanel();

    assert.equal(
      root.querySelector('[data-component-bulk-clear]').textContent.trim(),
      localized(`${GEN}.Clear`),
      'the head action is the reference’s `Clear`, not `Clear selection`'
    );
    assert.ok(
      root
        .querySelector('[data-component-bulk-count]')
        .textContent.includes(rendered(`${BULK}.SelectedHeading`, { count: COUNT }))
    );
    assert.ok(
      root
        .querySelector('.fab-bulk-edit-hero-hint')
        .textContent.includes(rendered(`${BULK}.WrittenToHint`, { system: SYSTEM })),
      'the hero names the system the write lands in'
    );
    assert.equal(
      root.querySelector('[data-component-bulk-per-component-note]').textContent.trim(),
      localized(`${BULK}.PerComponentNote`),
      'the standing note says what cannot be bulk-edited'
    );
    assert.deepEqual(
      [...root.querySelectorAll('.fab-bulk-edit-label')].map((label) => label.textContent.trim()),
      ['CategoryHere', 'TagsHere', 'EssenceValues'].map((name) => localized(`${BULK}.${name}`)),
      'the three axes read in order'
    );
    for (const id of ['category', 'tags', 'essences']) {
      const card = inset(root, id);
      assert.ok(Boolean(card), `${id} is drawn as an INLINE inset`);
      assert.ok(Boolean(card.querySelector(`[data-bulk-inset-search="${id}"]`)), `${id} carries a search well`);
      assert.ok(Boolean(card.querySelector(`[data-bulk-inset-range="${id}"]`)), `${id} carries a pager`);
    }
    assert.ok(!root.querySelector('[data-component-bulk-category]'), 'the `Leave unchanged` select is gone');
    assert.ok(!root.querySelector('[data-component-bulk-delete-card]'), 'the delete CARD is gone');
    assert.ok(!root.querySelector('.manager-component-bulk-essence-grid'), 'and so is the essence card grid');
  });

  it('puts the remove leg INSIDE the shell’s dock, under the primary', async () => {
    const { root } = await mountPanel();
    const dock = root.querySelector(':scope [data-component-bulk-panel] .fab-bulk-edit-dock');
    assert.ok(Boolean(dock), 'the shell renders its dock');
    const leg = dock.querySelector('[data-component-bulk-remove]');
    assert.ok(Boolean(leg), 'the remove leg is a child of the dock, not a sibling card below the shell');
    assert.ok(
      dock.querySelector('[data-component-bulk-apply]').compareDocumentPosition(leg) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      'and it follows the primary'
    );
  });

  it('names the foot idle until something is staged, and names the staged axes after', async () => {
    const { root, state } = await mountPanel();
    assert.equal(
      applyButton(root).textContent.trim(),
      rendered(`${BULK}.FootIdle`, { count: COUNT })
    );
    assert.equal(applyButton(root).disabled, true, 'a no-op Apply would report success and write nothing');

    click(categoryRow(root, 'Metal'));
    assert.equal(applyButton(root).textContent.trim(), footApply('Category'));
    assert.equal(applyButton(root).disabled, false);

    click(tagRow(root, 'metal'));
    assert.equal(applyButton(root).textContent.trim(), footApply('Category', 'Tags'));

    click(root.querySelector('[data-component-bulk-essences-staged]'));
    assert.equal(
      applyButton(root).textContent.trim(),
      rendered(`${BULK}.FootEdit`, { count: COUNT }),
      'three axes no longer fit a rail, so the reference says `Edit N components`'
    );

    click(applyButton(root));
    assert.equal(state.applies, 1);
  });

  it('says everything in the singular for one component', async () => {
    const { root } = await mountPanel({
      count: 1,
      deleteImpact: impactOf({ deletable: 1, deletableIds: ['c1'] }),
    });
    assert.equal(applyButton(root).textContent.trim(), localized(`${BULK}.FootIdleOne`));
    assert.ok(
      root
        .querySelector('[data-component-bulk-count]')
        .textContent.includes(localized(`${BULK}.SelectedHeadingOne`))
    );
    assert.equal(
      removeButton(root).querySelector('span').textContent.trim(),
      rendered(`${BULK}.RemoveOne`, { system: SYSTEM })
    );
  });

  it('words the staged Apply and Edit labels in the singular for one component', async () => {
    const { root } = await mountPanel({ count: 1, deleteImpact: impactOf({ deletable: 1 }) });
    click(categoryRow(root, 'Metal'));
    const axes = localized(`${BULK}.AxisCategory`);
    assert.equal(applyButton(root).textContent.trim(), rendered(`${BULK}.FootApplyOne`, { axes }));
    click(tagRow(root, 'metal'));
    click(root.querySelector('[data-component-bulk-essences-staged]'));
    assert.equal(applyButton(root).textContent.trim(), localized(`${BULK}.FootEditOne`));
  });

  it('names the write’s target generically when the system has no name', async () => {
    const { root } = await mountPanel({ systemName: '' });
    assert.equal(
      root.querySelector('.fab-bulk-edit-hero-hint').textContent.trim(),
      rendered(`${BULK}.WrittenToHint`, { system: localized(`${BULK}.ThisSystem`) })
    );
  });

  it('clears the selection without applying anything', async () => {
    const { root, state } = await mountPanel();
    click(root.querySelector('[data-component-bulk-clear]'));
    assert.equal(state.clears, 1);
    assert.equal(state.applies, 0);
  });
});

describe('ComponentBulkEditPanel category inset', () => {
  it('stages a category on click as a RADIO, un-stages it on a second click, and clears from the head', async () => {
    const { root, state } = await mountPanel();
    const hint = () => root.querySelector(':scope .fab-bulk-edit-label-row .fab-bulk-edit-hint').textContent.trim();
    assert.equal(hint(), localized(`${GEN}.Unchanged`));
    assert.equal(categoryRow(root, 'Metal').getAttribute('data-component-bulk-option-state'), 'off');

    click(categoryRow(root, 'Metal'));
    assert.equal(state.draft.category, 'Metal');
    assert.equal(categoryRow(root, 'Metal').getAttribute('data-component-bulk-option-state'), 'on');
    assert.equal(categoryRow(root, 'Metal').getAttribute('aria-pressed'), 'true');
    const categoryName = (name) => categoryRow(root, name).getAttribute('aria-label');
    assert.equal(
      categoryName('Metal'),
      rendered(`${BULK}.CategoryOptionStagedAria`, { category: 'Metal' })
    );
    assert.equal(
      categoryName('general'),
      rendered(`${BULK}.CategoryOptionAria`, { category: localized('FABRICATE.Common.General') })
    );
    assert.equal(hint(), 'Metal', 'the head states the staged value');
    assert.equal(
      root.querySelector('[data-component-bulk-category-note]').textContent.trim(),
      rendered(`${BULK}.CategoryStagedNote`, { count: COUNT, system: SYSTEM })
    );

    click(categoryRow(root, 'general'));
    assert.equal(state.draft.category, 'general', 'one category is written — picking another replaces it');
    assert.equal(categoryRow(root, 'Metal').getAttribute('data-component-bulk-option-state'), 'off');

    click(categoryRow(root, 'general'));
    assert.equal(state.draft.category, '', 'clicking the chosen row leaves the category unchanged');
    assert.ok(
      mentions(
        root.querySelector('[data-component-bulk-category-note]').textContent,
        `${BULK}.CategoryIdleNote`
      )
    );

    click(categoryRow(root, 'Metal'));
    click(root.querySelector('[data-component-bulk-clear-category]'));
    assert.equal(state.draft.category, '', 'the head’s Clear un-stages the axis');
    assert.ok(!root.querySelector('[data-component-bulk-clear-category]'), 'and Clear is gone with it');
  });

  it('lists assignable categories in tree order and stages a child by its stored name', async () => {
    const vocabulary = ['Metal', 'Ore', 'Hidden', 'Seam'];
    const { root, state } = await mountPanel({
      componentCategoryView: categoryTreeView(vocabulary, {
        parents: { ore: 'metal', seam: 'hidden' },
        disabled: ['hidden']
      })
    });
    const listed = [...root.querySelectorAll('[data-component-bulk-category-option]')].map((row) =>
      row.getAttribute('data-component-bulk-category-option')
    );
    assert.deepEqual(listed, ['general', 'Metal', 'Ore']);

    click(categoryRow(root, 'Ore'));
    assert.equal(state.draft.category, 'Ore');
  });

  it('states `n/N` — how many of the SELECTED already carry the row’s category — and sorts by label', async () => {
    const { root } = await mountPanel({
      selectedCards: [
        { id: 'a', category: 'Metal' },
        { id: 'b', category: 'Metal' },
        { id: 'c', category: 'general' },
      ],
    });
    const meta = (name) =>
      categoryRow(root, name).querySelector('.fab-bulk-inset-meta').textContent.trim();
    assert.equal(meta('Metal'), carried(2));
    assert.equal(meta('general'), carried(1));
    assert.deepEqual(
      [...inset(root, 'category').querySelectorAll('[data-component-bulk-category-option]')].map((row) =>
        row.getAttribute('data-component-bulk-category-option')
      ),
      ['general', 'Metal'],
      'General sorts before Metal'
    );
  });

  it('offers NO `Inherit from world` row, because the bulk write has no verb for it', async () => {
    const { root } = await mountPanel();
    const rows = [...inset(root, 'category').querySelectorAll('[data-component-bulk-category-option]')];
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-component-bulk-category-option')),
      ['general', 'Metal'],
      'only the system’s own categories are offered'
    );
  });
});

describe('ComponentBulkEditPanel tag inset', () => {
  it('cycles a row leave -> add -> remove -> leave and is never both', async () => {
    const { root, state } = await mountPanel();
    assert.equal(tagState(root, 'metal'), 'none', 'a fresh draft stages nothing');

    const label = () => tagRow(root, 'metal').getAttribute('aria-label');
    assert.equal(label(), rendered(`${BULK}.TagStateNone`, { tag: 'metal' }));
    click(tagRow(root, 'metal'));
    assert.equal(tagState(root, 'metal'), 'add');
    assert.equal(label(), rendered(`${BULK}.TagStateAdd`, { tag: 'metal' }));
    assert.deepEqual(state.draft.tagAdd, ['metal']);
    assert.ok(tagRow(root, 'metal').classList.contains('is-staged'));

    click(tagRow(root, 'metal'));
    assert.equal(tagState(root, 'metal'), 'remove');
    assert.equal(label(), rendered(`${BULK}.TagStateRemove`, { tag: 'metal' }));
    assert.deepEqual(state.draft.tagAdd, [], 'a tag is never simultaneously add and remove');
    assert.deepEqual(state.draft.tagRemove, ['metal']);
    assert.ok(tagRow(root, 'metal').classList.contains('is-removing'), 'a removal is painted in the danger family');

    click(tagRow(root, 'metal'));
    assert.equal(tagState(root, 'metal'), 'none');
    assert.deepEqual(state.draft.tagRemove, []);
    assert.equal(tagState(root, 'rune'), 'none', 'the other tags are untouched throughout');
  });

  it('paints the staged run above the inset, cycles from a chip too, and clears from the head', async () => {
    const { root, state } = await mountPanel({ tags: ['metal', 'rune', 'salt'] });
    assert.ok(!root.querySelector('[data-component-bulk-tags]'), 'no run while nothing is staged');

    click(tagRow(root, 'metal'));
    click(tagRow(root, 'salt'));
    click(tagRow(root, 'rune'));
    click(tagRow(root, 'rune'));
    const run = root.querySelector('[data-component-bulk-tags]');
    const heads = [
      rendered(`${BULK}.TagStagedAdded`, { count: 2 }),
      rendered(`${BULK}.TagStagedRemoved`, { count: 1 }),
    ].join(' ');
    assert.ok(Boolean(run), 'the run appears');
    assert.equal(run.getAttribute('role'), 'group');
    assert.equal(run.querySelector('[data-component-bulk-tag-chip="metal"]').getAttribute('data-component-bulk-tag-chip-state'), 'add');
    assert.equal(run.querySelector('[data-component-bulk-tag-chip="rune"]').getAttribute('data-component-bulk-tag-chip-state'), 'remove');
    assert.ok(
      [...root.querySelectorAll('.fab-bulk-edit-hint')].some((node) => node.textContent.trim() === heads),
      'the head counts both directions'
    );

    click(run.querySelector('[data-component-bulk-tag-chip="metal"]'));
    assert.equal(tagState(root, 'metal'), 'remove', 'a chip cycles the tag onward');

    click(root.querySelector('[data-component-bulk-clear-tags]'));
    assert.deepEqual([state.draft.tagAdd, state.draft.tagRemove], [[], []]);
    assert.ok(!root.querySelector('[data-component-bulk-tags]'), 'and the run is gone');
  });

  it('is live for a REMOVAL-ONLY draft', async () => {
    const { root } = await mountPanel();
    click(tagRow(root, 'metal'));
    click(tagRow(root, 'metal'));
    assert.equal(tagState(root, 'metal'), 'remove');
    assert.equal(applyButton(root).disabled, false, 'a removal-only edit is a real edit');
    assert.equal(applyButton(root).textContent.trim(), footApply('Tags'));
  });

  it('renders each row as a real focusable button whose name OPENS with the visible label', async () => {
    const { root } = await mountPanel();
    const row = tagRow(root, 'metal');
    assert.equal(row.tagName, 'BUTTON');
    assert.equal(row.getAttribute('type'), 'button');
    assert.equal(row.getAttribute('data-keyboard-focus'), 'true', 'a formless button must declare itself to Foundry');
    const visible = row.querySelector('.fab-bulk-inset-name').textContent.trim();
    assert.equal(visible, 'metal', 'the visible label is the fixture tag');
    assert.equal(row.getAttribute('aria-label'), rendered(`${BULK}.TagStateNone`, { tag: visible }));
  });

  it('states `n/N` for how many of the SELECTED already carry the tag', async () => {
    const { root } = await mountPanel({
      selectedCards: [{ id: 'a', tags: ['metal'] }, { id: 'b', tags: ['metal', 'rune'] }, { id: 'c', tags: [] }],
    });
    const meta = (tag) => tagRow(root, tag).querySelector('.fab-bulk-inset-meta').textContent.trim();
    assert.equal(meta('metal'), carried(2));
    assert.equal(meta('rune'), carried(1));
  });

  it('says which system defines no tags rather than drawing an empty inset', async () => {
    const { root } = await mountPanel({ tags: [] });
    const empty = root.querySelector('[data-component-bulk-tags-empty]');
    assert.ok(Boolean(empty));
    assert.equal(empty.textContent.trim(), rendered(`${BULK}.TagsNone`, { system: SYSTEM }));
    assert.ok(!inset(root, 'tags'), 'no inset over nothing');
  });

  it('states the TRUE half of the tag story under the inset, and never the unconsumed merge', async () => {
    // `ui-world-scope/spec.md` `## GM World Component Screens` requirement 1.
    const { root } = await mountPanel();
    const note = root.querySelector('[data-component-bulk-tags-note]');
    assert.equal(note.textContent.trim(), localized(`${BULK}.TagsNote`));
    // No merge key exists, so the whole tags section is pinned as its ordered token list instead.
    const keys = localizedIn(root.textContent).map(({ key }) => key);
    const from = keys.indexOf(`${BULK}.TagsHere`);
    assert.deepEqual(keys.slice(from, keys.indexOf(`${BULK}.EssenceValues`)), [
      `${BULK}.TagsHere`,
      `${GEN}.Unchanged`,
      `${BULK}.Carried`,
      `${BULK}.Carried`,
      `${GEN}.InsetRange`,
      `${GEN}.InsetPage`,
      `${BULK}.TagsNote`,
    ]);
  });
});

describe('ComponentBulkEditPanel search and pager', () => {
  const SEVEN = ['ash', 'bone', 'coal', 'dust', 'ember', 'flux', 'grit'];

  /** The three insets, each as what differs between them. */
  const AXES = [
    {
      id: 'category',
      props: { categoryOptions: SEVEN.map((name) => ({ name, count: 0 })) },
      rowAttr: 'data-component-bulk-category-option',
      noMatch: 'CategoryNoMatch',
      stage: (root) => click(categoryRow(root, 'ash')),
      staged: (draft) => draft.category,
      stagedValue: 'ash',
    },
    {
      id: 'tags',
      props: { tags: SEVEN },
      rowAttr: 'data-bulk-tag',
      noMatch: 'TagNoMatch',
      stage: (root) => click(tagRow(root, 'ash')),
      staged: (draft) => draft.tagAdd,
      stagedValue: ['ash'],
    },
    {
      id: 'essences',
      props: { essenceDefinitions: SEVEN.map((id) => ({ id, name: id, icon: 'fas fa-fire' })) },
      rowAttr: 'data-component-edit-essence',
      noMatch: 'EssenceNoMatch',
      stage: (root) => click(essenceRow(root, 'ash').querySelector('[data-stepper-increment]')),
      staged: (draft) => draft.essences.ash,
      stagedValue: 1,
    },
  ];
  const rowsOf = (root, axis) =>
    [...inset(root, axis.id).querySelectorAll(`[${axis.rowAttr}]`)].map((r) => r.getAttribute(axis.rowAttr));
  const pageLabel = (root, id) => inset(root, id).querySelector(':scope .fab-bulk-inset-page-label').textContent;

  for (const axis of AXES) {
    it(`${axis.id}: windows five rows, pages forward and back through its own binding, and states the range`, async () => {
      const { root } = await mountPanel(axis.props);
      assert.deepEqual(rowsOf(root, axis), ['ash', 'bone', 'coal', 'dust', 'ember']);
      assert.equal(rangeOf(root, axis.id), range(1, 5, 7));
      assert.ok(
        pageLabel(root, axis.id).includes(rendered(`${GEN}.InsetPage`, { page: 1, of: 2 }))
      );
      assert.equal(root.querySelector(`[data-bulk-inset-prev="${axis.id}"]`).disabled, true);

      click(root.querySelector(`[data-bulk-inset-next="${axis.id}"]`));
      assert.deepEqual(rowsOf(root, axis), ['flux', 'grit'], 'NEXT moves the window');
      assert.equal(rangeOf(root, axis.id), range(6, 7, 7));
      assert.equal(root.querySelector(`[data-bulk-inset-next="${axis.id}"]`).disabled, true);
      assert.ok(
        pageLabel(root, axis.id).includes(rendered(`${GEN}.InsetPage`, { page: 2, of: 2 }))
      );

      click(root.querySelector(`[data-bulk-inset-prev="${axis.id}"]`));
      assert.deepEqual(rowsOf(root, axis), ['ash', 'bone', 'coal', 'dust', 'ember'], 'and PREV moves it back');
      assert.equal(rangeOf(root, axis.id), range(1, 5, 7));
    });

    it(`${axis.id}: searches inside the inset through its own binding without touching what is staged, and says when nothing matches`, async () => {
      const { root, state } = await mountPanel(axis.props);
      axis.stage(root);
      assert.deepEqual(axis.staged(state.draft), axis.stagedValue, 'NON-VACUITY: staged first');

      type(root.querySelector(`[data-bulk-inset-search="${axis.id}"]`), 'em');
      assert.deepEqual(rowsOf(root, axis), ['ember']);
      assert.equal(rangeOf(root, axis.id), range(1, 1, 1));
      assert.deepEqual(axis.staged(state.draft), axis.stagedValue, 'a search is the inset’s VIEW, not its instruction');

      type(root.querySelector(`[data-bulk-inset-search="${axis.id}"]`), 'zzz');
      const empty = root.querySelector(`[data-bulk-inset-empty="${axis.id}"]`);
      assert.ok(Boolean(empty));
      assert.equal(empty.textContent.trim(), localized(`${BULK}.${axis.noMatch}`));
      assert.equal(rangeOf(root, axis.id), range(0, 0, 0));

      type(root.querySelector(`[data-bulk-inset-search="${axis.id}"]`), '');
      assert.deepEqual(rowsOf(root, axis), ['ash', 'bone', 'coal', 'dust', 'ember'], 'clearing the well restores page one');
    });
  }
});

describe('ComponentBulkEditPanel essence inset', () => {
  it('draws one row per essence with the glyph, the `n/N` count and a stepper, sorted by name', async () => {
    const { root } = await mountPanel({
      selectedCards: [{ id: 'a', essences: [{ id: 'fire', quantity: 2 }] }, { id: 'b', essences: [] }, { id: 'c', essences: [] }],
    });
    assert.deepEqual(
      [...root.querySelectorAll(':scope [data-component-bulk-essences] [data-component-edit-essence]')].map((r) =>
        r.getAttribute('data-component-edit-essence')
      ),
      ['earth', 'fire'],
      'sorted as the reference sorts'
    );
    const fire = essenceRow(root, 'fire');
    // The tile is the shared inset's `Medallion variant="glyph-chip"` since the essence rows moved
    // onto `BulkStagingInset`'s `stepper` kind.
    assert.ok(Boolean(fire.querySelector(':scope [data-medallion="glyph"] i.fa-fire')), 'the glyph medallion');
    assert.equal(fire.querySelector('.fab-bulk-inset-meta').textContent.trim(), carried(1));
    assert.ok(Boolean(fire.querySelector('[data-stepper-decrement]')) && Boolean(fire.querySelector('[data-stepper-increment]')), 'the `− +` pair');
  });

  it('reads `—` on every row while the axis is UNSTAGED, and every row’s number once it is', async () => {
    // The write REPLACES the whole map when the axis is staged.
    const { root, state } = await mountPanel();
    assert.equal(essenceInput(root, 'fire').value, '', 'unstaged: nothing is written, so no number');
    assert.equal(essenceInput(root, 'fire').getAttribute('placeholder'), '—');
    assert.equal(essenceInput(root, 'earth').value, '');

    click(essenceRow(root, 'fire').querySelector('[data-stepper-increment]'));
    assert.equal(state.draft.essences.fire, 1);
    assert.equal(state.draft.essencesStaged, true, 'stepping an unstaged row up STAGES the axis');
    assert.equal(essenceInput(root, 'fire').value, '1');
    assert.equal(essenceInput(root, 'earth').value, '0', 'the neighbour now says what the write will do to it');
    assert.equal(essenceRow(root, 'fire').getAttribute('data-component-essence-active'), 'true');
    assert.equal(essenceRow(root, 'earth').getAttribute('data-component-essence-active'), 'false');
    assert.ok(
      [...root.querySelectorAll('.fab-bulk-edit-hint')]
        .map((n) => n.textContent.trim())
        .includes(rendered(`${BULK}.EssencesStagedCount`, { count: 1 })),
      'the head counts the values set'
    );
    assert.equal(applyButton(root).textContent.trim(), footApply('Essences'));
  });

  it('arms the essence axis DIRECTLY from the chip, because Stepper emits nothing at the zero boundary', async () => {
    const { root, state } = await mountPanel();
    const chip = root.querySelector('[data-component-bulk-essences-staged]');
    assert.equal(chip.tagName, 'BUTTON');
    assert.equal(chip.getAttribute('data-component-bulk-essences-staged'), 'false');
    assert.equal(applyButton(root).disabled, true);

    assert.equal(chip.textContent.trim(), localized(`${GEN}.Unchanged`));
    assert.equal(chip.getAttribute('aria-label'), localized(`${BULK}.EssencesUnstagedChipAction`));

    click(chip);
    assert.equal(chip.textContent.trim(), localized(`${BULK}.EssencesStagedChip`));
    assert.equal(chip.getAttribute('aria-label'), localized(`${BULK}.EssencesStagedChipAction`));
    assert.equal(state.draft.essencesStaged, true, 'a fresh, all-zero draft can stage "clear everything"');
    assert.equal(essenceInput(root, 'fire').value, '0', 'and every row now reads the 0 it will be written');
    assert.equal(applyButton(root).disabled, false, 'an all-zero staged map is a REAL edit');

    click(root.querySelector('[data-component-bulk-essences-staged]'));
    assert.equal(state.draft.essencesStaged, false, 'the same chip disarms');
    assert.equal(essenceInput(root, 'fire').value, '', 'and the rows read `—` again');
    assert.equal(state.clears, 0, 'without touching the selection');
  });

  it('leaves a bumped-then-zeroed axis staged, and visibly so', async () => {
    const { root, state } = await mountPanel();
    click(essenceRow(root, 'fire').querySelector('[data-stepper-increment]'));
    click(essenceRow(root, 'fire').querySelector('[data-stepper-decrement]'));
    assert.equal(state.draft.essences.fire, 0, 'back to zero');
    assert.equal(state.draft.essencesStaged, true, 'and STILL staged — this is the wipe');
    assert.equal(root.querySelector('[data-component-bulk-essences-staged]').getAttribute('data-component-bulk-essences-staged'), 'true');
  });

  it('withholds a DISABLED essence from the offer unless it carries a staged quantity', async () => {
    const definitions = [
      { id: 'fire', name: 'Fire', icon: 'fas fa-fire', enabled: false },
      { id: 'earth', name: 'Earth', icon: 'fas fa-mountain', enabled: true },
    ];
    const { root } = await mountPanel({ essenceDefinitions: definitions });
    assert.ok(Boolean(essenceRow(root, 'earth')), 'negative control: the ENABLED essence IS offered');
    assert.ok(!essenceRow(root, 'fire'), 'the disabled essence is withheld');

    panel.remount();
    const staged = await mountPanel({
      draft: { ...createComponentBulkDraft(), essencesStaged: true, essences: { fire: 3 } },
      essenceDefinitions: definitions,
    });
    assert.ok(Boolean(essenceRow(staged.root, 'fire')), 'a staged disabled essence is still rendered');
    click(essenceRow(staged.root, 'fire').querySelector('[data-stepper-decrement]'));
    assert.equal(staged.state.draft.essences.fire, 2, 'and is still editable back down');
  });

  it('states the permanent overwrite hint and warns only when an AUTHORED value would change', async () => {
    const authored = [{ id: 'a', essences: [{ id: 'fire', quantity: 3 }] }, { id: 'b', essences: [] }];
    const { root, state } = await mountPanel({ selectedCards: authored });
    assert.ok(mentions(root.textContent, `${BULK}.EssencesOverwriteHint`));

    type(essenceInput(root, 'fire'), '3');
    assert.equal(state.draft.essences.fire, 3);
    assert.ok(!root.querySelector('[data-component-bulk-essence-warning]'), 'a no-change overwrite is not a hazard');

    click(essenceRow(root, 'fire').querySelector('[data-stepper-increment]'));
    const warning = root.querySelector('[data-component-bulk-essence-warning]');
    assert.ok(Boolean(warning), 'overwriting a hand-tuned value is exactly what the warning is for');
    assert.equal(
      warning.textContent.trim(),
      rendered(`${BULK}.EssencesOverwriteWarning`, { count: 1 })
    );
  });

  it('hides the whole essence group when the system does not enable essences', async () => {
    const { root } = await mountPanel({ showEssences: false });
    assert.ok(!inset(root, 'essences'));
    assert.ok(!root.querySelector('[data-component-bulk-essences-staged]'));
  });
});

describe('ComponentBulkEditPanel progressive DC', () => {
  it('seeds a zero DC when the axis is armed, so it is never a silent clear', async () => {
    const { root, state } = await mountPanel({ showProgressiveDifficulty: true });
    const chip = root.querySelector('[data-component-bulk-difficulty-staged]');
    const dc = root.querySelector('[data-component-bulk-difficulty]');
    const labels = [...root.querySelectorAll('.fab-bulk-edit-label')].map((node) => node.textContent.trim());
    assert.ok(labels.includes(localized(`${BULK}.ProgressiveDc`)), 'the section is named');
    assert.equal(chip.textContent.trim(), localized(`${GEN}.Unchanged`));
    assert.equal(chip.getAttribute('aria-label'), localized(`${BULK}.ProgressiveDcUnstagedChipAction`));
    assert.equal(
      root.querySelector('.manager-component-bulk-dc-copy').textContent.trim(),
      localized(`${BULK}.ProgressiveDcSentence`)
    );
    assert.equal(dc.getAttribute('aria-label'), localized(`${BULK}.ProgressiveDc`));
    assertWell(dc.closest('.manager-component-bulk-dc-row'), 'the DC row', { tone: '' });
    click(chip);
    assert.equal(chip.textContent.trim(), localized(`${BULK}.ProgressiveDcStagedChip`));
    assert.equal(chip.getAttribute('aria-label'), localized(`${BULK}.ProgressiveDcStagedChipAction`));
    assert.equal(state.draft.difficultyStaged, true);
    assert.equal(state.draft.difficulty, 0);
    assert.equal(root.querySelector('[data-component-bulk-difficulty]').value, '0');
    type(root.querySelector('[data-component-bulk-difficulty]'), '14');
    assert.equal(state.draft.difficulty, 14);
    assert.equal(applyButton(root).textContent.trim(), footApply('Dc'));
  });

  for (const shown of [true, false]) {
    it(`${shown ? 'shows' : 'hides'} the section when the axis predicate is ${shown}`, async () => {
      const { root } = await mountPanel({ showProgressiveDifficulty: shown });
      assert.equal(Boolean(root.querySelector('[data-component-bulk-difficulty]')), shown);
    });
  }
});
