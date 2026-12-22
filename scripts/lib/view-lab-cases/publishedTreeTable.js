/**
 * Specimens of the published tree table, mounted through the seam by a fixture under
 * `tests/view-lab/fixtures/` as a companion mounts it: a downtime category tree with locked
 * parents, child counts, guides, a check column, one collapsed parent and a grip on the custom
 * row; and the same tree searched, drawn as a flat list of matches.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

/** The fixture's tree table and one of its rows by id. */
const TREE = '[data-lab-tree-table]';
const ROW = (id) => `${TREE} [role="treegrid"] > [data-tree-table-row="${id}"]`;

/** Sized to the fixture's 760px ground, every row of the open tree in view. */
const TREE_WINDOW = Object.freeze({ width: 820, height: 760 });

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-published-tree-table-specimen',
    label:
      'Specimen, mounted through the published seam — a category tree table on the --fab-bg-1 ground, its head line reading 17 categories · 16 can be chosen beside a published search field and a primary New category button, over a Category and an Activities header. Work for others is open and selected, on the active fill with its accent bar, its folder tile, lock glyph and a 6 children chip, over six locked children joined to its chevron by guide lines, the last closing the elbow; Escort is unchecked, muted and marked Off. Learning is open over Training, Research and the unlocked custom Guild examination; Making is closed with its 2 children chip; Travel is a leaf. Every row but Escort is checked, and each activity count sits end-aligned in the mono face. The table is reorderable: Guild examination alone draws a grip before its indent, and every built-in row keeps the empty grip track, so the glyphs stand in one column. The frame cannot show the treegrid roles, the levels or the keyboard, which the mounted and rendered suites read',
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
      'Specimen, mounted through the published seam — the category tree table searched for "ing": its rows drawn as one flat list of matches in tree order, Learning, Training, Making, Forging and Brewing, each child after its name naming its parent in a muted note, In Learning or In Making, with no chevron, guide line or grip on any row, under the same head line, column header, check column and end-aligned activity counts. The frame cannot show that each note is part of its row’s accessible name, which the mounted suite reads',
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tree-table' },
    steps: [{ selector: `${TREE} input`, fill: 'ing' }],
    // A child drawn at the top level with its parent's note, and no grip anywhere.
    expectSelector:
      `body:has(${ROW('training')}[aria-level="1"] .fabricate-tree-table-sub)` +
      `:not(:has(${TREE} [data-tree-table-grip]))` +
      ` ${ROW('brewing')}[aria-level="1"]`,
    expectContained: [{ container: '.window-content', target: TREE }],
    position: TREE_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
]);
