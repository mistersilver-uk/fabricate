/**
 * Mounted coverage for the system Tags & Categories screen: the two category trees stacked above
 * the tag panel, all mounted at once, each writing only to its own vocabulary.
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { categoryTreeView } from '../../src/systems/categoryTree.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption, selectTriggerText } from '../helpers/select-control.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const MANAGER = 'src/ui/svelte/apps/manager';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tags-categories-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/labelInName.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/announceAfterFocus.js',
    'src/ui/model/managerBrowserViewState.js',
    'src/systems/categoryTree.js',
    'src/utils/categoryIcons.js',
    'src/utils/categoryNormalization.js',
    'src/utils/recipeCategories.js',
    'src/utils/scalars.js',
    `${MANAGER}/categories/categoryTreeManagerModel.js`,
    'src/ui/model/categoryTreeOptions.js',
    `${MANAGER}/vocabularyShell.js`,
    `${MANAGER}/systemVocabularyStudio.js`,
  ],
  compiledModules: [
    // A `.svelte` the tree renders but the harness omits fails the setup, naming the file.
    ...SELECT_COMPILED_MODULES,
    ...[
      'ArmedDangerButton',
      'Callout',
      'Caption',
      'FactRow',
      'FilterBar',
      'IconButton',
      'IconPicker',
      'InspectorCard',
      'Kicker',
      'Medallion',
      'SearchField',
      'SelectionCheckbox',
      'TreeTable',
    ].map((name) => `src/ui/svelte/components/${name}.svelte`),
    `${MANAGER}/categories/CategoryTreeInspector.svelte`,
    `${MANAGER}/categories/NewCategoryForm.svelte`,
    `${MANAGER}/categories/CategoryTreeManager.svelte`,
    `${MANAGER}/InlineVocabularyAdd.svelte`,
    `${MANAGER}/VocabularyPanel.svelte`,
    `${MANAGER}/VocabularyShell.svelte`,
    `${MANAGER}/VocabularyShellPanel.svelte`,
    `${MANAGER}/TagsCategoriesView.svelte`,
  ],
  componentPath: `${MANAGER}/TagsCategoriesView.svelte`,
});

const TAGS = '[data-vocabulary-panel="componentTags"]';
const TAG_SORT = `${TAGS} [data-vocabulary-sort]`;
const row = (id, name, totalUsage = 0) => ({ id, name, totalUsage });

function treeProps(calls, kind, vocabulary) {
  const record =
    (method) =>
    async (...args) => {
      calls.push([`${kind}.${method}`, ...args]);
      return { ok: true };
    };
  const methods = ['add', 'rename', 'place', 'setEnabled', 'setIcon', 'remove'];
  const actions = Object.fromEntries(methods.map((method) => [method, record(method)]));
  return {
    view: categoryTreeView(vocabulary, null),
    counts: new Map(),
    icons: {},
    actions: { ...actions, refusalFor: () => '', impactOf: () => ({ moving: 0, keepWorld: 0 }) },
  };
}

function mountProps(calls, overrides = {}) {
  return {
    recipeCategories: treeProps(calls, 'recipe', ['Potions']),
    componentCategories: treeProps(calls, 'component', ['Reagent']),
    // Name order and reference order disagree, so a sort assertion can tell them apart.
    tagRows: [row('herb', 'herb', 5), row('ash', 'ash', 9)],
    onAddTag: (value) => {
      calls.push(['addTag', value]);
    },
    onRemoveTag: (value) => {
      calls.push(['removeTag', value]);
    },
    ...overrides,
  };
}

const tagNames = (root) =>
  [...root.querySelectorAll(`${TAGS} [data-tag-id] .manager-vocabulary-main strong`)].map(
    (element) => element.textContent
  );
const direction = (root) => root.querySelector(`${TAGS} button[data-vocabulary-direction]`);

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

  it('stacks the recipe tree, the component tree and the tag panel under one main child', async () => {
    const root = await harness.mount(mountProps([]));
    const main = root.querySelector('main.manager-main.manager-tags-categories');
    assert.equal(main.children.length, 1, '<main> renders exactly one element child');
    const order = [...main.querySelectorAll(`[data-category-tree], ${TAGS}`)].map(
      (element) => element.dataset.categoryTree ?? element.dataset.vocabularyPanel
    );
    assert.deepEqual(order, ['recipe', 'component', 'componentTags']);
    assert.equal(root.querySelectorAll('[role="tablist"], [role="tab"]').length, 0);
    const names = [...root.querySelectorAll('[role="treegrid"]')].map((grid) =>
      grid.getAttribute('aria-label')
    );
    assert.deepEqual(names, [
      rendered('FABRICATE.Admin.Manager.TagsCategories.Categories'),
      rendered('FABRICATE.Admin.Manager.TagsCategories.ComponentCategories'),
    ]);
  });

  it('routes each tree’s switch and the tag panel’s writes to their own vocabulary', async () => {
    const calls = [];
    const root = await harness.mount(mountProps(calls));
    const component = root.querySelector('[data-category-tree="component"]');
    const reagent = [...component.querySelectorAll('[data-tree-table-row]')].find(
      (element) => element.dataset.treeTableRow === 'reagent'
    );
    reagent.querySelector('[data-tree-table-control] input').click();
    flushSync();
    const input = root.querySelector('input#manager-tag-add');
    input.value = '  Moss  ';
    input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    flushSync();
    root
      .querySelector(`${TAGS} [data-inline-vocabulary-add]`)
      .dispatchEvent(new globalThis.Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
    flushSync();
    root.querySelector(`${TAGS} [data-tag-id="herb"] .fabricate-icon-button`).click();
    flushSync();
    root.querySelector('[data-vocabulary-confirm-remove]').click();
    flushSync();
    assert.deepEqual(calls, [
      ['component.setEnabled', 'reagent', false],
      ['addTag', 'moss'],
      ['removeTag', 'herb'],
    ]);
  });

  it('sorts the tag panel into its lifted slot, which a fresh mount reads back', async () => {
    const lifted = { searchTerm: '', sortKey: 'name', sortDirection: 'asc' };
    const root = await harness.mount(mountProps([], { componentTagBrowserState: lifted }));
    assert.deepEqual(tagNames(root), ['#ash', '#herb']);
    chooseSelectOption(root, TAG_SORT, 'references');
    direction(root).click();
    flushSync();
    assert.deepEqual(lifted, { searchTerm: '', sortKey: 'references', sortDirection: 'desc' });

    await harness.remount();
    const returned = await harness.mount(mountProps([], { componentTagBrowserState: lifted }));
    assert.deepEqual(tagNames(returned), ['#ash', '#herb'], 'references, descending');
    assert.equal(direction(returned).getAttribute('aria-pressed'), 'false');
    assert.equal(
      selectTriggerText(returned, TAG_SORT),
      rendered('FABRICATE.Admin.Manager.TagsCategories.References')
    );
  });
});
