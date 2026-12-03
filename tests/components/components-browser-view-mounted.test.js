/** The GM component library's group headers (issue 676). */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { createComponentBrowserState } from '../../src/ui/model/componentBrowserModel.js';
import { projectWorldScopeEntity as projectComponentScope } from '../../src/ui/svelte/stores/worldScopeProjection.js';
import { describeBrowserBulkSelection } from '../helpers/browserBulkSelectionCases.js';
import { describeBrowserListState } from '../helpers/browserListStateCases.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  componentScopeFor,
  createComponentScopeHarness,
  createComponentsBrowserViewHarness,
} from '../helpers/componentScopeMountModules.js';
import { assertInspectorVerbs } from '../helpers/inspectorVerbRoles.js';
import { buildInterleavedCategoryOrder } from '../helpers/interleavedCategoryLibrary.js';
import { choosePageSize } from '../helpers/page-size-control.js';
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  closeSelectPanel,
  openSelectPanel,
  selectOptionLabels,
  selectOptionValues,
} from '../helpers/select-control.js';

const repoRoot = resolve(import.meta.dirname, '../..');

// ONE MANIFEST FOR THE TWO SUITES THAT MOUNT THIS VIEW (issue 1371 r16-list).
const { harness: browser } = createComponentsBrowserViewHarness({
  repoRoot,
  tmpPrefix: 'fabricate-components-browser-',
});

function makeComponent(overrides = {}) {
  return {
    id: overrides.id || 'c1',
    name: overrides.name || 'Iron Ore',
    description: 'A lump of ore.',
    img: 'icons/svg/item-bag.svg',
    essences: [],
    salvageSummary: { resultGroupCount: 0 },
    ...overrides
  };
}

/** A category holding more than one page, so the "of N" is actually exercised. */
function manyGeneral(count) {
  return Array.from({ length: count }, (_, index) =>
    makeComponent({
      id: `g${index + 1}`,
      // Zero-padded so name-ascending order is also numeric order.
      name: `Scrap ${String(index + 1).padStart(2, '0')}`
    })
  );
}

function countTexts(root) {
  return [...root.querySelectorAll('.fab-group-count')].map((node) => node.textContent.trim());
}

/** [category, countText] per rendered group, in DOM order, for the current page. */
function groupsOnPage(root) {
  return [...root.querySelectorAll('[data-component-group]')].map((section) => [
    section.dataset.componentGroup,
    section.querySelector('.fab-group-count').textContent.trim(),
  ]);
}

/**
 * A multi-category library whose row NAMES are assigned round-robin across the
 * categories, so a global name sort (the pre-issue-801 paginate-then-group order)
 * SCATTERS each category across every page. Only category-major ordering makes a category
 * contiguous — so this fixture is what binds the view's `categoryMajor` wiring.
 */
function interleavedLibrary(plan) {
  return buildInterleavedCategoryOrder(plan).map((category, index) =>
    makeComponent({
      id: `c${index}`,
      name: `Item ${String(index + 1).padStart(2, '0')}`,
      // `general` is the reserved catch-all — leave the category off to land there.
      category: category === 'general' ? undefined : category,
    })
  );
}

before(async () => {
  await browser.setup();
});
after(() => {
  browser.teardown();
});
afterEach(() => {
  browser.remount();
});

describe('ComponentsBrowserView group headers (issue 676)', () => {
  it('pairs the rendered count with the category total when the group spans pages', async () => {
    const root = await browser.mount({ itemCards: manyGeneral(30) });

    assert.equal(root.querySelectorAll('.manager-component-row').length, 25, 'the default page holds 25');
    // A BARE NUMERAL since issue 1371's parity round 4 (`proto:1073`, gap-list row 107).
    assert.deepEqual(
      countTexts(root),
      ['25 of 30'],
      'the header must not say the General bucket holds 25'
    );
    // The pager and the header now agree about the same library.
    assert.equal(
      root.querySelector('[data-component-count]').textContent.trim(),
      '25 of 30 catalogue entries'
    );
  });

  it('says it once when the group is shown WHOLE', async () => {
    const root = await browser.mount({ itemCards: manyGeneral(3) });
    assert.deepEqual(countTexts(root), ['3'], 'not "3 of 3", and not "3 components"');
  });

  it('handles the singular — a bare "1" whole, "1 of N" paged', async () => {
    // The plural agreement this case was written for is GONE with the noun.
    const root = await browser.mount({ itemCards: manyGeneral(1) });
    assert.deepEqual(countTexts(root), ['1'], 'a whole group says its size and nothing else');

    browser.remount();
    const paged = await browser.mount({ itemCards: manyGeneral(26) });
    choosePageSize(paged, '', 25);
    paged.querySelector('[data-pagination-next]').click();
    flushSync();

    assert.equal(paged.querySelectorAll('.manager-component-row').length, 1, 'page 2 holds one row');
    assert.deepEqual(countTexts(paged), ['1 of 26'], 'a continuation page still says both numbers');
  });

  it('counts the total over the FILTERED rows, so an active filter is respected', async () => {
    const rows = [
      ...manyGeneral(2),
      makeComponent({ id: 'm1', name: 'Copper Ore', category: 'Metal' }),
      makeComponent({ id: 'm2', name: 'Tin Ore', category: 'Metal' })
    ];
    const root = await browser.mount({ itemCards: rows, categoryVocabulary: ['Metal'] });
    assert.deepEqual(countTexts(root), ['2', '2'], 'Metal then general');

    chooseSelectOption(root, '[data-component-category-filter]', 'Metal');

    assert.deepEqual(
      countTexts(root),
      ['2'],
      'a total that counted the unfiltered roster would report the whole library here'
    );
  });
});

// Issue 806 — the editor round-trip. Opening a component editor UNMOUNTS this browser and
// returning REMOUNTS it. The system-change reset must fire on a genuine SYSTEM SWITCH
// only, so the sentinel lives on the persisted `browserState` (`ui.systemId`), not in
// component-local `$state` that reset to '' on every mount (the bug). These tests cross a
// real remount with a NON-EMPTY `selectedSystemId` and mutate the view-state — including
// the ESSENCE filter — AFTER the first mount, so they FAIL on revert rather than passing
// vacuously.
describe('ComponentsBrowserView editor round-trip (issue 806)', () => {
  function metalWithFireLibrary() {
    // 15 Metal (each carrying a Fire essence) + 5 Herb.
    const rows = [];
    for (let i = 0; i < 15; i += 1) {
      rows.push(
        makeComponent({
          id: `m${i}`,
          name: `Metal ${String(i + 1).padStart(2, '0')}`,
          category: 'Metal',
          essences: [{ id: 'fire', name: 'Fire', quantity: 1 }]
        })
      );
    }
    for (let i = 0; i < 5; i += 1) {
      rows.push(makeComponent({ id: `h${i}`, name: `Herb ${String(i + 1).padStart(2, '0')}`, category: 'Herb' }));
    }
    return rows;
  }

  it('preserves page, category filter, essence filter and collapse across an editor round-trip', async () => {
    const shared = createComponentBrowserState();
    const itemCards = metalWithFireLibrary();

    await browser.mount({ itemCards, categoryVocabulary: ['Metal', 'Herb'], selectedSystemId: 'sys-1', browserState: shared });
    assert.equal(shared.systemId, 'sys-1', 'the first mount stamps the persisted system sentinel');

    shared.categoryFilter = 'Metal';
    shared.essenceFilter = 'Fire';
    shared.pageSize = 10;
    shared.pageIndex = 1;
    shared.sortKey = 'salvage';

    browser.remount();
    await browser.mount({ itemCards, categoryVocabulary: ['Metal', 'Herb'], selectedSystemId: 'sys-1', browserState: shared });

    assert.equal(shared.categoryFilter, 'Metal', 'the category filter survives the round-trip');
    assert.equal(shared.essenceFilter, 'Fire', 'the essence filter survives the round-trip');
    assert.equal(shared.pageIndex, 1, 'the page survives the round-trip');
    assert.equal(shared.sortKey, 'salvage', 'the sort key is a preference and is untouched');
  });

  it('resets category, essence, page and collapse on a genuine system switch, keeping sort/group', async () => {
    const shared = createComponentBrowserState();
    const itemCards = metalWithFireLibrary();

    await browser.mount({ itemCards, categoryVocabulary: ['Metal', 'Herb'], selectedSystemId: 'sys-1', browserState: shared });

    // Default page size keeps the 20-row library on one page.
    shared.categoryFilter = 'Metal';
    shared.essenceFilter = 'Fire';
    shared.pageIndex = 1;
    shared.collapsedCategories = new Set(['Metal']);
    shared.sortKey = 'salvage';
    shared.groupByCategory = false;

    browser.remount();
    await browser.mount({ itemCards, categoryVocabulary: ['Metal', 'Herb'], selectedSystemId: 'sys-2', browserState: shared });

    assert.equal(shared.categoryFilter, 'all', 'a switch clears the vocabulary-scoped category filter');
    assert.equal(shared.essenceFilter, 'all', 'a switch clears the essence filter too');
    assert.equal(shared.pageIndex, 0, 'a switch returns to the first page');
    // THE COLLAPSE SET IS NO LONGER THIS SCREEN'S (issue 1371, parity round 4; gap-list row 107).
    assert.equal(
      shared.collapsedCategories.has('Metal'),
      true,
      'a screen that no longer collapses must not write the collapse set either'
    );
    assert.equal(shared.systemId, 'sys-2', 'the persisted sentinel advances to the new system');
    assert.equal(shared.sortKey, 'salvage', 'sort key is a cross-system preference and is kept');
    assert.equal(shared.groupByCategory, false, 'group-by-category is a cross-system preference and is kept');
  });
});

// Issue 801 — the LOAD-BEARING components contiguity proof. The util test can only show
// `sortComponents({categoryMajor:true})` yields a flat category-major order; it cannot
// bind the view (which could pass `categoryMajor:false` and still pass the util test).
describe('ComponentsBrowserView category-major grouped pagination (issue 801)', () => {
  it('renders each category contiguously across a page boundary, N of M on both sides', async () => {
    // Herb (6) · Metal (12, the boundary-spanning bucket) · general (4) = 22 rows.
    const root = await browser.mount({
      itemCards: interleavedLibrary([
        ['Herb', 6],
        ['Metal', 12],
        ['general', 4],
      ]),
      categoryVocabulary: ['Herb', 'Metal'],
    });

    // Shrink the page to 10 so Metal (12) must span two pages.
    choosePageSize(root, '', 10);

    // Page 1: the whole Herb bucket, then the first slice of Metal.
    assert.equal(root.querySelectorAll('.manager-component-row').length, 10, 'page 1 holds ten');
    assert.deepEqual(groupsOnPage(root), [
      ['Herb', '6'],
      ['Metal', '4 of 12'],
    ]);

    // Page 2: Metal CONTINUES contiguously (its remaining 8).
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.deepEqual(groupsOnPage(root), [
      ['Metal', '8 of 12'],
      ['general', '2 of 4'],
    ]);

    // Page 3: general finishes; Metal never reappears (contiguity across the boundary).
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.deepEqual(groupsOnPage(root), [['general', '2 of 4']]);
  });
});

// Issue 772 — the multi-select. The rendered-rows control and the whole-results action are
// DISTINCT operations and these cases keep them distinct, because conflating them is the
// defect: a collapsed group's rows are not rendered, so the page control must never reach
// them while the results link must.
describeBrowserBulkSelection({
  label: 'ComponentsBrowserView',
  prefix: 'component',
  rowClass: 'manager-component-row',
  rowIdKey: 'componentId',
  selectionKey: 'bulkSelectedComponentIds',
  rowsProp: 'itemCards',
  harness: browser,
  createBrowserState: createComponentBrowserState,
  // `manyGeneral` zero-pads its names, so name-ascending order is also numeric order.
  makeFlatRows: (count) => manyGeneral(count),
  flatId: (index) => `g${index}`,
  // NO `makeGroupedRows` / `grouped` SINCE ISSUE 1371's PARITY ROUND 4. The shared collapsed-group
  // case drives a category's REAL header button, and this screen's band is no longer a button:
  props: (itemCards, extra = {}) => ({
    itemCards,
    // Derived from the rows rather than hard-coded.
    categoryVocabulary: [...new Set(itemCards.map((item) => item.category).filter(Boolean))],
    ...extra
  }),
  rowControls: {
    scope: '.manager-action-group',
    count: 1,
    why: 'the row still carries exactly ONE action — a labelled `Edit rules ↗` since parity round 4'
  }
});

describeBrowserListState({
  label: 'ComponentsBrowserView',
  harness: browser,
  props: ({ rowCount, selectedSystemId, browserState }) => ({
    itemCards: manyGeneral(rowCount),
    categoryVocabulary: ['general'],
    selectedSystemId,
    browserState
  }),
  // Both filters name a vocabulary the new system does not share, and the page goes with them.
  resetAxes: {
    categoryFilter: ['alchemy', 'all'],
    essenceFilter: ['e1', 'all'],
    pageIndex: [1, 0]
  },
  // Sort and grouping are preferences, and the page size with them.
  preservedAxes: { sortKey: 'difficulty', groupByCategory: false, pageSize: 5 }
});

// The grouped `pageIds` branch, which the shared cases stopped reaching when this screen's group
// band stopped being a control. It is the branch that decides which rows the tri-state page box
// acts on, so it needs a driver of its own rather than a comment saying grouping is on by default.
describe('ComponentsBrowserView grouped page selection (issue 1371)', () => {
  it('reaches every rendered row with grouping on, across both categories', async () => {
    const root = await browser.mount({
      itemCards: [
        makeComponent({ id: 'm1', name: 'Copper Ore', category: 'Metal' }),
        makeComponent({ id: 'm2', name: 'Tin Ore', category: 'Metal' }),
        makeComponent({ id: 'h1', name: 'Sage', category: 'Herb' }),
      ],
      categoryVocabulary: ['Metal', 'Herb'],
    });

    assert.equal(
      root.querySelectorAll('[data-component-group]').length,
      2,
      'grouping is on, so `pageIds` takes its grouped branch rather than the flat page list'
    );

    root.querySelector('[data-component-select-all-page]').click();
    flushSync();

    assert.deepEqual(
      [...root.querySelectorAll('.manager-component-row.is-bulk-selected')]
        .map((row) => row.dataset.componentId)
        .sort(),
      ['h1', 'm1', 'm2'],
      'every rendered row across every group, which is what the grouped branch flattens'
    );
  });
});

// Issue 772, acceptance 13 (row half). The badge used to gate on the CRAFTING resolution
// mode alone, so on a salvage-only or gathering-only progressive system the bulk panel
// would have offered a Progressive DC control whose result NO row could display. Nothing
// asserted the badge's absence before, so the re-gate breaks no test — and gains none
// unless these two cases are stated.
describe('ComponentsBrowserView progressive DC badge re-gate (issue 772)', () => {
  const withDifficulty = [makeComponent({ id: 'd1', name: 'Brass Casing', difficulty: 8 })];

  it('renders the row DC badge on a system progressive for SALVAGE only', async () => {
    const root = await browser.mount({
      itemCards: withDifficulty,
      selectedSystemResolutionMode: 'simple',
      difficultyAxisProgressive: true
    });

    const badge = root.querySelector('[data-component-id="d1"] [data-component-difficulty]');
    assert.ok(Boolean(badge), 'the row badge follows the shared three-axis predicate');
    assert.match(badge.textContent, /8/, 'and shows the authored value');
  });

  it('omits the badge when no axis is progressive, whatever the crafting mode says', async () => {
    const root = await browser.mount({
      itemCards: withDifficulty,
      selectedSystemResolutionMode: 'progressive',
      difficultyAxisProgressive: false
    });

    assert.ok(
      !root.querySelector('[data-component-id="d1"] [data-component-difficulty]'),
      'the badge reads ONE predicate — an unforwarded prop must not fall back to the old axis'
    );
  });
});

// A component's Starting Counter Rules show as a chip beside the salvage pill (issue 3088).
describe('ComponentsBrowserView Starting counters chip (issue 3088)', () => {
  it('names the rule count on a member row whose card carries a summary', async () => {
    const root = await browser.mount({
      itemCards: [
        makeComponent({ id: 'r1', name: 'Iron Ore', startRulesSummary: { count: 2 } }),
        makeComponent({ id: 'r2', name: 'Coal', startRulesSummary: { count: 1 } }),
        makeComponent({ id: 'r3', name: 'Hemp', startRulesSummary: null }),
      ],
    });
    const chip = (id) =>
      root.querySelector(`[data-component-id="${id}"] [data-component-start-rules-summary]`);
    assert.equal(chip('r1').textContent.trim(), '2 counter rules');
    assert.equal(chip('r2').textContent.trim(), '1 counter rule');
    assert.ok(!chip('r3'), 'a component with no rules draws no chip');
    assert.ok(
      chip('r1').closest('.manager-component-name-line'),
      'the chip sits on the name line, beside the salvage pill'
    );
  });
});

/** The hydration REQUEST (issue 1081). */
describe('ComponentsBrowserView hydration is scoped to the rendered page (issue 1081)', () => {
  /** Cards carrying a non-enumerable `hydrate` spy, exactly as the projection defines it. */
  function spyLibrary(count, requested) {
    return manyGeneral(count).map((card) => {
      Object.defineProperty(card, 'hydrate', {
        enumerable: false,
        configurable: true,
        value: () => {
          requested.add(card.id);
          return Promise.resolve(card);
        },
      });
      return card;
    });
  }

  it('asks the rendered page to hydrate, asks nothing off it, and asks page 2 on a page turn', async () => {
    const requested = new Set();
    const cards = spyLibrary(30, requested);
    const root = await browser.mount({ itemCards: cards });

    assert.equal(root.querySelectorAll('.manager-component-row').length, 25, 'page 1 holds 25');
    assert.deepEqual(
      [...requested].sort(),
      cards.slice(0, 25).map((card) => card.id).sort(),
      'the browser asked exactly the page it rendered'
    );
    // The negative half stated against the same set.
    assert.equal(
      cards.slice(25).some((card) => requested.has(card.id)),
      false,
      'and asked nothing off the page'
    );

    // POSITIVE CONTROL, same fixture, same spy: turning the page is what asks for the rest.
    choosePageSize(root, '', 25);
    root.querySelector('[data-pagination-next]').click();
    flushSync();

    assert.deepEqual(
      [...requested].sort(),
      cards.map((card) => card.id).sort(),
      'the tail is reachable — the bound is page scope, not a dropped tail'
    );
  });

  it('renders a card with no `hydrate` at all, so an isolated fixture is not a crash', async () => {
    const root = await browser.mount({ itemCards: manyGeneral(3) });
    assert.equal(root.querySelectorAll('.manager-component-row').length, 3);
  });
});

// -- THE WIDENED MEMBERSHIP COHORT (issue 1371) -----------------------------------------------
describe('ComponentsBrowserView world cohort (issue 1371)', () => {
  const WORLD_SYSTEMS = [{ id: 'sys-1', name: 'Forge' }];

  /** Three world components, NONE of which this system has a record for. */
  function ghostScope() {
    return projectComponentScope({
      entityType: 'component',
      corpus: {
        entities: [
          { id: 'w-1', name: 'Wildwood Resin', originItemUuid: 'Item.resin' },
          { id: 'w-2', name: 'Unbound Salt' },
          { id: 'w-3', name: 'Ash Glass', originItemUuid: 'Item.glass' },
        ],
        defaults: [],
        membership: [],
      },
      systems: WORLD_SYSTEMS,
    });
  }

  /** A world corpus of `count` records, NONE of which this system has a record for. */
  function wideGhostScope(count) {
    return projectComponentScope({
      entityType: 'component',
      corpus: {
        entities: Array.from({ length: count }, (_, index) => ({
          id: `wg-${String(index + 1).padStart(2, '0')}`,
          name: `World Record ${String(index + 1).padStart(2, '0')}`,
        })),
        defaults: [],
        membership: [],
      },
      systems: WORLD_SYSTEMS,
    });
  }

  /** How the cohort switch is thrown, now that it is a segmented track rather than a select. */
  function widen(root) {
    root.querySelector('[data-component-membership-option="all"] input').click();
    flushSync();
  }

  it('counts each cohort on its own segment, in the mono badge', async () => {
    // THE CONTROL IS A TWO-SEGMENT TRACK since issue 1371's parity round 4 (gap-list row 145).
    const root = await browser.mount({
      itemCards: [],
      scope: ghostScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
    });
    const options = [...root.querySelectorAll('[data-component-membership-option]')];
    assert.deepEqual(
      options.map((option) => option.getAttribute('data-component-membership-option')),
      ['in', 'all'],
      'two segments and no third: `Overriding` has no counterpart in the reference'
    );
    assert.deepEqual(
      options.map((option) => option.querySelector('.manager-segment-label').textContent.trim()),
      ['In this system', 'All world components'],
      'the count is the segment badge, not part of its label'
    );
    assert.deepEqual(
      options.map((option) => option.querySelector('[data-segment-badge]').textContent.trim()),
      ['0', '3'],
      'each segment carries its own count, so the widened set is legible before it is chosen'
    );
  });

  it('renders three ghost rows and NOT the zero state once the segment widens', async () => {
    const root = await browser.mount({
      itemCards: [],
      scope: ghostScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
    });
    // THE ZERO STATE FIRST, so the assertion below is a change rather than a state that was
    // always true.
    assert.equal(root.querySelectorAll('[data-component-member="false"]').length, 0);

    widen(root);

    assert.equal(
      root.querySelectorAll('[data-component-member="false"]').length,
      3,
      'the widened cohort renders, rather than being derived, counted and then discarded by one ' +
        'boolean read off the raw prop'
    );
    assert.ok(
      !root.querySelector('.manager-empty-state'),
      'and the zero state is gone: a body drawing it under a toolbar counting three rows is the ' +
        'exact defect this gate exists to prevent'
    );
  });

  it('draws an absent component with the canonical essence-row anatomy', async () => {
    const root = await browser.mount({
      itemCards: [],
      scope: ghostScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
    });
    widen(root);

    const row = root.querySelector('[data-component-id="w-1"]');
    assert.ok(Boolean(row), 'the ghost row renders');
    assert.equal(row.dataset.componentMember, 'false');
    assert.ok(row.classList.contains('is-ghost'), 'and carries the absent-state hook');
    assert.ok(Boolean(row.querySelector('.fab-medallion')), 'the medallion stays');
    assert.equal(
      row.querySelector('.manager-component-name-line .manager-chip').textContent.trim(),
      'Not in this system',
      'the name line states the membership fact rather than a salvage state it cannot have'
    );
    assert.ok(
      row.querySelector('.manager-component-name-line .manager-chip i.fa-circle-minus'),
      'the state marker uses the same circle-minus icon as an absent essence'
    );
    assert.ok(
      !row.querySelector('.manager-component-essence-dots'),
      'and it states NO behaviour: this system has authored no essence contribution for it'
    );
    assert.ok(!row.querySelector('[data-component-recipes]'), 'it omits the member-only recipe fact');

    const add = row.querySelector('[data-component-ghost-add="w-1"]');
    assert.ok(Boolean(add), 'its one control is the adoption verb');
    assert.equal(add.textContent.trim(), 'Add to this system');
    assert.ok(add.classList.contains('is-primary'), 'adoption is the row primary, as for an absent essence');
    assert.ok(
      !row.querySelector('[data-component-select]'),
      'and it carries no bulk box: the prune effect drops every id this system has no component ' +
        'for, so a box here would be untickable in practice'
    );
  });

  it("an absent component's identity selects it without leaving Component Rules", async () => {
    const opened = [];
    const selected = [];
    const root = await browser.mount({
      itemCards: [],
      scope: ghostScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
      onOpenWorldEntry: (...args) => opened.push(args),
      onSelectComponent: (...args) => selected.push(args),
    });
    widen(root);

    root.querySelector('[data-component-id="w-2"] .manager-component-identity').click();
    flushSync();

    assert.deepEqual(selected, [['w-2']], 'the existing browser selection seam receives the world id');
    assert.deepEqual(opened, [], 'identity activation stays in Component Rules');

    await browser.setProps({ selectedComponentId: 'w-2' });
    assert.ok(
      root.querySelector('[data-component-id="w-2"]').classList.contains('is-selected'),
      'the owner-fed selection uses the same selected-row state as a member'
    );
  });

  it("a MEMBER's identity still selects it in this system", async () => {
    // The positive control for the test above. Without it.
    const opened = [];
    const selected = [];
    const root = await browser.mount({
      itemCards: [makeComponent({ id: 'own', name: 'Bloom Ash' })],
      scope: ghostScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
      selectedComponentId: 'own',
      onOpenWorldEntry: (...args) => opened.push(args),
      onSelectComponent: (...args) => selected.push(args),
    });

    root.querySelector('[data-component-id="own"] .manager-component-identity').click();
    flushSync();

    assert.deepEqual(selected, [['own']], 'a member row selects, because it HAS a row to select');
    assert.deepEqual(opened, [], 'and does not navigate away from the list to do it');
  });

  it('adoption forwards addToSystem, which is the COMPOSED verb under that key', async () => {
    // The published component family replaces the generic membership-only verb under this key,
    // so this one call writes the membership record AND the in-system record the read union's row
    // set is built from. This proves the WIRE; the composition itself is pinned on the store.
    const calls = [];
    const root = await browser.mount({
      itemCards: [],
      scope: ghostScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
      actions: { addToSystem: (...args) => calls.push(args) },
    });
    widen(root);

    root.querySelector('[data-component-ghost-add="w-2"]').click();
    flushSync();

    assert.deepEqual(calls, [['w-2', 'sys-1']]);

    await browser.setProps({
      itemCards: [makeComponent({ id: 'w-2', name: 'Unbound Salt' })],
    });

    const member = root.querySelector('[data-component-id="w-2"]');
    assert.equal(member?.dataset.componentMember, 'true', 'the refreshed row becomes a member');
    assert.ok(member.querySelector('[data-component-edit="w-2"]'), 'the member exposes Edit rules');
    assert.ok(!member.querySelector('[data-component-ghost-add]'), 'the adoption action is gone');
    assert.deepEqual(calls, [['w-2', 'sys-1']], 'refresh does not repeat the adoption call');
  });

  it('pages the GHOST half through the same window, so the pager and the body agree', async () => {
    // Reviewer finding 4. The ghost list used to render OUTSIDE the paginated `{#each}` while
    // `Pagination` was fed the member count alone: on a world with a large component corpus and a
    // system holding a few, the widened cohort drew every remaining world component in one column
    // beneath a pager reading `1–10 of 8`. Both halves of that are defects — an unbounded column,
    // and a count describing a different list from the one under it.
    const root = await browser.mount({
      itemCards: manyGeneral(8),
      scope: wideGhostScope(5),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
    });
    widen(root);
    choosePageSize(root, '', 10);

    const memberRows = () => root.querySelectorAll('[data-component-member="true"]').length;
    const ghostRows = () => root.querySelectorAll('[data-component-member="false"]').length;
    const summary = () => root.querySelector('[data-pagination-summary]').textContent.trim();

    assert.equal(summary(), 'Showing 1–10 of 13', 'the pager counts BOTH halves of the cohort');
    assert.equal(memberRows(), 8, 'page one holds every member');
    assert.equal(ghostRows(), 2, '…and exactly the two ghosts the window has room for');

    root.querySelector('[data-pagination-next]').click();
    flushSync();

    assert.equal(summary(), 'Showing 11–13 of 13');
    assert.equal(memberRows(), 0, 'page two is past the members entirely');
    assert.equal(
      ghostRows(),
      3,
      'and holds the REST of the ghost cohort — a member page clamped back into range would ' +
        'redraw the last member page here instead'
    );
  });

  it('and the toolbar count states the WINDOW, not the whole widened cohort', async () => {
    // The count reads `{shown} shown · {mine} of {all} in this system`. `shown` is what is on
    // screen, so it has to move with the page; `mine` and `all` are cohort totals and must not.
    const root = await browser.mount({
      itemCards: manyGeneral(8),
      scope: wideGhostScope(5),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
    });
    widen(root);
    choosePageSize(root, '', 10);
    const count = () => root.querySelector('[data-component-count]').textContent.trim();

    assert.equal(count(), '10 shown · 8 of 13 in this system');
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.equal(count(), '3 shown · 8 of 13 in this system');
  });

  it('states the cohort each sentence is true of, and never the other', async () => {
    // Gap-list rows 106 and 145. The count read `1-23 of 23 · 44 not in this system`.
    const root = await browser.mount({
      itemCards: [makeComponent({ id: 'own', name: 'Bloom Ash' })],
      scope: ghostScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
    });
    const count = () => root.querySelector('[data-component-count]').textContent.trim();

    assert.equal(count(), '1 of 1 catalogue entries', 'in-system: the library and nothing else');

    widen(root);
    assert.equal(
      count(),
      '4 shown · 1 of 4 in this system',
      'widened: the rows on screen, then how many of the corpus this system actually holds'
    );
  });
});

// ── WHAT THE LIST HEAD NO LONGER DRAWS (issue 1371, parity round 4) ──────────────────────────
describe('ComponentsBrowserView list head (issue 1371, parity round 4)', () => {
  const SYSTEMS = [{ id: 'sys-1', name: 'Forge' }];

  function memberScope() {
    return projectComponentScope({
      entityType: 'component',
      corpus: {
        entities: [
          { id: 'c-inherit', name: 'Iron Ingot', originItemUuid: 'Item.ingot' },
          { id: 'c-override', name: 'Coal', originItemUuid: 'Item.coal' },
        ],
        defaults: [{ id: 'c-inherit', category: 'Refined' }],
        membership: [
          { entityId: 'c-inherit', systemId: 'sys-1', inherit: { category: true } },
          { entityId: 'c-override', systemId: 'sys-1', inherit: { category: false } },
        ],
      },
      systems: SYSTEMS,
    });
  }

  const CARDS = [
    makeComponent({ id: 'c-inherit', name: 'Iron Ingot', category: 'Refined' }),
    makeComponent({ id: 'c-override', name: 'Coal', category: 'Raw' }),
  ];

  it('draws neither the shared-definition callout nor the inherit summary', async () => {
    const root = await browser.mount({
      itemCards: CARDS,
      scope: memberScope(),
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
      selectedComponentId: 'c-inherit',
    });

    // THE POSITIVE CONTROL: the same fixture that used to render the banner still renders rows,
    // so the two absences below are a change rather than an empty tree.
    assert.equal(root.querySelectorAll('.manager-component-row').length, 2, 'the rows still draw');

    assert.ok(
      !root.querySelector('[data-scoped-shared-definition]'),
      'the callout belongs to the rules editor and to this screen INSPECTOR, not to the list pane'
    );
    assert.ok(
      !root.querySelector('[data-component-inherit-summary]'),
      'and the inherit summary has no counterpart in the reference at all'
    );
  });

  it('keeps the drop zone, which is the one licensed subject-only card here', async () => {
    // Maintainer ruling M2, "KEEP the system-scope one". Stated so the removals above cannot be
    // widened into it by a later sweep.
    const root = await browser.mount({ itemCards: CARDS, dropEnabled: true });
    assert.ok(Boolean(root.querySelector('.manager-component-drop-zone')));
  });
});

describe('ComponentsBrowserView list region drop target (issue 2397)', () => {
  const PAYLOAD = { type: 'Item', uuid: 'Item.x' };
  const LIST = '[data-component-library] > .manager-table-scroll';

  // `getDragEventData` reads `text/plain` with no `foundry` global, as a real Item drag carries it.
  function fire(node, type, { data, relatedTarget } = {}) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    event.dataTransfer = { getData: () => (data === undefined ? '' : JSON.stringify(data)) };
    if (relatedTarget !== undefined) event.relatedTarget = relatedTarget;
    node.dispatchEvent(event);
  }

  async function mountLogged(props) {
    const drops = [];
    const onDropComponent = (data) => {
      drops.push(data);
    };
    const root = await browser.mount({ onDropComponent, ...props });
    return { root, drops };
  }

  it('hands a drop on the empty list, and on its empty state, to the import flow once', async () => {
    for (const target of [LIST, `${LIST} .manager-empty`]) {
      const { root, drops } = await mountLogged({ itemCards: [], dropEnabled: true });
      const node = root.querySelector(target);
      assert.ok(Boolean(node), `${target} renders`);
      fire(node, 'drop', { data: PAYLOAD });
      assert.deepEqual(drops, [PAYLOAD], `a drop on ${target} imports once`);
      browser.remount();
    }
  });

  it('takes a drop on a row once, and the head zone still once, so nothing fires twice', async () => {
    for (const target of ['.manager-component-row', '.manager-component-drop-zone']) {
      const { root, drops } = await mountLogged({ itemCards: manyGeneral(2), dropEnabled: true });
      fire(root.querySelector(target), 'drop', { data: PAYLOAD });
      assert.deepEqual(drops, [PAYLOAD], `a drop on ${target} imports exactly once`);
      browser.remount();
    }
  });

  it('ignores a drop while dropping is disabled, and on the toolbar', async () => {
    const disabled = await mountLogged({ itemCards: [], dropEnabled: false });
    fire(disabled.root.querySelector(LIST), 'drop', { data: PAYLOAD });
    fire(disabled.root.querySelector(`${LIST} .manager-empty`), 'drop', { data: PAYLOAD });
    assert.equal(disabled.drops.length, 0, 'a disabled list takes no drop');
    browser.remount();

    const enabled = await mountLogged({ itemCards: [], dropEnabled: true });
    fire(enabled.root.querySelector('.manager-component-toolbar'), 'drop', { data: PAYLOAD });
    assert.equal(enabled.drops.length, 0, 'the toolbar is not a drop target');
  });

  it('shows the drop-active state on the list alone, held across a move onto a row', async () => {
    const { root } = await mountLogged({ itemCards: manyGeneral(2), dropEnabled: true });
    const list = root.querySelector(LIST);
    const head = root.querySelector('.manager-component-drop-zone');
    fire(list, 'dragover');
    assert.ok(list.classList.contains('is-drop-active'), 'the list shows the drop-active state');
    assert.ok(!head.classList.contains('is-drop-active'), 'and the head zone does not');

    fire(list, 'dragleave', { relatedTarget: list.querySelector('.manager-component-row') });
    assert.ok(list.classList.contains('is-drop-active'), 'moving onto a row inside keeps it');
    fire(list, 'dragleave', { relatedTarget: root.querySelector('.manager-component-toolbar') });
    assert.ok(!list.classList.contains('is-drop-active'), 'leaving the list clears it');
  });

  it('takes no drop on the pager, so only the list and the head zone import', async () => {
    const { root, drops } = await mountLogged({ itemCards: manyGeneral(30), dropEnabled: true });
    const main = root.querySelector('.manager-main');
    const pager = main.querySelector(':scope > .fabricate-pagination');
    assert.ok(Boolean(pager), 'a paging list renders the pager');
    fire(pager, 'drop', { data: PAYLOAD });
    assert.equal(drops.length, 0, 'a drop on the pager imports nothing');
  });

  it("keeps `.manager-main`'s children to the head, toolbar, list and, when paging, the pager", async () => {
    const TRACKS = [
      'manager-component-head',
      'manager-component-toolbar',
      'manager-table-scroll',
      'fabricate-pagination',
    ];
    const childClasses = (root) =>
      [...root.querySelector('.manager-main').children].map((child) =>
        TRACKS.find((name) => child.classList.contains(name))
      );
    const paged = await browser.mount({ itemCards: manyGeneral(30), dropEnabled: true });
    assert.deepEqual(childClasses(paged), TRACKS, 'a paging list keeps four children');
    browser.remount();

    const empty = await browser.mount({ itemCards: [], dropEnabled: true });
    assert.deepEqual(childClasses(empty), TRACKS.slice(0, 3), 'an empty list keeps three');
  });
});

// ── C7. THE SYSTEM RULES LIST'S INSPECTOR (issue 1371, parity round 4) ────────────────────────
const inspector = createComponentScopeHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-inspector-',
  componentPath: 'src/ui/svelte/apps/manager/components/ComponentBrowserInspector.svelte',
  // The overlay closure the kebab binds, and the category vocabulary the `Category` block reads.
  rawExtras: [...SEARCHABLE_POPOVER_RAW_MODULES, 'src/ui/svelte/util/actionMenuLayout.js'],
  compiledExtras: [
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/ActionMenu.svelte',
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
  ],
});

describe('ComponentBrowserInspector — the reference anatomy (issue 1371, parity round 4)', () => {
  before(async () => {
    await inspector.setup();
  });
  after(() => {
    inspector.teardown();
  });
  afterEach(() => {
    inspector.remount();
  });

  const SCOPE = componentScopeFor();

  function entry(id) {
    return SCOPE.entries.find((candidate) => candidate.id === id) ?? null;
  }

  function systemRow(id, systemId) {
    return (entry(id)?.systems ?? []).find((row) => row?.systemId === systemId) ?? null;
  }

  /** The selected row as the read union hands it over: identity plus this system's own answers. */
  function selectedCoal(overrides = {}) {
    return {
      id: 'coal',
      name: 'Coal',
      img: 'icons/commodities/materials/coal.webp',
      category: 'Raw',
      tags: ['sooty'],
      essences: [{ id: 'fire', name: 'Fire', quantity: 2 }],
      hasRegisteredItemUuid: true,
      registeredItemUuidDisplay: 'Item.coal-source',
      salvageSummary: { resultCount: 2 },
      difficulty: 17,
      ...overrides,
    };
  }

  async function mountCoal(props = {}) {
    return inspector.mount({
      selectedComponent: selectedCoal(),
      showTags: true,
      worldEntry: entry('coal'),
      worldSystemRow: systemRow('coal', 'sys-forge'),
      systemName: 'Forge',
      salvageFeatureEnabled: true,
      salvageModeLabel: 'Progressive',
      ...props,
    });
  }

  it('opens on the kicker and ONE identity line, not on a pair of stat tiles', async () => {
    // Gap-list rows 117 and 118. There was no kicker, the name read at 21.6px/700.
    const root = await mountCoal();

    assert.equal(
      root.querySelector('[data-component-inspector-kicker]').textContent.trim(),
      'Selected component'
    );
    assert.equal(root.querySelector('.manager-component-inspector-name').textContent.trim(), 'Coal');
    assert.equal(
      root.querySelector('[data-component-inspector-subline]').textContent.trim(),
      // `fuel` (world, unmuted) and `sooty` (this system's own).
      '2 tags · 1 essence',
      'the subline states BOTH counts, which is what retires the tiles'
    );
    assert.equal(
      root.querySelectorAll('.manager-stat-tile').length,
      0,
      'and no stat tile survives to say either of them a second time'
    );
  });

  it('carries the Shared identity card the LIST pane used to head with', async () => {
    // Gap-list rows 101 and 119. The reference draws this callout on the rules editor and puts its
    // content HERE; the list pane's own copy is asserted gone by the `list head` suite above, so
    // this is the other half of that move and neither is a claim about an empty tree on its own.
    const root = await mountCoal();
    const card = root.querySelector('[data-component-shared-identity]');

    assert.ok(Boolean(card), 'the card renders');
    assert.equal(
      card.querySelector('[data-component-shared-identity-label]').textContent.trim(),
      'Shared identity'
    );
    assert.ok(
      Boolean(card.querySelector('[data-component-open-catalogue]')),
      'and it EXITS to the catalogue entry, which is where that identity is authored'
    );
  });

  it('and the card states no sharing for a component this system alone holds', async () => {
    // Issue 2218: `coal` is held by Forge alone, `ingot` by Forge and Alchemy.
    const noteOf = (root) =>
      root.querySelector('.manager-component-shared-identity-note').textContent.trim();

    assert.equal(
      noteOf(await mountCoal()),
      'Name, art and description are authored in the world catalogue.'
    );
    inspector.remount();
    assert.match(
      noteOf(await mountCoal({ worldEntry: entry('ingot') })),
      /shared with 1 other system\.$/
    );
  });

  it('withholds that card for a component the world corpus does not hold', async () => {
    // The negative control for the assertion above: without it.
    const root = await mountCoal({ worldEntry: null });
    assert.ok(!root.querySelector('[data-component-shared-identity]'));
    assert.ok(
      Boolean(root.querySelector('.manager-component-inspector-name')),
      'while the panel itself still draws, so this is a branch rather than an empty mount'
    );
  });

  it('states tags in effect as a SPLIT, and drops a tag this system mutes', async () => {
    // Gap-list row 120. `bulk` is a world tag `sys-forge` mutes.
    const root = await mountCoal();

    assert.deepEqual(
      [...root.querySelectorAll('[data-component-tag]')].map((chip) => [
        chip.getAttribute('data-component-tag'),
        chip.getAttribute('data-component-tag-source'),
      ]),
      [
        ['fuel', 'world'],
        ['sooty', 'system'],
      ],
      'the muted world tag is absent, and each chip names where it came from'
    );
    assert.equal(
      root.querySelector('[data-component-tag-split]').textContent.trim(),
      '1 world · 1 system'
    );
  });

  it('names the CATEGORY source, so inherited and set-here are distinguishable', async () => {
    // Gap-list row 121, and the home of the list head's deleted `N inherit · M override` line.
    const root = await mountCoal();
    assert.equal(
      root.querySelector('[data-component-category-source]').textContent.trim(),
      'set in this system'
    );

    const inherited = await inspector.mount({
      selectedComponent: selectedCoal({ id: 'ingot', name: 'Iron Ingot', category: 'Refined' }),
      showTags: true,
      worldEntry: entry('ingot'),
      worldSystemRow: systemRow('ingot', 'sys-forge'),
      systemName: 'Forge',
    });
    assert.equal(
      inherited.querySelector('[data-component-category-source]').textContent.trim(),
      'inherited from world',
      'the other branch reads differently, so the line is derived rather than a constant'
    );
  });

  it('inks a WORLD tag blue and the system\u2019s OWN tag purple, as both screens do', async () => {
    // `proto:5663` inks a world tag blue and `proto:5665` inks the system's own purple.
    const root = await mountCoal();
    const chip = (tag) => root.querySelector(`[data-component-tag="${tag}"]`);

    assert.ok(
      chip('fuel').classList.contains('is-info'),
      `the world tag takes the info family; it carried "${chip('fuel').className}"`
    );
    assert.ok(
      chip('sooty').classList.contains('is-tag'),
      `and the system's own takes the tag family; it carried "${chip('sooty').className}"`
    );
    assert.ok(
      !chip('fuel').classList.contains('is-tag'),
      'and the two are different families rather than one tone with a second class on it'
    );
  });

  it('and draws BOTH halves of the run at the primitive’s INSPECTOR scale', async () => {
    // `proto:5663` and `proto:5665` draw the two halves at ONE geometry.
    const root = await mountCoal();
    const chip = (tag) => root.querySelector(`[data-component-tag="${tag}"]`);

    for (const tag of ['fuel', 'sooty']) {
      assert.ok(
        chip(tag).classList.contains('is-inspector'),
        `the "${tag}" chip takes the inspector scale; it carried "${chip(tag).className}"`
      );
      assert.ok(
        !chip(tag).classList.contains('is-list') && !chip(tag).classList.contains('is-tag-run'),
        `and neither micro pill nor the clickable tag run, which are 15px and 25px against ` +
          `this run's 20; "${tag}" carried "${chip(tag).className}"`
      );
    }
  });

  it('draws the dangling-source warning in a class the stylesheet actually paints', async () => {
    // A DRIFT GUARD, not a style assertion. On `main` this paragraph carried
    // `environment-stale-warning` and borrowed that rule's danger ink; the C7 rebuild renamed it
    // to a panel-local class and never wrote the replacement, so the one thing on this screen a
    // GM has to act on rendered as unstyled body text. Nothing failed, because a class with no
    // rule behind it is invisible to every gate that reads the markup alone.
    const root = await mountCoal({ selectedComponent: selectedCoal({ sourceMissing: true }) });
    const warning = root.querySelector('[data-component-source-missing]');
    assert.ok(Boolean(warning), 'the remediation paragraph renders in the dangling-link state');

    const sheet = readStylesheet();
    const painted = [...warning.classList].filter((token) => sheet.includes(`.${token} {`));
    assert.deepEqual(
      painted,
      ['manager-component-inspector-warning'],
      `no rule in styles/fabricate.css paints any class this paragraph carries ` +
        `("${warning.className}"), so it renders as body text`
    );

    assert.ok(
      !(await mountCoal()).querySelector('[data-component-source-missing]'),
      'and it is withheld when the source resolves, so the state above is a branch'
    );
  });

  it('pins ONE primary in the foot and moves the rest behind a kebab', async () => {
    // Gap-list row 123. Four buttons — Edit component, Copy source UUID, Unlink, Delete.
    const opened = [];
    const root = await mountCoal({ onEditSystemRules: (...args) => opened.push(args) });
    const foot = root.querySelector('[data-component-inspector-foot]');

    assert.ok(Boolean(foot), 'the foot renders');
    assert.equal(
      foot.querySelectorAll('button').length,
      1,
      'and holds exactly ONE action, which is the act this whole screen exists to reach'
    );
    foot.querySelector('[data-component-edit-system-rules]').click();
    flushSync();
    assert.deepEqual(opened, [['coal']]);
    // The pinned verb is a full-width primary `Button` (issue 1521).
    assertInspectorVerbs(foot.closest('section'), [['[data-component-edit-system-rules]', 'primary']]);

    assert.ok(
      Boolean(root.querySelector('[data-component-inspector-menu]')),
      'and the other three commands are behind the shared overflow trigger, not lost'
    );
  });

  it('heads the salvage block with `Salvage in` and the system name as its OWN node (issue 1371 r12-list)', async () => {
    // `proto:1263` draws `Salvage in {{ d.sysName }}`.
    const root = await mountCoal();
    const label = root.querySelector('[data-component-salvage-label]');
    assert.ok(Boolean(label), 'the heading renders');
    assert.equal(label.textContent.trim(), 'Salvage in Forge', 'the sentence is unchanged');
    const name = label.querySelector('[data-component-salvage-system]');
    assert.ok(Boolean(name), 'and the system name is its own node');
    assert.equal(name.textContent, 'Forge');
    const caption = [...label.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent)
      .join('')
      .trim();
    assert.equal(caption, 'Salvage in', 'so the caption is the text the reference keys on');
  });
});

describe('ComponentsBrowserView toolbar control rungs (issue 1371, ruling M12b)', () => {
  /**
   * The search's row is one 38px shell (issue 1782): the field is 38 by default and both filter
   * selects take `Select`'s `form` rung, the same box; the second row's sort keeps `toolbar`.
   */
  const FIELD_SELECTOR = '.fabricate-search:not(.is-compact) input';
  const SELECT_SELECTOR = '.manager-component-toolbar .fabricate-select-trigger-form';

  function metalWithFire() {
    return [
      makeComponent({
        id: 'm1',
        name: 'Iron Ingot',
        category: 'Metal',
        essences: [{ id: 'fire', name: 'Fire', quantity: 1 }],
      }),
      makeComponent({ id: 'h1', name: 'Sage', category: 'Herb' }),
    ];
  }

  it('draws the search field at the 38px shell, through the selector the sheet paints', async () => {
    const root = await browser.mount({
      itemCards: metalWithFire(),
      categoryVocabulary: ['Metal', 'Herb'],
      selectedSystemId: 'sys-1',
    });

    const field = root.querySelector(FIELD_SELECTOR);
    assert.ok(Boolean(field), `the toolbar search resolves through \`${FIELD_SELECTOR}\``);
    assert.ok(
      // `:scope` here and not on the two constants above.
      field === root.querySelector(':scope [data-component-search] input'),
      'and it is this bar’s own search input, not another field the selector happens to reach'
    );
  });

  it('opts BOTH filter triggers into it, from inside the host that rule names', async () => {
    const root = await browser.mount({
      itemCards: metalWithFire(),
      categoryVocabulary: ['Metal', 'Herb'],
      selectedSystemId: 'sys-1',
    });

    const rung = [...root.querySelectorAll(SELECT_SELECTOR)];
    assert.deepEqual(
      rung.map((select) =>
        select.hasAttribute('data-component-category-filter') ? 'category' : 'essence'
      ),
      ['category', 'essence'],
      'the category and essence filters both reach the rung, in bar order'
    );
    assert.ok(
      root.querySelector('[data-component-sort]').classList.contains('fabricate-select-trigger-toolbar'),
      'and the sort trigger on the second row stays at the `toolbar` rung’s own 34'
    );
    for (const select of rung) {
      assert.ok(
        Boolean(select.closest('[data-component-toolbar]')),
        'and each one is inside this bar, so the host the sheet names is this bar’s section'
      );
    }
  });

  it('the row’s leading chip is the BORDERLESS variant the reference draws', async () => {
    // UX F12 → F-B (r9). The reference's leading chip declares no `border` at all (`proto:1085`),
    // so it computes `border-style: none`; the shipped tile carries a hairline, and that one
    // difference measured as three `compare` lines on this row — `borderTopWidth`,
    // `borderTopStyle` and `borderTopColor`. `Medallion`'s `variant="glyph-chip"` was BUILT for
    // this site and named it, and was wired at one of the three sites it was built for.
    // Asserted through the class the variant emits rather than through a computed style, because
    // the rule lives in the primitive's own scoped block and a mounted tree carries no sheet: the
    // class IS the seam between the caller and the paint, and its rule is pinned where the
    // primitive is (`recipe-studio-primitives.test.js`).
    const root = await browser.mount({
      itemCards: metalWithFire(),
      categoryVocabulary: ['Metal', 'Herb'],
      selectedSystemId: 'sys-1',
    });
    // `:scope` so the query cannot climb out of the mount root.
    const chips = [...root.querySelectorAll(':scope .manager-component-row .fab-medallion')];
    assert.ok(chips.length > 0, 'the rows draw their chips, so the loop below is not vacuous');
    for (const chip of chips) {
      assert.ok(
        chip.classList.contains('is-glyph-chip'),
        `the row chip asks for the borderless face; it carried "${chip.className}"`
      );
    }
  });

  it('and the bar still wears `fabricate-filter-bar`, which is what makes that host real', async () => {
    // Non-vacuity for the selector above: it is two classes and an element.
    const root = await browser.mount({
      itemCards: metalWithFire(),
      categoryVocabulary: ['Metal', 'Herb'],
      selectedSystemId: 'sys-1',
    });
    const bar = root.querySelector('[data-component-toolbar]');
    assert.ok(Boolean(bar), 'the bar renders');
    assert.ok(
      bar.classList.contains('fabricate-filter-bar'),
      'the section carries the shared bar class the 38px select rule is scoped to'
    );
    assert.ok(
      bar.classList.contains('manager-component-toolbar'),
      'and its own, so the extra class is still appended rather than replacing the primitive’s'
    );
  });
});

// ── issue 1371 r12-list ──────────────────────────────────────────────────────────────────────
describe('ComponentsBrowserView toolbar — the reference’s essence predicates, Tags sort and sort glyph (issue 1371 r12-list)', () => {
  /**
   * The first complete parity `inventory` pass on the `system` screen (`handoff-r11-gates.md` §1)
   * reported four structural lines on this bar that were real: the reference's essence filter
   * offers `Carries any essence` and `No essences` besides the per-essence entries (`proto:5533`,
   * predicates at `proto:5477-5479`); its sort-by list is `Name | Category | Essences | Tags`
   * (`proto:5536`, the `Tags` comparator at `proto:5485`); and its direction toggle draws
   * `fa-arrow-down-a-z` / `fa-arrow-up-a-z` (`proto:5538`) where the subject drew
   * `fa-arrow-down-short-wide`. Each control below is ACTED on, not merely found, and the state it
   * changes is the row order the body draws.
   */
  function toolbarRows() {
    return [
      makeComponent({ id: 'ash', name: 'Ash', tags: ['fuel', 'bulk'] }),
      makeComponent({
        id: 'brimstone',
        name: 'Brimstone',
        tags: [],
        essences: [{ id: 'fire', name: 'Fire', quantity: 1 }],
      }),
      makeComponent({
        id: 'cinder',
        name: 'Cinder',
        tags: ['fuel'],
        essences: [
          { id: 'fire', name: 'Fire', quantity: 1 },
          { id: 'air', name: 'Air', quantity: 1 },
        ],
      }),
      makeComponent({ id: 'dust', name: 'Dust', tags: [] }),
    ];
  }

  function rowIds(root) {
    return [...root.querySelectorAll(':scope .manager-component-row')].map(
      (row) => row.dataset.componentId
    );
  }

  const CATEGORY = '[data-component-category-filter]';
  const ESSENCE = '[data-component-essence-filter]';
  const SORT = '[data-component-sort]';

  async function mountToolbar() {
    return browser.mount({
      itemCards: toolbarRows(),
      categoryVocabulary: [],
      selectedSystemId: 'sys-1',
    });
  }

  it('offers `Carries any essence` and `No essences` after `All essences`, and each one FILTERS', async () => {
    const root = await mountToolbar();
    assert.ok(
      Boolean(root.querySelector(ESSENCE)),
      'the essence filter renders, because a row carries an essence'
    );
    const values = selectOptionValues(root, ESSENCE);
    const labels = selectOptionLabels(root, ESSENCE);
    closeSelectPanel(root, ESSENCE);
    assert.deepEqual(
      values.map((value, index) => [value, labels[index]]),
      [
        ['all', 'All essences'],
        ['__any', 'Carries any essence'],
        ['__none', 'No essences'],
        ['Air', 'Air'],
        ['Fire', 'Fire'],
      ],
      'the reference’s order: the three predicates, then the per-essence entries'
    );
    assert.deepEqual(rowIds(root), ['ash', 'brimstone', 'cinder', 'dust'], 'unfiltered, by name');

    chooseSelectOption(root, ESSENCE, '__any');
    assert.deepEqual(rowIds(root), ['brimstone', 'cinder'], 'any essence at all keeps the row');

    chooseSelectOption(root, ESSENCE, '__none');
    assert.deepEqual(rowIds(root), ['ash', 'dust'], 'no essence keeps only the bare rows');

    chooseSelectOption(root, ESSENCE, 'Air');
    assert.deepEqual(rowIds(root), ['cinder'], 'and a named essence keeps only its carriers');

    chooseSelectOption(root, ESSENCE, 'all');
    assert.deepEqual(rowIds(root), ['ash', 'brimstone', 'cinder', 'dust'], 'and `all` restores');
  });

  it('names each converted toolbar trigger by the `aria-label` its select carried (issue 1510)', async () => {
    const root = await browser.mount({
      itemCards: [
        ...toolbarRows(),
        makeComponent({ id: 'ingot', name: 'Ingot', category: 'Metal' }),
        makeComponent({ id: 'sage', name: 'Sage', category: 'Herb' }),
      ],
      categoryVocabulary: ['Metal', 'Herb'],
      selectedSystemId: 'sys-1',
    });
    // Category names are distinct names and drop the tick; the essence and sort lists keep it.
    // The two filters share the search's row and take its 38px `form` rung; the sort does not.
    for (const [hook, name, ticked, size] of [
      [CATEGORY, 'Filter components by category', false, 'form'],
      [ESSENCE, 'Filter components by essence', true, 'form'],
      [SORT, 'Sort components', true, 'toolbar'],
    ]) {
      assert.equal(assertSelectHasResolvedName(root, hook), name);
      assert.equal(root.querySelector(hook).getAttribute('data-select-size'), size);
      assert.equal(
        openSelectPanel(root, hook).classList.contains('fabricate-select-popover-ticked'),
        ticked,
        `${hook} ${ticked ? 'keeps' : 'drops'} its tick column`
      );
      closeSelectPanel(root, hook);
    }

    chooseSelectOption(root, CATEGORY, 'Metal');
    assert.deepEqual(rowIds(root), ['ingot'], 'the category filter keeps only its own rows');
    chooseSelectOption(root, CATEGORY, 'Herb');
    assert.deepEqual(rowIds(root), ['sage'], 'and a second category keeps only its own');
  });

  it('offers `Tags` as the fourth sort key, and it orders by tag count then name', async () => {
    const root = await mountToolbar();
    const values = selectOptionValues(root, SORT);
    const labels = selectOptionLabels(root, SORT);
    closeSelectPanel(root, SORT);
    assert.deepEqual(
      values.map((value, index) => [value, labels[index]]),
      [
        ['name', 'Name'],
        ['category', 'Category'],
        ['essences', 'Essences'],
        ['tags', 'Tags'],
        ['salvage', 'Salvage'],
      ],
      'the reference’s four keys in its order, with the subject-only Salvage kept last'
    );

    chooseSelectOption(root, SORT, 'tags');
    assert.deepEqual(
      rowIds(root),
      ['brimstone', 'dust', 'cinder', 'ash'],
      'ascending: the two untagged rows by name, then one tag, then two'
    );

    root.querySelector('[data-component-sort-direction]').click();
    flushSync();
    assert.deepEqual(
      rowIds(root),
      ['ash', 'cinder', 'brimstone', 'dust'],
      'descending: the count reverses, the name tiebreak does not'
    );
  });

  it('draws the direction toggle with the reference’s alphabetical glyphs', async () => {
    const root = await mountToolbar();
    const toggle = root.querySelector('[data-component-sort-direction]');
    const glyph = () => toggle.querySelector('i').className;
    assert.match(glyph(), /\bfa-arrow-down-a-z\b/, 'ascending is `fa-arrow-down-a-z` (`proto:5538`)');
    assert.doesNotMatch(glyph(), /short-wide|wide-short/, 'and not the amount glyphs it drew');

    toggle.click();
    flushSync();
    assert.match(glyph(), /\bfa-arrow-up-a-z\b/, 'descending is `fa-arrow-up-a-z`');
    assert.doesNotMatch(glyph(), /short-wide|wide-short/);
  });
});

describe('ComponentsBrowserView auto-selects the first SHOWN row (issue 1371 r13-list, M14)', () => {
  /**
   * Maintainer ruling M14: the library opens with its first component selected. The View Lab's
   * `manager-components-normal` frame at `60e035d2` shows what the ruling closes — the inspector
   * describing `Iron Ore`, the manager's STORED-first card, while the list's first row is
   * `Chainmail Shirt` and no row is marked at all.
   */
  function threeFirsts() {
    return [
      makeComponent({ id: 'zinc', name: 'Zinc Ore', category: 'Raw' }),
      makeComponent({ id: 'alloy', name: 'Alloy', category: 'Refined' }),
      makeComponent({ id: 'coal', name: 'Coal', category: 'Raw' }),
    ];
  }

  function rowIds(root) {
    return [...root.querySelectorAll(':scope .manager-component-row')].map(
      (row) => row.dataset.componentId
    );
  }

  function markedRowIds(root) {
    return [...root.querySelectorAll(':scope .manager-component-row[aria-current="true"]')].map(
      (row) => row.dataset.componentId
    );
  }

  /** A world corpus this system holds NO record for: every entry draws as a ghost. */
  function worldOnlyScope() {
    return projectComponentScope({
      entityType: 'component',
      corpus: {
        entities: [{ id: 'w-aether', name: 'Aether Dust' }],
        defaults: [],
        membership: [],
      },
      systems: [{ id: 'sys-1', name: 'Forge' }],
    });
  }

  function widen(root) {
    root.querySelector('[data-component-membership-option="all"] input').click();
    flushSync();
  }

  async function mountWithRecorder(props = {}) {
    const selected = [];
    const root = await browser.mount({
      itemCards: threeFirsts(),
      categoryVocabulary: ['Raw', 'Refined'],
      systemId: 'sys-1',
      selectedSystemId: 'sys-1',
      onSelectComponent: (id) => selected.push(id),
      ...props,
    });
    return { root, selected };
  }

  it('selects the first row in the SHOWN order once, and marks it when the owner feeds it back', async () => {
    const { root, selected } = await mountWithRecorder();

    // NON-VACUITY FIRST: the drawn order really does put a row first that is neither the
    // authored-first nor the name-first card.
    assert.deepEqual(rowIds(root), ['coal', 'zinc', 'alloy'], 'category-major, name within');
    assert.deepEqual(
      selected,
      ['coal'],
      'the pick is the row drawn at the top — not `zinc` (stored order) and not `alloy` (flat name order)'
    );
    assert.deepEqual(markedRowIds(root), [], 'nothing is marked until the owner answers');

    // The owner answers by feeding the id back, as the root does through `selectComponent`.
    await browser.setProps({ selectedComponentId: 'coal' });
    assert.deepEqual(selected, ['coal'], 'a selection this system holds is never pushed again');
    assert.deepEqual(markedRowIds(root), ['coal'], 'and exactly that row is marked');
  });

  it('leaves a deep-linked or remembered selection alone, even when it is not the first row', async () => {
    const { root, selected } = await mountWithRecorder({ selectedComponentId: 'zinc' });
    assert.deepEqual(markedRowIds(root), ['zinc'], 'the row the owner named is the marked one');
    assert.deepEqual(selected, [], 'and the auto-select does not override it');
  });

  it('does not re-select when the sort, a filter or the cohort segment changes', async () => {
    const { root, selected } = await mountWithRecorder({
      selectedComponentId: 'zinc',
      scope: worldOnlyScope(),
    });

    root.querySelector('[data-component-sort-direction]').click();
    flushSync();
    assert.deepEqual(rowIds(root), ['zinc', 'coal', 'alloy'], 'the flip really re-ordered the rows');
    assert.deepEqual(selected, [], 'a re-sort moves the list, not the selection');

    // A filter that hides the selected row: it is still a component this system holds.
    const filter = '[data-component-category-filter]';
    assert.ok(selectOptionValues(root, filter).includes('Refined'), 'it offers Refined');
    chooseSelectOption(root, filter, 'Refined');
    assert.deepEqual(rowIds(root), ['alloy'], 'the filter really hid the selected row');
    assert.deepEqual(selected, [], 'and the selection is not moved onto the row that remains');

    widen(root);
    assert.ok(
      root.querySelector('[data-component-member="false"]'),
      'the widened cohort really drew a ghost'
    );
    assert.deepEqual(selected, [], 'widening the cohort moves nothing either');
  });

  it('re-selects when the selection names no row this system holds', async () => {
    // The root clears its id to `` on a system switch.
    const { selected } = await mountWithRecorder({ selectedComponentId: 'gone' });
    assert.deepEqual(selected, ['coal'], 'the first drawn row is selected in the new cohort');
  });

  it('never selects a ghost: a page drawing only world rows selects nothing', async () => {
    const { root, selected } = await mountWithRecorder({
      itemCards: [],
      scope: worldOnlyScope(),
    });
    widen(root);

    assert.equal(
      root.querySelectorAll('[data-component-member="false"]').length,
      1,
      'the page really is one ghost row'
    );
    assert.deepEqual(selected, [], 'a ghost is not pushed through the in-system selection');
    assert.deepEqual(markedRowIds(root), [], 'and no row is marked');
  });

  // ── issue 1371 r17-b ──────────────────────────────────────────────────────────────────────
  it('selects nothing over ZERO rows: the guard is entered, and not even `` is pushed (quality N2)', async () => {
    // THE ZERO POINT, and the only place the `pageIds[0] || ''` return can be entered on a real
    // system: a fresh system holds no component, so the page's first id is `undefined` and the
    // effect must return rather than hand the owner an empty selection — which the root would
    // write into the inspector as "nothing", and which would re-fire on every render.
    const { root, selected } = await mountWithRecorder({ itemCards: [] });
    assert.deepEqual(rowIds(root), [], 'NON-VACUITY: a fresh system draws no row');
    assert.match(root.textContent, /No components yet/, 'and draws the zero state');
    assert.deepEqual(selected, [], 'the first-row pick has nothing to push, and pushes nothing');
    assert.deepEqual(markedRowIds(root), [], 'and no row is marked');
  });

  it('picks the first MEMBER row on the page the GM is on, not on page one', async () => {
    const shared = createComponentBrowserState();
    shared.pageSize = 2;
    shared.pageIndex = 1;
    shared.systemId = 'sys-1';
    const rows = Array.from({ length: 5 }, (_, index) =>
      makeComponent({ id: `r${index + 1}`, name: `Row ${index + 1}`, category: 'Raw' })
    );
    const { root, selected } = await mountWithRecorder({ itemCards: rows, browserState: shared });

    assert.deepEqual(rowIds(root), ['r3', 'r4'], 'the remembered page is the one drawn');
    assert.deepEqual(selected, ['r3'], 'and its first row is the pick, not page one’s');
  });
});
