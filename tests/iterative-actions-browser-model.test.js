/** The Actions browser's filter model: categories, toggles, the match rule and the counts. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ACTIONS_RESET_AXES,
  NO_CATEGORY,
  actionCategoryOptions,
  actionFilterToggles,
  actionFiltersActive,
  actionMatches,
  resolvedCategory,
} from '../src/ui/svelte/apps/manager/iterative/actionsBrowserModel.js';

const text = (_key, fallback) => fallback;
const action = (id, extra = {}) => ({ id, label: id, check: 'none', categories: [], ...extra });
const ACTIONS = [
  action('forge', { categories: ['Smithing'], check: 'roll', description: 'Hammer the blade' }),
  action('quench', { categories: [' smithing '] }),
  action('polish', { categories: ['  ', ''] }),
  action('whittle'),
  action('brew', { categories: ['Alchemy'] }),
];
const FILTERS = {
  needle: '',
  rollsCheck: false,
  noCheck: false,
  hasIssues: false,
  category: '',
  issues: new Map(),
};
const matching = (extra, actions = ACTIONS) =>
  actions.filter((held) => actionMatches(held, { ...FILTERS, ...extra })).map((held) => held.id);

test('categories fold with sameCategory, so Smithing and " smithing " are one', () => {
  const options = actionCategoryOptions(ACTIONS, text);
  assert.deepEqual(
    options.map((option) => [option.value, option.hint]),
    [
      ['', '5'],
      ['Alchemy', '1'],
      ['Smithing', '2'],
      [NO_CATEGORY, '2'],
    ]
  );
  assert.deepEqual(matching({ category: 'Smithing' }), ['forge', 'quench']);
  assert.deepEqual(matching({ category: 'smithing' }), ['forge', 'quench']);
});

test('No category means no non-blank category, so a blank-only list counts as uncategorised', () => {
  assert.deepEqual(matching({ category: NO_CATEGORY }), ['polish', 'whittle']);
  const blankOnly = [action('a', { categories: ['  '] }), action('b', { categories: [''] })];
  const options = actionCategoryOptions(blankOnly, text);
  assert.deepEqual(
    options.map((option) => option.value),
    ['', NO_CATEGORY]
  );
  assert.equal(options[1].hint, '2');
  assert.deepEqual(matching({ category: NO_CATEGORY }, blankOnly), ['a', 'b']);
});

test('a stale category resolves to All, and No category with none uncategorised does too', () => {
  assert.equal(resolvedCategory(ACTIONS, 'Gone'), '');
  assert.equal(resolvedCategory(ACTIONS, ' SMITHING'), 'Smithing');
  assert.equal(resolvedCategory(ACTIONS, NO_CATEGORY), NO_CATEGORY);
  const categorised = [action('a', { categories: ['X'] })];
  assert.equal(resolvedCategory(categorised, NO_CATEGORY), '');
  assert.equal(resolvedCategory([], NO_CATEGORY), '');
  assert.equal(resolvedCategory(categorised, ''), '');
});

test('with no actions the options are just All with a zero count', () => {
  assert.deepEqual(actionCategoryOptions([], text), [
    { value: '', label: 'All categories', hint: '0' },
  ]);
});

test('each toggle narrows the list as its label says', () => {
  const issues = new Map([
    ['whittle', 2],
    ['brew', 0],
  ]);
  assert.deepEqual(matching({ rollsCheck: true }), ['forge']);
  assert.deepEqual(matching({ noCheck: true }), ['quench', 'polish', 'whittle', 'brew']);
  assert.deepEqual(matching({ hasIssues: true, issues }), ['whittle']);
  assert.deepEqual(matching({ needle: 'hammer' }), ['forge'], 'the description is searched');
  assert.deepEqual(matching({ needle: 'quench' }), ['quench']);
  assert.deepEqual(matching({ rollsCheck: true, noCheck: true }), []);
});

test('every toggle key is a reset axis, and the axes reset to their defaults', () => {
  for (const { key } of actionFilterToggles(text)) {
    assert.ok(Object.hasOwn(ACTIONS_RESET_AXES, key), key);
    assert.equal(ACTIONS_RESET_AXES[key], false);
  }
  assert.deepEqual(
    actionFilterToggles(text).map((toggle) => toggle.key),
    ['rollsCheck', 'noCheck', 'hasIssues']
  );
  assert.equal(ACTIONS_RESET_AXES.pageIndex, 0);
  assert.ok(Object.isFrozen(ACTIONS_RESET_AXES));
});

test('actionFiltersActive flips for each non-default axis, and never for the page', () => {
  const idle = { needle: '', rollsCheck: false, noCheck: false, hasIssues: false, category: '' };
  assert.equal(actionFiltersActive(idle), false);
  for (const [axis, value] of Object.entries({
    needle: 'x',
    rollsCheck: true,
    noCheck: true,
    hasIssues: true,
    category: NO_CATEGORY,
  })) {
    assert.equal(actionFiltersActive({ ...idle, [axis]: value }), true, axis);
  }
  assert.equal(actionFiltersActive({ ...idle, pageIndex: 3 }), false);
});
