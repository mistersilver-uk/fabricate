/**
 * The real `CategoryTreeManager` over a recipe tree, its writes recorded as `globalThis.__calls`.
 * The page's `?width=` sets the column it sits in, as the manager window's content column does.
 */
import { mount } from 'svelte';

import en from '../../../lang/en.json';
import { categoryTreeView, deleteDestinations } from '../../../src/systems/categoryTree.js';
import CategoryTreeManager from '../../../src/ui/svelte/apps/manager/categories/CategoryTreeManager.svelte';
import { categoryTreeWords } from '../../../src/ui/svelte/apps/manager/categories/categoryTreeManagerModel.js';
import { localizeOr } from '../../../src/ui/svelte/util/localizeOr.js';
import { installFixtureI18n } from '../select-fixture-shared.js';

installFixtureI18n(en);

const width = new URLSearchParams(globalThis.location.search).get('width') ?? '1100';
const frame = document.createElement('div');
frame.className = 'fabricate fabricate-manager fabricate-app';
frame.dataset.fabricateTheme = 'fabricate';
const column = document.createElement('div');
column.dataset.column = '';
column.style.width = `${width}px`;
frame.append(column);
document.body.append(frame);

const calls = [];
const record =
  (method) =>
  async (...args) => {
    calls.push([method, ...args]);
    return { ok: true };
  };
const actions = Object.fromEntries(
  ['add', 'rename', 'place', 'setEnabled', 'setIcon', 'remove'].map((name) => [name, record(name)])
);
actions.refusalFor = () => '';

const vocabulary = ['Forging', 'Weaponsmithing', 'Armoursmithing', 'Refining', 'Sundries', 'Rope'];
const tree = {
  parents: { weaponsmithing: 'forging', armoursmithing: 'forging', rope: 'sundries' },
  disabled: [],
  order: {},
};

actions.impactOf = () => ({ moving: 3, keepWorld: 0 });
actions.destinationsOf = (key) => deleteDestinations({ vocabulary, tree }, key);

mount(CategoryTreeManager, {
  target: column,
  props: {
    vocabularyKind: 'recipe',
    view: categoryTreeView(vocabulary, tree),
    counts: new Map([['refining', 3]]),
    actions,
    words: categoryTreeWords('recipe', (key) => localizeOr(key)),
  },
});

// ratchet-exempt(lint): the page's record of every write, which the rendered suite reads
globalThis.__calls = calls;
// ratchet-exempt(lint): the page's ready mark, which the rendered suite waits for
globalThis.__categoryTreeReady = true;
