/**
 * The ONE compiled manager tree the thirteen `manager-mounted.test.js` route modules mount
 * against, plus the helpers more than one of them needs.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { flushSync, tick } from 'svelte';

import { VIEW_LAB_CASES } from '../../scripts/lib/viewLabCases.js';
import { installFoundryUtilsEnv } from '../helpers/foundryEnv.js';
import { setupDOM, teardownDOM } from '../helpers/svelte-dom.js';
import {
  MANAGER_ROOT,
  assertCompiledSvelteClosure,
  compileManagerTree,
  importCompiledComponent,
} from '../helpers/manager/managerCompile.js';
import { identityLocalize, shippedString } from '../helpers/manager/managerLocalization.js';
import { parseUuidDouble } from '../helpers/manager/parseUuidDouble.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const identityFormat = (key) => key;

let tempRoot;
let preparing;
let localizerContext;

async function prepareManagerSuite() {
  setupDOM();
  globalThis.Text = document.createTextNode('').constructor;
  globalThis.Comment = document.createComment('').constructor;
  globalThis.game = {
    i18n: {
      localize: identityLocalize,
      format: identityFormat,
    },
  };
  // The shared installer leaves `game` alone. Without it the root's `newStepId` and the parser
  // `isEmbeddedItemUuid` is handed take their undefined-parser fallbacks silently, and the second
  // calls every uuid embedded.
  installFoundryUtilsEnv();
  globalThis.foundry.utils.parseUuid = parseUuidDouble;
  tempRoot = mkdtempSync(join(tmpdir(), 'fabricate-manager-'));
  const dependencyRoot = existsSync(resolve(repoRoot, 'node_modules'))
    ? resolve(repoRoot, 'node_modules')
    : resolve(repoRoot, '../../..', 'node_modules');
  symlinkSync(dependencyRoot, join(tempRoot, 'node_modules'), 'junction');
  const compiledSveltePaths = compileManagerTree(tempRoot);
  // BEFORE the first import, so an omission is a thrown error naming the file rather than a
  // hang reported as `# cancelled`.
  assertCompiledSvelteClosure(compiledSveltePaths);
  const load = (sourcePath) => importCompiledComponent(tempRoot, sourcePath);
  const util = (name) => import(pathToFileURL(join(tempRoot, `src/ui/svelte/util/${name}.js`)));
  const [{ APP_LOCALIZER }, { localize }] = await Promise.all([
    util('appLocalizer'),
    util('foundryLocalize'),
  ]);
  localizerContext = new Map([[APP_LOCALIZER, localize]]);
  return {
    Component: await load(MANAGER_ROOT),
    EnvironmentEditViewComponent: await load(
      'src/ui/svelte/apps/manager/EnvironmentEditView.svelte'
    ),
    // Mounted directly at both subjects: the prefix is the whole discriminator.
    GatheringModifierEditorComponent: await load(
      'src/ui/svelte/apps/manager/environment/GatheringModifierEditor.svelte'
    ),
    // Mounted directly to pin the search's forward across this boundary too.
    GatheringTaskInspectorComponent: await load(
      'src/ui/svelte/apps/manager/environment/GatheringTaskInspector.svelte'
    ),
    GatheringEventInspectorComponent: await load(
      'src/ui/svelte/apps/manager/environment/GatheringEventInspector.svelte'
    ),
    // Mounted directly for the browsed task's empty state.
    GatheringTaskBrowseInspectorComponent: await load(
      'src/ui/svelte/apps/manager/environment/GatheringTaskBrowseInspector.svelte'
    ),
    ChecksRightMenuComponent: await load(
      'src/ui/svelte/apps/manager/checks/ChecksRightMenu.svelte'
    ),
    CraftingCheckEditorComponent: await load(
      'src/ui/svelte/apps/manager/checks/CraftingCheckEditor.svelte'
    ),
    SimpleCraftingCheckEditorComponent: await load(
      'src/ui/svelte/apps/manager/checks/SimpleCraftingCheckEditor.svelte'
    ),
    ProgressiveCraftingCheckEditorComponent: await load(
      'src/ui/svelte/apps/manager/checks/ProgressiveCraftingCheckEditor.svelte'
    ),
    RecipeOverviewTabComponent: await load(
      'src/ui/svelte/apps/manager/recipe/RecipeOverviewTab.svelte'
    ),
    SystemEditViewComponent: await load('src/ui/svelte/apps/manager/SystemEditView.svelte'),
    CraftingSettingsViewComponent: await load(
      'src/ui/svelte/apps/manager/CraftingSettingsView.svelte'
    ),
    ToolsBrowserViewComponent: await load('src/ui/svelte/apps/manager/ToolsBrowserView.svelte'),
    ChecksViewComponent: await load('src/ui/svelte/apps/manager/checks/ChecksView.svelte'),
  };
}

/**
 * The compiled components, compiled on the first call and shared by every route module after it.
 *
 * @returns {Promise<object>} The components, under the names the route modules bind.
 */
export function managerComponents() {
  preparing ??= prepareManagerSuite();
  return preparing;
}

/** Any other component of the shared compiled tree, for a suite that mounts it directly. */
export async function managerComponent(sourcePath) {
  await managerComponents();
  return importCompiledComponent(tempRoot, sourcePath);
}

/** The module namespace of any compiled or copied module of the shared tree, for a suite that builds a model. */
export async function managerModule(sourcePath) {
  await managerComponents();
  const file = sourcePath.endsWith('.svelte.js') ? `${sourcePath}.js` : sourcePath;
  return import(pathToFileURL(join(tempRoot, file)));
}

/**
 * The `APP_LOCALIZER` mount context a production root carries, holding the tree's own `localize`,
 * which reads `game.i18n` at call time, so shared primitives follow the swapped localizer.
 */
export function managerLocalizer() {
  assert.ok(localizerContext, 'managerComponents() has not resolved');
  return localizerContext;
}

export { swapI18n, useKeyedLocalization } from '../helpers/manager/managerLocalization.js';

/** Drop the compiled tree and the DOM, once, after every route module's cases have run. */
export function disposeManagerSuite() {
  if (tempRoot) {
    rmSync(tempRoot, { recursive: true, force: true });
    tempRoot = undefined;
  }
  preparing = undefined;
  localizerContext = undefined;
  teardownDOM();
  delete globalThis.game;
  delete globalThis.foundry;
  delete globalThis.ui;
  delete globalThis.fromUuid;
}

/** Restore `localize`, `format` and `has`, then yield, once a route module has torn its mount down. */
export async function settleBetweenTests() {
  // Restore the identity localizer unconditionally. A test that swaps in the shipped
  // strings and then FAILS would otherwise leak its localizer into every later test,
  // turning one failure into a cascade that hides its own cause.
  const { i18n } = globalThis.game;
  i18n.localize = identityLocalize;
  i18n.format = identityFormat;
  delete i18n.has;
  // Yield to a NEW event-loop turn before the next test mounts. Happy DOM memoizes
  // `querySelector`/`querySelectorAll` results behind `WeakRef`s, and V8 keeps a WeakRef's
  // target strongly reachable for the remainder of the job that read it
  // (`weak_refs_keep_during_job`). Tests here run back-to-back inside one turn whenever they
  // never await anything real, so every unmounted manager DOM tree — and, through its
  // listeners, its whole Svelte component graph — stays pinned until some macrotask boundary
  // finally arrives. That is retention, not a leak: it is reclaimable, but not before the
  // suite has stacked up hundreds of trees. Without this line the file needs >2 GB of heap;
  // with it the whole suite runs green under `--max-old-space-size=768`.
  await new Promise((settled) => setImmediate(settled));
}

/**
 * Every rendered icon button carrying a native `title`, read before a case tears its mount down.
 * An icon button shows its name as `data-tooltip-text`, so a `title` would stack a second tooltip
 * under the pointer and still show nothing to the keyboard.
 *
 * @returns {string[]} Each offender as `aria-label: title`, empty when the sweep holds.
 */
export function titledIconButtons() {
  return [...document.querySelectorAll('.fabricate-icon-button[title]')].map(
    (button) => `${button.getAttribute('aria-label')}: ${button.getAttribute('title')}`
  );
}

/** Fail the case that rendered an icon button with a native `title`, after its teardown. */
export function assertNoTitledIconButton(titled) {
  assert.deepEqual(titled, [], 'an icon button shows its name as its tooltip, never a `title`');
}

/** One rendered hook, as a call rather than another query-and-assert pair. */
export function assertHook(container, hook, message) {
  assert.ok(Boolean(container.querySelector(hook)), message ?? `the route renders ${hook}`);
}

export function assertNoHook(container, hook, message) {
  assert.ok(!container.querySelector(hook), message ?? `the route must not render ${hook}`);
}

/**
 * The gathering drop row's component cell is the row's keyboard path, and both of its branches
 * must carry it: a new drop row is born empty, so an `is-empty` branch left a `<div>` makes every
 * new row keyboard-unselectable. The row is a `DataTable` `<tr>`: the cell is its row header, the
 * row takes no focus and no `aria-selected`, and the button states the selection as
 * `aria-current` rather than `aria-pressed`.
 *
 * @param {Element} row The `[data-gathering-task-drop-id]` element.
 * @param {{empty: boolean, label: string}} expected The branch and the button's accessible name.
 */
export function assertDropComponentCellKeyboardPath(row, expected) {
  const cell = row.querySelector('[data-gathering-task-drop-component-cell]');
  assert.ok(Boolean(cell), 'the drop row renders a component cell');
  assert.equal(
    cell.closest('th')?.getAttribute('scope'),
    'row',
    'which is the row header of the drop table'
  );
  const button = cell.querySelector('button');
  assert.ok(Boolean(button), 'and the cell`s control is a real <button>, not a focusable <div>');
  assert.equal(
    button.getAttribute('data-keyboard-focus'),
    'true',
    'which declares itself focused to Foundry, or the arrow keys also pan the canvas'
  );
  assert.equal(button.getAttribute('aria-label'), expected.label, 'named for its own branch');
  assert.ok(
    !button.hasAttribute('aria-pressed'),
    'and states no pressed state: the selected row is the current one, not a pressed toggle'
  );
  assert.equal(
    button.getAttribute('aria-current'),
    row.classList.contains('is-selected') ? 'true' : null,
    'the button is current exactly while its row is the selected one'
  );
  assert.ok(
    button.classList.contains(
      expected.empty ? 'manager-drop-empty-component' : 'manager-drop-component-button'
    ),
    `the ${expected.empty ? 'empty' : 'filled'} branch renders its own variant class`
  );
  assert.equal(button.classList.contains('is-empty'), expected.empty, 'and marks the empty branch');
  assert.equal(row.tagName, 'TR', 'the drop row is a table row');
  assert.ok(
    !row.hasAttribute('aria-selected') && !row.hasAttribute('tabindex'),
    'the row takes no focus and no aria-selected; its is-selected class is the visual carrier'
  );
}

/**
 * Needs `useShippedLocalization()`: the harness otherwise localizes a key to itself. This proves
 * the shipped copy reaches the DOM, not the key that fetched it — `text(key, fallback)` renders
 * the same copy under a renamed key, so the key is claimed by a `spellsExactly` contract row.
 */
export function assertShippedString(container, key, message) {
  const expected = shippedString(key);
  assert.notEqual(expected, key, `lang/en.json defines no ${key}`);
  assert.ok(
    container.textContent.includes(expected),
    message ?? `the route renders the shipped copy for ${key}`
  );
}

// The selectors are READ FROM THE REGISTRY rather than restated.
export const labCaseSelector = (id) => {
  const viewCase = VIEW_LAB_CASES.find((entry) => entry.id === id);
  assert.ok(Boolean(viewCase), `no View Lab case "${id}" — was it renamed?`);
  assert.equal(typeof viewCase.expectSelector, 'string', `case "${id}" asserts no selector`);
  return viewCase.expectSelector;
};

export async function settle() {
  await Promise.resolve();
  await Promise.resolve();
  await tick();
  flushSync();
}

// Drain the route-exit cascade. It is a chain of promise-returning guards and the Save
// branch adds several more `await`s inside the store call, so a fixed handful of
// `Promise.resolve()`s is not enough for every branch — and a too-short drain would make
// "the GM stayed put" pass for a route exit that simply had not finished yet. The
// navigate-away positive control in `manager-checks-mounted.js` is what proves this drain
// is long enough.
export async function settleRouteExit() {
  for (let i = 0; i < 24; i += 1) await Promise.resolve();
  await tick();
  flushSync();
  await tick();
  flushSync();
}

// Projected recipe-item fixtures. The router forwards
// `selectedSystem.recipeItemDefinitions` straight to BooksScrollsView, so these
// carry the enriched projection fields the surface reads (resolvedName,
// derivedType, recipes[], caps).
export const booksScrollsFixtures = [
  {
    id: 'ri1',
    name: 'Alchemist Cook Book',
    resolvedName: 'Alchemist Cook Book',
    resolvedImg: 'icons/sundries/books/book-worn-brown.webp',
    derivedType: 'Book',
    originItemUuid: 'Compendium.fabricate.items.cook-book',
    enabled: true,
    description: 'A well-thumbed book of potion recipes.',
    recipes: [{ id: 'r1', name: 'Healing Draught', category: 'potions' }],
    learnedByCount: 2,
    linkMissing: false,
    caps: { learn: { limitLearning: true, learningMode: 'once' } },
  },
  {
    id: 'ri2',
    name: 'Scroll of Elixirs',
    resolvedName: 'Scroll of Elixirs',
    resolvedImg: 'icons/sundries/scrolls/scroll-bound-brown.webp',
    derivedType: 'Scroll',
    originItemUuid: '',
    enabled: true,
    description: '',
    recipes: [],
    learnedByCount: 0,
    linkMissing: false,
    caps: { learn: { limitLearning: false } },
  },
];

/**
 * Order string lists deterministically. The default `sort()` coerces to string and compares
 * UTF-16 units, which is what these id and key lists want, but leaving it implicit reads as an
 * oversight and trips the bug rule that cannot tell a string array from a numeric one. Each call
 * site compares the result against an expected array, so a real ordering change fails its own test.
 */
export function compareStrings(a, b) {
  return a.localeCompare(b);
}
