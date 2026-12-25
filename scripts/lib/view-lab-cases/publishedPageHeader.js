/**
 * Specimens of the published page header, mounted through the seam by a fixture under
 * `tests/view-lab/fixtures/` as a companion heads a detail pane: a kicker, a title at the
 * published default level 2, a subtitle and a published button in its actions slot, over a card,
 * in Foundry's dark and light application themes.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

const GROUND = '[data-lab-page-header]';
const HEADER = `${GROUND} .fabricate-page-header`;

/** Sized to the fixture's 640px ground. */
const HEADER_WINDOW = Object.freeze({ width: 700, height: 360 });

const LABEL =
  'Specimen, mounted through the published seam — a page header heading a detail on the --fab-bg-1 ground: the Work for others kicker over the Guild examination title, an h2 drawn in the 22px serif line a manager route’s h1 draws, and the muted subtitle Three stages at the assay office, each a day’s work, with a primary Start button, its play glyph leading, top-aligned at the header’s inline end; under the header’s rule, a card titled Stages. The frame cannot show the heading level, which the mounted and rendered suites read';

const shared = {
  // Beyond the smoke: a companion mounts it through `api.ui`; no Fabricate screen draws it.
  reaches: 'beyond',
  smokeLabels: [],
  steps: [],
  expectSelector: `body:has(${HEADER} > .fabricate-page-header-actions .fabricate-button) ${HEADER} h2.manager-title`,
  expectContained: [{ container: '.window-content', target: GROUND }],
  position: HEADER_WINDOW,
  kinds: ['manager', 'specimen'],
  sourceMatches: PUBLISHED_SEAM_SOURCES,
};

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-published-page-header-specimen',
    label: LABEL,
    query: { specimen: 'published-page-header' },
    ...shared,
  }),
  managerCase({
    id: 'manager-published-page-header-specimen-light',
    label: `${LABEL}. In Foundry’s light application theme, so the window is light around the dark ground the header and card draw on`,
    query: { specimen: 'published-page-header', colorScheme: 'light' },
    ...shared,
  }),
]);
