/**
 * Specimens of the published kicker heading, mounted through the seam by a fixture under
 * `tests/view-lab/fixtures/` as a companion heads a character's summary: a kicker with its hint, an
 * accent kicker whose hint wraps, a hint alone and a bare kicker, in Foundry's dark and light
 * application themes.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

const GROUND = '[data-lab-kicker-headings]';

/** Sized to the fixture's 320px column. */
const HEADING_WINDOW = Object.freeze({ width: 420, height: 300 });

const LABEL =
  'Specimen, mounted through the published seam — four kicker headings in a 320px column on the --fab-bg-1 ground: the Standing kicker with the muted hint With the Ironvale Caravan on its baseline, 8px after it; the accent Downtime kicker whose hint, Three days left before the caravan leaves the east quay for the winter, wraps under itself beside the kicker; the hint Nothing assigned yet on its own row with no kicker; and the bare Projects kicker with no hint';

const shared = {
  // Beyond the smoke: a companion mounts it through `api.ui`; no Fabricate screen draws it so.
  reaches: 'beyond',
  smokeLabels: [],
  steps: [],
  expectSelector: `body:has(${GROUND} [data-lab-kicker-heading="bare"] > .fab-kicker) ${GROUND} [data-lab-kicker-heading="hinted"] > .fab-region-heading`,
  expectContained: [{ container: '.window-content', target: GROUND }],
  position: HEADING_WINDOW,
  kinds: ['manager', 'specimen'],
  sourceMatches: PUBLISHED_SEAM_SOURCES,
};

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-published-kicker-heading-specimen',
    label: LABEL,
    query: { specimen: 'published-kicker-heading' },
    ...shared,
  }),
  managerCase({
    id: 'manager-published-kicker-heading-specimen-light',
    label: `${LABEL}. In Foundry’s light application theme, so the window is light around the dark ground the headings draw on`,
    query: { specimen: 'published-kicker-heading', colorScheme: 'light' },
    ...shared,
  }),
]);
