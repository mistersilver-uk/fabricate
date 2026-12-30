/**
 * Specimens of the published tree table, mounted through the seam by a fixture under
 * `tests/view-lab/fixtures/` as a companion mounts it: a downtime category tree with locked
 * parents, child counts, guides, a check column, one collapsed parent and grips on the custom
 * rows; the same tree searched, drawn as a flat list of matches, and searched for nothing; and
 * one drag held over each kind of target, by the fixture's `treeDrag` query.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

/** The fixture's tree table and one of its rows by id. */
const TREE = '[data-lab-tree-table]';
const ROW = (id) => `${TREE} [role="treegrid"] > [data-tree-table-row="${id}"]`;

/** Sized to the fixture's 760px ground, every row of the open tree in view. */
const TREE_WINDOW = Object.freeze({ width: 820, height: 760 });

/** A top-level drop zone of the fixture's table. */
const ZONE = (where) => `${TREE} [data-tree-table-drop="${where}"]`;

/** The drags the fixture holds by its `treeDrag` query, each with what its frame draws. */
const HELD_DRAGS = Object.freeze([
  {
    drag: 'into',
    label:
      'Guild examination lifted by its grip and held over the middle of the closed Making: Guild examination is selected and faded to 45%, Making lit on the soft info fill inside a 1px info ring as the row it would file under, and the dashed top-level zones drawn over the column header, Drop here to make Guild examination a top-level row, and under the last row, Drop here to make Guild examination the last top-level row, neither lit',
    expectSelector:
      `body:has(${ROW('making')}.is-drop-into)` +
      `:has(${ROW('exam')}.is-dragging)` +
      `:has(${ZONE('tail')}:not(.is-drop-end))` +
      ` ${ZONE('top')}:not(.is-refused):not(.is-drop-end)`,
  },
  {
    drag: 'after',
    label:
      'Guild examination held over the lower edge of Special assignment, the last child of Work for others: a 2px info line along Special assignment’s bottom edge marks where it would land, and the top-level zones are drawn unlit',
    expectSelector: `body:has(${ZONE('top')}) ${ROW('special')}.is-drop-after`,
  },
  {
    drag: 'end',
    label:
      'Guild examination held over the zone under the last row: that zone lit, a solid info border on the soft info fill and the text in full ink, while the header zone stays dashed and unlit',
    expectSelector: `body:has(${ZONE('top')}:not(.is-drop-end)) ${ZONE('tail')}.is-drop-end`,
  },
  {
    drag: 'refused',
    label:
      'Guild contracts, which already ends the top level, held over the header zone: the zone drawn refused, dashed in subtle ink on no info fill, reading Guild contracts is already the last top-level row, and no zone under the last row',
    expectSelector: `body:not(:has(${ZONE('tail')})) ${ZONE('top')}.is-refused:not(.is-drop-end)`,
  },
]);

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-published-tree-table-specimen',
    label:
      'Specimen, mounted through the published seam — a category tree table on the --fab-bg-1 ground, its head line reading 17 categories · 16 can be chosen beside a published search field and a primary New category button, over a Category and an Activities header. Work for others is open and selected, on the active fill with its accent bar, its folder tile, lock glyph and a 6 children chip, over six locked children joined to its chevron by guide lines, the last closing the elbow; Escort is unchecked, muted and marked Off. Learning is open over Training, Research and the unlocked custom Guild examination; Making is closed with its 2 children chip; Travel is a leaf, and the custom Guild contracts ends the top level. Every row but Escort is checked, and each activity count sits end-aligned in the mono face. The table is reorderable: Guild examination and Guild contracts alone draw a grip, leading the row before its indent or gutter, and every built-in row keeps the empty grip track, so each level’s glyphs stand in one column, a child’s set in half a glyph from its parent’s, and each guide still hangs from its parent’s chevron. The frame cannot show the treegrid roles, the levels or the keyboard, which the mounted and rendered suites read',
    // Beyond the smoke: a companion mounts it through `api.ui`; no Fabricate screen draws it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tree-table' },
    steps: [],
    // The open locked parent, selected, its last child's closing guide, the switched-off child's
    // empty box, and the closed parent.
    expectSelector:
      `body:has(${ROW('work')}[aria-expanded="true"][aria-selected="true"])` +
      `:has(${ROW('special')} .fabricate-tree-table-guide.is-last)` +
      `:has(${ROW('escort')} input[type="checkbox"]:not(:checked))` +
      `:has(${ROW('exam')} [data-tree-table-grip])` +
      `:has(${ROW('contracts')} [data-tree-table-grip])` +
      ` ${ROW('making')}[aria-expanded="false"]`,
    expectContained: [{ container: '.window-content', target: TREE }],
    position: TREE_WINDOW,
    kinds: ['manager', 'specimen'],
    // `TreeTable.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-tree-table-search',
    label:
      'Specimen, mounted through the published seam — the category tree table searched for "ing": its rows drawn as one flat list of matches in tree order, Learning, Training, Research, Guild examination, Making, Forging and Brewing, Learning and Making keeping every child as they match, each child after its name naming its parent in a muted note, In Learning or In Making, with no chevron, guide line or grip on any row, under the same head line, column header, check column and end-aligned activity counts. The frame cannot show that each note is part of its row’s accessible name, which the mounted suite reads',
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tree-table' },
    steps: [{ selector: `${TREE} input`, fill: 'ing' }],
    // A child drawn at the top level with its parent's note, and no grip anywhere.
    expectSelector:
      `body:has(${ROW('training')}[aria-level="1"] .fabricate-tree-table-sub)` +
      `:has(${ROW('research')}[aria-level="1"])` +
      `:not(:has(${TREE} [data-tree-table-grip]))` +
      ` ${ROW('brewing')}[aria-level="1"]`,
    expectContained: [{ container: '.window-content', target: TREE }],
    position: TREE_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-tree-table-search-empty',
    label:
      'Specimen, mounted through the published seam — the category tree table searched for "zzz", which no category holds: under the same head line, its search field holding the words, the rows give way to the empty panel, a magnifier, No category matches “zzz”., and a Clear the search button that empties the search and draws the tree again',
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tree-table' },
    steps: [{ selector: `${TREE} input`, fill: 'zzz' }],
    // The empty panel with its action, and no row.
    expectSelector:
      `body:not(:has(${TREE} [data-tree-table-row]))` +
      ` ${TREE} .fabricate-tree-table-empty button`,
    expectContained: [{ container: '.window-content', target: TREE }],
    position: TREE_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  ...HELD_DRAGS.map(({ drag, label, expectSelector }) =>
    managerCase({
      id: `manager-published-tree-table-drag-${drag}`,
      label: `Specimen, mounted through the published seam — the category tree table with one drag held, ${label}. The frame cannot show the pointer or the drop's report, which the mounted and rendered suites read`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { specimen: 'published-tree-table', treeDrag: drag },
      steps: [],
      expectSelector,
      expectContained: [{ container: '.window-content', target: TREE }],
      position: TREE_WINDOW,
      kinds: ['manager', 'specimen'],
      sourceMatches: PUBLISHED_SEAM_SOURCES,
    })
  ),
]);
