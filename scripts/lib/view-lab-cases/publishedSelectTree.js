/**
 * Specimens of the published searchable select, mounted through the seam by a fixture under
 * `tests/view-lab/fixtures/` as a companion mounts it: a two-level faction tree with glyphs, a
 * polite count and a create row, at the `form` and `inline` rungs.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

/** The fixture's ground, one section by its rung, its trigger, and the list the ground hosts. */
const TREE_GROUND = '[data-lab-select-tree]';
const TREE_SECTION = (key) => `${TREE_GROUND} [data-lab-select-tree-section="${key}"]`;
const TREE_TRIGGER = (key) => `${TREE_SECTION(key)} .fabricate-select-trigger`;
const TREE_LIST = `${TREE_GROUND} > div > .fabricate-select-popover`;
const TREE_OPTION = (value) => `${TREE_LIST} [data-popover-option="${value}"]`;
const CREATE_ROW = `${TREE_LIST} [data-popover-offer="create"]`;

/** Sized to the fixture's 640px ground of two columns, each with its list open below it. */
const TREE_WINDOW = Object.freeze({ width: 720, height: 480 });

const TREE_CONTAINMENT = Object.freeze([
  { container: '.window-content', target: TREE_GROUND },
  { container: TREE_GROUND, target: TREE_LIST },
]);

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-published-select-tree-search',
    label:
      'Specimen, mounted through the published seam — two searchable selects side by side on the --fab-bg-1 ground, Faction at the 38px form rung and Patron at the 30px inline rung, each showing Bladesmiths, after two steps: a press on Faction, which opened its list inside the ground with focus in its query field, and s typed there. The list reads 4 of 5 at its head above the query field holding s, then Smithing Guild with its hammer glyph, Bladesmiths ticked and filled as the chosen row and Locksmiths, each nested row indented 16px past the guild’s label, then Ember Court drawn muted with its crown glyph, which the query dropped and keeps only above its matched Heralds, indented beneath it over its hint Criers and envoys, and below them the create row, a ghost button with a plus glyph reading New faction “s”. The frame draws inside the manager window; the focus model, the live count and each nested row’s description are the mounted suites’',
    // Beyond the smoke: a companion mounts it through `api.ui` and is offered a create row.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-select-tree' },
    steps: [{ selector: TREE_TRIGGER('form') }, { selector: `${TREE_LIST} input`, fill: 's' }],
    // The narrowed tree with the chosen child described by its parent, a dropped parent kept marked
    // above its matched child, and the create row offered.
    expectSelector:
      `body:has(${TREE_TRIGGER('form')}[aria-expanded="true"])` +
      `:has(${TREE_OPTION('bladesmiths')}[aria-selected="true"][aria-describedby] .fabricate-select-indent)` +
      `:has(${TREE_OPTION('smithing')} .fabricate-select-icon.fa-hammer)` +
      `:has(${TREE_OPTION('court')}[data-filter-context] .fabricate-select-icon.fa-crown)` +
      ` ${CREATE_ROW}`,
    expectCenterHit: [CREATE_ROW, TREE_OPTION('locksmiths')],
    expectContained: TREE_CONTAINMENT,
    position: TREE_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Select.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-select-tree-inline',
    label:
      'Specimen, mounted through the published seam — the same two searchable selects, after one step: a press on Patron, the 30px inline rung, which opened its list inside the ground with focus in its empty query field. The list reads 5 of 5 at its head, then the whole tree: Smithing Guild with its hammer glyph, Bladesmiths ticked and filled as the chosen row and Locksmiths indented beneath it, then Ember Court with its crown glyph and Heralds indented beneath it over its hint Criers and envoys. No create row is drawn for the empty query. The frame draws inside the manager window; the focus model and each nested row’s description are the mounted suites’',
    // Beyond the smoke: a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-select-tree' },
    steps: [{ selector: TREE_TRIGGER('inline') }],
    // The whole tree at the inline rung, a nested row under each parent, and no create row.
    expectSelector:
      `body:has(${TREE_TRIGGER('inline')}[aria-expanded="true"])` +
      `:not(:has(${CREATE_ROW}))` +
      ` ${TREE_OPTION('heralds')}[aria-describedby] .fabricate-select-indent`,
    expectCenterHit: TREE_OPTION('heralds'),
    expectContained: TREE_CONTAINMENT,
    position: TREE_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Select.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
]);
