/** The GM libraries, pickers and import matching read a category tree view, and the flat list as today. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { categoryTreeView, emptyCategoryTree } from '../../src/systems/categoryTree.js';
import { buildComponentBrowserModel } from '../../src/ui/model/componentBrowserModel.js';
import { matchFolderNameToVocabulary } from '../../src/ui/model/matchFolderVocabulary.js';
import { buildRecipeBrowserModel } from '../../src/ui/model/recipeBrowserModel.js';
import {
  bulkCategoryItems,
  categoryInFilter,
  categoryPickerList,
  componentCategoryFilterList,
  recipeCategoryFilterList,
} from '../../src/ui/svelte/apps/manager/categoryViewOptions.js';
import { buildComponentCategoryOptions } from '../../src/ui/svelte/apps/manager/component/componentEditSelectOptions.js';

const VOCABULARY = ['Weaponsmithing', 'Armoursmithing', 'Forging', 'Sundries', 'Rope'];
const TREE = {
  parents: { weaponsmithing: 'forging', armoursmithing: 'forging', rope: 'sundries' },
  disabled: ['sundries'],
  order: { forging: 0, sundries: 1 },
};
const VIEW = categoryTreeView(VOCABULARY, TREE);
const FLAT = categoryTreeView(VOCABULARY, emptyCategoryTree());
const text = (_key, fallback) => fallback;
const rowsOf = (categories) =>
  categories.map((category, index) => ({ id: `r${index}`, name: `Row ${index}`, category }));
// `Ghost` is filed but not listed, as a category inherited from the world can be.
const CATEGORIES = [
  'Forging',
  'weaponsmithing',
  'Rope',
  'general',
  'Ghost',
  'Sundries',
  'Armoursmithing',
];
const groupOrder = (model) => model.groups.map((group) => group.category);
const BUILDERS = [
  ['recipes', buildRecipeBrowserModel, false],
  ['components', buildComponentBrowserModel, true],
];

describe('GM libraries over a category tree view', () => {
  for (const [label, build, generalLast] of BUILDERS) {
    const options = { groupByCategory: true, pageSize: 50 };
    const rows = rowsOf(CATEGORIES);

    it(`${label}: an unauthored tree groups in the order of today's flat list`, () => {
      const flat = build(rows, options);
      const treed = build(rows, { ...options, categoryView: FLAT });
      assert.deepEqual(groupOrder(treed), groupOrder(flat));
      assert.equal(groupOrder(flat).at(-1) === 'general', generalLast);
    });

    it(`${label}: an unauthored tree lists the filter in the order of today's flat list`, () => {
      const list = generalLast ? componentCategoryFilterList : recipeCategoryFilterList;
      const counts = CATEGORIES.map((name) => ({ name, count: 1 }));
      const names = CATEGORIES.toSorted((a, b) => a.localeCompare(b));
      const today = generalLast
        ? [...names.filter((name) => name !== 'general'), 'general']
        : names;
      const values = list(FLAT, counts, text).map(({ value }) => value.toLowerCase());
      assert.deepEqual(values, ['all', ...today.map((name) => name.toLowerCase())]);
    });

    it(`${label}: a parent filter shows the children's rows, matched by folded name`, () => {
      const scoped = build(rows, { ...options, category: 'forging', categoryView: VIEW });
      assert.deepEqual(
        scoped.filtered.map((row) => row.category).toSorted((a, b) => a.localeCompare(b)),
        ['Armoursmithing', 'Forging', 'weaponsmithing']
      );
      const child = build(rows, { ...options, category: 'Weaponsmithing', categoryView: VIEW });
      assert.equal(child.filtered.length, 1);
    });

    it(`${label}: a filter naming a removed category scopes to that name alone`, () => {
      const stale = rowsOf(['Gone', 'Forging']);
      const model = build(stale, { ...options, category: 'gone', categoryView: VIEW });
      assert.deepEqual(
        model.filtered.map((row) => row.category),
        ['Gone']
      );
    });

    it(`${label}: groups follow tree order, each parent before its children`, () => {
      const order = groupOrder(build(rows, { ...options, categoryView: VIEW }));
      const at = (name) => order.findIndex((category) => category.toLowerCase() === name);
      assert.ok(at('forging') < at('weaponsmithing') && at('weaponsmithing') < at('sundries'));
      assert.ok(at('armoursmithing') < at('sundries') && at('sundries') < at('rope'));
    });
  }
});

describe('category lists over a tree view', () => {
  it('a filter by a parent admits its children, and the flat list matches exactly', () => {
    assert.equal(categoryInFilter(VIEW, 'forging', 'Weaponsmithing'), true);
    assert.equal(categoryInFilter(VIEW, 'weaponsmithing', 'Forging'), false);
    assert.equal(categoryInFilter(null, 'forging', 'Weaponsmithing'), false);
    assert.equal(categoryInFilter(null, 'Forging', 'Forging'), true);
  });

  it('the filter options nest and count a parent with its children', () => {
    const counts = [
      { name: 'Forging', count: 1 },
      { name: 'Weaponsmithing', count: 2 },
    ];
    const options = recipeCategoryFilterList(VIEW, counts, text);
    const forging = options.find((option) => option.value === 'Forging');
    assert.match(forging.label, /\(3\)$/);
    assert.equal(options.find((option) => option.value === 'Weaponsmithing').level, 1);
    assert.equal(componentCategoryFilterList(VIEW, counts, text).at(-1).value, 'general');
    assert.deepEqual(
      recipeCategoryFilterList(null, counts, text).map((option) => option.value),
      ['all', 'Forging', 'Weaponsmithing']
    );
  });

  it('a picker keeps a present off category shown and marked, and offers no off parent', () => {
    const offered = categoryPickerList(VIEW, 'Rope', [], text);
    assert.equal(offered.find((option) => option.value === 'Rope').hint !== undefined, true);
    assert.equal(
      categoryPickerList(VIEW, '', [], text).some((option) => option.value === 'Sundries'),
      false
    );
    assert.deepEqual(
      categoryPickerList(null, '', ['Alpha'], text).map((option) => option.value),
      ['general', 'Alpha']
    );
  });

  it('the bulk rows follow the tree with levels, and the flat list sorts by label', () => {
    const items = bulkCategoryItems(VIEW, '', [], text);
    assert.deepEqual(
      items.map((item) => item.level),
      [0, 0, 1, 1]
    );
    const flat = bulkCategoryItems(null, '', [{ name: 'b' }, { name: 'a' }], text);
    assert.deepEqual(
      flat.map((item) => item.id),
      ['a', 'b']
    );
  });

  it('the inherit offer says so when its world category is switched off here', () => {
    const inherit = (worldCategory) => ({ value: '__inherit', label: 'Inherit', worldCategory });
    const hinted = (world) =>
      buildComponentCategoryOptions(inherit(world), VIEW, 'general', [], text)[0].hint;
    assert.ok(hinted('Sundries'));
    assert.equal(hinted('Forging'), undefined);
    assert.equal(
      buildComponentCategoryOptions(null, VIEW, 'general', [], text)[0].value,
      'general'
    );
  });

  it('import matching pre-fills only an assignable category', () => {
    const match = (folderName) =>
      matchFolderNameToVocabulary(folderName, {
        componentCategories: VOCABULARY,
        categoryView: VIEW,
      }).category;
    assert.equal(match('weaponsmithing'), 'Weaponsmithing');
    assert.equal(match('sundries'), null);
    assert.equal(match('rope'), null);
    assert.equal(
      matchFolderNameToVocabulary('sundries', { componentCategories: VOCABULARY }).category,
      'Sundries'
    );
  });
});
