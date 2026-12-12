/**
 * Mounted coverage for the system Tags & Categories screen. The three vocabularies mount
 * SIMULTANEOUSLY through the shared vocabulary shell, so what this file proves is that they are
 * all present, independently sorted, and cannot reach each other.
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption, selectTriggerText } from '../helpers/select-control.js';
import {
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';


const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tags-categories-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    // Each vocabulary panel's lifted search term and sort pair.
    'src/ui/model/managerBrowserViewState.js',
    'src/utils/scalars.js',
    // The shared shell's pure leaf and this screen's presentation model.
    'src/ui/svelte/apps/manager/vocabularyShell.js',
    'src/ui/svelte/apps/manager/systemVocabularyStudio.js',
  ],
  compiledModules: [
    // A `.svelte` the tree renders but the harness omits HANGS the suite (# cancelled)
    // rather than failing it, so the whole static closure is declared.
    // Each panel's sort is a `Select`, whose closure also carries `Button` for
    // VocabularyPanel`s confirm pair and InlineVocabularyAdd`s Add.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/apps/manager/InlineVocabularyAdd.svelte',
    'src/ui/svelte/apps/manager/VocabularyPanel.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    // The shared shell and the sort toolbar it hangs each panel's controls on. This tree has no
    // tab strip or `EditorTabs`.
    'src/ui/svelte/components/FilterBar.svelte',
    'src/ui/svelte/apps/manager/VocabularyShell.svelte',
    'src/ui/svelte/apps/manager/VocabularyShellPanel.svelte',
    'src/ui/svelte/apps/manager/TagsCategoriesView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/TagsCategoriesView.svelte',
});

const KINDS = ['recipeCategories', 'componentCategories', 'componentTags'];
const panelSelector = (kind) => `[data-vocabulary-panel="${kind}"]`;
const RECIPE_CATEGORY_SORT = `${panelSelector('recipeCategories')} [data-vocabulary-sort]`;

const GENERAL_ROW = Object.freeze({ id: 'general', name: 'General' });

function row(id, name, totalUsage = 0) {
  return { id, name, totalUsage };
}

function mountProps(overrides = {}) {
  return {
    // Name order and reference order DISAGREE, so a sort assertion can tell them apart.
    categoryRows: [
      row(GENERAL_ROW.id, GENERAL_ROW.name),
      row('potions', 'Potions', 1),
      row('alloys', 'Alloys', 5),
    ],
    componentCategoryRows: [row(GENERAL_ROW.id, GENERAL_ROW.name), row('reagent', 'Reagent', 2)],
    tagRows: [row('herb', 'herb', 5), row('ash', 'ash')],
    ...overrides,
  };
}

const namesIn = (root, kind, rowAttr) =>
  [
    ...root.querySelectorAll(
      `${panelSelector(kind)} [${rowAttr}]:not(.is-locked) .manager-vocabulary-main strong`
    ),
  ].map((element) => element.textContent);

describe('TagsCategoriesView (mounted)', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    return harness.teardown();
  });
  afterEach(harness.remount);

  it('mounts all three vocabularies at once, with no tab machinery left', async () => {
    const root = await harness.mount(mountProps());

    for (const kind of KINDS) {
      assert.ok(Boolean(root.querySelector(panelSelector(kind))), `${kind} panel renders`);
    }
    // THE RETIREMENT, STATED AS AN ABSENCE. A strip left behind would keep two of the three
    // vocabularies hidden and every assertion below would be about the one on screen.
    assert.equal(
      root.querySelectorAll('[role="tablist"], [role="tab"], [role="tabpanel"]').length,
      0,
      'the tab strip and its panel wrapper are gone, roles included'
    );
    assert.ok(
      !root.querySelector('.manager-vocabulary-tabs, .manager-tags-categories-workspace'),
      'and so are both of the classes the stylesheet drew them with'
    );

    const main = root.querySelector('main.manager-main.manager-tags-categories');
    assert.ok(Boolean(main), 'the route keeps its own page hook');
    // ONE CHILD, because `.manager-main` is `grid-template-rows: minmax(0, 1fr)` on this route.
    assert.equal(main.children.length, 1, '<main> renders exactly one element child');
  });

  it('names exactly three vocabulary regions, one per panel', async () => {
    const root = await harness.mount(mountProps());

    const regions = [...root.querySelectorAll('section.manager-vocabulary-panel[aria-label]')];
    assert.equal(regions.length, 3, 'one named region per vocabulary');
    assert.equal(
      new Set(regions.map((region) => region.getAttribute('aria-label'))).size,
      3,
      'three identical names would mean the per-kind copy table had collapsed to one entry'
    );
    for (const kind of KINDS) {
      assert.equal(
        root.querySelector(panelSelector(kind)).getAttribute('aria-label'),
        null,
        'the shell panel carries no name of its own: the primitive inside it is the landmark, ' +
          'and two nested named regions would announce the same vocabulary twice'
      );
    }
  });

  it('gives each panel its own row hook, add field and sort-label id', async () => {
    const root = await harness.mount(mountProps());

    for (const [kind, rowAttr] of [
      ['recipeCategories', 'data-category-id'],
      ['componentCategories', 'data-component-category-id'],
      ['componentTags', 'data-tag-id'],
    ]) {
      assert.ok(
        root.querySelector(`${panelSelector(kind)} [${rowAttr}]`),
        `${rowAttr} resolves rows inside its own panel`
      );
    }
    const inputIds = [...root.querySelectorAll('input[id^="manager-"]')].map((el) => el.id);
    assert.equal(new Set(inputIds).size, inputIds.length, 'no two add fields share an id');

    const labels = [...root.querySelectorAll('.manager-vocabulary-shell-sort-label')];
    assert.equal(labels.length, 3, 'one Sort by label per panel');
    const triggers = [...root.querySelectorAll('[data-vocabulary-sort]')];
    assert.equal(triggers.length, 3, 'one sort trigger per panel');
    for (const trigger of triggers) {
      const target = root.querySelector(`#${trigger.getAttribute('aria-labelledby')}`);
      assert.ok(Boolean(target), 'each sort trigger names a label that exists');
      assert.equal(
        target.closest('[data-vocabulary-panel]'),
        trigger.closest('[data-vocabulary-panel]'),
        'and it is the label inside its OWN panel'
      );
    }
  });

  it('sorts one panel by references without touching the others', async () => {
    // UNBOUND, which is the isolated-mount path: with no lifted slot the panel falls back to its
    // own `$state`, and that fallback is what makes these controls reactive outside the root.
    const root = await harness.mount(mountProps());
    assert.deepEqual(namesIn(root, 'recipeCategories', 'data-category-id'), ['Alloys', 'Potions']);

    chooseSelectOption(root, RECIPE_CATEGORY_SORT, 'references');
    assert.deepEqual(
      namesIn(root, 'recipeCategories', 'data-category-id'),
      ['Potions', 'Alloys'],
      '1 then 5 ascending, which is the REVERSE of the name order the same rows start in'
    );

    const toggle = () =>
      root.querySelector(`${panelSelector('recipeCategories')} button[data-vocabulary-direction]`);
    assert.equal(toggle().getAttribute('aria-pressed'), 'true', 'ascending is the resting state');
    toggle().click();
    flushSync();
    assert.deepEqual(namesIn(root, 'recipeCategories', 'data-category-id'), ['Alloys', 'Potions']);
    assert.equal(toggle().getAttribute('aria-pressed'), 'false');

    // THE NEIGHBOURS ARE UNMOVED. Three panels share one screen, so a sort written to the wrong
    // slot would reorder a vocabulary nobody touched.
    assert.deepEqual(namesIn(root, 'componentTags', 'data-tag-id'), ['#ash', '#herb']);
    assert.equal(
      root
        .querySelector(`${panelSelector('componentTags')} button[data-vocabulary-direction]`)
        .getAttribute('aria-pressed'),
      'true',
      'and its direction toggle is still at rest'
    );
  });

  it('writes the sort into the lifted slot and reads it back, so it survives the route trip', async () => {
    // THE HALF THE ROUTE TRIP DEPENDS ON, asserted on the OBJECT rather than through a remount:
    // the slot is the root's own `$state` in the product, and a plain object here would not be
    // reactive - but the write and the read are what make the trip work, and both are observable.
    const lifted = { searchTerm: '', sortKey: 'name', sortDirection: 'asc' };
    const root = await harness.mount(mountProps({ recipeCategoryBrowserState: lifted }));

    chooseSelectOption(root, RECIPE_CATEGORY_SORT, 'references');
    root
      .querySelector(`${panelSelector('recipeCategories')} button[data-vocabulary-direction]`)
      .click();
    flushSync();
    assert.deepEqual(
      lifted,
      { searchTerm: '', sortKey: 'references', sortDirection: 'desc' },
      'both axes are written into the slot the root owns, beside the search term'
    );

    await harness.remount();
    const returned = await harness.mount(mountProps({ recipeCategoryBrowserState: lifted }));
    assert.deepEqual(
      namesIn(returned, 'recipeCategories', 'data-category-id'),
      ['Alloys', 'Potions'],
      'and a fresh mount against that slot comes back sorted by references, descending'
    );
    assert.equal(
      returned
        .querySelector(`${panelSelector('recipeCategories')} button[data-vocabulary-direction]`)
        .getAttribute('aria-pressed'),
      'false',
      'with the toggle stating the direction it is actually sorting in'
    );
    assert.equal(
      selectTriggerText(returned, RECIPE_CATEGORY_SORT),
      rendered('FABRICATE.Admin.Manager.TagsCategories.References'),
      'and the select showing the key it is actually sorting on'
    );
  });

  it('locks General and offers the icon picker on the two CATEGORY panels only', async () => {
    const root = await harness.mount(mountProps());

    for (const kind of ['recipeCategories', 'componentCategories']) {
      const panel = root.querySelector(panelSelector(kind));
      const locked = panel.querySelector('.manager-vocabulary-card.is-locked');
      assert.ok(Boolean(locked), `${kind} renders the reserved General row`);
      assert.equal(locked.querySelector('strong').textContent.trim(), GENERAL_ROW.name);
      assert.ok(
        !locked.querySelector('.fabricate-icon-button'),
        'and the reserved row offers no delete control'
      );
      assert.ok(
        Boolean(panel.querySelector('[data-vocabulary-icon-picker]')),
        `${kind} rows carry the persisted per-row icon picker`
      );
    }

    const tags = root.querySelector(panelSelector('componentTags'));
    assert.ok(
      !tags.querySelector('.manager-vocabulary-card.is-locked'),
      'component tags have no reserved bucket, so nothing is locked'
    );
    assert.ok(
      !tags.querySelector('[data-vocabulary-icon-picker]'),
      'and no tag row carries a persisted icon'
    );
    assert.ok(
      Boolean(tags.querySelector('.manager-vocabulary-icon.is-decorative')),
      'it takes the fixed decorative tile instead'
    );
    assert.match(
      tags.querySelector('[data-tag-id="herb"] .manager-vocabulary-main strong').textContent,
      /^#herb$/,
      'the # is DISPLAY only, and the tag panel is the one that draws it'
    );
  });

  it('renders a tag literally named `general`, which reserves no bucket here', async () => {
    // The two CATEGORY vocabularies prepend a locked General row, so their builders drop the key.
    // The tag vocabulary has no reserved bucket: a `general` tag is stored, referenced and counted
    // like any other, and dropping it left the GM a tag they could see the effects of but not
    // manage, with the add form answering `Ready to add` forever.
    const root = await harness.mount(
      mountProps({ tagRows: [row('general', 'general', 3), row('herb', 'herb', 1)] })
    );

    const tags = root.querySelector(panelSelector('componentTags'));
    assert.ok(
      Boolean(tags.querySelector('[data-tag-id="general"]')),
      'the `general` tag keeps its row'
    );
    assert.deepEqual(namesIn(root, 'componentTags', 'data-tag-id'), ['#general', '#herb']);
    assert.ok(
      !tags.querySelector('.manager-vocabulary-card.is-locked'),
      'and it is an ordinary removable entry, not a reserved row'
    );
  });

  it('names every spelling a collapsed row stands for, and only on a collapsed row', async () => {
    const root = await harness.mount(
      mountProps({
        categoryRows: [
          { id: 'general', name: 'General', totalUsage: 0 },
          { id: 'potions', name: 'Potions', title: 'Potions, potions', totalUsage: 1 },
          { id: 'alloys', name: 'Alloys', title: '', totalUsage: 5 },
        ],
      })
    );

    const mainOf = (id) =>
      root.querySelector(`${panelSelector('recipeCategories')} [data-category-id="${id}"] .manager-vocabulary-main`);
    assert.equal(
      mainOf('potions').getAttribute('title'),
      'Potions, potions',
      'the collapsed row discloses both spellings it stands for'
    );
    // Pointer-only, so it must not become a tooltip on every row: a name the GM can already read
    // repeated under the cursor is noise, and the empty string is what the builders pass.
    assert.ok(
      !mainOf('alloys').hasAttribute('title'),
      'a single-spelling row carries no `title` attribute at all'
    );
  });

  it('arms a delete in one panel and leaves every other panel unarmed', async () => {
    const root = await harness.mount(mountProps());

    root
      .querySelector(`${panelSelector('componentCategories')} [data-component-category-id="reagent"] .fabricate-icon-button`)
      .click();
    flushSync();

    assert.ok(
      Boolean(root.querySelector('[data-vocabulary-confirm="reagent"]')),
      'the row the GM armed opens its confirm strip'
    );
    assert.equal(
      root.querySelectorAll('[data-vocabulary-confirm]').length,
      1,
      'and it is the ONLY armed strip on the screen: `pendingRemovalId` is component-local, so ' +
        'three panels sharing one arm would offer three deletes for one click'
    );
    for (const kind of ['recipeCategories', 'componentTags']) {
      assert.ok(
        !root.querySelector(`${panelSelector(kind)} [data-vocabulary-confirm]`),
        `${kind} stays unarmed`
      );
    }
  });

  it('routes each panel’s add and remove to that vocabulary’s own writer', async () => {
    const calls = [];
    const record = (name) => (value) => calls.push(`${name}:${value}`);
    const root = await harness.mount(
      mountProps({
        onAddCategory: record('addCategory'),
        onAddComponentCategory: record('addComponentCategory'),
        onAddTag: record('addTag'),
        onRemoveTag: record('removeTag'),
      })
    );

    const input = root.querySelector('input#manager-tag-add');
    input.value = '  Moss  ';
    input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    flushSync();
    root
      .querySelector(`${panelSelector('componentTags')} [data-inline-vocabulary-add]`)
      .dispatchEvent(new globalThis.Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
    flushSync();
    // NORMALIZED, and routed to the TAG writer rather than to either category writer.
    assert.deepEqual(calls, ['addTag:moss']);

    // A REFERENCED row, so the two-step confirm is the path under test; an unreferenced one
    // deletes on the first click and would never reach the confirm pair.
    const herb = root.querySelector(`${panelSelector('componentTags')} [data-tag-id="herb"]`);
    herb.querySelector('.fabricate-icon-button').click();
    flushSync();
    root.querySelector('[data-vocabulary-confirm-remove]').click();
    flushSync();
    assert.deepEqual(
      calls,
      ['addTag:moss', 'removeTag:herb'],
      'the remove carries the row NAME, not the `#herb` the panel DISPLAYS'
    );
  });
});
