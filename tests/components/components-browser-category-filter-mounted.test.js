/** The GM component library filtered by a parent category. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { categoryTreeView } from '../../src/systems/categoryTree.js';
import { createComponentsBrowserViewHarness } from '../helpers/componentScopeMountModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';

const { harness } = createComponentsBrowserViewHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-components-category-filter-',
});

const card = (id, category) => ({
  id,
  name: id,
  category,
  img: 'icons/svg/item-bag.svg',
  essences: [],
  salvageSummary: { resultGroupCount: 0 },
});

describe('ComponentsBrowserView category filter', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('filters by a parent category and lists the rows of its child categories', async () => {
    const vocabulary = ['Metal', 'Ore', 'Herb'];
    const root = await harness.mount({
      itemCards: [card('parent', 'Metal'), card('child', 'Ore'), card('other', 'Herb')],
      categoryVocabulary: vocabulary,
      componentCategoryView: categoryTreeView(vocabulary, { parents: { ore: 'metal' } }),
    });
    chooseSelectOption(root, '[data-component-category-filter]', 'Metal');
    const rows = [...root.querySelectorAll('.manager-component-row')];
    const shown = new Set(rows.map((row) => row.dataset.componentId));
    assert.deepEqual(shown, new Set(['parent', 'child']));
  });
});
