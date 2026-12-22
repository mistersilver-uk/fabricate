/**
 * Specimens of the published tree table, mounted through the seam by a fixture under
 * `tests/view-lab/fixtures/` as a companion mounts it: a downtime category tree with locked
 * parents, child counts, guides, a check column and one collapsed parent.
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
      'Specimen, mounted through the published seam — a category tree table on the --fab-bg-1 ground, its head line reading 17 categories · 16 can be chosen beside a published search field and a primary New category button, over a Category and an Activities header. Work for others is open and selected, on the active fill with its accent bar, its folder tile, lock glyph and a 6 children chip, over six locked children joined to its chevron by guide lines, the last closing the elbow; Escort is unchecked, muted and marked Off. Learning is open over Training, Research and the unlocked custom Guild examination; Making is closed with its 2 children chip; Travel is a leaf. Every row but Escort is checked, and each activity count sits end-aligned in the mono face. The frame cannot show the treegrid roles, the levels or the keyboard, which the mounted and rendered suites read',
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
      ` ${ROW('making')}[aria-expanded="false"]`,
    expectContained: [{ container: '.window-content', target: TREE }],
    position: TREE_WINDOW,
    kinds: ['manager', 'specimen'],
    // `TreeTable.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
]);
