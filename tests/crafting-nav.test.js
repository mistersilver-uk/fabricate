/**
 * Tests for the Crafting sub-tab navigation model
 * (src/ui/svelte/apps/manager/crafting/craftingNav.js): the conditional sub-tab set derived from
 * `visibilityMode`, the active-view → sub-tab mapping, the crafting-route membership test, and the
 * availability/redirect pair the manager router reconciles the active view with (issue 1151).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  CRAFTING_CONDITIONAL_VIEWS,
  CRAFTING_VIEWS,
  buildCraftingNavItems,
  activeCraftingTab,
  isCraftingRoute,
  isCraftingViewAvailable,
  isIterativeView,
  resolveCraftingRedirect,
} from '../src/ui/svelte/apps/manager/crafting/craftingNav.js';
import { craftingEffect } from '../src/ui/svelte/apps/manager/crafting/craftingVisibility.js';
import { sessionsCount } from '../src/ui/svelte/apps/manager/iterative/sessionsRailCount.js';

const repoRoot = resolve(import.meta.dirname, '..');

const ids = (items) => items.map((item) => item.id);

test('CRAFTING_VIEWS lists every crafting-group view', () => {
  assert.deepEqual(CRAFTING_VIEWS, [
    'recipes',
    'recipe-edit',
    'access',
    'books-scrolls',
    'recipe-item-edit',
    'knowledge',
    'crafting-settings',
    'iterative-counters',
    'iterative-actions',
    'iterative-action-edit',
    'iterative-sessions',
    'iterative-validation',
  ]);
});

test('global mode shows only Recipes and Settings', () => {
  const items = buildCraftingNavItems({
    visibilityMode: 'global',
    recipeCount: 3,
    recipeItemCount: 5,
  });
  assert.deepEqual(ids(items), ['recipes', 'settings']);
});

test('restricted mode inserts Access after Recipes, no Books & Scrolls', () => {
  const items = buildCraftingNavItems({
    visibilityMode: 'restricted',
    recipeCount: 3,
    recipeItemCount: 5,
  });
  assert.deepEqual(ids(items), ['recipes', 'access', 'settings']);
});

test('item mode shows Books & Scrolls but not Access', () => {
  const items = buildCraftingNavItems({
    visibilityMode: 'item',
    recipeCount: 3,
    recipeItemCount: 5,
  });
  assert.deepEqual(ids(items), ['recipes', 'books-scrolls', 'knowledge', 'settings']);
});

test('knowledge mode shows Books & Scrolls but not Access', () => {
  const items = buildCraftingNavItems({
    visibilityMode: 'knowledge',
    recipeCount: 3,
    recipeItemCount: 5,
  });
  assert.deepEqual(ids(items), ['recipes', 'books-scrolls', 'knowledge', 'settings']);
});

test('an unknown/absent visibility mode falls back to knowledge (Books & Scrolls shown)', () => {
  assert.deepEqual(ids(buildCraftingNavItems({ visibilityMode: 'nope' })), [
    'recipes',
    'books-scrolls',
    'knowledge',
    'settings',
  ]);
  assert.deepEqual(ids(buildCraftingNavItems()), [
    'recipes',
    'books-scrolls',
    'knowledge',
    'settings',
  ]);
});

// The Knowledge surface (issue 785) is gated on `effect.showBooksScrolls || resolutionMode ===
// 'alchemy'`, which is strictly WIDER than the Books & Scrolls gate.
const CRAFTING_MODE_CASES = [
  {
    visibilityMode: 'global',
    resolutionMode: 'simple',
    expected: ['recipes', 'settings'],
    redirect: 'recipes',
  },
  {
    visibilityMode: 'global',
    resolutionMode: 'alchemy',
    expected: ['recipes', 'knowledge', 'settings'],
    // The settled edge case: a `global` alchemy system DOES offer a mode-conditional entry, so
    // sending the GM to Recipes would assert it offers none.
    redirect: 'knowledge',
  },
  {
    visibilityMode: 'restricted',
    resolutionMode: 'simple',
    expected: ['recipes', 'access', 'settings'],
    redirect: 'access',
  },
  {
    visibilityMode: 'restricted',
    resolutionMode: 'alchemy',
    expected: ['recipes', 'access', 'knowledge', 'settings'],
    redirect: 'access',
  },
  {
    visibilityMode: 'item',
    resolutionMode: 'simple',
    expected: ['recipes', 'books-scrolls', 'knowledge', 'settings'],
    redirect: 'books-scrolls',
  },
  {
    visibilityMode: 'item',
    resolutionMode: 'alchemy',
    expected: ['recipes', 'books-scrolls', 'knowledge', 'settings'],
    redirect: 'books-scrolls',
  },
  {
    visibilityMode: 'knowledge',
    resolutionMode: 'simple',
    expected: ['recipes', 'books-scrolls', 'knowledge', 'settings'],
    redirect: 'books-scrolls',
  },
  {
    visibilityMode: 'knowledge',
    resolutionMode: 'alchemy',
    expected: ['recipes', 'books-scrolls', 'knowledge', 'settings'],
    redirect: 'books-scrolls',
  },
];

const argsFor = ({ visibilityMode, resolutionMode }) => ({ visibilityMode, resolutionMode });

for (const { visibilityMode, resolutionMode, expected } of CRAFTING_MODE_CASES) {
  test(`the ${visibilityMode} + ${resolutionMode} cell resolves the Knowledge gate`, () => {
    const items = buildCraftingNavItems({ visibilityMode, resolutionMode, recipeCount: 2 });
    assert.deepEqual(ids(items), expected);
  });
}

for (const cell of CRAFTING_MODE_CASES) {
  test(`the ${cell.visibilityMode} + ${cell.resolutionMode} cell redirects to ${cell.redirect}`, () => {
    const args = argsFor(cell);
    assert.equal(resolveCraftingRedirect(args), cell.redirect);
    // The target is DERIVED from the builder rather than read out of a hard-coded
    // table: whatever it returns must be the view of an item the same arguments
    // actually emit, so the rail and the router cannot disagree.
    assert.ok(
      buildCraftingNavItems(args).some((item) => item.view === cell.redirect),
      `${cell.redirect} must be a view the rail renders for this cell`
    );
  });
}

test('resolveCraftingRedirect pins the unknown/absent-mode fallback', () => {
  // `craftingEffect` already resolves unknown or absent input to `knowledge`, and
  // the redirect inherits that rather than restating it.
  assert.equal(resolveCraftingRedirect(), 'books-scrolls');
  assert.equal(resolveCraftingRedirect({ visibilityMode: 'nope' }), 'books-scrolls');
});

for (const cell of CRAFTING_MODE_CASES) {
  test(`availability in the ${cell.visibilityMode} + ${cell.resolutionMode} cell`, () => {
    const args = argsFor(cell);
    const effect = craftingEffect(cell.visibilityMode);
    // The always-present routes. `recipe-edit` is the one the issue's own proposed
    // clause (`items.some((item) => item.view === view)`) would have ejected the GM
    // from, because no nav item carries that view under ANY mode.
    for (const view of ['recipes', 'recipe-edit', 'crafting-settings']) {
      assert.equal(isCraftingViewAvailable(view, args), true, `${view} is never redirected`);
    }
    assert.equal(isCraftingViewAvailable('access', args), cell.visibilityMode === 'restricted');
    assert.equal(isCraftingViewAvailable('books-scrolls', args), effect.showBooksScrolls);
    assert.equal(
      isCraftingViewAvailable('knowledge', args),
      effect.showBooksScrolls || cell.resolutionMode === 'alchemy'
    );
    // The parent collapse: `recipe-item-edit` is owned by Books & Scrolls, so it is
    // caught exactly when that entry is unavailable and at no other time.
    assert.equal(
      isCraftingViewAvailable('recipe-item-edit', args),
      isCraftingViewAvailable('books-scrolls', args)
    );
    // A view outside the group has no owning entry, so it is never "available" —
    // the root's own `isCraftingView` guard makes that answer unreachable.
    assert.equal(isCraftingViewAvailable('components', args), false);
  });
}

test('the ordered conditional constant is exactly what the builder can mode-gate', () => {
  const emitted = new Set();
  for (const cell of CRAFTING_MODE_CASES) {
    for (const item of buildCraftingNavItems(argsFor(cell))) emitted.add(item.view);
  }
  emitted.delete('recipes');
  emitted.delete('crafting-settings');
  // Anti-drift: a fifth mode-gated entry added to the builder without being listed
  // in the constant fails here, which is what keeps the resolver a pure read of the
  // builder's output rather than a second copy of its gates.
  assert.deepEqual([...emitted].sort(), [...CRAFTING_CONDITIONAL_VIEWS].sort());
  // Rail order, which is also the redirect's precedence order.
  assert.deepEqual(CRAFTING_CONDITIONAL_VIEWS, ['access', 'books-scrolls', 'knowledge']);
});

test('the Knowledge entry carries no count badge and the brain icon', () => {
  const items = buildCraftingNavItems({
    visibilityMode: 'knowledge',
    recipeCount: 7,
    recipeItemCount: 3,
  });
  const knowledge = items.find((item) => item.id === 'knowledge');
  assert.equal(knowledge.view, 'knowledge');
  assert.equal(knowledge.icon, 'fas fa-brain');
  assert.equal(knowledge.labelKey, 'FABRICATE.Admin.Manager.Nav.Knowledge');
  assert.equal(knowledge.labelFallback, 'Knowledge');
  // A count property would change the Crafting parent badge, which sums
  // `item.count || 0` over its visible sub-tabs.
  assert.equal('count' in knowledge, false);
  assert.equal(
    items.reduce((sum, item) => sum + (item.count || 0), 0),
    10
  );
});

test('Recipes and Books & Scrolls carry counts; Access and Settings do not', () => {
  const items = buildCraftingNavItems({
    visibilityMode: 'knowledge',
    recipeCount: 12,
    recipeItemCount: 4,
  });
  const recipes = items.find((item) => item.id === 'recipes');
  const books = items.find((item) => item.id === 'books-scrolls');
  const settings = items.find((item) => item.id === 'settings');
  assert.equal(recipes.count, 12);
  assert.equal(books.count, 4);
  assert.equal('count' in settings, false);
});

test('Access has no count and defaults counts to 0 when omitted', () => {
  const items = buildCraftingNavItems({ visibilityMode: 'restricted' });
  const access = items.find((item) => item.id === 'access');
  const recipes = items.find((item) => item.id === 'recipes');
  assert.equal('count' in access, false);
  assert.equal(recipes.count, 0);
});

test('every nav item carries id, view, icon, labelKey and labelFallback', () => {
  const items = buildCraftingNavItems({
    visibilityMode: 'restricted',
    recipeCount: 1,
    recipeItemCount: 1,
  });
  for (const item of items) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.view, 'string');
    assert.match(item.icon, /^fas fa-/);
    assert.equal(typeof item.labelKey, 'string');
    assert.equal(typeof item.labelFallback, 'string');
  }
});

test('the icons match the design brief', () => {
  const items = buildCraftingNavItems({ visibilityMode: 'restricted' });
  const byId = Object.fromEntries(items.map((item) => [item.id, item.icon]));
  assert.equal(byId.recipes, 'fas fa-scroll');
  assert.equal(byId.access, 'fas fa-user-lock');
  assert.equal(byId.settings, 'fas fa-sliders');
  assert.equal(
    buildCraftingNavItems({ visibilityMode: 'item' }).find((i) => i.id === 'books-scrolls').icon,
    'fas fa-book'
  );
});

test('activeCraftingTab collapses editor views onto their parent tab', () => {
  assert.equal(activeCraftingTab('recipes'), 'recipes');
  assert.equal(activeCraftingTab('recipe-edit'), 'recipes');
  assert.equal(activeCraftingTab('access'), 'access');
  assert.equal(activeCraftingTab('books-scrolls'), 'books-scrolls');
  assert.equal(activeCraftingTab('recipe-item-edit'), 'books-scrolls');
  // Without this entry the sub-tab highlight never lights on the Knowledge route.
  assert.equal(activeCraftingTab('knowledge'), 'knowledge');
  assert.equal(activeCraftingTab('crafting-settings'), 'settings');
});

test('activeCraftingTab returns null for a view outside the group', () => {
  assert.equal(activeCraftingTab('components'), null);
  assert.equal(activeCraftingTab(undefined), null);
});

test('isCraftingRoute is true for every crafting view and false otherwise', () => {
  for (const view of CRAFTING_VIEWS) {
    assert.equal(isCraftingRoute(view), true, `${view} is a crafting route`);
  }
  for (const view of ['components', 'essences', 'system-edit', 'gathering', '', undefined]) {
    assert.equal(isCraftingRoute(view), false, `${view} is not a crafting route`);
  }
});

// Root-source pin, mirroring the one in `tests/checks-nav.test.js` (issue 1151).
test('the manager root reads one craftingNavArgs for both the rail and the router', () => {
  const rootSource = readFileSync(
    resolve(repoRoot, 'src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte'),
    'utf8'
  );

  assert.match(
    rootSource,
    /import \{[\s\S]*?resolveCraftingRedirect[\s\S]*?\} from '\.\/crafting\/craftingNav\.js'/
  );
  assert.match(
    rootSource,
    /import \{[\s\S]*?isCraftingViewAvailable[\s\S]*?\} from '\.\/crafting\/craftingNav\.js'/
  );
  assert.match(
    rootSource,
    /const craftingVisibilityMode = \$derived\(selectedSystem\?\.visibilityMode \|\| 'knowledge'\)/
  );
  assert.match(
    rootSource,
    /const craftingNavArgs = \$derived\(\{\s*visibilityMode: craftingVisibilityMode,\s*resolutionMode: craftingResolutionMode,/
  );
  assert.match(
    rootSource,
    /const craftingNavItems = \$derived\(buildCraftingNavItems\(craftingNavArgs\)\)/
  );
  assert.match(
    rootSource,
    /isCraftingView\(view\) && !isCraftingViewAvailable\(view, craftingNavArgs\)\s*\)?\s*return resolveCraftingRedirect\(craftingNavArgs\);/
  );
});

const ITERATIVE_ARGS = Object.freeze({
  visibilityMode: 'global',
  resolutionMode: 'iterative',
  recipeCount: 4,
  counterCount: 3,
  actionCount: 5,
  sessionsCount: 4,
});

test('an iterative system lists Counters, Actions and Sessions directly after Recipes', () => {
  assert.deepEqual(ids(buildCraftingNavItems(ITERATIVE_ARGS)), [
    'recipes',
    'counters',
    'actions',
    'sessions',
    'settings',
    'validation',
  ]);
  assert.deepEqual(ids(buildCraftingNavItems({ ...ITERATIVE_ARGS, visibilityMode: 'knowledge' })), [
    'recipes',
    'counters',
    'actions',
    'sessions',
    'books-scrolls',
    'knowledge',
    'settings',
    'validation',
  ]);
});

test('Validation ends the iterative submenu, badged with blocking issues alone', () => {
  const at = (validationBlockingCount) =>
    buildCraftingNavItems({ ...ITERATIVE_ARGS, validationBlockingCount }).at(-1);
  const validation = at(2);
  assert.deepEqual(
    [validation.id, validation.view, validation.icon, validation.labelKey],
    [
      'validation',
      'iterative-validation',
      'fas fa-list-check',
      'FABRICATE.Admin.Manager.Nav.Validation',
    ]
  );
  assert.equal(validation.issueCount, 2);
  assert.equal(validation.count, undefined, 'its badge is an issue marker, not a record count');
  assert.equal(validation.parentBadge, false);
  assert.equal(at(undefined).issueCount, 0, 'an unset blocking count reads 0');
});

test('Counters, Actions and Sessions carry their own counts and stay out of the parent badge', () => {
  const items = buildCraftingNavItems(ITERATIVE_ARGS);
  const [counters, actions] = ['counters', 'actions'].map((id) => items.find((i) => i.id === id));
  assert.deepEqual(
    [counters.view, counters.count, counters.icon],
    ['iterative-counters', 3, 'fas fa-gauge-simple-high']
  );
  assert.deepEqual(
    [actions.view, actions.count, actions.icon],
    ['iterative-actions', 5, 'fas fa-hand-back-fist']
  );
  assert.equal(counters.parentBadge, false);
  assert.equal(actions.parentBadge, false);
  const sessions = items.find((item) => item.id === 'sessions');
  assert.deepEqual(
    [sessions.view, sessions.count, sessions.icon, sessions.parentBadge],
    ['iterative-sessions', 4, 'fas fa-hourglass-half', false],
    'Sessions counts what sessionsCount sums'
  );
  // The root's `craftingNavCount` skips `parentBadge === false`, so only Recipes counts here.
  const parentBadge = items.reduce(
    (sum, item) => sum + (item.parentBadge === false ? 0 : item.count || 0),
    0
  );
  assert.equal(parentBadge, 4);
});

test('a library newer than this build draws Counters, Actions and Sessions with no count', () => {
  const items = buildCraftingNavItems({
    ...ITERATIVE_ARGS,
    counterCount: null,
    actionCount: null,
    sessionsCount: null,
  });
  for (const id of ['counters', 'actions', 'sessions']) {
    assert.equal(items.find((item) => item.id === id).count, undefined, id);
  }
  const unset = buildCraftingNavItems({ ...ITERATIVE_ARGS, counterCount: undefined });
  assert.equal(unset.find((item) => item.id === 'counters').count, 0, 'an unset count reads 0');
});

test('a system that is not iterative offers neither entry, with its redirect unchanged', () => {
  for (const resolutionMode of ['simple', 'alchemy', 'progressive', 'routedByCheck']) {
    const args = { ...ITERATIVE_ARGS, resolutionMode };
    assert.ok(
      ids(buildCraftingNavItems(args)).every(
        (id) => !['counters', 'actions', 'sessions', 'validation'].includes(id)
      )
    );
    for (const view of [
      'iterative-counters',
      'iterative-actions',
      'iterative-action-edit',
      'iterative-sessions',
      'iterative-validation',
    ]) {
      assert.equal(isCraftingViewAvailable(view, args), false, `${view} in ${resolutionMode}`);
    }
  }
  // The redirect precedence is the visibility trio and then Recipes, whatever the mode.
  assert.equal(resolveCraftingRedirect(ITERATIVE_ARGS), 'recipes');
  assert.equal(
    resolveCraftingRedirect({ ...ITERATIVE_ARGS, visibilityMode: 'restricted' }),
    'access'
  );
  assert.equal(
    resolveCraftingRedirect({ visibilityMode: 'item', resolutionMode: 'simple' }),
    'books-scrolls'
  );
});

test('every iterative route is a crafting route and the action editor highlights Actions', () => {
  for (const view of [
    'iterative-counters',
    'iterative-actions',
    'iterative-action-edit',
    'iterative-sessions',
    'iterative-validation',
  ]) {
    assert.equal(isCraftingRoute(view), true, view);
    assert.equal(isIterativeView(view), true, view);
    assert.equal(isCraftingViewAvailable(view, ITERATIVE_ARGS), true, view);
  }
  assert.equal(activeCraftingTab('iterative-counters'), 'counters');
  assert.equal(activeCraftingTab('iterative-actions'), 'actions');
  assert.equal(activeCraftingTab('iterative-action-edit'), 'actions');
  assert.equal(activeCraftingTab('iterative-sessions'), 'sessions');
  assert.equal(activeCraftingTab('iterative-validation'), 'validation');
  for (const view of ['recipes', 'checks-crafting', 'system-edit', '', undefined, null]) {
    assert.equal(isIterativeView(view), false, String(view));
  }
});

test('sessionsCount sums the every-session effects and the statuses', () => {
  assert.equal(sessionsCount({ everySession: [{}, {}], statuses: [{}, {}, {}] }), 5);
  assert.equal(sessionsCount({ statuses: [{}] }), 1, 'statuses alone count');
  assert.equal(sessionsCount({ everySession: [{}] }), 1, 'every-session effects alone count');
  assert.equal(sessionsCount({ everySession: 'kept as authored', statuses: null }), 0);
  assert.equal(sessionsCount(null), 0);
});

test('sessionsCount adds the circumstances only while they are on (issue 3090)', () => {
  const list = [{ id: 'normal' }, { id: 'good' }];
  const on = { enabled: true, startId: 'normal', roll: '1d100', list };
  assert.equal(sessionsCount({ circumstances: on }), 2);
  assert.equal(sessionsCount({ statuses: [{}], circumstances: on }), 3, 'beside the statuses');
  assert.equal(sessionsCount({ circumstances: { ...on, enabled: false } }), 0, 'off counts none');
  assert.equal(sessionsCount({ circumstances: { enabled: true, list: 'kept' } }), 0);
});

test('sessionsCount adds the Modifiers and never the recipe values (issue 3088)', () => {
  const modifiers = [{ id: 'halve' }];
  assert.equal(sessionsCount({ actionAdjustments: modifiers }), 1, 'Modifiers alone count');
  assert.equal(sessionsCount({ actionAdjustments: [] }), 0, 'no Modifier counts nothing');
  assert.equal(
    sessionsCount({ recipeValues: [{ id: 'heatCap' }, { id: 'quality' }] }),
    0,
    'recipe values never count'
  );
  assert.equal(
    sessionsCount({ statuses: [{}], actionAdjustments: modifiers, recipeValues: [{}] }),
    2,
    'beside the statuses, without the recipe value'
  );
  assert.equal(sessionsCount({ actionAdjustments: 'kept as authored' }), 0);
  const sessions = buildCraftingNavItems({
    ...ITERATIVE_ARGS,
    sessionsCount: sessionsCount({ actionAdjustments: modifiers }),
  }).find((item) => item.id === 'sessions');
  assert.deepEqual([sessions.count, sessions.parentBadge], [1, false]);
});
