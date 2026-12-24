/**
 * Specimens of the published disclosure card's title and note, mounted through the seam by a
 * fixture under `tests/view-lab/fixtures/` as a companion draws its faction cards: a title alone,
 * a title and note over an open body, a head slot's chip after them, and a long pair in a narrow
 * card, over a published `InspectorCard` titled alike, in Foundry's dark and light themes.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

const GROUND = '[data-lab-disclosure-titles]';

/** Sized to the fixture's 420px column of five rows. */
const TITLE_WINDOW = Object.freeze({ width: 520, height: 520 });

const LABEL =
  "Specimen, mounted through the published seam — five cards in a 420px column on the window's --fab-bg-1 ground, 8px apart: a closed published Disclosure titled Saltmarsh Wardens in the 15px serif title type, its chevron pointing down; an open one titled Ironwrights' Guild with the note Forge, assay office and the east quay under it in the 11px secondary ink, over its body Owes the party two favours under a 1px rule, its chevron up; a closed one titled Lantern Society with the note Oil, wick and rumour and, after them at the head's end before the chevron, a published positive Chip Honoured from its head slot; in a 240px card, the title The Northern Coast Ironwrights and Assayers and its long note, each wrapping inside the head before the chevron; and a published InspectorCard titled Ironwrights' Guild with the same note, whose title type the disclosure titles match. The frame cannot show the headings or the names the accessibility tree reports, which the rendered suite reads";

const shared = {
  // Beyond the smoke: a companion mounts it through `api.ui`; no Fabricate screen draws it.
  reaches: 'beyond',
  smokeLabels: [],
  steps: [],
  expectSelector: `body:has(${GROUND} [data-lab-disclosure-title="chipped"] .fabricate-disclosure-content > .fabricate-disclosure-text + span .manager-chip) ${GROUND} [data-lab-disclosure-title="baseline"] .fab-card-note`,
  expectContained: [{ container: '.window-content', target: GROUND }],
  position: TITLE_WINDOW,
  kinds: ['manager', 'specimen'],
  sourceMatches: PUBLISHED_SEAM_SOURCES,
};

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-published-disclosure-title-specimen',
    label: LABEL,
    query: { specimen: 'published-disclosure-title' },
    ...shared,
  }),
  managerCase({
    id: 'manager-published-disclosure-title-specimen-light',
    label: `${LABEL}. In Foundry’s light application theme, so the window is light around the dark ground the cards draw on`,
    query: { specimen: 'published-disclosure-title', colorScheme: 'light' },
    ...shared,
  }),
]);
