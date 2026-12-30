/**
 * `CategoryTreeManager`: one act per state of the category tree manager's matrix, asserted by
 * localization key and arguments, plus the rename and delete carry into the library view state.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { categoryTreeView, deleteDestinations } from '../../src/systems/categoryTree.js';
import {
  followedDraft,
  followedLibraryState,
} from '../../src/ui/svelte/apps/manager/categories/categoryViewFollow.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const DIR = 'src/ui/svelte/apps/manager/categories';
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-category-tree-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/labelInName.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/utils/categoryIcons.js',
    'src/utils/recipeCategories.js',
    'src/utils/categoryNormalization.js',
    `${DIR}/categoryTreeManagerModel.js`,
    'src/ui/model/categoryTreeOptions.js',
    'src/systems/categoryTree.js',
    'src/ui/model/managerBrowserViewState.js',
    'src/ui/svelte/util/announceAfterFocus.js',
  ],
  compiledModules: [
    ...SELECT_COMPILED_MODULES,
    ...[
      'ArmedDangerButton',
      'Callout',
      'Caption',
      'Chip',
      'EmptyState',
      'FactRow',
      'Field',
      'IconButton',
      'IconPicker',
      'InspectorCard',
      'Kicker',
      'Medallion',
      'SearchField',
      'SelectionCheckbox',
      'TreeTable',
    ].map((name) => `src/ui/svelte/components/${name}.svelte`),
    `${DIR}/CategoryTreeInspector.svelte`,
    `${DIR}/NewCategoryForm.svelte`,
    `${DIR}/CategoryTreeManager.svelte`,
  ],
  componentPath: `${DIR}/CategoryTreeManager.svelte`,
});

const T = 'FABRICATE.Admin.Manager.Category.Tree';
const VOCABULARY = ['Alchemy', 'Forging', 'Weaponsmithing', 'Armoursmithing', 'Sundries', 'Rope'];
const TREE = {
  parents: { weaponsmithing: 'forging', armoursmithing: 'forging', rope: 'sundries' },
  disabled: ['sundries'],
  order: {},
};
const viewOf = (vocabulary = VOCABULARY, tree = TREE) => categoryTreeView(vocabulary, tree);
const WORDS = {
  title: 'Recipe categories',
  subline: '',
  search: 'Search recipe categories',
  aside: 'Selected recipe category',
  newLabel: 'New recipe category',
  column: 'Recipes',
  cellLabel: { one: '{count} recipe', other: '{count} recipes' },
  general: 'General',
};
const TAKEN = new Set(VOCABULARY.map((name) => name.toLowerCase()));

/** Tree actions recording `[method, ...args]`; `answers[method]` overrides a write's result. */
function recordingActions(answers = {}) {
  const calls = [];
  const write =
    (method) =>
    async (...args) => {
      calls.push([method, ...args]);
      return answers[method] ?? { ok: true };
    };
  const actions = Object.fromEntries(
    ['add', 'rename', 'place', 'setEnabled', 'setIcon', 'remove'].map((m) => [m, write(m)])
  );
  actions.refusalFor = (action, key, name) => {
    if (!String(name).trim()) return 'category-name-empty';
    return TAKEN.has(String(name).trim().toLowerCase()) ? 'category-name-taken' : '';
  };
  actions.impactOf = () => answers.impact ?? { moving: 0, keepWorld: 0 };
  actions.destinationsOf = (key) => deleteDestinations({ vocabulary: VOCABULARY, tree: TREE }, key);
  return { calls, actions };
}

const said = (key, data) =>
  rendered(`${T}.Said.Line`, { vocabulary: WORDS.title, line: rendered(key, data) });
const settle = () => new Promise((done) => setTimeout(done, 200));
const writes = (calls) => calls.filter(([method]) => method !== 'refusalFor');
const rowOf = (root, key) =>
  [...root.querySelectorAll('[data-tree-table-row]')].find(
    (row) => row.dataset.treeTableRow === key
  );
const press = (element) => {
  element.click();
  flushSync();
};
const type = (input, value, event = 'input') => {
  input.value = value;
  input.dispatchEvent(new Event(event, { bubbles: true }));
  flushSync();
};
const key = (element, name, init = {}) => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, ...init }));
  flushSync();
};
/** Choose `value` on a searchable `Select`, whose search box rather than its trigger drives the list. */
function choose(root, trigger, value) {
  press(root.querySelector(trigger));
  press(root.querySelector(`.fabricate-select-popover [data-popover-option="${value}"]`));
}
const nameInput = (root) => root.querySelector(':scope [data-category-name] input');
const status = (root) => root.querySelector('[data-category-tree-status]').textContent;

async function mount(props = {}) {
  const { calls, actions } = recordingActions(props.answers);
  const browserState = props.browserState && {
    query: '',
    selectedKey: '',
    collapsed: [],
    ...props.browserState,
  };
  const root = await harness.mount({
    vocabularyKind: 'recipe',
    view: viewOf(),
    counts: new Map([['forging', 2]]),
    words: WORDS,
    actions,
    ...(browserState && { browserState }),
    ...props.overrides,
  });
  return { root, calls, browserState };
}

describe('CategoryTreeManager (mounted)', () => {
  let restore;
  before(async () => {
    await harness.setup();
    restore = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restore?.();
    return harness.teardown();
  });
  afterEach(harness.remount);

  it('keeps General locked: its box, Space and a nest under it change nothing', async () => {
    const { root, calls } = await mount();
    const general = rowOf(root, 'general');
    press(general.querySelector(':scope [data-tree-table-control] input'));
    key(general, ' ');
    key(rowOf(root, 'alchemy'), 'ArrowRight', { altKey: true });
    assert.deepEqual(writes(calls), [], 'nothing was written');
    assert.ok(
      Boolean(root.querySelector('[data-category-explainer]')),
      'General explains its lock'
    );
    assert.ok(nameInput(root).readOnly, 'and its name is read-only');
    assert.ok(!root.querySelector('[data-category-delete], [data-category-new-child]'));
    assert.ok(root.querySelector(':scope [data-category-switch] input').disabled);
  });

  it('switches a parent off, says so, and marks a child of an off parent', async () => {
    const { root, calls } = await mount({ browserState: { selectedKey: 'rope' } });
    press(rowOf(root, 'forging').querySelector(':scope [data-tree-table-control] input'));
    assert.deepEqual(writes(calls), [['setEnabled', 'forging', false]]);
    await settle();
    assert.equal(status(root), said(`${T}.Said.Off`, { name: 'Forging' }));
    const off = rendered(`${T}.OffWith`, { parent: 'Sundries' });
    assert.ok(rowOf(root, 'rope').textContent.includes(off), 'the row says why it is not offered');
    const caption = root.querySelector('[data-category-switch]').textContent;
    assert.ok(caption.includes(rendered(`${T}.SwitchParentOff`, { parent: 'Sundries' })));
  });

  it('flattens a search with no grip, keeps the selection, and clears a miss back to the field', async () => {
    const { root } = await mount();
    press(rowOf(root, 'alchemy'));
    const search = root.querySelector(':scope [data-category-tree-search] input');
    type(search, 'smith');
    assert.ok(!root.querySelector('[data-tree-table-grip]'), 'a flat match list has no grip');
    const child = rendered(`${T}.ChildOf`, { parent: 'Forging' });
    assert.ok(rowOf(root, 'weaponsmithing').textContent.includes(child));
    assert.ok(Boolean(root.querySelector('[data-category-inspector="alchemy"]')));
    type(search, 'zzz');
    const clear = [...root.querySelectorAll('button')].find(
      (button) => button.textContent.trim() === rendered(`${T}.ClearSearch`)
    );
    press(clear);
    await settle();
    assert.equal(search.value, '');
    assert.ok(document.activeElement === search, 'the cleared search holds focus');
  });

  it('adds a child from New child of X, then selects it with its name focused', async () => {
    const answers = { add: { ok: true, key: 'bowyery' } };
    const { root, calls, browserState } = await mount({
      answers,
      browserState: { selectedKey: 'forging' },
    });
    press(root.querySelector('[data-category-new-child]'));
    assert.ok(root.querySelector('[data-category-tree-new]').disabled, 'New waits while open');
    const name = root.querySelector('[data-category-new-name]');
    assert.ok(document.activeElement === name, 'the name is focused');
    key(name, 'Enter');
    const error = root.querySelector('[data-category-new-error]').textContent;
    assert.ok(error.includes(rendered(`${T}.Refused.NameEmpty`)), 'an empty name says why');
    type(name, 'Bowyery');
    key(name, 'Enter');
    await settle();
    assert.deepEqual(writes(calls), [['add', { name: 'Bowyery', parentKey: 'forging', icon: '' }]]);
    await harness.setProps({
      view: viewOf([...VOCABULARY, 'Bowyery'], {
        ...TREE,
        parents: { ...TREE.parents, bowyery: 'forging' },
      }),
    });
    assert.equal(browserState.selectedKey, 'bowyery');
    assert.ok(document.activeElement === nameInput(root), 'the new name field holds focus once');
  });

  it('checks a rename as typed: refused stays, one rename is sent at a time, Escape then blur none', async () => {
    const answers = { rename: { ok: true, key: 'alembics' } };
    const { root, calls, browserState } = await mount({
      answers,
      browserState: { selectedKey: 'alchemy' },
    });
    type(nameInput(root), 'Forging');
    const region = root.querySelector('[data-category-rename-status]');
    assert.ok(region.textContent.includes(rendered(`${T}.Refused.NameTaken`, { name: 'Forging' })));
    key(nameInput(root), 'Enter');
    type(nameInput(root), 'Alembics');
    key(nameInput(root), 'Enter');
    type(nameInput(root), 'Stills', 'change');
    key(nameInput(root), 'Enter');
    await settle();
    assert.deepEqual(writes(calls), [['rename', 'alchemy', 'Alembics']]);
    assert.equal(browserState.selectedKey, 'alembics', 'the selection follows the new name');
    await harness.setProps({ view: viewOf(['Alembics', ...VOCABULARY.slice(1)]) });
    assert.ok(document.activeElement === nameInput(root), 'Enter keeps focus on the name');
    type(nameInput(root), 'Stills');
    key(nameInput(root), 'Escape');
    type(nameInput(root), nameInput(root).value, 'change');
    assert.equal(writes(calls).length, 1, 'Escape restored the name, so the blur sends nothing');
  });

  it('deletes an armed parent into a chosen destination and focuses the neighbour', async () => {
    const answers = { impact: { moving: 2, keepWorld: 0 } };
    const { root, calls, browserState } = await mount({
      answers,
      browserState: { selectedKey: 'forging' },
    });
    press(root.querySelector(':scope [data-category-delete] button'));
    const row = root.querySelector('[data-category-delete]').textContent;
    assert.ok(row.includes(rendered(`${T}.DeleteMoves`, { records: '2 recipes' })));
    assert.ok(
      row.includes(rendered(`${T}.DeleteChildren`, { names: 'Armoursmithing, Weaponsmithing' }))
    );
    choose(root, '[data-category-destination]', 'Alchemy');
    const confirm = [...root.querySelectorAll(':scope [data-category-delete] button')].find(
      (button) => button.textContent.trim() === rendered(`${T}.DeleteConfirm`)
    );
    press(confirm);
    await settle();
    assert.deepEqual(writes(calls), [['remove', 'forging', 'Alchemy']]);
    await harness.setProps({
      view: viewOf(
        VOCABULARY.filter((name) => name !== 'Forging'),
        { ...TREE, parents: { rope: 'sundries' } }
      ),
    });
    assert.equal(browserState.selectedKey, 'sundries', 'the next row of the level is selected');
    assert.ok(document.activeElement === rowOf(root, 'sundries'), 'and focused');
  });

  it('arms the delete of an unused category with no destination to choose', async () => {
    const { root } = await mount({ browserState: { selectedKey: 'alchemy' } });
    press(root.querySelector(':scope [data-category-delete] button'));
    assert.ok(!root.querySelector('[data-category-destination]'), 'nothing moves, so no Select');
    const row = root.querySelector('[data-category-delete]').textContent;
    assert.ok(row.includes(rendered(`${T}.DeleteUnused`)));
  });

  it('moves a component category under a parent from its parent choice', async () => {
    const { root, calls } = await mount({
      browserState: { selectedKey: 'alchemy' },
      overrides: { vocabularyKind: 'component' },
    });
    assert.ok(Boolean(root.querySelector('[data-category-tree="component"]')));
    choose(root, '[data-category-parent] .fabricate-select-trigger', 'forging');
    await settle();
    assert.deepEqual(writes(calls), [['place', 'alchemy', 'forging', 2]]);
    assert.equal(status(root), said(`${T}.Said.MovedInto`, { name: 'Alchemy', parent: 'Forging' }));
  });
});

describe('a category rename or delete carried into the library view state', () => {
  const library = { categoryFilter: 'Potions', collapsedCategories: new Set(['potions', 'Ore']) };
  for (const [change, filter, collapsed, draft] of [
    [{ from: ['Potions', 'potions'], to: 'Elixirs' }, 'Elixirs', ['Elixirs', 'Ore'], 'Elixirs'],
    [{ from: ['Potions'], to: null }, 'all', ['Ore'], ''],
    [{ from: ['Gems'], to: 'Jewels' }, 'Potions', ['potions', 'Ore'], 'potions'],
  ]) {
    it(`follows ${change.from[0]} to ${change.to ?? 'nothing'}`, () => {
      const next = followedLibraryState(library, change);
      assert.equal(next.categoryFilter, filter);
      assert.deepEqual([...next.collapsedCategories], collapsed);
      assert.equal(followedDraft({ category: 'potions', status: 'on' }, change).category, draft);
    });
  }
});
