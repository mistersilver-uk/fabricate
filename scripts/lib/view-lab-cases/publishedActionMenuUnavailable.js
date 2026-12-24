/**
 * The published action menu's unavailable item, a disabled item with a reason, on the
 * `published-action-menu` specimen: opened onto it from the keyboard, pressed, and still open, in
 * Foundry's dark and light schemes.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

const MENU_GROUND = '[data-lab-action-menu]';
const MENU_TARGET = `${MENU_GROUND} [data-lab-action-menu-target]`;
const MENU_TRIGGER = `${MENU_GROUND} .fabricate-icon-button`;
const MENU_PANEL = `${MENU_GROUND} > div > .fabricate-action-menu-panel`;
const UNAVAILABLE = `${MENU_PANEL} button.manager-action-menu-item[aria-disabled="true"]`;
const MENU_FOCUSED = `${MENU_GROUND} .fabricate-action-menu-panel button.manager-action-menu-item:focus`;

/** Sized to the fixture's 320px ground and the menu that opens below its trigger. */
const MENU_WINDOW = Object.freeze({ width: 440, height: 380 });

/** What both schemes share: the steps, the expectations, the window and the routing. */
const UNAVAILABLE_SHARED = Object.freeze({
  // Beyond the smoke: a companion mounts it through `api.ui`; the menu is drawn in its own host.
  reaches: 'beyond',
  smokeLabels: [],
  steps: [
    { selector: MENU_TRIGGER, press: 'ArrowUp' },
    { selector: MENU_FOCUSED, press: 'Enter' },
  ],
  // Nothing chosen, the menu open, and focus on the unavailable item, which the pointer reaches.
  expectSelector: `${MENU_GROUND}:not([data-lab-action-chosen]) ${UNAVAILABLE.slice(MENU_GROUND.length + 1)}:focus-visible`,
  expectCenterHit: UNAVAILABLE,
  expectContained: [
    { container: MENU_GROUND, target: MENU_TARGET },
    { container: MENU_GROUND, target: '.fabricate-action-menu-panel' },
    // The reason's second line stays inside its item, which grows to hold it.
    { container: UNAVAILABLE, target: `${UNAVAILABLE} > .manager-action-menu-item-reason` },
    { container: '.window-content', target: MENU_GROUND },
  ],
  position: MENU_WINDOW,
  kinds: ['manager', 'specimen'],
  // `ActionMenu.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
  sourceMatches: PUBLISHED_SEAM_SOURCES,
});

/** The frame's account of the menu after its two steps, in the named scheme. */
const unavailableLabel = (scheme) =>
  `Specimen, mounted through the published seam — the reagent action menu of the published-action-menu specimen, in Foundry's ${scheme} scheme, after two steps: ArrowUp pressed on the trigger, which opened the menu onto its last item, Transmute reagent, which is disabled with the reason Needs an alembic in the workshop and so is aria-disabled and reachable; and Enter pressed on it, which chose nothing. So the menu is still open with focus on Transmute reagent, whose glyph and label are dimmed as Archive reagent's are, on the raised fill with its 1px accent ring drawn inside its edge, and whose reason is drawn beneath its label in the muted ink at full strength`;

export const CASES = Object.freeze([
  managerCase({
    ...UNAVAILABLE_SHARED,
    id: 'manager-published-action-menu-unavailable',
    label: unavailableLabel('dark'),
    query: { specimen: 'published-action-menu' },
  }),
  managerCase({
    ...UNAVAILABLE_SHARED,
    id: 'manager-published-action-menu-unavailable-light',
    label: unavailableLabel('light'),
    query: { specimen: 'published-action-menu', colorScheme: 'light' },
  }),
]);
